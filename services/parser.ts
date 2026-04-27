import Papa from 'papaparse';
import { QuestionDef, SurveyResponse } from '../types';

// Helper to clean HTML from strings and fix Mojibake
export const fixEncoding = (str: string): string => {
    if (!str) return "";
    return str
        .replace(/â€œ/g, '“')
        .replace(/â€\?/g, '”') // Sometimes closing quote appears as ?
        .replace(/â€/g, '”')  // Generic catch
        .replace(/â€™/g, "'")
        .replace(/â€“/g, "–")
        .replace(/â€”/g, "—")
        .replace(/Â/g, "")    // Non-breaking space artifact
        .replace(/â€¦/g, "...");
};

// Helper to clean HTML from strings
export const stripHtml = (html: any): string => {
  if (html === null || html === undefined) return "";
  let clean = String(html)
    .replace(/<[^>]*>?/gm, '') // Remove Tags
    .replace(/&nbsp;/g, ' ')  // Fix entities
    .trim()
    .replace(/\s+/g, ' ');
  return fixEncoding(clean);
};

// Formatter for Question IDs (e.g. Q7_10_TEXT -> Q7OTHER)
export const formatDisplayId = (id: string): string => {
  return id.replace(/_(\d+_)?TEXT$/, 'OTHER').toUpperCase();
};

/**
 * Enhanced Schema Parser:
 * 1. Extracts standard question metadata.
 * 2. Implements a second-pass to detect parent-child verbatim relationships.
 * 3. Normalizes follow-up IDs to {PARENT}_TEXT for UI stacking and AI routing.
 */
export const parseSchemaCsv = (csvText: string): Promise<QuestionDef[]> => {
  return new Promise((resolve) => {
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results: any) => {
        const data = results.data;
        
        // PASS 1: Extract basic structure and preserve original IDs for mapping
        const initialQuestions: any[] = data
          .map((row: any) => {
            const qId = row['Q#'] || row['QuestionID'] || row['Question #'];
            let qText = row['QText'] || row['Question Text'] || row['Text'];
            const typeRaw = (row['Type'] || row['Question Type'] || 'Verbatim');
            
            // Standardize Zip/Postal Labels
            const qTextLower = stripHtml(qText).toLowerCase();
            if (qTextLower === 'zip' || qTextLower === 'zipcode') {
                qText = 'Zip Code';
            } else if (qTextLower === 'postal' || qTextLower === 'postalcode') {
                qText = 'Postal Code';
            }

            // Fix for Matrix questions that are actually Single Choice (no rows)
            const choices = (row['Choices'] || row['Answer Choices'] || '').split(';').map((c: string) => c.trim()).filter(Boolean);
            const rowsArr = (row['Rows'] || '').split(';').map((r: string) => r.trim()).filter(Boolean);
            const colsArr = (row['Columns'] || '').split(';').map((c: string) => c.trim()).filter(Boolean);

            let finalType = typeRaw;
            let finalChoices = choices;
            let finalRows = rowsArr;
            let finalCols = colsArr;

            // Normalize common type variations
            if (finalType.match(/radio|dropdown|select/i)) finalType = 'Single';
            if (finalType.match(/checkbox|multiple/i)) finalType = 'Multi';
            if (finalType.match(/open|text|string/i)) finalType = 'Verbatim';

            // Logic Fix 1: Matrix without rows -> Single
            if (finalType.toLowerCase() === 'matrix' && finalRows.length === 0 && finalCols.length > 0) {
                finalType = 'Single';
                finalChoices = finalCols; 
                finalCols = [];
            }

            // Logic Fix 2: "Info" screens that actually have choices (e.g. Consent/Opt-in)
            // If it's labeled Info but has choices, treat it as Single Choice so metrics appear.
            if (finalType.toLowerCase() === 'info' && finalChoices.length > 0) {
                finalType = 'Single';
            }
            
            let maxRank = undefined;
            if (row['Max']) {
                const parsedMax = parseInt(row['Max'], 10);
                if (!isNaN(parsedMax)) {
                    maxRank = parsedMax;
                }
            }

            return {
              id: qId,
              originalId: qId, // CRITICAL: Preserve for raw data column mapping
              text: stripHtml(qText),
              type: finalType,
              choices: finalChoices,
              rows: finalRows,
              columns: finalCols,
              skipLogic: row['SkipLogic'] || "",
              maxRank: maxRank,
              block: row['BlockName'] || row['Block'] || row['SourceLabel'] || 'General'
            };
          })
          .filter((q: any) => !!q.id);

        // PASS 2: Pattern Recognition for Follow-up Verbatims (e.g., Q22 follows Q21)
        const finalQuestions = initialQuestions.map((q, idx, arr) => {
            if (idx === 0) return q;
            const prevQ = arr[idx - 1];
            
            // Criteria: Type is Verbatim AND SkipLogic links back to the previous question
            const isVerbatim = q.type.toLowerCase().includes('verbatim');
            const logicMatch = q.skipLogic && q.skipLogic.includes(`(${prevQ.originalId} `);
            const labelMatch = q.text.toLowerCase().includes('verbatim') || q.text.toLowerCase().includes('other');

            if (isVerbatim && (logicMatch || labelMatch)) {
                // Force normalization to parent_TEXT to trigger stacking logic in ProjectDashboard
                return { ...q, id: `${prevQ.id}_TEXT` }; 
            }
            return q;
        });
        
        resolve(finalQuestions as QuestionDef[]);
      }
    });
  });
};

// Replace parseResponsesCsv to handle metadata rows
export const parseResponsesCsv = (csvText: string): Promise<SurveyResponse[]> => {
  return new Promise((resolve) => {
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results: any) => {
        let raw = results.data;
        const cleanData = raw.filter((row: any) => {
          const val = row['StartDate'] || row['RecordedDate'] || row['TakeTime'] || row['Start Date'] || row['Recorded Date'];
          if (!val) return false;
          const s = String(val);
          // Ignore Qualtrics JSON metadata rows and Question Text rows
          if (s.includes('{') || s.includes('ImportId') || s === 'Start Date' || s === 'Recorded Date' || row['ResponseId'] === 'Response ID') return false;
          return true;
        });
        resolve(cleanData);
      }
    });
  });
};

// Data Normalization logic
export const normalizeData = (data: SurveyResponse[], questions: QuestionDef[]): SurveyResponse[] => {
  if (!data.length || !questions.length) return data;

  const columns = Object.keys(data[0]);
  const qToColMap: Record<string, string> = {};

  questions.forEach(q => {
    // FIX: Look up raw data columns using the preserved originalId
    const qid = q.originalId || q.id;
    
    // 1. Exact match (Highest Priority)
    // 2. Space/Dot separators
    // 3. Sub-columns (e.g. _1) excluding _TEXT fields to prevent column hijacking
    const match = columns.find(c => c === qid) || 
                  columns.find(c => c.startsWith(qid + " ") || c.startsWith(qid + ".")) ||
                  columns.find(c => c.startsWith(qid + "_") && !c.endsWith("_TEXT"));
                  
    if (match) qToColMap[q.id] = match;
  });

  const indexModeMap: Record<string, boolean> = {};

  questions.forEach(q => {
      const origCol = qToColMap[q.id];
      if (!origCol) return;
      const type = q.type.toLowerCase();
      if (!type.includes('multi') && !type.includes('matrix') && type !== 'single') return;

      const options = (type.includes('matrix') || type.includes('likert')) ? (q.columns || []) : (q.choices || []);
      const len = options.length;
      if (len === 0) return;

      let maxValFound = 0;
      let hasNumeric = false;
      
      // Fix: Scan through data full data to determine pattern.
      // Removed optimization break to handle sparse or mixed datasets correctly.
      for (let i = 0; i < data.length; i++) {
          const val = String(data[i][origCol] || '').trim();
          const lowerVal = val.toLowerCase();
          
          // Skip system values or explicit blanks
          if (!val || lowerVal === '.empty.' || lowerVal === '.timeout.' || lowerVal === '.dropped.' || val === '0') continue;
          
          // Ensure we detect if a question EVER uses numeric indices
          const isNumeric = val.split(/[,;]/).some(p => /^\d+$/.test(p.trim()) && p.trim() !== '0');
          if (isNumeric) {
              hasNumeric = true;
              const parts = val.split(/[,;]/);
              parts.forEach(p => {
                  const cleanP = p.trim();
                  if (cleanP && /^\d+$/.test(cleanP)) {
                      const n = parseInt(cleanP, 10);
                      if (n > maxValFound) maxValFound = n;
                  }
              });
          }
      }

      // FIX: Allow Index Mode if we found numbers AND they fit within the choice range.
      // Removed strict (maxValFound === len) check to allow partial datasets (e.g. nobody picked the last option)
      if (hasNumeric && maxValFound > 0 && maxValFound <= len) {
          indexModeMap[q.id] = true;
      }
  });

  return data.map(row => {
    const newRow: SurveyResponse = { ...row };
    if (row.TakeTime && !row.StartDate) newRow.StartDate = row.TakeTime;
    if (row.Duration && !row['Duration (in seconds)']) newRow['Duration (in seconds)'] = row.Duration;

    questions.forEach(q => {
      const origCol = qToColMap[q.id];
      if (!origCol) return; 

      let val = String(row[origCol] || '').trim();
      const lowerVal = val.toLowerCase();
      const isIndexBased = indexModeMap[q.id];

      // Enhanced dirty data filtering: catch empty comma strings from CSV exports
      if (!val || lowerVal === '.empty.' || lowerVal === '.timeout.' || lowerVal === '.dropped.' || /^[,\s]+$/.test(val)) {
          newRow[q.id] = ""; 
          return;
      }

      const type = q.type.toLowerCase();
      let options = (type.includes('matrix') || type.includes('likert')) ? (q.columns || []) : (q.choices || []);
      const hasZeroLabel = options.some(o => o.trim() === '0');

      // Only discard 0 if '0' is not explicitly one of the question's choices
      if (isIndexBased && val === '0' && !hasZeroLabel) {
          newRow[q.id] = "";
          return;
      }

      if (origCol !== q.id) newRow[q.id] = val;

      // PERFORMANCE & LOGIC FIX: Skip standard multi-normalization for Ranking patterns
      const lowerQText = q.text.toLowerCase();
      const isRankingPattern = lowerQText.includes('rank') || lowerQText.includes('order of preference');
      if (isRankingPattern) {
          return; // Already set above with newRow[q.id] = val;
      }

      const isNumericList = /^[\d$,;\s]+$/.test(val) && /\d/.test(val);
      
      if (isNumericList && (type.includes('multi') || type.includes('matrix') || type === 'single')) {
          const rawParts = val.split(/[,;]/);
          let options = (type.includes('matrix') || type.includes('likert')) ? (q.columns || []) : (q.choices || []);

          const resolveValue = (raw: string): string | null => {
              const clean = raw.replace('$', '').trim();
              if (clean === '') return null;
              
              // 1. ALWAYS try exact text match first (Fixes NPS 0-10 shifting)
              const labelMatch = options.find(o => o.trim() === clean);
              if (labelMatch) return labelMatch;

              // 2. Fallback to index logic
              const idx = parseInt(clean, 10);
              if (isIndexBased) {
                  if (idx === 0) return null; 
                  if (!isNaN(idx) && options[idx - 1] !== undefined) return options[idx - 1];
                  return null;
              }

              if (!isNaN(idx) && idx > 0 && options[idx - 1] !== undefined) return options[idx - 1];
              return null;
          };

          if (type.includes('matrix') || type.includes('likert')) {
              rawParts.forEach((part, rIdx) => {
                  const resolved = resolveValue(part);
                  if (resolved) newRow[`${q.id}_${rIdx + 1}`] = resolved;
              });
          }
          else if (type.includes('multi') || type.includes('multiple')) {
              const selectedLabels: string[] = [];
              rawParts.forEach(part => {
                  const resolved = resolveValue(part);
                  if (resolved) {
                      selectedLabels.push(resolved);
                      const idx = options.indexOf(resolved);
                      if (idx !== -1) newRow[`${q.id}_${idx + 1}`] = resolved;
                  }
              });
              if (selectedLabels.length > 0) newRow[q.id] = selectedLabels.join('; ');
          } 
          else if (type === 'single') {
              for (const part of rawParts) {
                  const resolved = resolveValue(part);
                  if (resolved) { newRow[q.id] = resolved; break; }
              }
          }
      }
    });
    return newRow;
  });
};

// Filter Data Logic
export const filterData = (data: SurveyResponse[], questions: QuestionDef[], filters: Record<string, string[]>): SurveyResponse[] => {
  if (Object.keys(filters).length === 0) return data;

  return data.filter(row => {
    return Object.entries(filters).every(([qId, selectedValues]) => {
      if (selectedValues.length === 0) return true;
      const question = questions.find(q => q.id === qId);
      if (!question) return true;

      if (question.type.toLowerCase().includes('multi') || question.type.toLowerCase().includes('matrix')) {
        const responseKeys = Object.keys(row).filter(k => k.startsWith(qId + '_') || k === qId);
        return responseKeys.some(key => {
            const val = row[key];
            if (!val) return false;
            const parts = val.split(';').map((p: string) => p.trim());
            return selectedValues.some(sv => parts.includes(sv));
        });
      }
      return selectedValues.includes(row[qId]);
    });
  });
};

// Detect Attendee Location Data
const normalizeProvince = (province: string): string => {
    if (!province) return '';
    const clean = province.trim().toLowerCase();
    if (clean.length === 2) return clean.toUpperCase();
    
    const stateMap: Record<string, string> = {
        "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", 
        "california": "CA", "colorado": "CO", "connecticut": "CT", "delaware": "DE", 
        "florida": "FL", "georgia": "GA", "hawaii": "HI", "idaho": "ID", 
        "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS", 
        "kentucky": "KY", "louisiana": "LA", "maine": "ME", "maryland": "MD", 
        "massachusetts": "MA", "michigan": "MI", "minnesota": "MN", "mississippi": "MS", 
        "missouri": "MO", "montana": "MT", "nebraska": "NE", "nevada": "NV", 
        "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", 
        "north carolina": "NC", "north dakota": "ND", "ohio": "OH", "oklahoma": "OK", 
        "oregon": "OR", "pennsylvania": "PA", "rhode island": "RI", "south carolina": "SC", 
        "south dakota": "SD", "tennessee": "TN", "texas": "TX", "utah": "UT", 
        "vermont": "VT", "virginia": "VA", "washington": "WA", "west virginia": "WV", 
        "wisconsin": "WI", "wyoming": "WY",
        "alberta": "AB", "british columbia": "BC", "manitoba": "MB", 
        "new brunswick": "NB", "newfoundland and labrador": "NL", "nova scotia": "NS", 
        "ontario": "ON", "prince edward island": "PE", "quebec": "QC", 
        "saskatchewan": "SK", "northwest territories": "NT", "nunavut": "NU", "yukon": "YT"
    };
    
    return stateMap[clean] || province.trim();
};

// Replace detectGeoColumns to prioritize ZIP over raw IP coordinates
export const detectGeoColumns = (dataRows: any[], questions?: QuestionDef[]): { questions: QuestionDef[], totalRespondents: number } => {
    try {
        if (dataRows.length === 0) return { questions: [], totalRespondents: 0 };
        const headers = Object.keys(dataRows[0]);
        const geoQuestions: QuestionDef[] = [];

        // PRIORITY 1: ZIP / POSTAL CODE
        let zipCol = headers.find(h => {
            const lower = h.toLowerCase();
            return (lower.includes('zip') || lower.includes('postal') || lower.includes('post code')) && !lower.includes('latitude') && !lower.includes('longitude');
        });

        // If not found in headers, check questions array (for Qualtrics where headers are Q1, Q2, etc.)
        if (!zipCol && questions) {
            const zipQuestion = questions.find(q => {
                const lower = q.text.toLowerCase();
                return (lower.includes('zip') || lower.includes('postal') || lower.includes('post code')) && !lower.includes('latitude') && !lower.includes('longitude');
            });
            if (zipQuestion) {
                // Find the column that matches the question ID
                zipCol = headers.find(h => h === zipQuestion.id || h === zipQuestion.originalId || h.startsWith(zipQuestion.id + '_'));
            }
        }

        if (zipCol) {
             const zips: string[] = [];
             dataRows.forEach(row => {
                 const val = row[zipCol!];
                 if (val && typeof val === 'string') {
                     const clean = val.trim();
                     if (clean.length >= 3 && clean.length <= 12 && !clean.includes('{')) zips.push(clean);
                 }
             });
             if (zips.length > 0) {
                 geoQuestions.push({ id: 'GEO_SUMMARY_CARD', text: 'Attendee Locations', type: 'geomap', choices: [], stats: { total: zips.length, responses: zips, chartData: [] } });
                 return { questions: geoQuestions, totalRespondents: dataRows.length }; 
             }
        }

        // PRIORITY 2: DIRECT LAT/LON (Fallback)
        const latCol = headers.find(h => h.toLowerCase().includes('locationlatitude'));
        const lonCol = headers.find(h => h.toLowerCase().includes('locationlongitude'));
        
        if (latCol && lonCol) {
            const geoResponses = dataRows
                .filter((row: any) => row[latCol] && row[lonCol] && !isNaN(parseFloat(row[latCol])))
                .map((row: any) => ({ lat: parseFloat(row[latCol]), lon: parseFloat(row[lonCol]) }));

            if (geoResponses.length > 0) {
                geoQuestions.push({ id: 'GEO_SUMMARY_CARD', text: 'Attendee Locations', type: 'geomap', choices: [], stats: { total: geoResponses.length, responses: [], chartData: [], geoData: geoResponses } });
            }
        }
        return { questions: geoQuestions, totalRespondents: dataRows.length };
    } catch (error) { return { questions: [], totalRespondents: 0 }; }
};
