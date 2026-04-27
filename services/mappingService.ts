import { QuestionDef, CanonicalKey, RuleConfig, Project, Blueprint, MatchResult } from '../types';
import { parseSchemaCsv } from './parser';
import { updateProjectMapping } from './firebase';

// --- HELPER: ADAPTER FOR LEGACY RULES ---
const getBlueprint = (key: CanonicalKey): Blueprint => {
  if (key.blueprint) return key.blueprint;
  
  // Adapter for Legacy Rules -> Blueprint
  const legacy = key.ruleConfig || { keywords: [], negativeKeywords: [] };
  
  return {
    keywords: legacy.keywords || [],
    negativeKeywords: legacy.negativeKeywords || [],
    description: key.description
  };
};

/**
 * Helper to check if a keyword matches the question data, supporting scoped prefixes.
 * Prefixes: label:, source:, text:, choice:, row:, col:, id:
 */
const checkKeywordMatch = (keyword: string, qData: {
    id: string;
    block: string;
    text: string;
    choicesBlob: string;
    choicesOnlyBlob: string;
    rowsBlob: string;
    columnsBlob: string;
}): boolean => {
    const lowerK = keyword.toLowerCase().trim();
    let targetText = '';
    let cleanK = keyword;

    // Detect Scoped Prefixes
    if (lowerK.startsWith('label:') || lowerK.startsWith('source:')) {
        targetText = qData.block;
        cleanK = keyword.substring(keyword.indexOf(':') + 1);
    } else if (lowerK.startsWith('text:')) {
        targetText = qData.text;
        cleanK = keyword.substring(5);
    } else if (lowerK.startsWith('choice:') || lowerK.startsWith('choices:')) {
        targetText = qData.choicesOnlyBlob;
        cleanK = keyword.substring(keyword.indexOf(':') + 1);
    } else if (lowerK.startsWith('row:') || lowerK.startsWith('rows:')) {
        targetText = qData.rowsBlob;
        cleanK = keyword.substring(keyword.indexOf(':') + 1);
    } else if (lowerK.startsWith('col:') || lowerK.startsWith('column:') || lowerK.startsWith('columns:')) {
        targetText = qData.columnsBlob;
        cleanK = keyword.substring(keyword.indexOf(':') + 1);
    } else if (lowerK.startsWith('id:')) {
        targetText = qData.id;
        cleanK = keyword.substring(3);
    } else {
        // DEFAULT SCOPE (No Prefix)
        // Search in Label, Text, and Choices (Blanket Search).
        // CRITICAL FIX: Do NOT search in ID or Type to prevent false positives (e.g. "12" matching "Q12").
        targetText = `${qData.block} ${qData.text} ${qData.choicesBlob}`;
    }

    cleanK = cleanK.trim();
    if (!cleanK) return false;

    // Regex Construction:
    // - Escape special chars
    // - \b boundaries to prevent partial word matches (e.g. "age" inside "manage")
    // - (?:s|es)? optional pluralization
    const safeK = cleanK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${safeK}(?:s|es)?\\b`, 'i');
    
    return regex.test(targetText);
};

/**
 * PHASE 2: SOFT MATCHING ENGINE
 * Calculates a probabilistic score (0-100) for how well a question matches a Blueprint.
 */
export const calculateMatchScore = (q: QuestionDef, key: CanonicalKey): MatchResult => {
  const blueprint = getBlueprint(key);
  const debugLog: string[] = [];
  let score = 0;

  // Prepare Query Data
  const id = (q.id || '').toLowerCase();
  const block = (q.block || '').toLowerCase();
  const text = (q.text || '').toLowerCase();
  const qType = (q.type || '').toLowerCase();
  
  // Scoped blobs for granular matching
  const choicesOnlyBlob = (q.choices || []).join(' ').toLowerCase();
  const rowsBlob = (q.rows || []).join(' ').toLowerCase();
  const columnsBlob = (q.columns || []).join(' ').toLowerCase();
  // Blanket search blob
  const choicesBlob = [...(q.choices || []), ...(q.rows || []), ...(q.columns || [])].join(' ').toLowerCase();
  
  // Array for fingerprinting
  const qChoicesList = [...(q.choices || []), ...(q.columns || [])];

  const qData = { id, block, text, choicesBlob, choicesOnlyBlob, rowsBlob, columnsBlob };

  // --- DIMENSION 1: INTENT (Max 50 pts) ---
  
  // Veto Check (Negative Keywords) - ABSOLUTE VETO
  const triggeredVeto = blueprint.negativeKeywords?.find(k => checkKeywordMatch(k, qData));

  if (triggeredVeto) {
      return { 
          score: 0, 
          confidence: 'None', 
          details: [`ABSOLUTE VETO: Found restricted keyword "${triggeredVeto}"`],
          matchedKeyId: key.id 
      };
  }

  // Intent Check (Positive Keywords)
  const matchedKeywords = blueprint.keywords?.filter(k => checkKeywordMatch(k, qData)) || [];

  if (matchedKeywords.length > 0) {
      const isChoiceBased = qType.includes('single') || qType.includes('multi');
      const isMatrix = qType.includes('matrix');

      // Check for specific structural matches
      const choiceMatches = matchedKeywords.filter(k => checkKeywordMatch(`choice:${k}`, qData));
      const rowMatches = matchedKeywords.filter(k => checkKeywordMatch(`row:${k}`, qData));

      if (isChoiceBased) {
          if (choiceMatches.length > 0) {
              score += 50;
              debugLog.push(`Choice Intent Match: ${choiceMatches.join(', ')} (+50)`);
          } else {
              // Keyword in text but not in choices for a choice question
              score += 10; 
              debugLog.push('Weak Intent Match (Text only, not in Choices) (+10)');
          }
      } else if (isMatrix) {
          if (rowMatches.length > 0) {
              score += 50;
              debugLog.push(`Matrix Row Match: ${rowMatches.join(', ')} (+50)`);
          } else {
              score += 15;
              debugLog.push('Weak Matrix Match (Not in Rows) (+15)');
          }
      } else {
          // Default Blanket Match for non-standard types (Verbatim, Numeric, etc)
          score += 50;
          debugLog.push(`General Intent Match: ${matchedKeywords.join(', ')} (+50)`);
      }
  }

  // --- LEGACY SUPPORT: REGEX PATTERNS ---
  // If the legacy rule used regex patterns for choices, we respect them
  if (key.ruleConfig?.choicePatterns && key.ruleConfig.choicePatterns.length > 0) {
      const choiceCheckStr = qChoicesList.join('|||');
      const hasPatternMatch = key.ruleConfig.choicePatterns.some(p => {
          try {
              const safeP = p.replace(/\(\?i\)/g, ''); // Strip inline modifiers
              return new RegExp(safeP, 'i').test(choiceCheckStr);
          } catch (e) { return false; }
      });
      if (hasPatternMatch) {
          score += 20; // Boost
          debugLog.push('Regex Pattern Match (+20)');
      }
  }

  // Clamp Score
  score = Math.max(0, Math.min(100, score));

  // Determine Confidence
  let confidence: MatchResult['confidence'] = 'None';
  if (score >= 85) confidence = 'High';
  else if (score >= 60) confidence = 'Medium';
  else if (score > 0) confidence = 'Low';

  return { score, confidence, details: debugLog, matchedKeyId: key.id };
};

/**
 * @deprecated - Use calculateMatchScore instead. Kept for pure backward compatibility.
 */
export const evaluateRule = (q: QuestionDef, config: RuleConfig): boolean => {
    // Wrap the old config in a fake key to use the new engine
    const fakeKey: CanonicalKey = {
        id: 'temp', label: 'temp', category: 'temp', expectedType: 'mean',
        ruleConfig: config
    };
    const result = calculateMatchScore(q, fakeKey);
    return result.score >= 60;
};

/**
 * Iterates through the canonical index to find the best key for a given question.
 * USES NEW SCORING ENGINE (Best Score Wins).
 */
export const findBestMatchByRule = (question: QuestionDef, canonicalKeys: CanonicalKey[]): string | null => {
    let bestKeyId: string | null = null;
    let maxScore = -1;

    for (const key of canonicalKeys) {
        const result = calculateMatchScore(question, key);
        const threshold = 60; // Default 60
        
        // Logic: Best score wins, must be above threshold
        if (result.score >= threshold && result.score > maxScore) {
            maxScore = result.score;
            bestKeyId = key.id;
        }
    }
    
    // STEP 4: Fallback removed to ensure data integrity.
    // If no rule matches above the threshold, we prefer an honest empty cell.
    return bestKeyId;
};

/**
 * Legacy Heuristic Matching (String-based).
 * Kept for backward compatibility and internal tool use.
 */
export const findBestMapping = (questionText: string, canonicalKeys: CanonicalKey[]): string | null => {
    if (!questionText) return null;
    const cleanQuery = questionText.toLowerCase();
    
    for (const key of canonicalKeys) {
        if (cleanQuery.includes(key.label.toLowerCase())) {
            return key.id;
        }
    }
    return null;
};

/**
 * Standardizes results (Means/NPS) for the Comparison Matrix.
 */
export const standardizeMetricValue = (value: any, type: string): string => {
    if (value === null || value === undefined || value === '') return '-';
    
    const num = typeof value === 'string' ? parseFloat(value.replace(/[^0-9.-]+/g, '')) : value;
    if (isNaN(num)) return String(value);

    switch (type) {
        case 'nps': return `${num > 0 ? '+' : ''}${Math.round(num)}`;
        case 'percentage': return `${Math.round(num)}%`;
        case 'currency': return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
        case 'mean': return num.toFixed(2);
        default: return String(value);
    }
};

/**
 * Applies a set of canonical keys to all provided projects.
 * UPDATED: Now uses `calculateMatchScore` with a "Best Match" strategy.
 * 
 * Logic:
 * 1. Iterates through every question in the project.
 * 2. Scores against ALL provided keys.
 * 3. Picks the winner (Highest Score > Threshold).
 * 4. Updates mapping if changed.
 */
import { batchAnalyzeIndexCandidates, batchAnalyzeProjectCandidates } from './geminiService';

export const runTwoStageBatchAnalysis = async (
    projects: Project[], 
    indexDef: CanonicalKey, 
    overwriteExisting: boolean
): Promise<void> => {
    
    const candidatesBatch: Record<string, QuestionDef[]> = {};
    const projectMap: Record<string, Project> = {}; // Quick lookup for updates later

    // STAGE 1: THE BROAD NET (Local Filtering)
    for (const project of projects) {
        if (!project.id || !project.schemaUrl) continue;
        
        // Safety Check: Skip if mapped and not overwriting
        if (!overwriteExisting && project.canonicalMapping?.[indexDef.id]) {
            continue;
        }

        try {
            // Fetch and Parse
            const res = await fetch(project.schemaUrl);
            const text = await res.text();
            const allQuestions = await parseSchemaCsv(text);
            
            // Filter Candidates using existing heuristic scoring
            // We reuse calculateMatchScore to find the "Top 5" most likely
            const scored = allQuestions.map(q => ({
                q,
                score: calculateMatchScore(q, indexDef).score
            }));

            // Keep only those with at least some relevance (> 10 score)
            // Sort by score descending
            const topCandidates = scored
                .filter(item => item.score > 10) 
                .sort((a, b) => b.score - a.score)
                .slice(0, 5) // Take Top 5
                .map(item => item.q);

            if (topCandidates.length > 0) {
                candidatesBatch[project.id] = topCandidates;
                projectMap[project.id] = project;
            }

        } catch (e) {
            console.error(`Error processing candidates for ${project.name}`, e);
        }
    }

    // STAGE 2: THE BRAIN (AI Batch Analysis)
    if (Object.keys(candidatesBatch).length === 0) {
        console.log("No candidates found for any project.");
        return;
    }

    const aiResults = await batchAnalyzeIndexCandidates(indexDef, candidatesBatch);

    // STAGE 3: THE UPDATE (Firebase Write)
    for (const [projectId, winningQId] of Object.entries(aiResults)) {
        if (winningQId && winningQId !== "None" && projectMap[projectId]) {
            const project = projectMap[projectId];
            const currentMapping = project.canonicalMapping || {};
            
            // Only update if different
            if (currentMapping[indexDef.id] !== winningQId) {
                const newMapping = { ...currentMapping, [indexDef.id]: winningQId };
                await updateProjectMapping(projectId, newMapping);
            }
        }
    }
};

export const applyCanonicalRules = async (
    projects: Project[], 
    keysToApply: CanonicalKey[],
    onProgress?: (current: number, total: number) => void,
    overwriteExisting: boolean = true 
): Promise<void> => {
    let processed = 0;
    
    for (const project of projects) {
        if (!project.id || !project.schemaUrl) {
            processed++;
            if (onProgress) onProgress(processed, projects.length);
            continue;
        }

        try {
            // 1. Fetch Schema
            const res = await fetch(project.schemaUrl);
            const text = await res.text();
            const allQuestions = await parseSchemaCsv(text);

            const currentMapping = { ...(project.canonicalMapping || {}) };
            const availableQuestions = [...allQuestions];
            
            // Remove already mapped questions from available pool if not overwriting
            if (!overwriteExisting) {
                Object.keys(currentMapping).forEach(qId => {
                    const index = availableQuestions.findIndex(q => q.id === qId);
                    if (index !== -1) availableQuestions.splice(index, 1);
                });
            }

            // Identify unmapped canonical indices from keysToApply
            const unmappedKeys = keysToApply.filter(key => {
                if (overwriteExisting) return true;
                return !Object.values(currentMapping).includes(key.id);
            });

            if (unmappedKeys.length > 0 && availableQuestions.length > 0) {
                const candidatesBatch: Record<string, QuestionDef[]> = {};
                const exactMatches: Record<string, string> = {};

                for (const key of unmappedKeys) {
                    let exactMatchFound = false;
                    const blueprint = getBlueprint(key);
                    
                    for (let i = 0; i < availableQuestions.length; i++) {
                        const q = availableQuestions[i];
                        const qTextLower = (q.text || '').toLowerCase().trim();
                        const qBlockLower = (q.block || '').toLowerCase().trim();
                        
                        const isExact = blueprint.keywords.some(kw => {
                            const kwLower = kw.toLowerCase().trim();
                            return kwLower === qTextLower || kwLower === qBlockLower;
                        });

                        if (isExact) {
                            exactMatches[key.id] = q.id;
                            currentMapping[q.id] = key.id;
                            availableQuestions.splice(i, 1); // Remove from pool
                            exactMatchFound = true;
                            break;
                        }
                    }

                    if (exactMatchFound) continue;

                    // If no exact match, filter candidates for AI
                    const scored = availableQuestions.map(q => ({
                        q,
                        score: calculateMatchScore(q, key).score
                    }));

                    const topCandidates = scored
                        .filter(item => item.score > 0) // Any positive score means it matched a keyword
                        .sort((a, b) => b.score - a.score)
                        .slice(0, 5) // Top 5 candidates
                        .map(item => item.q);

                    if (topCandidates.length > 0) {
                        candidatesBatch[key.id] = topCandidates;
                    }
                }

                // AI Batch Analysis
                if (Object.keys(candidatesBatch).length > 0) {
                    const aiResults = await batchAnalyzeProjectCandidates(candidatesBatch, keysToApply);

                    for (const [keyId, qId] of Object.entries(aiResults)) {
                        if (qId && qId !== "None") {
                            const index = availableQuestions.findIndex(q => q.id === qId);
                            if (index !== -1) {
                                currentMapping[qId] = keyId;
                                availableQuestions.splice(index, 1); // Remove from pool
                            }
                        }
                    }
                }
            }

            // Save updates
            await updateProjectMapping(project.id, currentMapping);

        } catch (e) {
            console.error(`Failed to harmonize project ${project.name}`, e);
        }

        processed++;
        if (onProgress) onProgress(processed, projects.length);
    }
};

export const removeMappingForDeletedKey = async (projects: Project[], keyId: string) => {
    const promises = projects.map(async (p) => {
        if (!p.id || !p.canonicalMapping) return;
        
        const newMapping = { ...p.canonicalMapping };
        let changed = false;
        
        Object.entries(newMapping).forEach(([qId, mappedKey]) => {
            if (mappedKey === keyId) {
                delete newMapping[qId];
                changed = true;
            }
        });

        if (changed) {
            await updateProjectMapping(p.id, newMapping);
        }
    });

    await Promise.all(promises);
};
