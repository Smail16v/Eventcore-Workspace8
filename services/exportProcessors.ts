import { QuestionDef, SurveyResponse, Project } from '../types';
import { getAnalysisResult } from './firebase';
import { fetchFromFirebaseZipCollection, normalizeCode } from './geoService';
import { calculateMean } from './analytics';

export const processGeoData = async (counts: Record<string, number>) => {
    const rawCodes = Object.keys(counts).filter(k => counts[k] > 0);
    if (rawCodes.length === 0) return counts;
    const resolvedMap = await fetchFromFirebaseZipCollection(rawCodes);
    const geoCounts: Record<string, number> = {};
    
    Object.entries(counts).forEach(([code, count]) => {
        if (count === 0) return;
        const norm = normalizeCode(code);
        const rec = resolvedMap[norm];
        if (rec) {
            const country = (rec.country || '').toUpperCase().trim();
            if (country === 'CA' || country === 'CANADA') {
                const key = rec.province || 'Unknown Province';
                geoCounts[key] = (geoCounts[key] || 0) + count;
            } else if (country && country !== 'US' && country !== 'USA' && country !== 'UNITED STATES') {
                const key = 'International';
                geoCounts[key] = (geoCounts[key] || 0) + count;
            } else {
                const key = rec.province || 'Unknown State';
                geoCounts[key] = (geoCounts[key] || 0) + count;
            }
        } else {
            geoCounts['Unknown Location'] = (geoCounts['Unknown Location'] || 0) + count;
        }
    });
    return geoCounts;
};

export const processRankingData = (
    q: QuestionDef, 
    validResponses: SurveyResponse[], 
    isExecutive: boolean, 
    isLight: boolean
): string[][] => {
    const rows: string[][] = [];
    let header = isExecutive ? ['Rank Position', 'Item Name'] 
               : isLight ? ['Rank Position', 'Item Name', 'Weighted Score'] 
               : ['Rank Position', 'Item Name', 'Weighted Score', 'Total Mentions'];
    rows.push(header);
    
    let maxRank = q.maxRank;
    if (!maxRank) {
        let inferredMax = 0;
        validResponses.forEach(resp => {
            const val = String(resp[q.id] || '').trim();
            if (!val || val === '.empty.' || val === '.Timeout.') return;
            val.split(',').forEach(r => {
                const num = parseInt(r.trim(), 10);
                if (!isNaN(num) && num > inferredMax) inferredMax = num;
            });
        });
        maxRank = inferredMax > 0 ? inferredMax : 3;
        if (maxRank > (q.choices || []).length) maxRank = (q.choices || []).length;
    }
    const rankCols = Array.from({ length: maxRank }, (_, i) => String(i + 1));
    const rankingCounts: Record<number, Record<string, number>> = {};
    
    (q.choices || []).forEach((_, i) => {
        rankingCounts[i] = {};
        rankCols.forEach(r => rankingCounts[i][r] = 0);
    });
    validResponses.forEach(resp => {
        const val = String(resp[q.id] || '').trim();
        val.split(',').forEach((rank, itemIdx) => {
            const cleanRank = rank.trim();
            if (rankCols.includes(cleanRank) && rankingCounts[itemIdx]) {
                rankingCounts[itemIdx][cleanRank]++;
            }
        });
    });
    let rankingData = (q.choices || []).map((label, i) => {
        let score = 0, total = 0;
        rankCols.forEach(r => {
            const count = rankingCounts[i][r] || 0;
            score += count * (maxRank! - parseInt(r) + 1);
            total += count;
        });
        return { label, score, total };
    }).sort((a, b) => b.score - a.score);
    if (isExecutive) rankingData = rankingData.slice(0, 3);
    rankingData.forEach((r, idx) => {
        if (isExecutive && r.score === 0) return;
        const rowData = isExecutive ? [String(idx + 1), r.label] : [String(idx + 1), r.label, String(r.score)];
        if (!isLight && !isExecutive) rowData.push(String(r.total));
        rows.push(rowData);
    });
    return rows;
};

export const processVerbatimData = async (
    q: QuestionDef, 
    project: Project, 
    validResponses: SurveyResponse[], 
    verbatimMode: string, 
    isExecutive: boolean, 
    isLight: boolean
): Promise<string[][]> => {
    const rows: string[][] = [];
    if (verbatimMode === 'summary') {
        try {
            if (!project.id) throw new Error("Missing Project ID");
            const analysis = await getAnalysisResult(project.id, q.id);
            if (analysis) {
                rows.push(['--- AI Analysis ---']);
                const overview = analysis.summary || analysis.structuredSummary?.overview;
                if (overview) { rows.push(['Executive Summary:', overview]); rows.push([]); }
                if (analysis.sentiment) {
                    rows.push(['Sentiment:', `Positive: ${analysis.sentiment.positive}%`, `Neutral: ${analysis.sentiment.neutral}%`, `Negative: ${analysis.sentiment.negative}%`]);
                    rows.push([]);
                }
                if (analysis.themes && analysis.themes.length > 0) {
                    let themesToProcess = analysis.themes;
                    if (isExecutive) {
                        themesToProcess = themesToProcess.filter((t: any) => t.count >= 3).sort((a: any, b: any) => b.count - a.count).slice(0, 3);
                    }
                    if (themesToProcess.length > 0) {
                        rows.push((isLight || isExecutive) ? ['Theme', 'Percentage'] : ['Theme', 'Count', 'Percentage']);
                        const totalThemes = analysis.themes.reduce((acc: number, t: any) => acc + t.count, 0);
                        themesToProcess.forEach((t: any) => {
                            const pct = totalThemes > 0 ? ((t.count / totalThemes) * 100).toFixed(1) + '%' : '0.0%';
                            rows.push(isLight || isExecutive ? [t.theme, pct] : [t.theme, String(t.count), pct]);
                        });
                    } else if (!isExecutive) rows.push(['(No themes identified)']);
                } else if (!isExecutive) rows.push(['(No themes identified)']);
            } else if (!isExecutive) rows.push(['(No analysis available)']);
        } catch (e) {
            if (!isExecutive) rows.push(['Error fetching analysis', String(e)]);
        }
    } else {
        rows.push(['Response Text']);
        validResponses.forEach(r => rows.push([String(r[q.id])]));
    }
    return rows;
};

export const processMatrixData = (
    q: QuestionDef, 
    data: SurveyResponse[], 
    rule: any, 
    isExecutive: boolean, 
    isLight: boolean
): string[][] => {
    const rows: string[][] = [];
    const cols = q.columns || [];
    
    let headerRow = (isLight || isExecutive) ? ['Row Option', 'Mean'] : ['Row Option', ...cols, 'Mean'];
    rows.push(headerRow);
    (q.rows || []).forEach((rowLabel, rIdx) => {
        const rowId = `${q.id}_${rIdx + 1}`;
        const rowCounts: Record<string, number> = {};
        cols.forEach(c => rowCounts[c] = 0);
        
        data.forEach(resp => {
            const val = resp[rowId];
            if (val && rowCounts[val] !== undefined) rowCounts[val]++;
        });
        
        const total = Object.values(rowCounts).reduce((a, b) => a + b, 0);
        const avg = rule ? calculateMean(rowCounts, rule) : '-';
        
        if (isExecutive && (!avg || avg === '-')) return;
        const csvRow = [rowLabel];
        if (isLight || isExecutive) {
            csvRow.push(avg || '-');
        } else {
            cols.forEach(c => {
                const pct = total > 0 ? ((rowCounts[c] / total) * 100).toFixed(1) + '%' : '0.0%';
                csvRow.push(`${rowCounts[c]} (${pct})`);
            });
            csvRow.push(avg || '-');
        }
        rows.push(csvRow);
    });
    return rows;
};

export const processStandardData = (
    q: QuestionDef, 
    counts: Record<string, number>, 
    baseN: number, 
    meanVal: any, 
    npsScore: any, 
    isExecutive: boolean, 
    isLight: boolean
): string[][] => {
    const rows: string[][] = [];
    
    if ((isLight || isExecutive) && (meanVal || npsScore !== null)) {
        if (!isExecutive) {
            rows.push(['Metric', 'Value']);
            if (meanVal) rows.push(['Mean Score', meanVal]);
            if (npsScore !== null) rows.push(['NPS Score', `${npsScore > 0 ? '+' : ''}${npsScore}`]);
        }
    } else {
        rows.push((isLight || isExecutive) ? ['Option', 'Percentage'] : ['Option', 'Count', 'Percentage']);
        
        let sortedOptions = Object.entries(counts);
        if (q.choices && q.choices.length > 0) {
            sortedOptions.sort((a, b) => {
                const idxA = q.choices!.indexOf(a[0]);
                const idxB = q.choices!.indexOf(b[0]);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                return idxA !== -1 ? -1 : idxB !== -1 ? 1 : b[1] - a[1];
            });
        } else {
            sortedOptions.sort((a, b) => b[1] - a[1]);
        }
        if (isExecutive) {
            sortedOptions.sort((a, b) => b[1] - a[1]);
            sortedOptions = sortedOptions.slice(0, 3);
        }
        
        sortedOptions.forEach(([opt, count]) => {
            if (count > 0) {
                const pct = baseN > 0 ? ((count / baseN) * 100).toFixed(1) + '%' : '0.0%';
                rows.push(isLight || isExecutive ? [opt, pct] : [opt, String(count), pct]);
            }
        });
    }
    return rows;
};
