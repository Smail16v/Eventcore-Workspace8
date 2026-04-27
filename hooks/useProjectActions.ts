import { useState } from 'react';
import { collection, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, uploadProjectFile, uploadProjectLogo, deleteProjectFile, deleteProject, deleteField, User } from '../services/firebase';
import { listSurveys, importSurveyData, importResponsesOnly, getSurveyMetadata } from '../services/qualtricsService';
import { extractProjectMetrics } from '../services/metadataService';
import { extractPrizeInfo, identifyPrizeMapping } from '../services/geminiService';
import { parseSchemaCsv, parseResponsesCsv } from '../services/parser';
import { splitCsvForSubProjects } from '../utils/csvSplitter';
import { triggerEagerComparisonRefresh } from '../services/comparisonCacheService';
import Papa from 'papaparse';
import { Project, SyncReport } from '../types';

interface UseProjectActionsProps {
  user: User | null;
  projects: Project[];
  modalState: { isOpen: boolean; project: Project | null };
  setModalState: (state: { isOpen: boolean; project: Project | null }) => void;
  activeProject: Project | null;
  setActiveProject: (project: Project | null) => void;
  setAuthModalOpen: (open: boolean) => void;
}

export const useProjectActions = ({
  user,
  projects,
  modalState,
  setModalState,
  activeProject,
  setActiveProject,
  setAuthModalOpen
}: UseProjectActionsProps) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncStatusText, setSyncStatusText] = useState('');

  const handleSaveProject = async (
    data: Partial<Project>, 
    schemaData?: any[], 
    responsesData?: any[], 
    schemaFile?: File | null, 
    responsesFile?: File | null,
    deleteSchema?: boolean,
    deleteResponses?: boolean,
    logoFile?: File | null,
    onProgress?: (stage: string, percent: number) => void
  ) => {
    if (!user) { setAuthModalOpen(true); return; }
    const projectsRef = collection(db, 'projects');
    const cleanData: any = Object.fromEntries(
      Object.entries(data).filter(([_, v]) => v !== undefined)
    );

    try {
      let projectId = data.id || modalState.project?.id;
      let isNew = false;
      if (!projectId) { isNew = true; projectId = doc(projectsRef).id; }

      if (logoFile && projectId) {
          cleanData.logoUrl = await uploadProjectLogo(projectId, logoFile, (p) => onProgress && onProgress("Uploading Logo...", p));
      }

      if (deleteSchema && projectId) {
          await deleteProjectFile(projectId, 'schema');
          cleanData.schemaUrl = deleteField();
          cleanData.schemaSize = deleteField();
      } else if (schemaFile && projectId) {
          cleanData.schemaUrl = await uploadProjectFile(projectId, schemaFile, 'schema', (p) => onProgress && onProgress("Uploading Schema...", p));
          cleanData.schemaSize = schemaFile.size;
      }

      if (deleteResponses && projectId) {
          await deleteProjectFile(projectId, 'responses');
          cleanData.responsesUrl = deleteField();
          cleanData.responsesSize = deleteField();
      } else if (responsesFile && projectId) {
          cleanData.responsesUrl = await uploadProjectFile(projectId, responsesFile, 'responses', (p) => onProgress && onProgress("Uploading Responses...", p));
          cleanData.responsesSize = responsesFile.size;
      }

      const projectDoc = doc(db, 'projects', projectId);
      if (isNew) {
        await setDoc(projectDoc, { ...cleanData, id: projectId, createdAt: Date.now(), ownerId: user.uid });
      } else {
        await updateDoc(projectDoc, { ...cleanData, updatedAt: Date.now() });
      }

      // Flag child projects as subprojects if this is a master project
      if (cleanData.syncSettings?.isMasterProject && cleanData.syncSettings?.subProjectMappings) {
          const mappings = cleanData.syncSettings.subProjectMappings as { keyword: string; childProjectId: string }[];
          for (const mapping of mappings) {
              if (mapping.childProjectId) {
                  const childDoc = doc(db, 'projects', mapping.childProjectId);
                  await updateDoc(childDoc, {
                      'syncSettings.isSubProject': true,
                      'syncSettings.parentProjectId': projectId,
                      'syncSettings.isMasterProject': false, // A subproject cannot be a master
                      'metrics.source': 'Qualtrics (Sub-Project)', // Strictly enforce data source
                      updatedAt: Date.now()
                  });
              }
          }
      }

      // Trigger background eager comparison cache refresh for the modified project
      triggerEagerComparisonRefresh(projectId);

      setModalState({ isOpen: false, project: null });
    } catch (e: any) {
      alert(`Failed to save project.`);
    }
  };

  const handleDuplicateProject = async (project: Project) => {
    if (!user) return;
    const confirm = window.confirm(`Create a copy of "${project.name}"?`);
    if (!confirm) return;

    setIsSyncing(true);
    try {
        // Helper to fetch file content as blob and convert to File object
        const fetchFile = async (url: string, name: string, type: string) => {
            try {
                const res = await fetch(url);
                const blob = await res.blob();
                return new File([blob], name, { type });
            } catch { return null; }
        };

        let schemaFile: File | null = null;
        let responsesFile: File | null = null;
        let logoFile: File | null = null;

        if (project.schemaUrl) {
            schemaFile = await fetchFile(project.schemaUrl, `Copy_Schema.csv`, 'text/csv');
        }
        if (project.responsesUrl) {
            responsesFile = await fetchFile(project.responsesUrl, `Copy_Responses.csv`, 'text/csv');
        }
        if (project.logoUrl && project.logoUrl.includes('firebasestorage')) {
             logoFile = await fetchFile(project.logoUrl, 'Copy_Logo.png', 'image/png');
        }

        const newData: Partial<Project> = {
            ...project,
            name: `${project.name} (Copy)`,
            id: undefined, // Clear ID to let Firebase generate a new one
            createdAt: Date.now(),
            updatedAt: Date.now(),
            lastSyncedAt: undefined
        };
        
        // Remove ID from newData to be absolutely safe
        delete newData.id;

        await handleSaveProject(newData, [], [], schemaFile, responsesFile, false, false, logoFile);
        
    } catch (e) {
        console.error("Duplication failed", e);
        alert("Failed to duplicate project.");
    } finally {
        setIsSyncing(false);
    }
  };

  const handleUpdateProject = async (projectId: string, updates: Partial<Project>) => {
    if (!user) return;
    try {
        const projectDoc = doc(db, 'projects', projectId);
        await updateDoc(projectDoc, { ...updates, updatedAt: Date.now() });

        // Trigger background eager comparison cache refresh
        triggerEagerComparisonRefresh(projectId);
    } catch (e) {
        console.error("Update failed", e);
        alert("Failed to update project.");
    }
  };

  const handleSyncQualtrics = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    
    try {
        const now = Date.now();
        const FIVE_MINUTES_MS = 5 * 60 * 1000;
        const qualtricsProjects = projects.filter(p => !!p.qualtricsSurveyId && p.syncSettings?.autoSyncEnabled !== false);

        if (qualtricsProjects.length === 0) {
            alert("No Qualtrics projects were found to synchronize.");
            setIsSyncing(false);
            return;
        }

        // --- 1. QUEUE & CONCURRENCY CHECK ---
        // Check if ANY project is currently locked by another user's sync
        const isSystemLocked = qualtricsProjects.some(p => p.syncLockedAt && (now - p.syncLockedAt < FIVE_MINUTES_MS));
        if (isSystemLocked) {
             alert("A sync is currently in progress by another user. Please wait a moment and try again.");
             setIsSyncing(false);
             return;
        }

        setSyncProgress(0);
        setSyncStatusText('Initializing Sync...');
        const totalTasks = qualtricsProjects.length;
        let completedTasks = 0;
        const startTime = Date.now();

        // Lock all eligible master projects
        for (const p of qualtricsProjects) {
            await handleUpdateProject(p.id!, { syncLockedAt: now });
        }

        const projectCsvDataMap: Record<string, string> = {};
        const mutatedIds = new Set<string>();

        // --- 2. DELTA CHECK & INGESTION ---
        for (const project of qualtricsProjects) {
            try {
                // Perform Delta Check
                const { lastModified } = await getSurveyMetadata(project.qualtricsSurveyId!);
                
                // If the survey hasn't been modified since our last sync, SKIP heavy processing
                if (project.lastSyncedAt && lastModified <= project.lastSyncedAt) {
                    console.log(`Skipping ${project.name}: No new responses.`);
                    await handleUpdateProject(project.id!, { syncLockedAt: 0 }); // release lock
                    continue; 
                }

                // Download & Count EXACT rows
                const { responsesFile, responseCount } = await importResponsesOnly(project.qualtricsSurveyId!);
                const csvText = await responsesFile.text();
                projectCsvDataMap[project.id!] = csvText;

                const newResponsesUrl = await uploadProjectFile(project.id!, responsesFile, 'responses');

                // ENFORCE EXACT METRICS
                const updatedMetrics = project.metrics 
                    ? { ...project.metrics, totalRespondents: responseCount.toLocaleString(), lastSyncedAt: now }
                    : { totalRespondents: responseCount.toLocaleString(), lastSyncedAt: now, source: 'Qualtrics Source' } as any;

                await handleUpdateProject(project.id!, { 
                    responsesUrl: newResponsesUrl,
                    responsesSize: responsesFile.size,
                    lastSyncedAt: now,
                    syncLockedAt: 0, 
                    metrics: updatedMetrics
                });
                mutatedIds.add(project.id!);

            } catch (err: any) {
                console.error(`Failed to sync project ${project.name}`, err);
                await handleUpdateProject(project.id!, { syncLockedAt: 0 });
            } finally {
                completedTasks++;
                const currentProgress = Math.round((completedTasks / totalTasks) * 100);
                setSyncProgress(currentProgress);

                const elapsed = Date.now() - startTime;
                const avgTimePerTask = elapsed / completedTasks;
                const remainingTasks = totalTasks - completedTasks;
                
                if (remainingTasks > 0) {
                    const etaSeconds = Math.ceil((avgTimePerTask * remainingTasks) / 1000);
                    const etaString = etaSeconds > 60 ? `${Math.ceil(etaSeconds / 60)}m` : `${etaSeconds}s`;
                    setSyncStatusText(`Syncing: ${currentProgress}% (${etaString} left)`);
                } else {
                    setSyncStatusText(`Finishing up...`);
                }
            }
        }

        // --- 3. SUBPROJECT DISPATCH & COUNTING ---
        const masterProjects = qualtricsProjects.filter(p => p.syncSettings?.isMasterProject);

        for (const master of masterProjects) {
            try {
                const masterCsvText = projectCsvDataMap[master.id!];
                if (!masterCsvText) continue; 

                if (master.syncSettings?.splitColumnName && master.syncSettings?.subProjectMappings) {
                    const childFilesMap = splitCsvForSubProjects(
                        masterCsvText, 
                        master.syncSettings.splitColumnName, 
                        master.syncSettings.subProjectMappings
                    );

                    for (const [childProjectId, childFile] of Object.entries(childFilesMap)) {
                        const childProject = projects.find(p => p.id === childProjectId);
                        if (childProject) {
                            const newResponsesUrl = await uploadProjectFile(childProjectId, childFile, 'responses');
                            
                            // Parse child CSV to get exact count for child card
                            const childCsvText = await childFile.text();
                            const childParsed = Papa.parse(childCsvText, { header: true, skipEmptyLines: true });
                            const childCount = childParsed.data.length;

                            const childMetrics = childProject.metrics 
                                ? { ...childProject.metrics, totalRespondents: childCount.toLocaleString(), lastSyncedAt: now }
                                : { totalRespondents: childCount.toLocaleString(), lastSyncedAt: now, source: 'Qualtrics (Sub-Project)' } as any;

                            const childDoc = doc(db, 'projects', childProjectId);
                            await updateDoc(childDoc, { 
                                responsesUrl: newResponsesUrl, 
                                responsesSize: childFile.size,
                                lastSyncedAt: now,
                                updatedAt: now,
                                metrics: childMetrics
                            });
                            mutatedIds.add(childProjectId);
                        }
                    }
                }
            } catch (err: any) {
                console.error(`Failed to distribute data for master project ${master.name}`, err);
            }
        }

        // 4. Trigger Eager Refresh
        Array.from(mutatedIds).forEach(id => {
            triggerEagerComparisonRefresh(id);
        });

    } catch (err) { 
        alert("Failed to execute Smart Sync."); 
    } finally { 
        setIsSyncing(false); 
        setSyncStatusText('');
        setSyncProgress(0);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!user) return;
    try {
        const projectToDelete = projects.find(p => p.id === projectId);
        if (!projectToDelete) return;

        const confirm = window.confirm(`Are you absolutely sure you want to permanently delete "${projectToDelete.name}"? This action cannot be undone.`);
        if (!confirm) return;

        await deleteProject(projectId);
        setModalState({ isOpen: false, project: null });
        if (activeProject?.id === projectId) setActiveProject(null);
    } catch (e: any) { alert("Failed to delete project."); throw e; }
  };

  return {
    isSyncing,
    syncProgress,
    syncStatusText,
    handleSaveProject,
    handleDuplicateProject,
    handleSyncQualtrics,
    handleDeleteProject,
    handleUpdateProject
  };
};