
import { ProjectMetrics } from '../types';

export const extractProjectMetrics = (rawData: any[], source: string = 'Digivey Source', questionIds: string[] = []): ProjectMetrics => {
  // 1. FILTERING: Match parser.ts strictly
  // Remove Qualtrics metadata header rows (lines 2 and 3 usually contain ImportId or descriptions)
  const data = rawData.filter((row: any) => {
    const val = row['StartDate'] || row['RecordedDate'] || row['TakeTime'];
    if (!val) return false;
    const s = String(val);
    // Strict exclusion of metadata rows
    return !s.includes('Date') && !s.includes('{') && !s.includes('ImportId');
  });

  // 2. VALIDATION: Ensure entries have parsable timestamps (Matches 'Survey Results by Day' logic)
  const validDatedEntries = data.filter(r => {
    const val = r.TakeTime || r.StartDate || r.RecordedDate;
    if (!val) return false;
    const d = new Date(val);
    return !isNaN(d.getTime());
  });

  const total = validDatedEntries.length;

  if (total === 0) {
    return {
      onlinePercent: 0,
      onsitePercent: 0,
      dateRange: '-',
      avgDuration: '0m 0s',
      engagement: '0.0 Qs',
      surveyLength: '0 Questions',
      progressPercent: 0,
      totalRespondents: 'n = 0',
      source,
      totalDays: '0 days'
    };
  }

  // 3. FIELDWORK DURATION
  const uniqueDays = new Set<string>();
  validDatedEntries.forEach(r => {
    const d = new Date(r.TakeTime || r.StartDate || r.RecordedDate);
    uniqueDays.add(d.toLocaleDateString('en-US')); 
  });
  const totalDays = `${uniqueDays.size} days`;

  // 4. ENGAGEMENT: Normalized Methodology
  // Iterate strictly through the Schema IDs (questionIds) to simulate Dashboard logic.
  // Count 1 answer per QuestionID if ANY valid data is found.
  let totalAnswers = 0;
  const headers = rawData.length > 0 ? Object.keys(rawData[0]) : [];

  validDatedEntries.forEach(r => {
    let respondentAnswerCount = 0;
    
    questionIds.forEach(qid => {
      let isAnswered = false;

      // A. Exact Match Check (Single Choice, Text, Numeric)
      // If the column exists directly, we take its value literally.
      const directVal = String(r[qid] || '').trim();
      
      // Helper: Strict Exclusion List from Dashboard Logic
      // Updated to exclude comma-only strings (dirty CSV data)
      const isValid = (v: string) => 
        v && v !== '' && v !== '.empty.' && v !== '.Timeout.' && v !== '.Dropped.' && !/^[,\s]+$/.test(v);

      if (isValid(directVal)) {
        isAnswered = true;
      } 
      // B. Sub-column Check (Multi-Select, Matrix)
      // If no direct value, check for sub-columns (e.g. Q1_1, Q1_2).
      // CRITICAL: In sub-columns, we MUST ignore '0' because it usually means "Not Selected" in raw data.
      // The Dashboard normalizes these '0's to empty strings, so we must emulate that here.
      else {
        // Find headers that belong to this question ID (Prefix match)
        const subKeys = headers.filter(h => 
          h.startsWith(qid + "_") || 
          h.startsWith(qid + " ") || 
          h.startsWith(qid + ".")
        );

        if (subKeys.length > 0) {
          const hasValidSubValue = subKeys.some(key => {
            const val = String(r[key] || '').trim();
            // Logic: Must be valid AND not '0' (Binary 'Unchecked')
            return isValid(val) && val !== '0';
          });
          if (hasValidSubValue) isAnswered = true;
        }
      }

      if (isAnswered) {
        respondentAnswerCount++;
      }
    });
    totalAnswers += respondentAnswerCount;
  });
  
  const engagement = `${(totalAnswers / total).toFixed(1)} Qs`;

  // 5. METRICS (Duration & Length)
  let totalSeconds = 0;
  let durationCount = 0;
  validDatedEntries.forEach(r => {
    const val = r.Duration || r['Duration (in seconds)'];
    const d = parseFloat(val);
    if (!isNaN(d)) { 
      totalSeconds += d; 
      durationCount++; 
    }
  });
  const avgSec = durationCount ? totalSeconds / durationCount : 0;
  const avgDuration = `${Math.floor(avgSec / 60)}m ${Math.round(avgSec % 60)}s`;

  let maxQ = 0;
  headers.forEach(k => {
    const match = k.match(/^Q(\d+)/);
    if (match) maxQ = Math.max(maxQ, parseInt(match[1]));
  });
  const surveyLength = `${maxQ > 0 ? maxQ : questionIds.length} Questions`;

  // Sort by time
  validDatedEntries.sort((a, b) => {
    const getT = (r: any) => new Date(r.TakeTime || r.StartDate || r.RecordedDate).getTime();
    return getT(a) - getT(b);
  });

  const getDate = (r: any) => new Date(r.TakeTime || r.StartDate || r.RecordedDate);
  const fmt = (d: Date) => d.toLocaleString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    hour: 'numeric', 
    minute: '2-digit' 
  });
  
  const startStr = fmt(getDate(validDatedEntries[0]));
  const endStr = fmt(getDate(validDatedEntries[total-1]));
  const dateRange = `${startStr} - ${endStr}`;

  // Online vs Onsite Logic
  let onlineCount = 0;
  validDatedEntries.forEach(r => {
    // UPDATED: Now primarily checks 'ECSFolder' for 'DWL' as per the latest specification.
    // Also checks 'SystemID' for backward compatibility.
    const folderId = String(r.ECSFolder || r.SystemID || '');
    const status = String(r.Status || '');
    
    if (folderId === 'DWL' || (status !== "" && status !== 'Offline')) {
      onlineCount++;
    }
  });

  return {
    onlinePercent: Math.round((onlineCount / total) * 100),
    onsitePercent: Math.round(((total - onlineCount) / total) * 100),
    dateRange,
    avgDuration,
    engagement,
    surveyLength,
    progressPercent: 0,
    totalRespondents: `n = ${total.toLocaleString()}`,
    source,
    totalDays
  };
};
