
import { useState, useEffect } from 'react';
import { TextAnalysisResult, VerbatimAnalysisConfig } from '../services/ai';
import { saveAnalysisResult, getAnalysisResult, deleteAnalysisResult } from '../services/firebase';
import { analyzeVerbatimWithContext } from '../services/ai';
import { logActivity } from '../services/loggingService';
import { auth } from '../services/firebase';

export const useTextAnalysis = (
  projectId: string | undefined,
  projectName: string | undefined,
  questionId: string,
  questionText: string,
  questionType: string,
  stats: any,
  config?: VerbatimAnalysisConfig
) => {
  const [textAnalysis, setTextAnalysis] = useState<TextAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    setTextAnalysis(null);
    const loadAnalysis = async () => {
        if (projectId && stats.type === 'text') {
            const saved = await getAnalysisResult(projectId, questionId);
            if (saved) {
                setTextAnalysis(saved as TextAnalysisResult);
            }
        }
    };
    loadAnalysis();
  }, [questionId, projectId, stats.type]);

  const handleAnalyzeText = async (silent = false): Promise<boolean> => {
    if (stats.type !== 'text' || !stats.responses || stats.responses.length === 0) {
        if (!silent) alert("No text responses found for this question.");
        return false;
    }
    
    setIsAnalyzing(true);
    
    const systemGarbage = [".empty.", ".timeout.", ".dropped.", "n/a", "none", ".", "test", "$@", "#", "#e", "@"];
    const cleanedResponses = (stats.responses as string[]).filter(r => {
        if (!r) return false;
        const clean = r.trim().toLowerCase();
        // Only keep meaningful responses longer than 1 character
        return clean.length > 1 && !systemGarbage.includes(clean);
    });

    if (cleanedResponses.length === 0) {
        setIsAnalyzing(false);
        // Explicitly tell the user the data was filtered
        if (!silent) alert("Analysis Cancelled: All responses were identified as system-generated or invalid data (e.g., 'N/A', '.', 'None').");
        return false;
    }

    try {
      const result = await analyzeVerbatimWithContext(questionText, cleanedResponses, [], 'general', config);
      if (result) { 
          setTextAnalysis(result); 
          if (projectId) {
              await saveAnalysisResult(projectId, questionId, result);
              if (auth.currentUser) {
                  logActivity(
                      auth.currentUser.uid, 
                      auth.currentUser.email || 'unknown', 
                      'AI_ANALYSIS', 
                      `Analyzed text for ${questionId}`, 
                      projectId,
                      projectName
                  );
              }
          } 
          return true;
      } else { 
          if (!silent) alert("AI could not identify significant themes or summary for this data."); 
          return false;
      }
    } catch (e) { 
        console.error(e); 
        if (!silent) alert("Analysis failed. Please try again."); 
        return false;
    } finally { 
        setIsAnalyzing(false); 
    }
  };

  const handleResetAnalysis = async () => {
      setTextAnalysis(null);
      if (projectId) {
          await deleteAnalysisResult(projectId, questionId);
      }
  };

  return {
      textAnalysis,
      isAnalyzing,
      handleAnalyzeText,
      handleResetAnalysis
  };
};
