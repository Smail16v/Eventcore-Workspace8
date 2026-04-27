import { QuestionDef, MeansTable, QuestionMeanDefinition } from '../types';
import { generateSchemaBatchAnalysis } from './ai';

const BATCH_SIZE = 10;

/**
 * Orchestrates the one-time processing of the survey schema.
 * Filters for relevant questions, chunks them, and sends to Gemini for protocol assignment.
 */
export const processSchemaForMeans = async (
  questions: QuestionDef[],
  onProgress: (processed: number, total: number) => void
): Promise<MeansTable> => {
  
  // 1. Filter Eligible Questions
  // We want to process ALL primary questions for Short Names.
  // We only exclude static info/notes/sections.
  const eligibleQuestions = questions.filter(q => {
    const t = q.type.toLowerCase();
    // Exclude static content
    if (t === 'info' || t === 'note' || t === 'section') return false;
    return true;
  });

  const total = eligibleQuestions.length;
  const table: MeansTable = {};
  
  if (total === 0) return table;

  // 2. Batch Process
  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = eligibleQuestions.slice(i, i + BATCH_SIZE);
    
    // Call AI Service
    const batchResult = await generateSchemaBatchAnalysis(batch);
    
    // Merge Results
    Object.entries(batchResult).forEach(([qId, analysis]) => {
      if (analysis) {
        const hasProtocol = analysis.protocol && analysis.protocol !== 'none' && analysis.weights;
        const hasQuestionLabel = !!analysis.questionLabel;

        if (hasProtocol || hasQuestionLabel) {
          table[qId] = {
            protocol: hasProtocol ? analysis.protocol : 'none',
            weights: hasProtocol ? analysis.weights : {},
            isScale: hasProtocol ? analysis.protocol === 'scale' : false,
            questionLabel: analysis.questionLabel
          };
        }
      }
    });

    onProgress(Math.min(i + BATCH_SIZE, total), total);
  }

  return table;
};

/**
 * Validates and merges a new table with an existing one, preserving manual overrides if needed.
 * For V2, we overwrite by default during a full re-initialization.
 */
export const mergeMeansTables = (oldTable: MeansTable | undefined, newTable: MeansTable): MeansTable => {
  if (!oldTable) return newTable;
  // In the future, we could add logic here to preserve 'locked' edits
  return { ...oldTable, ...newTable };
};