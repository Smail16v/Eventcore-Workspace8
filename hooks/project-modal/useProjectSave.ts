import { useState } from 'react';
import Papa from 'papaparse';
import { Project, ProjectMetrics, QuestionMeanDefinition } from '../../types';
import { extractProjectMetrics } from '../../services/metadataService';
import { parseSchemaCsv, parseResponsesCsv, detectGeoColumns } from '../../services/parser';
import { extractPrizeInfo, identifyPrizeMapping } from '../../services/geminiService';
import { processProjectZipCodes } from '../../services/geoService';
import { calculateMean, generateCountsForQuestion } from '../../services/analytics';
import { logActivity } from '../../services/loggingService';
import { addHistoryLog } from '../../services/historyService';
import { auth } from '../../services/firebase';

interface UseProjectSaveProps {
    project: Project | null;
    formData: Partial<Project>;
    selectedFiles: { schema: File | null; responses: File | null };
    uploadedFiles: { schema: boolean; responses: boolean };
    filesToDelete: { schema: boolean; responses: boolean };
    logoFile: File | null;
    manualSource: string;
    importMode: 'manual' | 'qualtrics';
    geoStats: any;
    setGeoStats: (stats: any) => void;
    geoClusters: any[] | null;
    generatedMeans: any;
    setParsedQuestions: (q: any[]) => void;
    onSave: (
        data: Partial<Project>, 
        schemaData?: any[], 
        responsesData?: any[], 
        schemaFile?: File | null, 
        responsesFile?: File | null,
        deleteSchema?: boolean,
        deleteResponses?: boolean,
        logoFile?: File | null,
        onProgress?: (stage: string, percent: number) => void
    ) => Promise<void>;
}

export const useProjectSave = ({
    project,
    formData,
    selectedFiles,
    uploadedFiles,
    filesToDelete,
    logoFile,
    manualSource,
    importMode,
    geoStats,
    setGeoStats,
    geoClusters,
    generatedMeans,
    setParsedQuestions,
    onSave
}: UseProjectSaveProps) => {
    const [saving, setSaving] = useState(false);
    const [progress, setProgress] = useState<{ stage: string; percent: number } | null>(null);

    const handleSaveInternal = async () => {
        setSaving(true);
        setProgress({ stage: 'Initializing...', percent: 0 });
        try {
            let schemaData: any[] = [];
            let responsesData: any[] = [];
            let parsedQuestions: any[] = [];
            let extractedMetrics: ProjectMetrics | undefined;
            let prizeDescription = formData.prizeInfo || "";
            let prizeMapping = project?.prizeMapping;
            const activeSource = importMode === 'qualtrics' ? 'Qualtrics Source' : manualSource;
            let qIds: string[] = [];

            // 1. Resolve Schema/Question IDs
            setProgress({ stage: 'Analyzing Schema...', percent: 10 });
            if (selectedFiles.schema) {
                const txt = await selectedFiles.schema.text();
                parsedQuestions = await parseSchemaCsv(txt);
                qIds = parsedQuestions.map(q => q.id);
                setParsedQuestions(parsedQuestions);
                schemaData = await new Promise((res) => Papa.parse(selectedFiles.schema as File, { header: true, complete: (r: any) => res(r.data) }));
            } else if (project?.schemaUrl && uploadedFiles.schema) {
                 try {
                     const res = await fetch(project.schemaUrl);
                     if (res.ok) {
                         const txt = await res.text();
                         parsedQuestions = await parseSchemaCsv(txt);
                         qIds = parsedQuestions.map(q => q.id);
                         setParsedQuestions(parsedQuestions);
                     }
                 } catch (e) {
                     console.warn("Failed to fetch existing schema for metrics", e);
                 }
            }

            // 2. Resolve Response Data
            setProgress({ stage: 'Processing Responses...', percent: 30 });
            if (selectedFiles.responses) {
                const txt = await selectedFiles.responses.text();
                responsesData = await parseResponsesCsv(txt);
            } else if (project?.responsesUrl && uploadedFiles.responses) {
                 try {
                     const res = await fetch(project.responsesUrl);
                     if (res.ok) {
                         const txt = await res.text();
                         responsesData = await parseResponsesCsv(txt);
                     }
                 } catch (e) {
                     console.warn("Failed to fetch existing responses for metrics", e);
                 }
            }

            // 3. Always Recalculate Metrics
            if (responsesData.length > 0) {
                extractedMetrics = extractProjectMetrics(responsesData, activeSource, qIds);
            } else if (project?.metrics) {
                extractedMetrics = { ...project.metrics, source: activeSource };
            }

            // Benchmark Data Caching
            if (responsesData.length > 0 && generatedMeans) {
                const benchmarkCache: Record<string, string> = {};
                Object.entries(generatedMeans).forEach(([qId, config]) => {
                    const counts = generateCountsForQuestion(responsesData, qId);
                    const result = calculateMean(counts, config as QuestionMeanDefinition);
                    if (result !== null) {
                        benchmarkCache[`q_${qId}`] = result;
                    }
                });
                if (extractedMetrics) {
                    extractedMetrics = { ...extractedMetrics, ...benchmarkCache };
                }
            }

            // 4. Geo Indexing (if needed)
            if (responsesData.length > 0) {
                if (geoClusters && extractedMetrics) {
                    extractedMetrics.geoClusters = geoClusters;
                } else if (!geoStats && (uploadedFiles.responses || selectedFiles.responses)) {
                     setProgress({ stage: 'Geographic Indexing...', percent: 50 });
                     const { questions: geoQuestions } = detectGeoColumns(responsesData, parsedQuestions);
                     if (geoQuestions.length > 0) {
                        const q = geoQuestions[0];
                        if (q.stats?.geoData) {
                             const { enrichGeoDataWithCache } = await import('../../services/geoService');
                             const enriched = await enrichGeoDataWithCache(q.stats.geoData);
                             const newStats = { cached: q.stats.total || 0, total: q.stats.total || 0, enriched: true };
                             if (extractedMetrics) {
                                 extractedMetrics.geoClusters = enriched;
                                 extractedMetrics.geoStats = newStats;
                             }
                             setGeoStats(newStats);
                        } else if (q.stats?.responses && q.stats.responses.length > 0) {
                             const stats = await processProjectZipCodes(q.stats.responses);
                             if (extractedMetrics) {
                                 extractedMetrics.geoStats = stats;
                             }
                             setGeoStats(stats);
                        }
                     }
                }
            }

            // 5. Prize Scan
            if (selectedFiles.schema) {
                setProgress({ stage: 'Scanning Prizes...', percent: 70 });
                const sampleRows = responsesData.length > 0 ? responsesData.slice(0, 5) : [];
                const [pInfo, pMap] = await Promise.all([
                    extractPrizeInfo(schemaData),
                    identifyPrizeMapping(schemaData, sampleRows)
                ]);
                prizeDescription = pInfo;
                prizeMapping = pMap;
            }
            
            if (extractedMetrics) {
                if (geoStats && !extractedMetrics.geoStats) extractedMetrics.geoStats = geoStats;
                if (geoClusters && !extractedMetrics.geoClusters) extractedMetrics.geoClusters = geoClusters;
            }

            const finalData = { 
              ...formData, 
              metrics: extractedMetrics, 
              prizeInfo: prizeDescription, 
              prizeMapping, 
              meansTable: generatedMeans || undefined,
              updatedAt: Date.now() 
            };

            // LOGGING HOOK
            if (auth.currentUser) {
                const isNew = !project?.id;
                await logActivity(
                    auth.currentUser.uid, 
                    auth.currentUser.email || 'unknown', 
                    isNew ? 'PROJECT_CREATE' : 'PROJECT_UPDATE', 
                    `${isNew ? 'Created' : 'Updated'} project: ${formData.name}`,
                    project?.id || 'new-project',
                    formData.name
                );
                
                await addHistoryLog(
                    auth.currentUser.uid, 
                    auth.currentUser.email || 'Admin', 
                    'PROJECT', 
                    `${isNew ? 'Imported' : 'Updated'} project '${formData.name}'`,
                    project?.id || 'new-project'
                );
            }

            setProgress({ stage: 'Saving Project...', percent: 90 });
            await onSave(
              finalData, 
              schemaData, 
              responsesData, 
              selectedFiles.schema, 
              selectedFiles.responses, 
              filesToDelete.schema, 
              filesToDelete.responses, 
              logoFile, 
              (s, p) => setProgress({ stage: s, percent: p })
            );

        } catch (e) { 
            alert("Failed to save."); 
            console.error(e); 
        } finally { 
            setSaving(false); 
            setProgress(null); 
        }
    };

    return {
        saving,
        progress,
        handleSaveInternal
    };
};
