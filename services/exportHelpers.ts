import { QuestionDef, SurveyResponse } from '../types';

// Helper to safely escape CSV fields
export const escapeCSV = (val: any): string => {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

// Check if a question contains PII that should be hidden from AI processing
export const isPIISafe = (q: QuestionDef): boolean => {
    const lowerType = q.type.toLowerCase();
    const isTextOrNumeric = lowerType.includes('verbatim') || 
                            lowerType.includes('text') || 
                            lowerType === 'numeric' || 
                            q.id.endsWith('_TEXT');
    if (isTextOrNumeric) {
        const textLower = q.text.toLowerCase();
        const idLower = q.id.toLowerCase();
        
        const strongKeywords = ['email', 'phone', 'telephone', 'cell number', 'mobile number'];
        if (strongKeywords.some(k => textLower.includes(k) || idLower.includes(k))) return false;
        if (textLower.includes('mobile') || idLower.includes('mobile')) {
            const safeContext = ['app', 'device', 'provider', 'brand', 'experience', 'rating', 'feedback', 'comment', 'other', 'specify', 'use'];
            if (!safeContext.some(safe => textLower.includes(safe) || idLower.includes(safe))) return false;
        }
    }
    return true;
};

// Aggregates standard response counts handling both single and multi-select sub-columns
export const aggregateResponses = (q: QuestionDef, data: SurveyResponse[]) => {
    const counts: Record<string, number> = {};
    (q.choices || []).forEach(c => counts[c] = 0);
    
    const validResponses: SurveyResponse[] = [];
    let baseN = 0;
    const isMulti = q.type.toLowerCase().includes('multi');
    data.forEach(r => {
        let hasAnswer = false;
        const val = String(r[q.id] || '');
        const isMainValid = val && val !== '' && val !== '.empty.' && val !== '.Timeout.' && val !== '.Dropped.';
        
        if (isMainValid) {
            hasAnswer = true;
            val.split(';').forEach(p => {
                const clean = p.trim();
                if (clean) counts[clean] = (counts[clean] || 0) + 1;
            });
        }
        if (isMulti && q.choices) {
             q.choices.forEach((_, i) => {
                const subKey = `${q.id}_${i + 1}`;
                const subVal = String(r[subKey] || '').trim();
                if (subVal && counts[subVal] !== undefined) {
                    if (!isMainValid || !val.includes(subVal)) {
                        counts[subVal]++;
                        hasAnswer = true;
                    }
                }
             });
        }
        if (hasAnswer) {
            baseN++;
            validResponses.push(r);
        }
    });
    return { counts, validResponses, baseN };
};
