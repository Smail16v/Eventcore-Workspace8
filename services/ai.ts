import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { QuestionDef, SurveyResponse } from "../types";

// Initialize Gemini Client lazily
let ai: GoogleGenAI | null = null;

const getAiClient = () => {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    
    if (!apiKey) {
      console.error("AI Configuration Error: No API Key found");
      throw new Error("Gemini API Key is not configured.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
};

export interface BatchAnalysisResult {
  [questionId: string]: {
    protocol: 'monetary' | 'age' | 'demographic' | 'scale' | 'nps' | 'none';
    weights: Record<string, number>;
    questionLabel?: string;
  };
}

export interface SentimentBreakdown {
  positive: number;
  neutral: number;
  negative: number;
}

export interface StructuredSummary {
  positive: string[];
  negative: string[];
  suggestions: string[];
  trends: string[]; 
  overview: string;
}

export interface TextAnalysisResult {
  type: 'themes' | 'summary' | 'geo' | 'mixed';
  summary?: string;
  structuredSummary?: StructuredSummary | null;
  themes?: { theme: string; count: number }[];
  sentiment?: SentimentBreakdown | null;
  geoResults?: Record<string, string>;
}

export interface VerbatimAnalysisConfig {
    showSentiment?: boolean;
    showThemes?: boolean;
    showSummary?: boolean;
    showHighlights?: boolean;
    showPainPoints?: boolean;
    showSuggestions?: boolean;
    showTrends?: boolean;
}

export async function withRetry<T>(
    operation: () => Promise<T>,
    maxRetries = 4, 
    baseDelay = 2000
): Promise<T> {
    let lastError: any;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        } catch (error: any) {
            lastError = error;
            const isRateLimit = error?.status === 429 || error?.message?.includes('429');
            const isNetworkFailure = error?.message?.includes('Failed to fetch') || error?.status >= 500;

            if ((isRateLimit || isNetworkFailure) && attempt < maxRetries) {
                const jitter = Math.floor(Math.random() * 1000); 
                const delay = (baseDelay * Math.pow(2, attempt)) + jitter;
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
            throw error;
        }
    }
    throw lastError;
}

export const safeStringify = (obj: any) => {
  const cache = new Set();
  return JSON.stringify(obj, (key, value) => {
    if (typeof value === 'object' && value !== null) {
      if (cache.has(value)) { return; }
      cache.add(value);
    }
    return value;
  });
};

export const analyzeVerbatimWithContext = async (
  questionText: string,
  responses: string[],
  parentChoices: string[] = [],
  analysisMode: 'general' | 'categorize' = 'general',
  config?: VerbatimAnalysisConfig
): Promise<TextAnalysisResult | null> => {
  if (responses.length === 0) return null;

  const isGeneralFeedbackPrompt = questionText.includes("Please enter your comment(s)...") || questionText.includes("Please enter your comments:");
  const activeMode = isGeneralFeedbackPrompt ? 'general' : analysisMode;
  const CHUNK_SIZE = 150; 
  const consolidatedThemes: Record<string, number> = {};
  
  let totalPositive = 0, totalNeutral = 0, totalNegative = 0, summaryChunksCount = 0;
  
  let aggregatedStructuredSummary: StructuredSummary = {
      positive: [], negative: [], suggestions: [], trends: [], overview: ""
  };

  const effectiveConfig = activeMode === 'categorize' 
      ? { showThemes: true, showSentiment: false, showSummary: false, showHighlights: false, showPainPoints: false, showSuggestions: false, showTrends: false } 
      : config || {};

  const activeCount = Object.values(effectiveConfig).filter(Boolean).length;
  let depthInstruction = activeCount <= 2 && activeCount > 0 
      ? "MODE: SPECIALIZED ANALYST. Focus EXCLUSIVELY on requested sections." 
      : "MODE: TOPLINE REPORT. Provide a concise, structured overview.";

  let sectionInstructions = [];
  if (effectiveConfig.showThemes) sectionInstructions.push("- Group answers into distinct 'themes' with counts.");
  if (effectiveConfig.showSentiment) sectionInstructions.push("- Analyze 'sentiment' distribution.");
  
  const rulesInstruction = `STRICT RULES: 1. Ignore garbage data. 3. OUTPUT JSON ONLY.`;

  const outputFields = [];
  if (effectiveConfig.showThemes) outputFields.push('"themes": [{ "theme": "string", "count": number }]');
  if (effectiveConfig.showSentiment) outputFields.push('"sentiment": { "positive": number, "neutral": number, "negative": number }');
  
  const summaryFields = [];
  if (effectiveConfig.showHighlights) summaryFields.push('"positive": ["string"]');
  if (effectiveConfig.showPainPoints) summaryFields.push('"negative": ["string"]');
  if (effectiveConfig.showSuggestions) summaryFields.push('"suggestions": ["string"]');
  if (effectiveConfig.showTrends) summaryFields.push('"trends": ["string"]');
  if (effectiveConfig.showSummary) summaryFields.push('"overview": "string"');

  if (summaryFields.length > 0) {
      outputFields.push(`"structuredSummary": { ${summaryFields.join(', ')} }`);
  }

  const jsonFormatPrompt = `RETURN JSON FORMAT: { ${outputFields.join(', ')} }`;

  for (let i = 0; i < responses.length; i += CHUNK_SIZE) {
    const chunk = responses.slice(i, i + CHUNK_SIZE);
    const contextStr = parentChoices.length > 0 ? `Original choices: ${safeStringify(parentChoices)}.` : "";

    const prompt = `
      You are a Senior Customer Experience Analyst. Analyze verbatims for: "${questionText}".
      ${contextStr}

      REQUIRED OUTPUT STRUCTURE (JSON):
      ${effectiveConfig.showHighlights ? `👍 Highlights (JSON key: "positive")` : ''}
      ${effectiveConfig.showPainPoints ? `⚠️ Pain Points (JSON key: "negative")` : ''}
      ${effectiveConfig.showSuggestions ? `💡 Opportunities / Suggestions (JSON key: "suggestions")` : ''}
      ${effectiveConfig.showTrends ? `🔥 Notable Trends (JSON key: "trends")` : ''}
      ${effectiveConfig.showSummary ? `Overview (JSON key: "overview")` : ''}

      ${rulesInstruction}
      ${depthInstruction}
      ${sectionInstructions.join('\n')}
      ${jsonFormatPrompt}
    `;

    try {
      const response = await withRetry<GenerateContentResponse>(() => getAiClient().models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: { parts: [{ text: `${prompt}\n\nData Chunk:\n${safeStringify(chunk)}` }] },
        config: { responseMimeType: 'application/json' }
      }));

      let responseText = response.text || "{}";
      responseText = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      const startIdx = responseText.indexOf('{');
      const endIdx = responseText.lastIndexOf('}');
      if (startIdx !== -1 && endIdx !== -1) responseText = responseText.substring(startIdx, endIdx + 1);

      let result: any = JSON.parse(responseText);

      if (Array.isArray(result.themes) && effectiveConfig.showThemes) {
        result.themes.forEach((t: any) => {
          if (t.theme && typeof t.count === 'number') consolidatedThemes[t.theme] = (consolidatedThemes[t.theme] || 0) + t.count;
        });
      }
      
      if (activeMode === 'general' && result.sentiment && effectiveConfig.showSentiment) {
          totalPositive += result.sentiment.positive || 0;
          totalNeutral += result.sentiment.neutral || 0;
          totalNegative += result.sentiment.negative || 0;
          summaryChunksCount++;
      }

      const summarySrc = result.structuredSummary || result;
      if (activeMode === 'general') {
          if (effectiveConfig.showSummary && !aggregatedStructuredSummary.overview && (summarySrc.overview || result.summary)) {
              aggregatedStructuredSummary.overview = summarySrc.overview || result.summary;
          }
          if (effectiveConfig.showHighlights && Array.isArray(summarySrc.positive)) aggregatedStructuredSummary.positive.push(...summarySrc.positive);
          if (effectiveConfig.showPainPoints && Array.isArray(summarySrc.negative)) aggregatedStructuredSummary.negative.push(...summarySrc.negative);
          if (effectiveConfig.showSuggestions && Array.isArray(summarySrc.suggestions)) aggregatedStructuredSummary.suggestions.push(...summarySrc.suggestions);
          if (effectiveConfig.showTrends && Array.isArray(summarySrc.trends)) aggregatedStructuredSummary.trends.push(...summarySrc.trends);
      }
    } catch (e) { console.error(`Chunk processing failed at index ${i}`, e); }
  }

  const dedup = (arr: string[]) => Array.from(new Set(arr)).slice(0, 5);
  aggregatedStructuredSummary.positive = dedup(aggregatedStructuredSummary.positive);
  aggregatedStructuredSummary.negative = dedup(aggregatedStructuredSummary.negative);
  aggregatedStructuredSummary.suggestions = dedup(aggregatedStructuredSummary.suggestions);
  aggregatedStructuredSummary.trends = dedup(aggregatedStructuredSummary.trends);

  let avgSentiment = null;
  if (summaryChunksCount > 0 && effectiveConfig.showSentiment) {
      let positive = Math.round(totalPositive / summaryChunksCount);
      let neutral = Math.round(totalNeutral / summaryChunksCount);
      let negative = Math.round(totalNegative / summaryChunksCount);
      
      // Normalize to exactly 100 to prevent UI rendering gaps/overflows
      const total = positive + neutral + negative;
      if (total > 0 && total !== 100) {
          const diff = 100 - total;
          // Add/subtract the difference to the largest value to minimize impact
          if (positive >= neutral && positive >= negative) {
              positive += diff;
          } else if (neutral >= positive && neutral >= negative) {
              neutral += diff;
          } else {
              negative += diff;
          }
      }
      
      avgSentiment = { positive, neutral, negative };
  }

  return { 
      type: 'mixed', 
      themes: effectiveConfig.showThemes ? Object.entries(consolidatedThemes).map(([theme, count]) => ({ theme, count })).sort((a, b) => b.count - a.count) : undefined, 
      sentiment: avgSentiment,
      structuredSummary: activeMode === 'general' ? aggregatedStructuredSummary : null,
      summary: aggregatedStructuredSummary.overview || undefined
  };
};

export const generateVoiceOfAttendees = async (questions: QuestionDef[], data: SurveyResponse[]): Promise<{ highlights: string[], painPoints: string[], suggestions: string[] }> => {
    const verbatimQs = questions.filter(q => {
        const t = q.type.toLowerCase();
        return t.includes('verbatim') || t.includes('text');
    });

    let allComments: string[] = [];
    verbatimQs.forEach(q => {
        const comments = data.map(r => r[q.id]).filter(v => v && v.length > 5 && !['n/a', 'none'].includes(v.toLowerCase()));
        allComments = allComments.concat(comments);
    });

    if (allComments.length === 0) {
        return { highlights: ["No comments available"], painPoints: ["No comments available"], suggestions: ["No comments available"] };
    }

    // Shuffle and take up to 100 comments to avoid token limits
    const sampledComments = allComments.sort(() => 0.5 - Math.random()).slice(0, 100);

    const prompt = `
        Analyze the following attendee feedback comments from an event.
        Extract the top 3 to 4 items for each of the following categories:
        1. Highlights (What went well, positive feedback)
        2. Pain Points (What went wrong, negative feedback, complaints)
        3. Suggestions (What could be improved next time)

        FORMATTING RULE FOR EACH BULLET POINT:
        Start each point with a short, bold 2-3 word summary, followed by a colon, then the explanation.
        Example: "Strong Digital Integration: A majority of the audience successfully utilized the app."

        Return ONLY a JSON object with this exact structure:
        {
            "highlights": ["string", "string"],
            "painPoints": ["string", "string"],
            "suggestions": ["string", "string"]
        }

        Comments:
        ${JSON.stringify(sampledComments)}
    `;

    try {
        const response = await withRetry<GenerateContentResponse>(() => getAiClient().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: { parts: [{ text: prompt }] },
            config: { responseMimeType: 'application/json' }
        }));

        let text = response.text || "{}";
        text = text.replace(/\`\`\`json/g, '').replace(/\`\`\`/g, '').trim();
        const result = JSON.parse(text);
        
        return {
            highlights: result.highlights || ["No highlights identified."],
            painPoints: result.painPoints || ["No pain points identified."],
            suggestions: result.suggestions || ["No suggestions identified."]
        };
    } catch (e) {
        console.error("Voice of Attendees Generation Failed", e);
        return { highlights: ["Error generating insights."], painPoints: ["Error generating insights."], suggestions: ["Error generating insights."] };
    }
};

export const generateText = async (prompt: string): Promise<string> => {
    try {
        const response = await withRetry<GenerateContentResponse>(() => getAiClient().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: { parts: [{ text: prompt }] }
        }));
        return response.text || "";
    } catch (e) {
        console.error("Text Generation Failed", e);
        throw e;
    }
};

export const resolveLocations = async (codes: string[]): Promise<Record<string, string>> => {
    if (!codes || codes.length === 0) return {};
    try {
        const prompt = `Map these location codes to city/state names. Return ONLY a JSON object where keys are the codes and values are the resolved names. Codes: ${JSON.stringify(codes)}`;
        const response = await withRetry<GenerateContentResponse>(() => getAiClient().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: { parts: [{ text: prompt }] },
            config: { responseMimeType: 'application/json' }
        }));
        let text = response.text || "{}";
        text = text.replace(/\`\`\`json/g, '').replace(/\`\`\`/g, '').trim();
        return JSON.parse(text);
    } catch (e) {
        console.error("Location Resolution Failed", e);
        return {};
    }
};

export const generateSchemaBatchAnalysis = async (questions: QuestionDef[]): Promise<BatchAnalysisResult> => {
    if (!questions || questions.length === 0) return {};
    
    const prompt = `
      Analyze the following survey questions and assign a protocol and weights.
      Return ONLY a JSON object where the keys are the question IDs and the values are objects containing:
      - protocol: Must be exactly one of the following based on these strict definitions:
          * 'monetary': Questions about Spend, Income, Cost, or Budget.
          * 'age': Questions specifically asking for Age or Years Old.
          * 'demographic': Questions about numeric quantities like Distance, Time, or Count (e.g., "How many times..."). DO NOT use this for categorical demographics.
          * 'nps': Net Promoter Score questions (0-10 scale, "How likely are you to recommend...").
          * 'scale': Likert scales, Agreement scales, Satisfaction scales (e.g., 1 to 5, Strongly Disagree to Strongly Agree).
          * 'none': Categorical questions where calculating an average/mean makes no mathematical sense (e.g., Gender, Region, Yes/No, Ethnicity, Job Title).
      - weights: Record<string, number> mapping choice strings to numeric weights (if applicable). For Matrix questions, map the weights to the 'columns' array, not 'choices'. Exclude 'N/A' or similar options from weights or assign them null.
      - questionLabel: A short, human-readable label for the question
      
      Questions:
      ${JSON.stringify(questions.map(q => ({ id: q.id, text: q.text, choices: q.choices, columns: q.columns, rows: q.rows })))}
    `;
    
    try {
        const response = await withRetry<GenerateContentResponse>(() => getAiClient().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: { parts: [{ text: prompt }] },
            config: { responseMimeType: 'application/json' }
        }));
        let text = response.text || "{}";
        text = text.replace(/\`\`\`json/g, '').replace(/\`\`\`/g, '').trim();
        return JSON.parse(text);
    } catch (e) {
        console.error("Schema Batch Analysis Failed", e);
        return {};
    }
};