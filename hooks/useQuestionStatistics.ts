
import { useMemo } from 'react';
import { QuestionDef, SurveyResponse, Project, CardLayoutConfig } from '../types';
import { calculateMean } from '../services/analytics';
import { SURVEY_DAY_ID, TIME_OF_DAY_ID } from './useProjectData';

const OVERLAY_COLORS = ['#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#eab308', '#f43f5e'];

const IGNORED_LABELS = new Set([
  "too early to say",
  "too early to tell",
  "n/a",
  "not applicable",
  "don't know"
]);

export const calculateQuestionStatistics = (
  question: QuestionDef,
  data: SurveyResponse[],
  layoutConfig?: CardLayoutConfig,
  meansTable?: Project['meansTable'],
  allQuestions?: QuestionDef[]
) => {
  const { id, text, type, choices, rows, columns } = question;
  const lowerType = type.toLowerCase();
  const authoritativeRule = meansTable ? meansTable[id] : undefined;
  
  const lowerText = text.toLowerCase();
  const isTopNRanking = (lowerText.includes('rank') || lowerText.includes('order of preference')) && !lowerType.includes('matrix') && choices.length > 0;

  const isSurveyDay = id === SURVEY_DAY_ID;
  const isTimeOfDay = id === TIME_OF_DAY_ID;

    // --- TIME-SERIES OVERLAY ENGINE (SURVEY DAY / TIME OF DAY SPECIFIC) ---
    if (isSurveyDay || isTimeOfDay) {
        const overlayId = layoutConfig?.overlayQuestionId;

        // CONDITION 1: NO OVERLAY (--None--)
        if (!overlayId || overlayId === '--None--') {
            const counts: Record<string, number> = {};
                choices.forEach(c => counts[c] = 0);
                
                data.forEach(row => {
                    const val = String(row[id] || '').trim();
                    if (val && counts[val] !== undefined) {
                        counts[val]++;
                    }
                });

                const chartData = choices.map(c => ({
                    name: c,
                    value: counts[c],
                    pct: data.length > 0 ? ((counts[c] / data.length) * 100).toFixed(1) : "0.0",
                    filterArg: c
                }));

                return {
                    type: 'chart',
                    chartData,
                    total: data.length,
                    mode: 'simple_timeseries'
                };
            }

            // CONDITION 2: OVERLAY SELECTED
            const overlayQuestion = allQuestions?.find(q => q.id === overlayId);
            const overlayChoices = overlayQuestion?.choices || [];
            
            const groups: Record<string, { label: string, minIdx: number, count: number, dailyCounts: Record<string, number> }> = {};
            
            // Pre-populate groups with overlay choices
            overlayChoices.forEach(c => {
                groups[c] = { label: c, minIdx: 999, count: 0, dailyCounts: {} };
            });

            data.forEach(row => {
                const dayLabel = String(row[id] || '').trim();
                const groupVal = String(row[overlayId] || '').trim();
                
                if (!dayLabel || !groupVal) return;
                
                // If the group wasn't in choices, add it dynamically
                if (!groups[groupVal]) {
                    groups[groupVal] = { label: groupVal, minIdx: 999, count: 0, dailyCounts: {} };
                }
                
                const g = groups[groupVal];
                g.count++;
                
                const dayIdx = choices.indexOf(dayLabel);
                if (dayIdx !== -1 && dayIdx < g.minIdx) {
                    g.minIdx = dayIdx;
                }
                
                g.dailyCounts[dayLabel] = (g.dailyCounts[dayLabel] || 0) + 1;
            });

            // Sort groups by minIdx, then by count (descending)
            const sortedGroups = Object.values(groups).sort((a, b) => {
                if (a.minIdx !== b.minIdx) return a.minIdx - b.minIdx;
                return b.count - a.count;
            });

            const tableData = sortedGroups.map((g, i) => ({
                name: g.label,
                value: g.count,
                pct: data.length > 0 ? ((g.count / data.length) * 100).toFixed(1) : "0.0",
                filterArg: g.label
            }));

            const chartSeries = sortedGroups.map((g, i) => {
                const dataPoints = choices.map((dayLabel, dayIdx) => {
                    if (dayIdx < g.minIdx && g.count > 0) return null;
                    return g.dailyCounts[dayLabel] || 0;
                });

                return {
                    name: g.label,
                    data: dataPoints,
                    visible: true,
                    color: OVERLAY_COLORS[i % OVERLAY_COLORS.length]
                };
            });

            return {
                type: 'chart',
                chartData: tableData,
                chartSeries,
                chartCategories: choices,
                total: data.length,
                mode: 'overlay_dimension'
            };
    }

    if (lowerType === 'info') return { type: 'info', total: 0, count: 0 };
    
    if (isTopNRanking) {
        // Updated Ranking Logic: Focus on Top N (default 3, or inferred from data)
        let maxRank = question.maxRank;
        if (!maxRank) {
            let inferredMax = 0;
            data.forEach(resp => {
                const val = String(resp[id] || '').trim();
                if (!val || val === '.empty.' || val === '.Timeout.') return;
                const ranks = val.split(',');
                ranks.forEach(r => {
                    const num = parseInt(r.trim(), 10);
                    if (!isNaN(num) && num > inferredMax) {
                        inferredMax = num;
                    }
                });
            });
            maxRank = inferredMax > 0 ? inferredMax : 3;
            if (maxRank > choices.length) maxRank = choices.length;
        }

        const rankCols = Array.from({ length: maxRank }, (_, i) => String(i + 1)); 
        const rankingCounts: Record<number, Record<string, number>> = {}; 
        
        choices.forEach((_, i) => {
            rankingCounts[i] = {};
            rankCols.forEach(r => rankingCounts[i][r] = 0);
        });

        data.forEach(resp => { 
            const val = String(resp[id] || '').trim(); 
            if (!val || val === '.empty.' || val === '.Timeout.') return; 
            const ranks = val.split(','); 
            ranks.forEach((rank, itemIdx) => { 
                const cleanRank = rank.trim(); 
                if (rankCols.includes(cleanRank) && rankingCounts[itemIdx]) {
                    rankingCounts[itemIdx][cleanRank]++; 
                }
            }); 
        });

        const rankingData = choices.map((label, i) => { 
            const counts = rankingCounts[i]; 
            
            let totalScore = 0;
            let totalRespondents = 0;
            const calcParts: string[] = [];
            
            const rankData: any = { name: label };
            
            rankCols.forEach(r => {
                const count = counts[r] || 0;
                rankData[r] = count;
                const weight = maxRank - parseInt(r) + 1;
                totalScore += count * weight;
                totalRespondents += count;
                calcParts.push(`(${count}×${weight})`);
            });

            rankData.total = totalRespondents;
            rankData.score = totalScore;
            rankData.calculation = calcParts.join(' + ');
            
            return rankData;
        });

        // Sort by Score Descending
        rankingData.sort((a, b) => b.score - a.score);

        // Assign Final Rank Position
        const finalRanking = rankingData.map((row, idx) => ({
            ...row,
            rankPosition: idx + 1,
            // Suffix logic (1st, 2nd, 3rd)
            rankLabel: (idx + 1) === 1 ? '1st' : (idx + 1) === 2 ? '2nd' : (idx + 1) === 3 ? '3rd' : `${idx + 1}th`
        }));

        return { 
            type: 'ranking', 
            chartData: finalRanking, 
            total: data.filter(r => {
                const val = String(r[id] || '');
                return rankCols.some(col => val.includes(col));
            }).length, 
            columns: rankCols,
            maxRank: maxRank
        };
    }

    if (lowerType.includes('verbatim') || lowerType.includes('text') || lowerType === 'numeric' || id.includes('_TEXT') || id.includes('OTHER') || lowerType === 'itemselectionlist') { const valid = data.map(r => r[id]).filter(v => v && v.trim().length > 0); return { type: 'text', total: valid.length, count: valid.length, responses: valid }; }
    
    if (lowerType.includes('matrix')) {
      const rowIds = (rows || []).map((_, idx) => `${id}_${idx + 1}`); 
      let cols = columns || [];
      // Filter out ignored columns
      cols = cols.filter(c => !IGNORED_LABELS.has(c.toLowerCase().trim()));
      
      cols = [...cols].sort((a, b) => {
        const labelA = a.toLowerCase().trim();
        const labelB = b.toLowerCase().trim();
        if (labelA === "too early to tell") return 1;
        if (labelB === "too early to tell") return -1;
        return 0;
      });

      if (rowIds.length === 0) { 
          const scaleCounts: Record<string, number> = {}; 
          const scaleLabels = (cols && cols.length > 0) ? cols : ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]; 
          scaleLabels.forEach(label => scaleCounts[label] = 0); 
          data.forEach(r => { const val = String(r[id] || '').trim(); if (val && scaleCounts[val] !== undefined) scaleCounts[val]++; }); 
          const totalBase = Object.values(scaleCounts).reduce((a, b) => a + b, 0); 
          return { type: 'chart', chartData: scaleLabels.map(l => ({ name: l, value: scaleCounts[l], pct: totalBase > 0 ? ((scaleCounts[l] / totalBase) * 100).toFixed(1) : "0.0" })), total: totalBase, mean: authoritativeRule ? calculateMean(scaleCounts, authoritativeRule) : null }; 
      }
      const matrixData = (rows || []).map((rowLabel, idx) => { const rowId = rowIds[idx]; const rowCounts: Record<string, number> = {}; cols.forEach(c => rowCounts[c] = 0); data.forEach(resp => { const val = resp[rowId]; if (val && rowCounts[val] !== undefined) rowCounts[val]++; }); const average = authoritativeRule ? calculateMean(rowCounts, authoritativeRule) : null; const total = Object.values(rowCounts).reduce((a, b) => a + b, 0); return { name: rowLabel, ...rowCounts, average, total }; }); let totalBase = 0; data.forEach(r => { let answered = false; rowIds.forEach(rid => { if (r[rid]) answered = true; }); if (answered) totalBase++; }); return { type: 'matrix', chartData: matrixData, total: totalBase, columns: cols };
    }

    const counts: Record<string, number> = {};
    choices.forEach(c => counts[c] = 0); 
    let uniqueRespondentBase = 0;

    data.forEach(row => { 
        let respondentHasAnswer = false;
        const primaryVal = String(row[id] || '');
        if (primaryVal) {
            primaryVal.split(';').forEach(v => {
                const vt = v.trim();
                if (IGNORED_LABELS.has(vt.toLowerCase())) return;
                if (counts[vt] === undefined) counts[vt] = 0;
                counts[vt]++; 
                respondentHasAnswer = true;
            });
        }
        choices.forEach((_, i) => {
            const subKey = `${id}_${i + 1}`;
            if (row[subKey] && counts[row[subKey]] !== undefined) {
                if (!primaryVal.includes(String(row[subKey]))) {
                    if (IGNORED_LABELS.has(String(row[subKey]).toLowerCase().trim())) return;
                    counts[row[subKey]]++;
                    respondentHasAnswer = true;
                }
            }
        });
        if (respondentHasAnswer) uniqueRespondentBase++;
    });

    const finalMean = authoritativeRule ? calculateMean(counts, authoritativeRule) : null;
    let npsScore = null; let npsBreakdown = null; const isLikelyNPS = (authoritativeRule?.protocol === 'nps') || (text.toLowerCase().includes('recommend') && choices.some(c => c.includes('10')));
    if (isLikelyNPS) { 
        let promoter = 0; let passive = 0; let detractor = 0; let totalNps = 0; 
        Object.entries(counts).forEach(([label, count]) => { 
            let val: number | undefined; 
            if (authoritativeRule?.weights && typeof authoritativeRule.weights[label] === 'number') { 
                val = authoritativeRule.weights[label]; 
            } else { 
                const match = label.match(/^(\d+)/); 
                if (match) val = parseInt(match[1]); 
            } 
            if (val !== undefined) { 
                totalNps += count; 
                if (val >= 9) promoter += count; 
                else if (val >= 7) passive += count; 
                else detractor += count; 
            } 
        }); 
        if (totalNps > 0) { 
            const promoterPct = Math.round((promoter / totalNps) * 100);
            const passivePct = Math.round((passive / totalNps) * 100);
            const detractorPct = Math.round((detractor / totalNps) * 100);
            
            // Derive NPS score from the rounded percentages so the UI math always adds up perfectly
            npsScore = promoterPct - detractorPct; 
            
            npsBreakdown = { 
                promoterPct, 
                passivePct, 
                detractorPct 
            }; 
        } 
    }
    
    let chartData = Object.entries(counts)
        .filter(([name]) => !IGNORED_LABELS.has(name.toLowerCase().trim()))
        .map(([name, value]) => ({ 
            name, 
            value, 
            pct: uniqueRespondentBase > 0 ? ((value / uniqueRespondentBase) * 100).toFixed(1) : "0.0" 
        }));
    
    const isScaleLike = isLikelyNPS || authoritativeRule?.isScale || lowerType === 'scale'; 
    
    // Priority Sort: Schema Order (Choices) -> Scale Logic -> Count Descending
    if (choices && choices.length > 0) {
        chartData.sort((a, b) => {
            const idxA = choices.indexOf(a.name);
            const idxB = choices.indexOf(b.name);
            
            // Both are defined choices: sort by index
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            
            // One is defined, one is not (e.g. dynamic/other): defined comes first
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            
            // Both undefined: sort by count desc
            return b.value - a.value;
        });
    } else if (isScaleLike) { 
        chartData.sort((a, b) => { 
            const getNum = (str: string) => { 
                if (authoritativeRule?.weights && typeof authoritativeRule.weights[str] === 'number') return authoritativeRule.weights[str]; 
                const m = str.match(/^(\d+)/); 
                return m ? parseInt(m[1]) : -1; 
            }; 
            return getNum(a.name) - getNum(b.name); 
        }); 
    } else {
        chartData.sort((a, b) => {
            const labelA = a.name.toLowerCase().trim();
            const labelB = b.name.toLowerCase().trim();
            if (labelA === "too early to tell") return 1;
            if (labelB === "too early to tell") return -1;
            if (b.value !== a.value) return b.value - a.value;
            return labelA.localeCompare(labelB);
        });
    }

    return { type: 'chart', chartData, total: uniqueRespondentBase, mean: finalMean, npsScore, npsBreakdown };
};

export const useQuestionStatistics = (
  question: QuestionDef,
  data: SurveyResponse[],
  layoutConfig?: CardLayoutConfig,
  meansTable?: Project['meansTable'],
  allQuestions?: QuestionDef[]
) => {
  return useMemo(() => {
    return calculateQuestionStatistics(question, data, layoutConfig, meansTable, allQuestions);
  }, [question, data, layoutConfig, meansTable, allQuestions]);
};
