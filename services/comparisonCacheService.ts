import { ComparisonProject, Project } from '../types';
import { loadProjectDataAsync, enrichProjectData } from '../hooks/useProjectData';
import { getDoc, doc, collection, getDocs } from 'firebase/firestore';
import { db, auth, storage, updateComparisonProject } from './firebase';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { calculateQuestionStatistics } from '../hooks/useQuestionStatistics';

// Helper to extract "(Day of week)" to ensure day filtering matches
const extractDayOnly = (val: any) => {
    if (!val) return val;
    const strVal = String(val);
    const match = strVal.match(/\(([^)]+)\)/);
    if (match && match[1]) {
        return match[1].trim();
    }
    return strVal;
};

/**
 * Builds the aggregated dataset for a Comparison Project and uploads it to Storage.
 * Safe to call asynchronously.
 */
export const buildComparisonCache = async (comparison: ComparisonProject): Promise<void> => {
    try {
        if (!auth.currentUser) {
            console.warn(`[Cache Builder] Skipping cache build for ${comparison.id} - User not authenticated.`);
            return;
        }

        console.log(`[Cache Builder] Starting build for comparison ${comparison.id}...`);
        const allProjectIds = new Set([
            ...(comparison.visibleProjectIds || []),
            ...(comparison.hiddenProjectIds || [])
        ]);

        const projectIds = Array.from(allProjectIds);
        if (projectIds.length === 0) return;

        // 1. Fetch raw Project definitions
        const projectsData: Project[] = [];
        for (const pid of projectIds) {
            const snap = await getDoc(doc(db, 'projects', pid));
            if (snap.exists()) {
                projectsData.push({ id: snap.id, ...snap.data() } as Project);
            }
        }

        // 2. Fetch CSVs and parse them
        const dataset: any = {
            comparisonId: comparison.id,
            generatedAt: Date.now(),
            projectTimestamps: {},
            aggregates: {}
        };

        for (const project of projectsData) {
            if (!project.id) continue;
            
            // Record timestamp to track staleness
            dataset.projectTimestamps[project.id] = project.updatedAt || 0;
            
            console.log(`[Cache Builder] Fetching data for project: ${project.name}`);
            const data = await loadProjectDataAsync(project);
            const { enrichedResponses } = enrichProjectData(project, data.normalizedResponses);
            
            // Normalize days
            const SURVEY_DAY_ID = 'SURVEY_DAY_VIRTUAL';
            const normalizedResponses = enrichedResponses.map((res: any) => {
                if (res[SURVEY_DAY_ID]) {
                    return { ...res, [SURVEY_DAY_ID]: extractDayOnly(res[SURVEY_DAY_ID]) };
                }
                return res;
            });

            // Find unique days
            const uniqueDays = new Set<string>();
            normalizedResponses.forEach((res: any) => {
                if (res[SURVEY_DAY_ID] && res[SURVEY_DAY_ID] !== 'Unknown') {
                    uniqueDays.add(res[SURVEY_DAY_ID]);
                }
            });

            const projectAggregates: any = {
                Total: {},
                Days: {},
                Segments: {}
            };
            const segmentSampleSizes: Record<string, number> = {};

            // Calculate 'Total' for all questions
            data.questions.forEach((q) => {
                const layoutConfig = comparison.layoutConfig?.[q.id] || project.layoutConfig?.[q.id];
                projectAggregates.Total[q.id] = calculateQuestionStatistics(q, normalizedResponses, layoutConfig, project.meansTable, data.questions);
            });

            // Calculate for each 'Day'
            uniqueDays.forEach(day => {
                projectAggregates.Days[day] = {};
                const dayResponses = normalizedResponses.filter((res: any) => res[SURVEY_DAY_ID] === day);
                data.questions.forEach((q) => {
                    const layoutConfig = comparison.layoutConfig?.[q.id] || project.layoutConfig?.[q.id];
                    projectAggregates.Days[day][q.id] = calculateQuestionStatistics(q, dayResponses, layoutConfig, project.meansTable, data.questions);
                });
            });

            // Calculate for custom Segments if defined
            if (comparison.segmentQuestions && comparison.segmentQuestions.length > 0) {
                comparison.segmentQuestions.forEach(sqId => {
                    const localQ = data.questions.find(q => q.id === sqId || project.canonicalMapping?.[q.id] === sqId);
                    if (localQ) {
                        const uniqueAnswers = new Set<string>();
                        normalizedResponses.forEach((res: any) => {
                            let valStr = res[localQ.id];
                            if (valStr && typeof valStr === 'string' && valStr.trim() !== '') {
                                uniqueAnswers.add(valStr.trim());
                            }
                        });

                        uniqueAnswers.forEach(ans => {
                            const segmentKey = `${sqId}::${ans}`;
                            projectAggregates.Segments[segmentKey] = {};
                            const segmentResponses = normalizedResponses.filter((res: any) => {
                                const v = res[localQ.id];
                                return v && typeof v === 'string' && v.trim() === ans;
                            });
                            segmentSampleSizes[segmentKey] = segmentResponses.length;
                            
                            data.questions.forEach((q) => {
                                const layoutConfig = comparison.layoutConfig?.[q.id] || project.layoutConfig?.[q.id];
                                projectAggregates.Segments[segmentKey][q.id] = calculateQuestionStatistics(q, segmentResponses, layoutConfig, project.meansTable, data.questions);
                            });
                        });
                    }
                });
            }

            dataset.aggregates[project.id] = {
                projectInfo: { name: project.name, year: project.year, logoUrl: project.logoUrl, eventType: project.eventType, canonicalMapping: project.canonicalMapping },
                questions: data.questions.map(q => ({ id: q.id, text: q.text, type: q.type, choices: q.choices, rows: q.rows, originalId: q.originalId })),
                aggregates: projectAggregates,
                baseSampleSizes: { 
                    Total: normalizedResponses.length, 
                    Days: Object.fromEntries(Array.from(uniqueDays).map(d => [d, normalizedResponses.filter((r: any) => r[SURVEY_DAY_ID] === d).length])),
                    Segments: segmentSampleSizes
                }
            };

            // Yield event loop to prevent freezing the UI completely
            await new Promise(resolve => setTimeout(resolve, 50));
        }

        // 3. Upload JSON to Firebase Storage
        const cacheRef = ref(storage, `comparison_caches/${comparison.id}.json`);
        await uploadString(cacheRef, JSON.stringify(dataset), 'raw', { contentType: 'application/json' });
        
        // 4. Update the comparison config to reflect the new cache time
        await updateComparisonProject(comparison.id, { cacheUpdatedAt: Date.now() });

        console.log(`[Cache Builder] Successfully generated cache for ${comparison.id}`);
    } catch (error) {
        console.error(`[Cache Builder] Failed to build cache for ${comparison.id}:`, error);
    }
};

/**
 * Triggers a rebuild for any Comparison Project that includes the given projectId.
 * Fire-and-forget logic meant for hooks after Project Save or Qualtrics Sync.
 */
export const triggerEagerComparisonRefresh = async (projectId: string): Promise<void> => {
    try {
        console.log(`[Cache Trigger] Checking affected comparisons for project ${projectId}...`);
        const snapshot = await getDocs(collection(db, 'comparison_projects'));
        const affectedComparisons = snapshot.docs
            .map(doc => doc.data() as ComparisonProject)
            .filter(comp => {
                return (comp.visibleProjectIds?.includes(projectId) || comp.hiddenProjectIds?.includes(projectId));
            });

        if (affectedComparisons.length === 0) {
            console.log(`[Cache Trigger] No comparisons rely on ${projectId}. Skipping.`);
            return;
        }

        console.log(`[Cache Trigger] Found ${affectedComparisons.length} affected comparisons. Triggering rebuilds...`);
        
        // Run rebuilds concurrently but non-blocking (Promise.all without await in the caller)
        // We catch errors individually inside buildComparisonCache
        Promise.all(affectedComparisons.map(comp => buildComparisonCache(comp)));
        
    } catch (error) {
        console.error(`[Cache Trigger] Failed to trigger eager refresh:`, error);
    }
};

/**
 * Triggers a rebuild for a specific Comparison Project by ID.
 * Call this when an admin creates or edits a comparison configuration.
 */
export const triggerTargetComparisonRefresh = async (comparisonId: string): Promise<void> => {
    try {
        console.log(`[Cache Trigger] Manually rebuilding comparison ${comparisonId}...`);
        const snapshot = await getDoc(doc(db, 'comparison_projects', comparisonId));
        if (snapshot.exists()) {
            const comp = { id: snapshot.id, ...snapshot.data() } as ComparisonProject;
            buildComparisonCache(comp); // non-blocking background task
        }
    } catch (error) {
        console.error(`[Cache Trigger] Failed to manually trigger refresh:`, error);
    }
};

/**
 * Fetches the precalculated cache URL from Storage.
 */
export const getComparisonCacheUrl = async (comparisonId: string): Promise<string | null> => {
    try {
        const cacheRef = ref(storage, `comparison_caches/${comparisonId}.json`);
        return await getDownloadURL(cacheRef);
    } catch (e: any) {
        if (e.code === 'storage/object-not-found') return null;
        console.error("Error fetching comparison cache URL:", e);
        return null;
    }
};
