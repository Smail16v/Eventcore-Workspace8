import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { Database, Download, BarChart2, ArrowRight, Plus, Loader2, X, FilePlus, Check, Trash2, Filter, GripVertical, AlertCircle, Search, Save, Copy, Pencil, Eye, EyeOff, RefreshCw, Sparkles, CheckCircle2, Info } from 'lucide-react';
import Papa from 'papaparse';
import { Project, CanonicalKey, QuestionDef, ComparisonProject } from '../types';
import { standardizeMetricValue, applyCanonicalRules, removeMappingForDeletedKey } from '../services/mappingService';
import { parseSchemaCsv } from '../services/parser';
import { logActivity } from '../services/loggingService';
import { addHistoryLog } from '../services/historyService';
import { auth, saveCanonicalKey, saveGlobalComparisonState, getGlobalComparisonState, deleteCanonicalKey, updateProjectMapping, updateProjectTags, saveComparisonProject, getComparisonProjects, deleteComparisonProject, updateComparisonProject } from '../services/firebase';
import { harmonizeProjectWithTags, compressTags, consolidateIndexes } from '../services/geminiService';
import { SchemaCard, getTagStyle } from './comparison/SchemaCard';
import { RemapModal } from './comparison/RemapModal';
import { AddProjectModal } from './comparison/AddProjectModal';
import { TagFilterModal } from './comparison/TagFilterModal';
import { SegmentFilterModal } from './comparison/SegmentFilterModal';
import { RuleEditModal } from './RuleEditModal';
import Loader from './Loader';

import { BatchAnalysisModal } from './comparison/BatchAnalysisModal';
import { runTwoStageBatchAnalysis } from '../services/mappingService';

interface Props {
  projects: Project[];
  canonicalIndex: CanonicalKey[];
  onSelectProject: (p: Project) => void;
  onUpdateIndex: () => void;
}

export const ComparisonTable: React.FC<Props> = ({ projects = [], canonicalIndex = [], onSelectProject, onUpdateIndex }) => {
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [isClearAllProjectsModalOpen, setIsClearAllProjectsModalOpen] = useState(false);
  const [tagReport, setTagReport] = useState<{
      timestamp: string;
      beforeCount: number;
      afterCount: number;
      unifiedPercentage: string;
      changes: { canonicalTag: string, replace: string[] }[];
  } | null>(null);
  const [isTagFilterModalOpen, setIsTagFilterModalOpen] = useState(false);
  const [isSegmentModalOpen, setIsSegmentModalOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<CanonicalKey | undefined>(undefined);
  const [selectedBatchIndex, setSelectedBatchIndex] = useState<CanonicalKey | null>(null);
  const [isAddProjectModalOpen, setIsAddProjectModalOpen] = useState(false);
  const [harmonizing, setHarmonizing] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("Processing...");
  const [progress, setProgress] = useState(0);
  
  const [remappingTarget, setRemappingTarget] = useState<{ projectId: string; questionId: string; questionText: string } | null>(null);
  const [visibleProjectIds, setVisibleProjectIds] = useState<Set<string>>(new Set());
  const [hiddenProjectIds, setHiddenProjectIds] = useState<Set<string>>(new Set());
  const [isProjectFilterOpen, setIsProjectFilterOpen] = useState(false);
  const [filterSearchTerm, setFilterSearchTerm] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const filterRef = useRef<HTMLDivElement>(null);

  const [projectSchemas, setProjectSchemas] = useState<Record<string, QuestionDef[]>>({});
  const [loadingSchemas, setLoadingSchemas] = useState<Record<string, boolean>>({});
  const [projectFilters, setProjectFilters] = useState<Record<string, string>>({});
  const [hasInitialized, setHasInitialized] = useState(false);
  
  const [savedComparisonProjects, setSavedComparisonProjects] = useState<ComparisonProject[]>([]);
  const [isSaveComparisonModalOpen, setIsSaveComparisonModalOpen] = useState(false);
  const [newComparisonName, setNewComparisonName] = useState('');
  const [savingComparison, setSavingComparison] = useState(false);
  const [isLoadComparisonModalOpen, setIsLoadComparisonModalOpen] = useState(false);
  const loadDropdownRef = useRef<HTMLDivElement>(null);

  // Active loaded comparison tracking
  const [activeComparisonId, setActiveComparisonId] = useState<string | null>(null);
  const activeComparison = useMemo(
    () => savedComparisonProjects.find(c => c.id === activeComparisonId) ?? null,
    [savedComparisonProjects, activeComparisonId]
  );

  // Inline rename state for the Load modal
  const [editingComparisonId, setEditingComparisonId] = useState<string | null>(null);
  const [editingComparisonName, setEditingComparisonName] = useState('');

  // Cached Set of valid keys for O(1) orphan checking
  const validCanonicalIds = useMemo(() => new Set((canonicalIndex || []).map(k => k.id)), [canonicalIndex]);

  useEffect(() => {
      if (hasInitialized || projects.length === 0) return;

      const init = async () => {
          setHasInitialized(true);
          try {
              const saved = await getGlobalComparisonState();
              if (saved) {
                  if (saved.visibleProjectIds && Array.isArray(saved.visibleProjectIds)) {
                      const validIds = saved.visibleProjectIds.filter((id: string) => projects.some(p => p.id === id));
                      setVisibleProjectIds(new Set(validIds));
                  } else {
                      setVisibleProjectIds(new Set());
                  }
                  
                  if (saved.hiddenProjectIds && Array.isArray(saved.hiddenProjectIds)) {
                      setHiddenProjectIds(new Set(saved.hiddenProjectIds));
                  }
                  
                  if (saved.selectedTags && Array.isArray(saved.selectedTags)) {
                      setSelectedTags(saved.selectedTags);
                  }
                  
                  if (saved.projectFilters) {
                      setProjectFilters(saved.projectFilters);
                  }

                  if (saved.activeComparisonId) {
                      setActiveComparisonId(saved.activeComparisonId);
                  }

                  return; // Successfully loaded from saved state
              }
          } catch (e) {
              console.warn("Failed to restore view", e);
          }
          
          // Fallback if no saved state
          const initialIds = projects
              .filter(p => p.canonicalMapping && Object.keys(p.canonicalMapping).length > 0)
              .map(p => p.id!);
          if (initialIds.length > 0) {
              setVisibleProjectIds(new Set(initialIds));
          }
      };
      init();
  }, [projects.length, hasInitialized]);

  // Auto-save global state when view changes
  useEffect(() => {
      if (!hasInitialized) return;
      const saveState = async () => {
          if (auth.currentUser) {
              try {
                  await saveGlobalComparisonState({
                      visibleProjectIds: Array.from(visibleProjectIds),
                      hiddenProjectIds: Array.from(hiddenProjectIds),
                      selectedTags,
                      projectFilters,
                      activeComparisonId
                  });
              } catch (e) {
                  console.error("Failed to auto-save comparison state", e);
              }
          }
      };
      const timer = setTimeout(saveState, 1000);
      return () => clearTimeout(timer);
  }, [visibleProjectIds, hiddenProjectIds, selectedTags, projectFilters, activeComparisonId, hasInitialized]);

  useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
          if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
              setIsProjectFilterOpen(false);
          }
      };
      if (isProjectFilterOpen) {
          document.addEventListener('mousedown', handleClickOutside);
      }
      return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isProjectFilterOpen]);

  const loadSavedComparisonProjects = async () => {
      const saved = await getComparisonProjects();
      setSavedComparisonProjects(saved);
  };

  useEffect(() => {
      loadSavedComparisonProjects();
  }, []);

  const loadedProjects = useMemo(() => 
    projects.filter(p => p.id && visibleProjectIds.has(p.id)),
    [projects, visibleProjectIds]
  );

  const displayedProjects = useMemo(() => 
    loadedProjects.filter(p => p.id && !hiddenProjectIds.has(p.id)),
    [loadedProjects, hiddenProjectIds]
  );

  const availableProjects = useMemo(() => 
    projects.filter(p => p.id && !visibleProjectIds.has(p.id)),
    [projects, visibleProjectIds]
  );

  const filteredActiveProjects = useMemo(() => {
      const term = filterSearchTerm.toLowerCase();
      return loadedProjects.filter(p => 
          (p.name || '').toLowerCase().includes(term) ||
          (p.venue || '').toLowerCase().includes(term) ||
          (p.year || '').includes(term)
      );
  }, [loadedProjects, filterSearchTerm]);

  const allUniqueTags = useMemo(() => {
      const tags = new Set<string>();
      displayedProjects.forEach(p => {
          if (p.questionTags) {
              Object.values(p.questionTags).forEach(tagArray => {
                  tagArray.forEach(t => tags.add(t));
              });
          }
      });
      return Array.from(tags).sort();
  }, [displayedProjects]);

  const projectCoverages = useMemo(() => {
    const coverages: Record<string, number> = {};
    displayedProjects.forEach(p => {
      const mapping = p.canonicalMapping || {};
      const mappedCount = canonicalIndex.filter(key => 
        mapping[key.id] && mapping[key.id].length > 0
      ).length;
      coverages[p.id!] = canonicalIndex.length > 0 ? (mappedCount / canonicalIndex.length) * 100 : 0;
    });
    return coverages;
  }, [displayedProjects, canonicalIndex]);

  const fetchedSchemas = useRef<Set<string>>(new Set());

  useEffect(() => {
      loadedProjects.forEach(async (p) => {
          if (!p.id || fetchedSchemas.current.has(p.id)) return;
          if (!p.schemaUrl) return;

          fetchedSchemas.current.add(p.id);
          setLoadingSchemas(prev => ({ ...prev, [p.id!]: true }));
          try {
              const res = await fetch(p.schemaUrl);
              const text = await res.text();
              const questions = await parseSchemaCsv(text);
              setProjectSchemas(prev => ({ ...prev, [p.id!]: questions }));
          } catch (e) {
              console.error(`Failed to load schema for ${p.name}`, e);
              fetchedSchemas.current.delete(p.id); // allow retry on failure
          } finally {
              setLoadingSchemas(prev => ({ ...prev, [p.id!]: false }));
          }
      });
  }, [loadedProjects]);

  const handleAddProject = (projectId: string) => {
      const newSet = new Set(visibleProjectIds);
      newSet.add(projectId);
      setVisibleProjectIds(newSet);
      if (hiddenProjectIds.has(projectId)) {
          const newHidden = new Set(hiddenProjectIds);
          newHidden.delete(projectId);
          setHiddenProjectIds(newHidden);
      }
      setIsAddProjectModalOpen(false);
  };

  const handleRemoveProject = (projectId: string) => {
      const newSet = new Set(visibleProjectIds);
      newSet.delete(projectId);
      setVisibleProjectIds(newSet);
      if (hiddenProjectIds.has(projectId)) {
          const newHidden = new Set(hiddenProjectIds);
          newHidden.delete(projectId);
          setHiddenProjectIds(newHidden);
      }
  };

  const toggleProjectVisibility = (projectId: string) => {
      const newSet = new Set(hiddenProjectIds);
      if (newSet.has(projectId)) {
          newSet.delete(projectId);
      } else {
          newSet.add(projectId);
      }
      setHiddenProjectIds(newSet);
  };

  const handleShowAll = () => {
      const newHidden = new Set(hiddenProjectIds);
      filteredActiveProjects.forEach(p => {
          if (p.id) newHidden.delete(p.id);
      });
      setHiddenProjectIds(newHidden);
  };

  const handleHideAll = () => {
      const newHidden = new Set(hiddenProjectIds);
      filteredActiveProjects.forEach(p => {
          if (p.id) newHidden.add(p.id);
      });
      setHiddenProjectIds(newHidden);
  };

  const handleRunBatchAnalysis = async (selectedProjectIds: string[], overwrite: boolean, targetIndex?: CanonicalKey | null) => {
    const target = targetIndex || selectedBatchIndex;
    if (!target) return;
    
    setHarmonizing(true);
    setLoadingMessage(`AI Analyzing '${target.label}'...`);
    
    try {
        // Filter the displayed projects to only the ones selected in the modal
        const targetProjects = displayedProjects.filter(p => selectedProjectIds.includes(p.id!));
        
        await runTwoStageBatchAnalysis(targetProjects, target, overwrite);
        
        // Refresh UI
        onUpdateIndex();
        
        if (auth.currentUser) {
            await addHistoryLog(
                auth.currentUser.uid, 
                auth.currentUser.email || 'Admin', 
                'MAPPING', 
                `Ran AI Batch Analysis for '${target.label}' on ${targetProjects.length} projects`
            );
        }
    } catch (e) {
        console.error(e);
        alert("Batch analysis failed.");
    } finally {
        setHarmonizing(false);
        setSelectedBatchIndex(null); // Close modal
    }
  };

  const getUnmappedQuestions = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    const schema = projectSchemas[projectId];
    if (!project || !schema) return [];

    const mapping = project.canonicalMapping || {};
    const term = (projectFilters[projectId] || '').toLowerCase();

    return schema.filter(q => {
      const mappedKeyId = mapping[q.id];
      const isMapped = mappedKeyId && validCanonicalIds.has(mappedKeyId);

      if (isMapped) return false;

      if (selectedTags.length > 0) {
        const qTags = project.questionTags?.[q.id] || [];
        if (!selectedTags.some(t => qTags.includes(t))) return false;
      }

      return matchesFilter(q, term);
    });
  };

  const handleExport = () => {
    if (canonicalIndex.length === 0) return;
    
    const exportData = canonicalIndex.map(key => {
      const row: any = {
        'Category': key.category,
        'Canonical Index': key.label,
        'Description': key.description
      };
      
      displayedProjects.forEach(p => {
        const questions = getMappedQuestions(p.id!, key.id);
        row[p.name] = questions.map(q => `[${q.id}] ${q.text}`).join('\n\n');
      });
      
      return row;
    });
    
    const csv = Papa.unparse(exportData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `questionnaire_comparison_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    if (auth.currentUser) {
      addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'SYSTEM', 'Exported Comparison CSV');
    }
  };

  const handleRefreshAutoMap = async () => {
    if (displayedProjects.length === 0 || canonicalIndex.length === 0) return;
    
    setHarmonizing(true);
    setLoadingMessage("Re-applying all rules...");
    setProgress(0);
    
    try {
      await applyCanonicalRules(
        displayedProjects, 
        canonicalIndex, 
        (curr, total) => setProgress(Math.round((curr / total) * 100)),
        false
      );
      
      if (auth.currentUser) {
        await addHistoryLog(
          auth.currentUser.uid, 
          auth.currentUser.email || 'Admin', 
          'MAPPING', 
          `Refreshed all rules across ${displayedProjects.length} projects`
        );
      }
      onUpdateIndex();
    } catch (e) {
      console.error("Auto-map refresh failed", e);
      alert("Failed to refresh mappings.");
    } finally {
      setHarmonizing(false);
    }
  };

  const handleRefreshTags = async () => {
      if (allUniqueTags.length === 0) return;
      setHarmonizing(true);
      setLoadingMessage("Compressing Tags...");
      try {
          const beforeCount = allUniqueTags.length;
          const compressionPlan = await compressTags(allUniqueTags);
          if (compressionPlan && compressionPlan.length > 0) {
              let updatedCount = 0;
              for (const project of projects) {
                  let projectUpdated = false;
                  const newTags = { ...(project.questionTags || {}) };
                  
                  for (const plan of compressionPlan) {
                      const { canonicalTag, replace } = plan;
                      
                      Object.keys(newTags).forEach(qId => {
                          const currentTags = newTags[qId] || [];
                          const hasTagsToReplace = currentTags.some(t => replace.includes(t));
                          
                          if (hasTagsToReplace) {
                              const filteredTags = currentTags.filter(t => !replace.includes(t));
                              if (!filteredTags.includes(canonicalTag)) {
                                  filteredTags.push(canonicalTag);
                              }
                              newTags[qId] = filteredTags;
                              projectUpdated = true;
                          }
                      });
                  }
                  
                  if (projectUpdated) {
                      await updateProjectTags(project.id!, newTags);
                      updatedCount++;
                  }
              }
              
              if (updatedCount > 0) {
                  if (auth.currentUser) {
                      await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'STRUCTURE', `Compressed tags across ${updatedCount} projects.`);
                  }
                  onUpdateIndex();
                  
                  const replacedTags = new Set(compressionPlan.flatMap(p => p.replace));
                  const newTagsAdded = new Set(compressionPlan.map(p => p.canonicalTag));
                  const afterCount = beforeCount - replacedTags.size + newTagsAdded.size;
                  const unifiedPercentage = ((replacedTags.size / beforeCount) * 100).toFixed(1);
                  
                  setTagReport({
                      timestamp: new Date().toLocaleString(),
                      beforeCount,
                      afterCount,
                      unifiedPercentage,
                      changes: compressionPlan
                  });
              } else {
                  alert("No tags needed compression based on the AI analysis.");
              }
          } else {
              alert("No tags needed compression based on the AI analysis.");
          }
      } catch (e) {
          console.error("Failed to compress tags", e);
          alert("Failed to compress tags.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleSaveComparison = async () => {
      if (!newComparisonName.trim()) {
          alert("Please enter a name for the comparison project.");
          return;
      }
      if (!auth.currentUser) {
          alert("You must be logged in to save a comparison project.");
          return;
      }
      
      setSavingComparison(true);
      try {
          const newProject: Omit<ComparisonProject, 'id' | 'createdAt' | 'updatedAt'> = {
              name: newComparisonName.trim(),
              visibleProjectIds: Array.from(visibleProjectIds),
              hiddenProjectIds: Array.from(hiddenProjectIds),
              selectedTags,
              projectFilters,
              ownerId: auth.currentUser.uid
          };
          
          await saveComparisonProject(newProject);
          await loadSavedComparisonProjects();
          setIsSaveComparisonModalOpen(false);
          setNewComparisonName('');
          
          await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'SYSTEM', `Saved Comparison Project: ${newProject.name}`);
      } catch (e) {
          console.error("Failed to save comparison project:", e);
          alert("Failed to save comparison project.");
      } finally {
          setSavingComparison(false);
      }
  };

  const handleLoadComparison = async (comparison: ComparisonProject) => {
      try {
          setVisibleProjectIds(new Set(comparison.visibleProjectIds));
          setHiddenProjectIds(new Set(comparison.hiddenProjectIds));
          setSelectedTags(comparison.selectedTags || []);
          setProjectFilters(comparison.projectFilters || {});
          setActiveComparisonId(comparison.id);

          // Save to global state so it persists across reloads
          if (auth.currentUser) {
              await saveGlobalComparisonState({
                  visibleProjectIds: comparison.visibleProjectIds,
                  hiddenProjectIds: comparison.hiddenProjectIds,
                  selectedTags: comparison.selectedTags || [],
                  projectFilters: comparison.projectFilters || {},
                  activeComparisonId: comparison.id
              });
          }

          setIsLoadComparisonModalOpen(false);
      } catch (e) {
          console.error("Failed to load comparison project:", e);
          alert("Failed to load comparison project.");
      }
  };

  const handleNewComparison = async () => {
      try {
          setVisibleProjectIds(new Set());
          setHiddenProjectIds(new Set());
          setSelectedTags([]);
          setProjectFilters({});
          setActiveComparisonId(null);

          if (auth.currentUser) {
              await saveGlobalComparisonState({
                  visibleProjectIds: [],
                  hiddenProjectIds: [],
                  selectedTags: [],
                  projectFilters: {},
                  activeComparisonId: null
              });
          }

          setIsLoadComparisonModalOpen(false);
      } catch (e) {
          console.error("Failed to start new comparison:", e);
          alert("Failed to start new comparison.");
      }
  };

  const handleUpdateComparison = async () => {
      if (!activeComparisonId || !auth.currentUser) return;
      try {
          await updateComparisonProject(activeComparisonId, {
              visibleProjectIds: Array.from(visibleProjectIds),
              hiddenProjectIds: Array.from(hiddenProjectIds),
              selectedTags,
              projectFilters,
          });
          await loadSavedComparisonProjects();
          if (auth.currentUser) {
              await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'SYSTEM', `Updated Comparison Project: ${activeComparison?.name ?? activeComparisonId}`);
          }
      } catch (e) {
          console.error("Failed to update comparison project:", e);
          alert("Failed to update comparison project.");
      }
  };

  const handleRenameComparison = async (id: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      try {
          await updateComparisonProject(id, { name: trimmed });
          await loadSavedComparisonProjects();
          setEditingComparisonId(null);
          setEditingComparisonName('');
      } catch (e) {
          console.error("Failed to rename comparison project:", e);
          alert("Failed to rename comparison project.");
      }
  };

  const handleDeleteComparison = async (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if (!window.confirm("Are you sure you want to delete this Comparison Project?")) return;
      
      try {
          await deleteComparisonProject(id);
          await loadSavedComparisonProjects();
      } catch (err) {
          console.error("Failed to delete comparison project:", err);
          alert("Failed to delete comparison project.");
      }
  };

  const handleRefreshIndexes = async () => {
      if (canonicalIndex.length === 0) return;
      setHarmonizing(true);
      setLoadingMessage("Consolidating Indexes...");
      try {
          const mappedQuestions: Record<string, { id: string, text: string, type: string }[]> = {};
          
          canonicalIndex.forEach(idx => {
              mappedQuestions[idx.id] = [];
              projects.forEach(p => {
                  if (p.canonicalMapping) {
                      const qId = Object.keys(p.canonicalMapping).find(k => p.canonicalMapping![k] === idx.id);
                      if (qId && projectSchemas[p.id!]) {
                          const qDef = projectSchemas[p.id!].find(q => q.id === qId);
                          if (qDef) {
                              mappedQuestions[idx.id].push({ id: qDef.id, text: qDef.text, type: qDef.type });
                          }
                      }
                  }
              });
          });

          const consolidationPlan = await consolidateIndexes(canonicalIndex, mappedQuestions);
          
          if (consolidationPlan && consolidationPlan.length > 0) {
              let indexesUpdated = 0;
              let projectsUpdated = 0;
              
              for (const plan of consolidationPlan) {
                  if (plan.action === 'merge' && plan.mergeIds && plan.mergeIds.length > 0) {
                      const targetIndex = canonicalIndex.find(i => i.id === plan.targetId);
                      if (targetIndex && (plan.newLabel || plan.newDescription)) {
                          await saveCanonicalKey({
                              ...targetIndex,
                              label: plan.newLabel || targetIndex.label,
                              description: plan.newDescription || targetIndex.description
                          });
                          indexesUpdated++;
                      }
                      
                      for (const project of projects) {
                          if (!project.canonicalMapping) continue;
                          
                          let projectUpdated = false;
                          const newMapping = { ...project.canonicalMapping };
                          
                          Object.keys(newMapping).forEach(qId => {
                              if (plan.mergeIds!.includes(newMapping[qId])) {
                                  newMapping[qId] = plan.targetId;
                                  projectUpdated = true;
                              }
                          });
                          
                          if (projectUpdated) {
                              await updateProjectMapping(project.id!, newMapping);
                              projectsUpdated++;
                          }
                      }
                      
                      for (const idToRemove of plan.mergeIds) {
                          await deleteCanonicalKey(idToRemove);
                          indexesUpdated++;
                      }
                      
                  } else if (plan.action === 'update' && (plan.newLabel || plan.newDescription)) {
                      const targetIndex = canonicalIndex.find(i => i.id === plan.targetId);
                      if (targetIndex) {
                          await saveCanonicalKey({
                              ...targetIndex,
                              label: plan.newLabel || targetIndex.label,
                              description: plan.newDescription || targetIndex.description
                          });
                          indexesUpdated++;
                      }
                  }
              }
              
              if (indexesUpdated > 0 || projectsUpdated > 0) {
                  if (auth.currentUser) {
                      await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'STRUCTURE', `Consolidated indexes. Updated ${indexesUpdated} indexes and remapped ${projectsUpdated} projects.`);
                  }
                  onUpdateIndex();
              }
          }
      } catch (e) {
          console.error("Failed to consolidate indexes", e);
          alert("Failed to consolidate indexes.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleRefreshSingleIndex = async (e: React.MouseEvent, key: CanonicalKey) => {
      e.stopPropagation();
      e.preventDefault();
      if (displayedProjects.length === 0) return;

      setHarmonizing(true);
      setLoadingMessage(`Refining '${key.label}'...`);
      setProgress(0);

      try {
          // 1. Drop existing mappings for this key across all displayed projects
          await removeMappingForDeletedKey(displayedProjects, key.id);

          // CRITICAL FIX: Strip the deleted key from local memory so it doesn't get saved back!
          displayedProjects.forEach(p => {
              if (p.canonicalMapping) {
                  Object.keys(p.canonicalMapping).forEach(qId => {
                      if (p.canonicalMapping![qId] === key.id) {
                          delete p.canonicalMapping![qId];
                      }
                  });
              }
          });

          // 2. Re-run analysis (Pass `true` for overwrite because we just cleared this specific row)
          await applyCanonicalRules(
              displayedProjects, 
              [key], // Only apply this specific key rule
              (curr, total) => setProgress(Math.round((curr / total) * 100)),
              true 
          );

          if (auth.currentUser) {
              await addHistoryLog(
                  auth.currentUser.uid, 
                  auth.currentUser.email || 'Admin', 
                  'MAPPING', 
                  `Refreshed analysis for index '${key.label}'`
              );
          }
          
          // CRITICAL FIX: Tell the parent to re-fetch the data so cards show up
          onUpdateIndex();
      } catch (e) {
          console.error("Single index refresh failed", e);
          alert("Failed to refresh index.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleSaveIndex = async (newKey: CanonicalKey) => {
      setIsRuleModalOpen(false);
      setEditingKey(undefined);
      setHarmonizing(true);
      setLoadingMessage("Harmonizing Data...");
      setProgress(0);
      try {
          await saveCanonicalKey(newKey);
          if (auth.currentUser) {
              await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'STRUCTURE', `Created/Updated index '${newKey.label}'`);
          }
          onUpdateIndex();
          const updatedIndex = canonicalIndex.filter(k => k.id !== newKey.id);
          const allKeys = [...updatedIndex, newKey];
          await applyCanonicalRules(projects, allKeys, (curr, total) => setProgress(Math.round((curr / total) * 100)));
      } catch (e) { console.error(e); } finally { setHarmonizing(false); }
  };

  const handleDeleteIndex = async (e: React.MouseEvent, keyId: string) => {
      e.stopPropagation();
      e.preventDefault(); 
      if (!window.confirm("Are you sure you want to delete this index? Mapped questions will be sent back to Unmapped.")) return;
      setHarmonizing(true);
      setLoadingMessage("Removing Index...");
      try {
          await deleteCanonicalKey(keyId);
          // Backend cleanup: Removes the reference from projects
          await removeMappingForDeletedKey(projects, keyId);
          if (auth.currentUser) {
              await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'STRUCTURE', `Deleted index '${keyId}'`);
          }
          // Update local state to remove the row
          onUpdateIndex();
      } catch (e) {
          console.error(e);
          alert("Failed to delete index.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleClearAllProjects = () => {
      setVisibleProjectIds(new Set());
      setHiddenProjectIds(new Set());
      setIsClearAllProjectsModalOpen(false);
  };

  const handleAIMapProject = async (projectId: string, projectName: string) => {
      // 1. Get unmapped questions for this project
      const unmappedQuestions = getUnmappedQuestions(projectId);
      if (unmappedQuestions.length === 0) {
          alert("All questions are already mapped!");
          return;
      }

      setHarmonizing(true);
      setLoadingMessage(`AI Analyzing '${projectName}'... generating index and tags`);

      try {
          // 2. Call the AI
          const aiResults = await harmonizeProjectWithTags(unmappedQuestions, canonicalIndex, projectName);
          
          const project = projects.find(p => p.id === projectId);
          if (!project) return;

          const newMapping = { ...(project.canonicalMapping || {}) };
          const newTags = { ...(project.questionTags || {}) };
          
          // 3. Process the results
          for (const item of aiResults) {
              // Check if the AI created a NEW index
              const indexExists = canonicalIndex.some(k => k.id === item.indexId);
              if (!indexExists) {
                  // Save new canonical index to Firebase
                  await saveCanonicalKey({
                      id: item.indexId,
                      label: item.indexName,
                      description: item.description,
                      category: 'AI Generated', // Default category
                      expectedType: 'mean' // Default fallback
                  });
              }

              // Update mapping and tags locally
              newMapping[item.matchQNum] = item.indexId;
              newTags[item.matchQNum] = item.tags;
          }

          // 4. Save updates to Firebase
          await updateProjectMapping(projectId, newMapping);
          await updateProjectTags(projectId, newTags);

          // Refresh UI
          onUpdateIndex();
      } catch (error) {
          console.error(error);
          alert("AI Mapping failed. See console for details.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleClearAllIndexes = async () => {
      setIsClearAllModalOpen(false);
      setHarmonizing(true);
      setLoadingMessage("Removing All Indexes...");
      try {
          // Delete all canonical keys from Firestore
          for (const key of canonicalIndex) {
              await deleteCanonicalKey(key.id);
          }
          
          // Remove all mappings for all projects
          for (const p of projects) {
              if (p.id && p.canonicalMapping && Object.keys(p.canonicalMapping).length > 0) {
                  await updateProjectMapping(p.id, {});
                  p.canonicalMapping = {}; // Update local state
              }
          }

          if (auth.currentUser) {
              await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'STRUCTURE', `Deleted all canonical indexes`);
          }
          
          onUpdateIndex();
      } catch (e) {
          console.error(e);
          alert("Failed to delete all indexes.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleEditIndex = (key: CanonicalKey) => {
      setEditingKey(key);
      setIsRuleModalOpen(true);
  };

  const executeUnmap = async () => {
      if (!remappingTarget) return;
      const { projectId, questionId } = remappingTarget;
      setRemappingTarget(null); 
      setHarmonizing(true);
      setLoadingMessage("Moving to Unmapped...");
      try {
          const project = projects.find(p => p.id === projectId);
          if (project && project.canonicalMapping) {
              const newMapping = { ...project.canonicalMapping };
              if (newMapping[questionId]) {
                  delete newMapping[questionId];
                  await updateProjectMapping(projectId, newMapping);
                  if (auth.currentUser) {
                      await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'MAPPING', `Moved question ${questionId} to Unmapped`, projectId);
                  }
              }
          }
      } catch (e) {
          console.error("Failed to unmap question", e);
          alert("Failed to unmap.");
      } finally {
          setHarmonizing(false);
      }
  };

  const handleRemapQuestion = (projectId: string, questionId: string, questionText: string) => {
      setRemappingTarget({ projectId, questionId, questionText });
  };

  const executeRemap = async (newKeyId: string) => {
      if (!remappingTarget) return;
      const { projectId, questionId } = remappingTarget;
      setRemappingTarget(null);
      setHarmonizing(true);
      setLoadingMessage("Remapping Question...");
      try {
          const project = projects.find(p => p.id === projectId);
          if (project) {
              const newMapping = { ...(project.canonicalMapping || {}) };
              newMapping[questionId] = newKeyId;
              await updateProjectMapping(projectId, newMapping);
              if (auth.currentUser) {
                  await addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'MAPPING', `Remapped question ${questionId} to ${newKeyId}`, projectId);
              }
          }
      } catch (e) {
          console.error("Failed to remap question", e);
          alert("Failed to remap.");
      } finally {
          setHarmonizing(false);
      }
  };

  const matchesFilter = (q: QuestionDef, term: string) => {
      if (!term) return true;
      const t = term.toLowerCase();
      return (
          (q.id || '').toLowerCase().includes(t) ||
          (q.originalId || '').toLowerCase().includes(t) ||
          (q.block || '').toLowerCase().includes(t) || 
          (q.type || '').toLowerCase().includes(t) ||
          (q.text || '').toLowerCase().includes(t) ||
          (q.choices || []).join(' ').toLowerCase().includes(t) ||
          (q.rows || []).join(' ').toLowerCase().includes(t) ||
          (q.columns || []).join(' ').toLowerCase().includes(t)
      );
  };

  const getMappedQuestions = (projectId: string, canonicalId: string) => {
      const project = projects.find(p => p.id === projectId);
      const schema = projectSchemas[projectId];
      if (!project || !schema) return [];
      const mapping = project.canonicalMapping || {};
      const matchingQIds = new Set(Object.entries(mapping).filter(([_, keyId]) => keyId === canonicalId).map(([qId]) => qId));
      const term = (projectFilters[projectId] || '').toLowerCase();
      return schema.filter(q => {
          if (!matchingQIds.has(q.id)) return false;
          if (selectedTags.length > 0) {
              const qTags = project.questionTags?.[q.id] || [];
              if (!selectedTags.some(t => qTags.includes(t))) return false;
          }
          return matchesFilter(q, term);
      });
  };

  return (
    <div className="w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col h-full animate-in fade-in zoom-in-95 duration-300 relative">
      
      {harmonizing && (
          <div className="absolute inset-0 z-[60] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex flex-col items-center justify-center">
              <Loader label={loadingMessage} className="scale-125" />
          </div>
      )}

      <div className="px-6 md:px-10 py-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col md:flex-row md:items-center justify-start gap-8">
        <div>
          <h2 className="text-2xl font-black tracking-tighter text-slate-900 dark:text-white flex items-center gap-3">
            <BarChart2 className="w-6 h-6 text-brand-500" /> Questionnaire Comparison Table
          </h2>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-widest opacity-60 mt-1">Cross-project schema harmonization</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
            <span className="bg-brand-100 dark:bg-brand-900/30 text-brand-900 dark:text-brand-300 px-2 py-0.5 rounded text-[10px] font-bold">
                {displayedProjects.length} Projects Loaded
            </span>
            
            <div className="relative" ref={filterRef}>
                <button 
                    onClick={() => setIsProjectFilterOpen(!isProjectFilterOpen)}
                    className={`flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all shadow-sm group ${isProjectFilterOpen ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-900/20 dark:border-brand-800 dark:text-brand-400' : 'bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:border-brand-300 dark:hover:border-brand-700'}`}
                >
                    <Filter className="w-3.5 h-3.5" /> Filter Projects
                </button>
                {isProjectFilterOpen && (
                    <div className="absolute top-full left-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-[70] animate-in fade-in zoom-in-95 origin-top-left overflow-hidden flex flex-col max-h-[400px]">
                        <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input 
                                    type="text" 
                                    placeholder="Search visible projects..." 
                                    value={filterSearchTerm}
                                    onChange={(e) => setFilterSearchTerm(e.target.value)}
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs font-medium outline-none focus:border-brand-500 dark:text-slate-200"
                                />
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
                            {filteredActiveProjects.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-400 italic">No matching loaded projects.</div>
                            ) : (
                                filteredActiveProjects.map(p => {
                                    const isVisible = !hiddenProjectIds.has(p.id!);
                                    return (
                                        <button 
                                            key={p.id} 
                                            onClick={() => toggleProjectVisibility(p.id!)}
                                            className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors text-left ${isVisible ? 'bg-brand-50 dark:bg-brand-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                        >
                                            <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isVisible ? 'bg-brand-500 border-brand-500 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'}`}>
                                                {isVisible && <Check className="w-3 h-3" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className={`text-xs font-bold truncate ${isVisible ? 'text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-300'}`}>{p.name}</div>
                                                <div className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{p.year} • {p.venue}</div>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                        <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-between gap-2">
                            <button onClick={handleShowAll} className="flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-colors border border-transparent hover:border-brand-100 dark:hover:border-brand-900/30 flex items-center justify-center gap-1.5"><Eye className="w-3 h-3" /> Show All</button>
                            <button onClick={handleHideAll} className="flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors border border-transparent hover:border-slate-300 dark:hover:border-slate-600 flex items-center justify-center gap-1.5"><EyeOff className="w-3 h-3" /> Hide All</button>
                        </div>
                    </div>
                )}
            </div>

            <button onClick={() => setIsTagFilterModalOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group relative">
                <Filter className="w-4 h-4 text-slate-400 group-hover:text-brand-500" />
                Filter Tags
                {selectedTags.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-brand-500 text-white rounded-full text-[9px] flex items-center justify-center font-bold">
                        {selectedTags.length}
                    </span>
                )}
            </button>

            <button onClick={handleRefreshTags} disabled={harmonizing || allUniqueTags.length === 0} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group disabled:opacity-50" title="Harmonize and compress tags">
                <RefreshCw className={`w-4 h-4 text-slate-400 group-hover:text-brand-500 ${harmonizing ? 'animate-spin' : ''}`} /> 
                Refresh Tags
            </button>

            <button onClick={handleRefreshIndexes} disabled={harmonizing || canonicalIndex.length === 0} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group disabled:opacity-50" title="Consolidate and merge duplicate indexes">
                <RefreshCw className={`w-4 h-4 text-slate-400 group-hover:text-brand-500 ${harmonizing ? 'animate-spin' : ''}`} /> 
                Refresh Indexes
            </button>

            {/* Active comparison badge + Update */}
            {activeComparison && (
                <div className="flex items-center gap-1.5 px-3 py-2 bg-brand-50 dark:bg-brand-900/20 border border-brand-200 dark:border-brand-800/50 rounded-xl shadow-sm">
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                    <span className="text-xs font-bold text-brand-700 dark:text-brand-300 max-w-[120px] truncate" title={activeComparison.name}>{activeComparison.name}</span>
                    <button
                        onClick={handleUpdateComparison}
                        className="ml-1 px-2 py-0.5 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-[10px] font-bold transition-colors"
                        title="Save current view into this comparison"
                    >
                        Update
                    </button>
                    <button
                        onClick={() => setActiveComparisonId(null)}
                        className="p-0.5 text-brand-400 hover:text-brand-700 dark:hover:text-brand-200 transition-colors"
                        title="Detach from this comparison"
                    >
                        <X className="w-3 h-3" />
                    </button>
                    <button
                        onClick={() => setIsSegmentModalOpen(true)}
                        className="ml-2 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg text-[10px] font-bold transition-colors shadow-sm"
                        title="Configure Analytics Segmentation"
                    >
                        Segments
                    </button>
                </div>
            )}

            <button
                onClick={() => {
                    loadSavedComparisonProjects();
                    setIsLoadComparisonModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group text-slate-500 hover:text-slate-700 dark:text-slate-400"
            >
                <Database className="w-4 h-4" /> Load Comparison
            </button>

            <button onClick={() => setIsSaveComparisonModalOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group">
                <Save className="w-4 h-4 text-slate-400 group-hover:text-brand-500" />
                Save as New
            </button>

            <button onClick={handleRefreshAutoMap} disabled={harmonizing} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group disabled:opacity-50" title="Auto-fill empty slots">
                <RefreshCw className={`w-4 h-4 text-slate-400 group-hover:text-brand-500 ${harmonizing ? 'animate-spin' : ''}`} /> 
                Refresh Rules
            </button>

            <button onClick={() => setIsClearAllModalOpen(true)} disabled={harmonizing || canonicalIndex.length === 0} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition-all shadow-sm group disabled:opacity-50" title="Remove all canonical indexes">
                <Trash2 className="w-4 h-4 text-slate-400 group-hover:text-red-500" /> 
                Clear All Indexes
            </button>

            <button onClick={() => setIsClearAllProjectsModalOpen(true)} disabled={harmonizing || visibleProjectIds.size === 0} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition-all shadow-sm group disabled:opacity-50" title="Remove all projects from view">
                <Trash2 className="w-4 h-4 text-slate-400 group-hover:text-red-500" /> 
                Clear All Projects
            </button>

            <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group">
                <Download className="w-4 h-4 text-slate-400 group-hover:text-brand-500" /> Export CSV
            </button>
        </div>
      </div>

      <div className="flex-1 relative flex flex-col min-h-0">
        <div className="flex-1 overflow-auto custom-scrollbar bg-white dark:bg-slate-900 relative">
            <div className="inline-block min-w-full align-middle">
                <div className="grid" style={{ gridTemplateColumns: `180px repeat(${displayedProjects.length}, 300px) 140px` }}>
                
                <div className="sticky top-0 left-0 z-50 bg-blue-50 dark:bg-blue-900/20 p-3 border-b border-r border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center">
                    <button onClick={() => { setEditingKey(undefined); setIsRuleModalOpen(true); }} className="group flex flex-col items-center gap-2 opacity-60 hover:opacity-100 transition-opacity">
                        <div className="w-8 h-8 rounded-full border-2 border-dashed border-slate-400 flex items-center justify-center group-hover:border-brand-500 group-hover:text-brand-500 transition-colors"><Plus className="w-4 h-4" /></div>
                        <span className="text-[10px] font-bold uppercase text-slate-500 group-hover:text-brand-500 transition-colors">Add Index</span>
                    </button>
                </div>

                {displayedProjects.map((p, idx) => {
                    const coverage = projectCoverages[p.id!] || 0;
                    const isComplete = coverage === 100;
                    
                    return (
                    <div key={p.id} className="sticky top-0 z-40 bg-white dark:bg-slate-900 px-3 py-2.5 border-b border-r border-slate-200 dark:border-slate-700 min-w-[300px] group flex flex-col gap-2 transition-all hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        {/* Inline header: logo + title + actions */}
                        <div className="flex items-center gap-2.5 min-w-0">
                            <img
                                src={p.logoUrl || `https://picsum.photos/seed/${p.id}/200/200`}
                                className="w-8 h-8 object-contain shrink-0 rounded"
                                alt={p.name}
                                referrerPolicy="no-referrer"
                            />
                            <h4 className="flex-1 text-sm font-black text-slate-900 dark:text-white truncate tracking-tight" title={p.name}>{p.name}</h4>
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                    onClick={() => handleAIMapProject(p.id!, p.name)}
                                    className="p-1.5 rounded-full text-slate-400 hover:text-brand-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                                    title="AI Map Project"
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    onClick={() => handleRemoveProject(p.id!)}
                                    className="p-1.5 rounded-full text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                                    title="Remove Project"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                            {isComplete && (
                                <div className="text-green-500 shrink-0">
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </div>
                            )}
                        </div>

                        {/* Filter input */}
                        <div className="relative group/search">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within/search:text-brand-500 transition-colors" />
                            <input
                                type="text"
                                placeholder="Filter questions..."
                                value={projectFilters[p.id!] || ''}
                                onChange={(e) => setProjectFilters(prev => ({ ...prev, [p.id!]: e.target.value }))}
                                className="w-full bg-slate-50/50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-2xl py-2 pl-9 pr-4 text-[11px] font-semibold outline-none focus:border-brand-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-4 focus:ring-brand-500/5 transition-all dark:text-slate-200 placeholder:text-slate-400 shadow-sm"
                            />
                        </div>
                    </div>
                ); })}

                <div className="sticky top-0 z-40 bg-blue-50 dark:bg-blue-900/20 p-3 border-b border-slate-200 dark:border-slate-700 min-w-[140px] flex items-center justify-center">
                    <button onClick={() => setIsAddProjectModalOpen(true)} className="group flex flex-col items-center gap-2 opacity-60 hover:opacity-100 transition-opacity">
                        <div className="w-8 h-8 rounded-full border-2 border-dashed border-slate-400 flex items-center justify-center group-hover:border-brand-500 group-hover:text-brand-500 transition-colors"><Plus className="w-4 h-4" /></div>
                        <span className="text-[10px] font-bold uppercase text-slate-500 group-hover:text-brand-500 transition-colors">Add Project</span>
                    </button>
                </div>

                {/* --- CANONICAL ROWS --- */}
                {canonicalIndex.filter(key => {
                    if (displayedProjects.length === 0) return true;

                    // Only show indexes that are mapped in at least one displayed project.
                    // Use canonicalMapping directly so the check works before schemas finish loading.
                    const hasMapping = displayedProjects.some(p =>
                        Object.values(p.canonicalMapping || {}).includes(key.id)
                    );
                    if (!hasMapping) return false;

                    // When tag/text filters are active, further narrow to rows with a visible question
                    const hasActiveFilters = selectedTags.length > 0 || Object.values(projectFilters).some(f => f.trim() !== '');
                    if (!hasActiveFilters) return true;

                    return displayedProjects.some(p => getMappedQuestions(p.id!, key.id).length > 0);
                }).map((key) => {
                    const coverageCount = displayedProjects.filter(p => p.canonicalMapping && p.canonicalMapping[key.id]).length;
                    const isFullCoverage = displayedProjects.length > 0 && coverageCount === displayedProjects.length;
                    const isPartialCoverage = coverageCount > 0;
                    
                    let dotStyle = "bg-red-500 dark:bg-red-400"; // Default Red (0 found)
                    if (isFullCoverage) {
                        dotStyle = "bg-green-500 dark:bg-green-400";
                    } else if (isPartialCoverage) {
                        dotStyle = "bg-orange-500 dark:bg-orange-400";
                    }

                    return (
                        <React.Fragment key={key.id}>
                            <div className="sticky left-0 z-30 bg-white dark:bg-slate-900 p-4 border-b border-r border-slate-100 dark:border-slate-800 shadow-[4px_0_10px_-5px_rgba(0,0,0,0.05)] flex flex-col items-start justify-start text-left group relative">
                                <div className="flex items-center justify-between mb-1 w-full">
                                    <div className="flex items-center gap-1.5">
                                        <div className={`w-1.5 h-1.5 rounded-full ${dotStyle}`} />
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{key.category}</span>
                                    </div>
                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSelectedBatchIndex(key); }} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-blue-500 transition-colors" title="Run AI Batch Analysis"><Sparkles className="w-3 h-3" /></button>
                                        <button onClick={() => handleEditIndex(key)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-brand-500 transition-colors" title="Edit Index"><Pencil className="w-3 h-3" /></button>
                                        <button onClick={(e) => handleDeleteIndex(e, key.id)} className="p-1 hover:bg-red-50 dark:hover:bg-red-900/20 rounded text-slate-400 hover:text-red-500 transition-colors relative z-50 cursor-pointer" title="Delete Index"><Trash2 className="w-3 h-3" /></button>
                                    </div>
                                </div>
                                <h4 className="text-sm font-bold text-blue-600 dark:text-blue-400 leading-tight mb-2">{key.label}</h4>
                                <p className="text-xs text-slate-500 font-medium leading-relaxed text-left">{key.description}</p>
                            </div>

                            {displayedProjects.map(p => {
                                const questions = getMappedQuestions(p.id!, key.id);
                                return (
                                    <div key={`${p.id}-${key.id}`} className="p-3 border-b border-r border-slate-50 dark:border-slate-800/50 bg-white dark:bg-slate-900 align-top">
                                        {questions.length > 0 ? (
                                            <div className="flex flex-col gap-2">
                                                {questions.map(q => (
                                                    <SchemaCard key={q.id} question={q} tags={p.questionTags?.[q.id]} onRemap={() => handleRemapQuestion(p.id!, q.id, q.text)} isDuplicate={questions.length >= 2} />
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="h-full border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-xl flex items-center justify-center p-4">
                                                <span className="text-[10px] font-bold text-slate-300 dark:text-slate-700 uppercase tracking-widest">Empty</span>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <div className="border-b border-slate-50 dark:border-slate-800/50 bg-slate-50/30 dark:bg-slate-900/30"></div>
                        </React.Fragment>
                    );
                })}

                {/* --- UNMAPPED SECTION --- */}
                {(() => {
                    const hasActiveFilters = selectedTags.length > 0 || Object.values(projectFilters).some(f => f.trim() !== '');
                    const hasUnmapped = displayedProjects.some(p => getUnmappedQuestions(p.id!).length > 0);
                    
                    if (hasActiveFilters && !hasUnmapped) return null;

                    return (
                        <React.Fragment>
                            <div className="sticky left-0 z-30 bg-slate-50 dark:bg-slate-950 p-4 border-t-4 border-slate-200 dark:border-slate-800 border-r shadow-[4px_0_10px_-5px_rgba(0,0,0,0.05)] min-h-[300px] relative">
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-widest bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-500">System</span>
                                </div>
                                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">Unmapped / Draft</h4>
                                <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                                    Questions that do not match any canonical index rule are collected here for manual review.
                                </p>
                            </div>

                            {displayedProjects.map(p => {
                                const unmapped = getUnmappedQuestions(p.id!);
                                return (
                                    <div key={`unmapped-${p.id}`} className="p-3 border-t-4 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 align-top min-h-[300px]">
                                        <div className="space-y-3">
                                            {unmapped.length === 0 ? (
                                                <div className="text-center py-8 text-slate-300 dark:text-slate-700 italic text-xs">All questions mapped</div>
                                            ) : (
                                                unmapped.map(q => (
                                                    <SchemaCard key={q.id} question={q} tags={p.questionTags?.[q.id]} onRemap={() => handleRemapQuestion(p.id!, q.id, q.text)} />
                                                ))
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                            <div className="border-t-4 border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50"></div>
                        </React.Fragment>
                    );
                })()}

            </div>
        </div>
      </div>
    </div>

      {isRuleModalOpen && (
          <RuleEditModal onClose={() => { setIsRuleModalOpen(false); setEditingKey(undefined); }} onSave={handleSaveIndex} initialData={editingKey} />
      )}

      <RemapModal 
          remappingTarget={remappingTarget}
          onClose={() => setRemappingTarget(null)}
          canonicalIndex={canonicalIndex}
          onRemap={executeRemap}
          onUnmap={executeUnmap}
      />

      <AddProjectModal 
          isOpen={isAddProjectModalOpen}
          onClose={() => setIsAddProjectModalOpen(false)}
          availableProjects={availableProjects}
          onAdd={handleAddProject}
      />

      <BatchAnalysisModal 
          isOpen={!!selectedBatchIndex}
          onClose={() => setSelectedBatchIndex(null)}
          projects={displayedProjects}
          targetIndex={selectedBatchIndex}
          onRunAnalysis={handleRunBatchAnalysis}
          isAnalyzing={harmonizing}
      />

      <TagFilterModal
          isOpen={isTagFilterModalOpen}
          onClose={() => setIsTagFilterModalOpen(false)}
          allTags={allUniqueTags}
          selectedTags={selectedTags}
          onToggleTag={(tag) => {
              if (selectedTags.includes(tag)) {
                  setSelectedTags(prev => prev.filter(t => t !== tag));
              } else {
                  setSelectedTags(prev => [...prev, tag]);
              }
          }}
          onClearAll={() => setSelectedTags([])}
      />

      {isClearAllModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
                  <div className="p-6">
                      <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mb-4">
                          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
                      </div>
                      <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">Clear All Indexes</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
                          Are you sure you want to remove all the canonical index in case the user accidentally clicks on it? This will move all questions back to "Unmapped / Draft". This action cannot be undone.
                      </p>
                      
                      <div className="flex items-center justify-end gap-3">
                          <button 
                              onClick={() => setIsClearAllModalOpen(false)}
                              className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                          >
                              Cancel
                          </button>
                          <button 
                              onClick={handleClearAllIndexes}
                              className="px-4 py-2 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors shadow-sm"
                          >
                              Yes, Remove All
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {isClearAllProjectsModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
                  <div className="p-6">
                      <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mb-4">
                          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
                      </div>
                      <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">Clear All Projects</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
                          Are you sure you want to remove all projects from the comparison view? You can add them back later using the "Add Project" button.
                      </p>
                      
                      <div className="flex items-center justify-end gap-3">
                          <button 
                              onClick={() => setIsClearAllProjectsModalOpen(false)}
                              className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                          >
                              Cancel
                          </button>
                          <button 
                              onClick={handleClearAllProjects}
                              className="px-4 py-2 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors shadow-sm"
                          >
                              Yes, Remove All
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}
      {tagReport && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 dark:border-slate-800">
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                      <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                              <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                              <h3 className="font-bold text-slate-800 dark:text-slate-200">Tag Consolidation Report</h3>
                              <p className="text-[10px] text-slate-500">{tagReport.timestamp}</p>
                          </div>
                      </div>
                      <button onClick={() => setTagReport(null)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors">
                          <X className="w-4 h-4 text-slate-500" />
                      </button>
                  </div>
                  <div className="p-6 overflow-y-auto custom-scrollbar">
                      <div className="grid grid-cols-3 gap-4 mb-6">
                          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 text-center">
                              <div className="text-2xl font-black text-slate-700 dark:text-slate-200">{tagReport.beforeCount}</div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Tags Before</div>
                          </div>
                          <div className="bg-brand-50 dark:bg-brand-900/20 p-4 rounded-xl border border-brand-100 dark:border-brand-900/30 text-center">
                              <div className="text-2xl font-black text-brand-600 dark:text-brand-400">{tagReport.afterCount}</div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-brand-600/70 dark:text-brand-400/70 mt-1">Tags After</div>
                          </div>
                          <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/30 text-center">
                              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{tagReport.unifiedPercentage}%</div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600/70 dark:text-brand-400/70 mt-1">Unified</div>
                          </div>
                      </div>
                      
                      <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200 mb-3">Consolidation Details</h4>
                      <div className="space-y-2">
                          {tagReport.changes.map((change, idx) => (
                              <div key={idx} className="p-3 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 flex items-start gap-4">
                                  <div className="flex-1">
                                      <div className="flex flex-wrap gap-1.5 mb-2">
                                          {change.replace.map(t => (
                                              <span key={t} className="px-2 py-0.5 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-900/30 rounded text-[10px] font-medium line-through">
                                                  {t}
                                              </span>
                                          ))}
                                      </div>
                                  </div>
                                  <div className="flex items-center justify-center text-slate-400 pt-1">
                                      <ArrowRight className="w-4 h-4" />
                                  </div>
                                  <div className="flex-1 text-right">
                                      <span className="inline-block px-2.5 py-1 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs font-bold shadow-sm">
                                          {change.canonicalTag}
                                      </span>
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>
                  <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end">
                      <button onClick={() => setTagReport(null)} className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold transition-colors shadow-sm">
                          Done
                      </button>
                  </div>
              </div>
          </div>
      )}
      {isLoadComparisonModalOpen && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 max-h-[80vh]">
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                      <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                              <Database className="w-4 h-4" />
                          </div>
                          <div>
                              <h3 className="font-bold text-slate-800 dark:text-slate-200">Load Comparison</h3>
                              <p className="text-[10px] text-slate-500">Select a saved project or start a new one</p>
                          </div>
                      </div>
                      <button onClick={() => { setIsLoadComparisonModalOpen(false); setEditingComparisonId(null); setEditingComparisonName(''); }} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors">
                          <X className="w-4 h-4 text-slate-500" />
                      </button>
                  </div>
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                      <button 
                          onClick={handleNewComparison}
                          className="w-full flex items-center justify-center gap-2 py-3 bg-brand-50 hover:bg-brand-100 dark:bg-brand-900/20 dark:hover:bg-brand-900/40 text-brand-600 dark:text-brand-400 rounded-xl font-bold text-sm transition-colors border border-brand-200 dark:border-brand-800/50 border-dashed"
                      >
                          <Plus className="w-4 h-4" />
                          Start New Comparison
                      </button>
                  </div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2">
                      {savedComparisonProjects.length === 0 ? (
                          <div className="py-8 text-center text-sm text-slate-400 italic">No saved comparisons found.</div>
                      ) : (
                          savedComparisonProjects.map(comp => (
                              <div
                                  key={comp.id}
                                  className={`group flex items-center gap-2 p-3 rounded-xl border transition-all ${
                                      activeComparisonId === comp.id
                                          ? 'border-brand-300 dark:border-brand-700 bg-brand-50/60 dark:bg-brand-900/20'
                                          : 'border-slate-100 dark:border-slate-800 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-brand-50/50 dark:hover:bg-brand-900/10'
                                  }`}
                              >
                                  {editingComparisonId === comp.id ? (
                                      /* ── Inline rename mode ── */
                                      <div className="flex-1 flex items-center gap-2 min-w-0">
                                          <input
                                              autoFocus
                                              type="text"
                                              value={editingComparisonName}
                                              onChange={(e) => setEditingComparisonName(e.target.value)}
                                              onKeyDown={(e) => {
                                                  if (e.key === 'Enter') handleRenameComparison(comp.id, editingComparisonName);
                                                  if (e.key === 'Escape') { setEditingComparisonId(null); setEditingComparisonName(''); }
                                              }}
                                              className="flex-1 min-w-0 bg-white dark:bg-slate-800 border border-brand-300 dark:border-brand-700 rounded-lg px-2 py-1 text-sm font-semibold outline-none focus:ring-2 focus:ring-brand-500/20 dark:text-white"
                                          />
                                          <button
                                              onClick={() => handleRenameComparison(comp.id, editingComparisonName)}
                                              className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-lg transition-colors shrink-0"
                                              title="Save name"
                                          >
                                              <Check className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                              onClick={() => { setEditingComparisonId(null); setEditingComparisonName(''); }}
                                              className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
                                              title="Cancel"
                                          >
                                              <X className="w-3.5 h-3.5" />
                                          </button>
                                      </div>
                                  ) : (
                                      /* ── Normal row ── */
                                      <>
                                          <button
                                              onClick={() => handleLoadComparison(comp)}
                                              className="flex-1 text-left min-w-0"
                                          >
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                  {activeComparisonId === comp.id && (
                                                      <CheckCircle2 className="w-3 h-3 text-brand-500 shrink-0" />
                                                  )}
                                                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300 truncate">{comp.name}</span>
                                              </div>
                                              <div className="text-[10px] text-slate-500 mt-1 flex items-center gap-2">
                                                  <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md font-medium">{comp.visibleProjectIds.length} projects</span>
                                                  {comp.selectedTags && comp.selectedTags.length > 0 && (
                                                      <span className="bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 px-2 py-0.5 rounded-md font-medium">{comp.selectedTags.length} tags</span>
                                                  )}
                                              </div>
                                          </button>
                                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                              <button
                                                  onClick={(e) => {
                                                      e.stopPropagation();
                                                      setEditingComparisonId(comp.id);
                                                      setEditingComparisonName(comp.name);
                                                  }}
                                                  className="p-1.5 text-slate-400 hover:text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-colors"
                                                  title="Rename"
                                              >
                                                  <Pencil className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                  onClick={(e) => handleDeleteComparison(e, comp.id)}
                                                  className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                                  title="Delete"
                                              >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                          </div>
                                      </>
                                  )}
                              </div>
                          ))
                      )}
                  </div>
              </div>
          </div>
      )}

      {isSaveComparisonModalOpen && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95">
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                      <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                              <Save className="w-4 h-4" />
                          </div>
                          <div>
                              <h3 className="font-bold text-slate-800 dark:text-slate-200">Save Comparison Project</h3>
                              <p className="text-[10px] text-slate-500">Save current configuration for benchmarking</p>
                          </div>
                      </div>
                      <button onClick={() => setIsSaveComparisonModalOpen(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors">
                          <X className="w-4 h-4 text-slate-500" />
                      </button>
                  </div>
                  <div className="p-6">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Comparison Name</label>
                      <input 
                          type="text" 
                          value={newComparisonName}
                          onChange={(e) => setNewComparisonName(e.target.value)}
                          placeholder="e.g., Comparison Project - PGA Tour"
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-medium outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:text-white transition-all"
                          autoFocus
                          onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveComparison();
                          }}
                      />
                      <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                              This will save the current view including:
                              <ul className="list-disc list-inside mt-1 space-y-0.5 text-[11px] text-slate-500">
                                  <li>{visibleProjectIds.size} selected projects</li>
                                  <li>Current tag filters</li>
                                  <li>Project search filters</li>
                              </ul>
                          </div>
                      </div>
                  </div>
                  <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-3">
                      <button 
                          onClick={() => setIsSaveComparisonModalOpen(false)} 
                          className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl text-xs font-bold transition-colors"
                      >
                          Cancel
                      </button>
                      <button 
                          onClick={handleSaveComparison} 
                          disabled={savingComparison || !newComparisonName.trim()}
                          className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2"
                      >
                          {savingComparison ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                          {savingComparison ? 'Saving...' : 'Save Comparison'}
                      </button>
                  </div>
              </div>
          </div>
      )}

      <SegmentFilterModal 
        isOpen={isSegmentModalOpen}
        onClose={() => setIsSegmentModalOpen(false)}
        canonicalIndex={canonicalIndex}
        selectedSegments={activeComparison?.segmentQuestions || []}
        onApply={async (segments) => {
            if (activeComparisonId) {
                const comp = savedComparisonProjects.find(c => c.id === activeComparisonId);
                if (comp) {
                    const updated = { ...comp, segmentQuestions: segments };
                    setSavedComparisonProjects(prev => prev.map(c => c.id === comp.id ? updated : c));
                    await updateComparisonProject(comp.id, updated);
                }
            }
        }}
      />
    </div>
  );
};
