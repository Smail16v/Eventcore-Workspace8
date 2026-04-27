import { GoogleGenAI } from "@google/genai";
import { Project, QuestionDef, CanonicalKey, Blueprint } from "../types";
import { safeStringify, withRetry } from "./ai";

// Initialize AI client lazily
let ai: GoogleGenAI | null = null;

const getAiClient = () => {
  if (!ai) {
    // Securely use environment variables instead of a hardcoded key
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    
    if (!apiKey) {
      console.warn("Gemini API Key is missing!");
      throw new Error("Gemini API Key is not configured.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
};

export async function analyzeEventContext(textOrUrl: string): Promise<Partial<Project>> {
  try {
    const client = getAiClient();
    const prompt = `
      You are an event intelligence assistant.
      Task: Analyze the input text/URL/Filename and use Google Search to find the REAL, official details for the next upcoming occurrence of this event (likely 2025 or 2026).
      Input: "${textOrUrl}"
      
      Instructions:
      1. Extract the official name, venue, location, dates, year, and promoter.
      2. If the input is a filename like "Q_USOpen.csv", infer "US Open" and search for that.
      3. Identify the main domain name (domainHint) to be used for logo lookup.
      4. Return a strictly valid JSON object with the following keys:
         - name (string)
         - venue (string)
         - location (string): City, State, Country
         - dates (string): e.g. "JAN 15 - 18"
         - year (string)
         - promoter (string)
         - domainHint (string): e.g. "usopen.org"
      5. Do not include markdown formatting or code blocks. Just the raw JSON string.
    `;

    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.1-flash-lite-preview',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }], 
      }
    });

    let text = response.text || "{}";
    // Clean up response if model includes markdown code blocks
    text = text.replace(/```json\n?/g, '').replace(/```/g, '').trim();
    
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
        text = text.substring(firstBrace, lastBrace + 1);
    }

    let data: any = {};
    try {
        data = JSON.parse(text);
    } catch (e) {
        console.error("Failed to parse Gemini JSON response", text);
    }

    return {
      name: data.name || '',
      venue: data.venue || '',
      location: data.location || '',
      dates: data.dates || '',
      year: data.year || '',
      promoter: data.promoter || '',
      logoUrl: data.domainHint ? `https://logo.clearbit.com/${data.domainHint}` : ''
    };
    
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw error;
  }
}

export async function extractPrizeInfo(schemaRows: any[]): Promise<string> {
  if (!schemaRows.length) return "";

  const textBlob = schemaRows
    .map(r => r.QText || r['Question Text'] || "")
    .filter(t => t && t.length > 5)
    .join("\n");

  const prompt = `
    Analyze these survey questions to find a prize, sweepstakes reward, or giveaway.
    Focus on keywords like 'win', 'drawing', 'package', or 'gift'.
    Data: ${textBlob.substring(0, 10000)} 
    
    Task: Return ONLY the prize name (e.g., "2026 U.S. Open Package"). 
    Rules: Max 5 words. No sentences. If nothing found, return "No prize".
  `;

  try {
    const result = await getAiClient().models.generateContent({
        model: 'gemini-3.1-flash-lite-preview', 
        contents: prompt
    });
    return result.text ? result.text.trim().replace(/[".]/g, '') : "No prize";
  } catch (e) {
    console.error("Prize extraction failed", e);
    return "No prize";
  }
}

export async function identifyPrizeMapping(schemaRows: any[], sampleResponses: any[] = []): Promise<Project['prizeMapping']> {
  if (!schemaRows.length) return undefined;

  const schemaContext = schemaRows
    .map(r => `ID: ${r['Q#'] || r.QuestionID || r['Question #']}, Text: ${r.QText || r['Question Text'] || r.Text}, Type: ${r.Type || r['Question Type']}`)
    .join('\n');

  const dataContext = sampleResponses.length > 0 
    ? `Sample Data Context (First 5 Rows):\n${safeStringify(sampleResponses.slice(0, 5))}`
    : "";

  const prompt = `
    Analyze the survey schema AND the sample response data to identify the exact column IDs for a prize draw.
    
    CRITICAL: Look at the sample data values to confirm accuracy. 
    1. prizeQuestionId: Question asking for telephone number to enter (usually has '$', 'win', 'draw').
    2. nameQuestionId: Question for first/last name. Look for 'FirstName', 'LastName', 'RecipientFirstName', or 'Name' in columns.
    3. phoneQuestionId: Find the column containing 10-digit numeric strings in the sample data.
    4. emailQuestionId: Look for 'Email' or 'RecipientEmail' in columns or data containing '@'.
    5. locationQuestionId: Question for city or geographic area. Look for 'City', Zip codes, Postal codes, or 'Location' labels.
    6. ageQuestionId: Find columns containing age ranges like '45-54' or 'Under 18' in the data.
    7. genderQuestionId: Find columns containing 'Male', 'Female', or 'Non-Binary' values.

    Return a JSON object with: prizeQuestionId, nameQuestionId, phoneQuestionId, emailQuestionId, locationQuestionId, ageQuestionId, genderQuestionId.
    Only include keys where a match is found. No markdown.
    
    Schema Context:
    ${schemaContext.substring(0, 10000)}

    ${dataContext}
  `;

  try {
    const result = await getAiClient().models.generateContent({
        model: 'gemini-3.1-flash-lite-preview', 
        contents: prompt,
        config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(result.text || "{}");
  } catch (e) {
    console.error("Prize mapping identification with context failed", e);
    return {};
  }
}

/**
 * Uses Gemini AI to semantically map survey questions to canonical benchmarking keys.
 * PHASE 3 UPDATE: Now fully "Blueprint Aware" and structurally constrained.
 */
export const suggestCanonicalMappings = async (
  questions: QuestionDef[], 
  canonicalKeys: CanonicalKey[]
): Promise<Record<string, string>> => {
  
  // Optimization: limit questions context to relevant types to save tokens
  const relevantQuestions = questions.filter(q => 
      ['single', 'multi', 'matrix', 'scale', 'numeric', 'nps'].some(t => q.type.toLowerCase().includes(t))
  );

  // Helper to format key context with blueprint data
  const keysContext = canonicalKeys.map(k => {
      let details = `- ID: ${k.id}, Label: ${k.label}, Type: ${k.expectedType}`;
      
      // Inject Blueprint context if available
      if (k.blueprint) {
          if (k.blueprint.keywords?.length) details += `, Keywords: [${k.blueprint.keywords.join(', ')}]`;
          if (k.blueprint.negativeKeywords?.length) details += `, Negative Keywords: [${k.blueprint.negativeKeywords.join(', ')}]`;
          if (k.blueprint.description) details += `, Description: ${k.blueprint.description}`;
      } else if (k.ruleConfig) {
           // Fallback for legacy
           if (k.ruleConfig.keywords?.length) details += `, Keywords: [${k.ruleConfig.keywords.join(', ')}]`;
           if (k.ruleConfig.negativeKeywords?.length) details += `, Negative Keywords: [${k.ruleConfig.negativeKeywords.join(', ')}]`;
      }
      return details;
  }).join('\n');

  const prompt = `
    Context: You are a survey data expert standardizing different event questionnaires into a shared "Canonical Index".
    
    Target Canonical Keys (Map questions to these IDs based on keywords and description):
    ${keysContext}
    
    Current Project Questions:
    ${relevantQuestions.map(q => {
        let qStr = `- ID: ${q.id}, Type: ${q.type}, Text: "${q.text}"`;
        if (q.choices?.length) qStr += `, Choices: [${q.choices.slice(0, 5).join(', ')}]`;
        if (q.rows?.length) qStr += `, Rows: [${q.rows.slice(0, 5).join(', ')}]`;
        return qStr;
    }).join('\n')}
    
    Task: Identify which Project Questions match which Canonical Keys.
    
    STRICT MAPPING PROTOCOL:
    1. 1:1 MAPPING: Each question can only be mapped to ONE Canonical Key.
    2. NEGATIVE KEYWORD VETO: Scan the question text and choices for any 'Negative Keywords' provided in the keys context. If a restricted word (e.g., "disability", "traffic", "crowd") is found, skip this mapping entirely.
    3. SEMANTIC MATCH: The question must logically align with the 'Description' and 'Keywords' of the Canonical Key.
    4. HONEST EMPTY CELLS: If a question does not strongly match any key based on the above criteria, do NOT include it in the JSON output. Accuracy is more important than coverage.
    5. Return ONLY a valid JSON object: { "QuestionID": "CanonicalKeyID" }
  `;

  try {
    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.1-flash-lite-preview', 
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });
    const text = response.text || "{}";
    const cleanJson = text.replace(/```json|```/g, "").trim();
    return JSON.parse(cleanJson);
  } catch (error) {
    console.warn("Gemini mapping failed, falling back to keywords:", error);
    return {}; 
  }
};

/**
 * PHASE 3 NEW FEATURE: 1:1 Blueprint Validation (Tie Breaker)
 * Asks Gemini to critique a specific match against the Blueprint constraints.
 */
export const validateBlueprintMatch = async (
    question: QuestionDef,
    key: CanonicalKey
): Promise<{ match: boolean; confidence: number; reason: string }> => {
    // Fallback logic to support legacy keys without a blueprint object
    const keywords = key.blueprint?.keywords || key.ruleConfig?.keywords || [];
    const negativeKeywords = key.blueprint?.negativeKeywords || key.ruleConfig?.negativeKeywords || [];
    const description = key.blueprint?.description || key.description || '';
    
    const prompt = `
        I have a survey question and a "Blueprint" definition. 
        Determine if this question is a valid semantic match for the blueprint.

        BLUEPRINT:
        - Label: ${key.label}
        - Category: ${key.category}
        - Description: ${description}
        - Keywords: ${keywords.join(', ') || 'N/A'}
        - Negative Keywords (Must NOT contain): ${negativeKeywords.join(', ') || 'N/A'}

        CANDIDATE QUESTION:
        - Text: "${question.text}"
        - Type: ${question.type}
        - Choices: ${question.choices?.join(', ') || question.columns?.join(', ') || 'None'}

        TASK:
        Critique this match using an absolute exclusion mindset:
        1. VETO CHECK: Does the question text or choices contain any "Negative Keywords"? If yes, result: "match": false.
        2. SEMANTIC CHECK: Does the question logically align with the Blueprint's Description and Keywords?

        Return JSON:
        {
            "match": boolean,
            "confidence": number (0-100),
            "reason": "Short explanation of why it fits or fails."
        }
    `;

    try {
        const response = await getAiClient().models.generateContent({
            model: 'gemini-3.1-flash-lite-preview',
            contents: prompt,
            config: { responseMimeType: 'application/json' }
        });
        
        let text = response.text || "{}";
        text = text.replace(/```json|```/g, "").trim();
        return JSON.parse(text);
    } catch (e) {
        console.error("Blueprint validation failed", e);
        return { match: false, confidence: 0, reason: "AI validation error" };
    }
};

export async function generateRuleFromExamples(examples: string): Promise<Partial<CanonicalKey>> {
  const prompt = `
    You are a Senior Survey Logic Engineer.
    Analyze these example survey questions and extract a generalized "Rule Configuration" to identify similar questions in future datasets.

    **Examples provided by user:**
    "${examples}"

    **CRITICAL DISCRIMINATION TASK:**
    You must generate rules that match the INTENT of the examples while strictly excluding look-alike questions.
    
    **Specific Case: Age vs Tenure**
    - If the examples are about "Age" (e.g., "How old are you?", "Which age range?"), you MUST add Negative Keywords to exclude "Tenure" questions.
    - Tenure questions often look like: "How many years have you been attending?", "How long have you worked here?".
    - Therefore, for "Age" rules, automatically add ["attending", "been", "tenure", "worked", "long"] to 'negativeKeywords'.

    **Task:**
    1. Identify the common "Intent" (Label) and "Category".
    2. Determine the "Expected Output Type" (mean, nps, percentage, text, currency).
    3. Extract "Keywords" (unique words identifying this question).
    4. Extract "Negative Keywords" (words that differentiate it from lookalikes).

    Return JSON:
    {
      "label": "string",
      "category": "string",
      "description": "string",
      "expectedType": "mean" | "nps" | "percentage" | "text" | "currency",
      "blueprint": {
         "keywords": ["string"],
         "negativeKeywords": ["string"],
         "description": "string"
      }
    }
  `;

  try {
    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.1-flash-lite-preview',
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });
    
    let text = response.text || "{}";
    text = text.replace(/```json\n?/g, '').replace(/```/g, '').trim();
    return JSON.parse(text);
  } catch (e) {
    console.error("Rule generation failed", e);
    throw e;
  }
}

/**
 * PHASE 4: BATCH ANALYSIS
 * Analyzes a batch of candidate questions across multiple projects to find the best match for a single Canonical Index.
 */
export const batchAnalyzeIndexCandidates = async (
  indexDef: CanonicalKey, 
  projectCandidates: Record<string, QuestionDef[]>
): Promise<Record<string, string>> => {
  
  // 1. Construct the Context Block
  let candidatesContext = "";
  
  Object.entries(projectCandidates).forEach(([projectId, questions]) => {
    if (questions.length === 0) return;
    
    candidatesContext += `\nPROJECT ID: ${projectId}\n`;
    questions.forEach(q => {
      let qStr = `- Candidate ID: "${q.id}" | Text: "${q.text}" | Type: ${q.type}`;
      if (q.choices && q.choices.length > 0) {
        qStr += ` | Choices: [${q.choices.slice(0, 6).join(', ')}]`;
      }
      candidatesContext += qStr + "\n";
    });
    candidatesContext += "--------------------------------------------------\n";
  });

  if (!candidatesContext) return {};

  const prompt = `
    You are an expert Survey Data Harmonization Analyst.
    
    TASK:
    Map the provided "Candidate Questions" from various projects to the Target Canonical Index.
    
    TARGET INDEX DEFINITION:
    - Label: "${indexDef.label}"
    - Category: "${indexDef.category}"
    - Description: "${indexDef.blueprint?.description || indexDef.description || 'N/A'}"
    - Keywords: [${(indexDef.blueprint?.keywords || []).join(', ')}]
    - Negative Keywords: [${(indexDef.blueprint?.negativeKeywords || []).join(', ')}]
    
    INSTRUCTIONS:
    1. For each PROJECT ID listed below, review its Candidate Questions.
    2. Select the ONE question ID that best matches the Target Index intent.
    3. STRICT VETO: If a candidate contains any "Negative Keywords" or asks about a completely different topic (e.g. "Heritage Event" vs "Ethnic Heritage"), REJECT IT.
    4. SEMANTIC MATCH: The question must logically align with the 'Description' and 'Keywords' of the Target Index.
    5. If NO candidate is a good match for a project, return "None".
    6. Return a single JSON object mapping ProjectID -> QuestionID (or "None").
    
    CANDIDATES BATCH:
    ${candidatesContext}
    
    OUTPUT FORMAT:
    {
      "project_1_id": "Q52",
      "project_2_id": "None",
      "project_3_id": "Q12"
    }
  `;

  try {
    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.1-flash-lite-preview', 
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });
    
    const text = response.text || "{}";
    const cleanJson = text.replace(/```json|```/g, "").trim();
    return JSON.parse(cleanJson);
  } catch (error) {
    console.error("Batch analysis failed", error);
    return {}; 
  }
};

export const batchAnalyzeProjectCandidates = async (
  candidatesBatch: Record<string, QuestionDef[]>, // KeyID -> Candidates
  canonicalKeys: CanonicalKey[]
): Promise<Record<string, string>> => {
  
  // Construct Context Block
  let candidatesContext = "";
  const keysMap = new Map(canonicalKeys.map(k => [k.id, k]));

  Object.entries(candidatesBatch).forEach(([keyId, questions]) => {
    const keyDef = keysMap.get(keyId);
    if (!keyDef || questions.length === 0) return;
    
    candidatesContext += `\nTARGET INDEX: "${keyDef.label}" (ID: ${keyId})\n`;
    candidatesContext += `- Description: "${keyDef.blueprint?.description || keyDef.description || 'N/A'}"\n`;
    candidatesContext += `- Keywords: [${(keyDef.blueprint?.keywords || []).join(', ')}]\n`;
    candidatesContext += `- Negative Keywords: [${(keyDef.blueprint?.negativeKeywords || []).join(', ')}]\n`;
    candidatesContext += `CANDIDATES:\n`;
    
    questions.forEach(q => {
      let qStr = `  - Candidate ID: "${q.id}" | Text: "${q.text}" | Type: ${q.type}`;
      if (q.choices && q.choices.length > 0) {
        qStr += ` | Choices: [${q.choices.slice(0, 6).join(', ')}]`;
      }
      candidatesContext += qStr + "\n";
    });
    candidatesContext += "--------------------------------------------------\n";
  });

  if (!candidatesContext) return {};

  const prompt = `
    You are an expert Survey Data Harmonization Analyst.
    
    TASK:
    Map the provided "Candidate Questions" to their respective "Target Index".
    
    INSTRUCTIONS:
    1. For each TARGET INDEX listed below, review its Candidate Questions.
    2. Select the ONE question ID that best matches the Target Index intent.
    3. STRICT VETO: If a candidate contains any "Negative Keywords" or asks about a completely different topic, REJECT IT.
    4. SEMANTIC MATCH: The question must logically align with the 'Description' and 'Keywords' of the Target Index.
    5. 1:1 MAPPING: Each candidate question ID can only be assigned to ONE Target Index. Do not reuse a Candidate ID.
    6. If NO candidate is a good match for a Target Index, return "None".
    7. Return a single JSON object mapping TargetIndexID -> QuestionID (or "None").
    
    BATCH DATA:
    ${candidatesContext}
    
    OUTPUT FORMAT:
    {
      "index_1_id": "Q52",
      "index_2_id": "None",
      "index_3_id": "Q12"
    }
  `;

  try {
    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.1-flash-lite-preview', 
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });
    
    const text = response.text || "{}";
    const cleanJson = text.replace(/```json|```/g, "").trim();
    return JSON.parse(cleanJson);
  } catch (error) {
    console.error("Batch analysis failed", error);
    return {}; 
  }
};

export async function generateChartSummary(chartContext: string): Promise<string> {
  const prompt = `
    You are an expert data analyst explaining a chart to a non-technical user.
    
    Context:
    - This is a line chart showing "Survey Results by Attendance Day".
    - It visualizes TWO dimensions:
      1. **Attendance Groups (Lines/Series):** The specific day the attendee said they attended (e.g., "Day 1 (Thursday)", "Day 2").
      2. **Submission Dates (X-Axis):** The actual calendar date when they filled out the survey.
    
    Chart Data:
    ${chartContext}

    Task:
    Write a concise, 1-2 sentence summary explaining what this chart reveals. 
    - Explicitly mention that the X-axis shows the **Submission Date**.
    - Explain that the lines separate users by their **Attendance Day**.
    - Mention the date range of submissions.
    
    Tone: Professional, clear, and insightful.
    Example: "This chart visualizes the distribution of survey submissions from [Start Date] to [End Date], broken down by the specific day the respondents attended the event."
  `;

  try {
    const response = await getAiClient().models.generateContent({
      model: 'gemini-3.1-flash-lite-preview',
      contents: prompt,
    });
    return response.text ? response.text.trim() : "";
  } catch (e) {
    console.error("Chart summary generation failed", e);
    return "";
  }
}

export async function autoMapKeywordsToProjects(
    keywords: string[],
    projects: { id: string; name: string; year?: string; surveyLength?: string }[]
): Promise<Record<string, string>> {
    const prompt = `
    You are an intelligent matching assistant.
    I have a list of keywords extracted from a CSV column, and a list of existing project names with their IDs, Years, and Survey Lengths.
    Your task is to match each keyword to the most appropriate project ID based on fuzzy text matching (e.g., keyword "Dallas" matches project "Gallery Event - Dallas 2025").
    
    CRITICAL RULES:
    1. You MUST NOT match a keyword to a project if the project's year does not logically align with the context, though the primary filter should have already handled this.
    2. If no project seems like a good match for a keyword, return null for that keyword.

    Keywords:
    ${safeStringify(keywords)}

    Projects:
    ${safeStringify(projects)}

    Return ONLY a valid JSON object where the keys are the exact keywords, and the values are the matched project IDs (or null).
    Example: { "Dallas": "proj-123", "Miami": "proj-456", "Unknown": null }
    `;

    try {
        const response = await withRetry(() => getAiClient().models.generateContent({
            model: 'gemini-3.1-flash-lite-preview',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
            }
        }));
        const text = response.text;
        if (!text) return {};
        return JSON.parse(text);
    } catch (e) {
        console.error("AI Mapping failed:", e);
        return {};
    }
}

export const harmonizeProjectWithTags = async (
    projectQuestions: QuestionDef[],
    existingKeys: CanonicalKey[],
    projectName: string
) => {
    const client = getAiClient();
    
    // 1. Build the Context
    const contextText = existingKeys.length > 0 
        ? "EXISTING CANONICAL INDEX (MATCH TO THESE FIRST):\n" + 
          existingKeys.map(k => `ID: ${k.id} | Name: ${k.label} | Description: ${k.description || 'N/A'}`).join("\n") + "\n\n" 
        : "NO EXISTING INDEX. STARTING FRESH.\n\n";

    // 2. Build the Payload
    let payloadText = `PROJECT QUESTIONS TO HARMONIZE:\nProject Name: ${projectName}\n`;
    projectQuestions.forEach(q => {
        payloadText += `- Q#: ${q.id} | Type: ${q.type} | Label: ${q.block} | Text: "${q.text}" | Choices: [${(q.choices || []).join(', ')}] | Rows: [${(q.rows || []).join(', ')}]\n`;
    });

    // 3. The Prompt (from your HTML)
    const systemPrompt = `You are an expert Data Scientist and Survey Methodologist. Your task is to match questions from the NEW PROJECT to the "EXISTING CANONICAL INDEX" and apply highly precise semantic tags.
    
    RESPONSE RULES:
    1. Return a JSON array of objects ONLY.
    2. Structure: { "indexId": "5-CHAR-UPPER", "indexName": "Unified Name", "description": "Short description", "matchQNum": "Q#", "tags": ["Category Tag", "Specific Tag"] }
    3. indexId must be exactly 5 uppercase alphanumeric chars. 
    4. REUSE IDs/Names from the "EXISTING CANONICAL INDEX" if the question matches an existing concept.
    5. Create NEW indexId/Names ONLY for questions that do not exist in the current index.
    6. matchQNum: Must be the EXACT Q# from the project data. Ensure NO DUPLICATES.
    7. tags: Generate 2 to 4 HIGHLY ACCURATE context tags based on the TRUE SEMANTIC MEANING of the question.
       - CRITICAL WARNING: Do NOT apply tags based on simple substring matches!
       - Provide a broad categorical tag (e.g., "Demographics", "Event Experience").
       - Provide specific thematic tags.
       - Use standard Title Case formatting.`;

    try {
        const response = await client.models.generateContent({
            model: 'gemini-3.1-flash-lite-preview',
            contents: systemPrompt + "\n\n" + contextText + payloadText,
            config: { responseMimeType: 'application/json' }
        });
        
        let text = response.text || "[]";
        text = text.replace(/```json|```/g, "").trim();
        return JSON.parse(text);
    } catch (error) {
        console.error("AI Harmonization failed:", error);
        throw error;
    }
};

export async function compressTags(tags: string[]): Promise<{ canonicalTag: string, replace: string[] }[]> {
    const prompt = `
      You are an expert Data Scientist and Survey Methodologist.
      Your task is to harmonize and compress similar tags across the system.
      
      Input Tags:
      ${JSON.stringify(tags)}
      
      Instructions:
      1. Identify tags that represent the exact same concept, different wording, or hierarchical levels of the same idea.
      2. Group them together and recommend a single, standardized "Canonical Tag" in Title Case.
      3. Return a JSON array of objects.
      4. Structure: [{ "canonicalTag": "Standardized Name", "replace": ["old tag 1", "old tag 2"] }]
      5. ONLY include groups where multiple tags are merged, or a tag is significantly renamed for clarity. If a tag is fine as is and has no duplicates, omit it from the output.
      
      Here are some strong guidelines for consolidation:
      - "Photo Experience", "Photography" -> "Photography"
      - "Consumer Barriers", "Barrier Analysis" -> "Barriers"
      - "Engagement", "Engagement Timing" -> "Engagement"
      - "Product", "Product Preference" -> "Product Preferences"
      - "Sports Habits", "Sports Interest", "Sports Participation" -> "Sports Participation"
      - "Location", "Location Data" -> "Location"
      - "Motivations", "Fan Motivation" -> "Motivation"
      - "Media Consumption", "Content Consumption" -> "Content Consumption"
      - "Economic Behavior", "Economic Data", "Financial" -> "Financial / Economic"
      - "Evaluation", "Quality Assessment" -> "Evaluation"
      - "Ranking", "Attribute Ranking" -> "Ranking"
      - "Usage", "Amenity Usage" -> "Usage"
      - "Product Preference", "Preferences" -> "Preferences"
      - "Demographics", "Age", "Identity", "International" -> "Demographics" (or keep separate if they are distinct enough, but prefer grouping under Demographics if they are just general demographic markers)
      - "Event Experience", "Facility Experience", "User Experience" -> "Experience"
      - "Navigation", "Infrastructure", "Logistics" -> "Venue Operations"
      - "Queue Latency", "Dwell Time", "Occupancy Metrics" -> "Crowd Metrics"
      - "Behavioral", "Fan Behavior" -> "Fan Behavior"
      - "Psychology", "Psychographics" -> "Psychographics"
      - "Awareness", "Marketing", "Communication", "Information Reach" -> Group logically (e.g. "Communication")
      - "Satisfaction", "NPS", "Sentiment", "Feedback" -> Keep separate as they are different constructs.
      - "Operations", "Staffing", "Safety & Security", "Sanitation", "Technology", "Ticketing" -> Keep separate.
      - "Travel", "Trip Intent", "Attendance" -> Keep separate or group under "Travel".
      - "Research", "Research Recruitment", "Screening", "Survey Mechanics" -> Group under "Research" or "Survey Mechanics".
      
      The main problem is mixed abstraction levels (Metrics, Domains, Behaviors, Survey mechanics, Demographics).
      Detect semantic duplicates, detect hierarchical relationships, recommend canonical tags, and provide a replacement map.
      Be aggressive in harmonization to reduce the total number of tags.
    `;

    try {
        const response = await getAiClient().models.generateContent({
            model: 'gemini-3.1-pro-preview',
            contents: prompt,
            config: { responseMimeType: 'application/json' }
        });
        
        let text = response.text || "[]";
        text = text.replace(/```json|```/g, "").trim();
        return JSON.parse(text);
    } catch (e) {
        console.error("Tag compression failed:", e);
        return [];
    }
}

export async function consolidateIndexes(
    indexes: CanonicalKey[], 
    projectQuestions: Record<string, { id: string, text: string, type: string }[]>
): Promise<{ 
    action: 'merge' | 'update', 
    targetId: string, 
    newLabel?: string, 
    newDescription?: string, 
    mergeIds?: string[] 
}[]> {
    
    let context = "CURRENT INDEXES:\n";
    indexes.forEach(idx => {
        context += `- ID: ${idx.id} | Label: "${idx.label}" | Desc: "${idx.description || idx.blueprint?.description || ''}"\n`;
        // Add mapped questions
        const mappedQs = projectQuestions[idx.id] || [];
        if (mappedQs.length > 0) {
            context += `  Mapped Questions (${mappedQs.length}):\n`;
            mappedQs.slice(0, 5).forEach(q => {
                context += `    - "${q.text}"\n`;
            });
        }
    });

    const prompt = `
      You are an expert Data Scientist and Survey Methodologist.
      Your task is to improve precision and merge duplicate Canonical Indexes.
      
      Context:
      ${context}
      
      Instructions:
      1. Analyze the questions mapped to each index. Evaluate whether the index label actually matches the question content.
      2. If an index is too generic (e.g., "Demographic Profile" for "What is your age?"), recommend a more precise one (e.g., "Age").
      3. Detect multiple indexes representing the same concept (e.g., "Age Demographics", "Participant Age", "Age Group").
      4. Group duplicates together and recommend one unified index.
      5. Return a JSON array of recommended actions.
      
      Action Types:
      - "merge": Merge multiple indexes into one. Provide 'targetId' (the ID to keep), 'mergeIds' (IDs to remove and merge into targetId), 'newLabel' (optional, if renaming target), 'newDescription' (optional).
      - "update": Update an index to be more precise. Provide 'targetId', 'newLabel', 'newDescription'.
      
      Structure:
      [
        { "action": "merge", "targetId": "ID1", "mergeIds": ["ID2", "ID3"], "newLabel": "Unified Name", "newDescription": "..." },
        { "action": "update", "targetId": "ID4", "newLabel": "More Precise Name", "newDescription": "..." }
      ]
      
      ONLY return actions for indexes that actually need merging or updating. Do not return actions for indexes that are fine.
    `;

    try {
        const response = await getAiClient().models.generateContent({
            model: 'gemini-3.1-pro-preview', // Use pro for complex reasoning
            contents: prompt,
            config: { responseMimeType: 'application/json' }
        });
        
        let text = response.text || "[]";
        text = text.replace(/```json|```/g, "").trim();
        return JSON.parse(text);
    } catch (e) {
        console.error("Index consolidation failed:", e);
        return [];
    }
}
