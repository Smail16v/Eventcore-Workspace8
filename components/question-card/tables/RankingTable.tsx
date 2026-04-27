import React, { useMemo } from 'react';
import { QuestionDef } from '../../../types';
import { Trophy, Info } from 'lucide-react';
import { ComparisonProjectData } from '../../ComparisonView';
import { calculateQuestionStatistics } from '../../../hooks/useQuestionStatistics';
import { ProjectIdentityBadge } from '../../ProjectIdentityBadge';

const normalizeChoiceName = (name: string) => {
    if (!name) return '';
    let clean = String(name).replace(/^[0-9]+[\.\-\s\)]+/, '').trim().toLowerCase();
    if (clean === 'shopping only') return 'shopping';
    return clean;
};

const alignChoice = (activeName: string, activeQ: any, cpQ?: any) => {
    if (!cpQ) return { expectedName: activeName, numericValue: null };
    
    let index = -1;
    if (activeQ.rows && activeQ.rows.length > 0) {
        index = activeQ.rows.findIndex((r: string) => r === activeName || normalizeChoiceName(r) === normalizeChoiceName(activeName));
        if (index !== -1 && cpQ.rows && cpQ.rows[index]) {
            return { expectedName: cpQ.rows[index], numericValue: String(index + 1) };
        }
    } else if (activeQ.choices && activeQ.choices.length > 0) {
        index = activeQ.choices.findIndex((c: string) => c === activeName || normalizeChoiceName(c) === normalizeChoiceName(activeName));
        if (index !== -1 && cpQ.choices && cpQ.choices[index]) {
            return { expectedName: cpQ.choices[index], numericValue: String(index + 1) };
        }
    }
    return { expectedName: activeName, numericValue: null };
};

interface RankingTableProps {
    question: QuestionDef;
    stats: any;
    isDarkMode: boolean;
    comparisonMode?: boolean;
    comparisonProjectsData?: ComparisonProjectData[];
    projectLogoUrl?: string;
    activeProjectYear?: string;
    identityDisplayMode?: 'logo' | 'year' | 'both';
    projectName?: string;
    hiddenProjectIds?: string[];
    onToggleVisibility?: (projectId: string) => void;
    activeProjectId?: string;
    deltaBaselineId?: string | null;
    onSetDeltaBaseline?: (projectId: string | null) => void;
    activeFilters?: string[];
    onToggleFilter?: (value: string) => void;
    activeProjectMapping?: Record<string, string>;
    onShowProtocol?: () => void;
    authoritativeRule?: any;
}

export const RankingTable: React.FC<RankingTableProps> = ({ 
    question, 
    stats, 
    isDarkMode, 
    comparisonMode = false, 
    comparisonProjectsData = [], 
    projectLogoUrl, 
    activeProjectYear,
    identityDisplayMode = 'logo',
    projectName,
    hiddenProjectIds = [],
    onToggleVisibility,
    activeProjectId,
    deltaBaselineId = null,
    onSetDeltaBaseline,
    activeFilters = [],
    onToggleFilter,
    activeProjectMapping,
    onShowProtocol,
    authoritativeRule
}) => {
    const isDeltaMode = !!deltaBaselineId;
    // Use chartData from stats, which is already processed and sorted
    const rankingData = stats.chartData || [];

    // Calculate stats for comparison projects
    const comparisonStats = useMemo(() => {
        if (!comparisonMode || !comparisonProjectsData.length) return [];
        const canonicalKeyId = activeProjectMapping ? activeProjectMapping[question.id] : null;

        return comparisonProjectsData
            .filter(cp => cp.project.id && !hiddenProjectIds.includes(cp.project.id))
            .map(cp => {
                let cpQuestion: any | undefined;
                const hasCanonicalMapping = cp.project.canonicalMapping && Object.keys(cp.project.canonicalMapping).length > 0;

                // Priority 1: Canonical Mapping
                if (hasCanonicalMapping && canonicalKeyId) {
                    const cpLocalId = Object.keys(cp.project.canonicalMapping!).find(
                        localId => cp.project.canonicalMapping![localId] === canonicalKeyId
                    );
                    if (cpLocalId) cpQuestion = cp.questions.find(q => q.id === cpLocalId);
                } 
                // Priority 2: Fallback Exact ID
                if (!cpQuestion) cpQuestion = cp.questions.find(q => q.id === question.id);

                if (!cpQuestion) return { project: cp.project, stats: null, question: null };
                
                const cpStats = calculateQuestionStatistics(cpQuestion, cp.enrichedResponses, undefined, cp.project.meansTable, cp.questions);
                return { project: cp.project, stats: cpStats, question: cpQuestion };
            });
    }, [comparisonMode, comparisonProjectsData, question, hiddenProjectIds, activeProjectMapping]);

    const getBaselineValue = (rowName: string) => {
        if (!deltaBaselineId) return null;
        if (deltaBaselineId === activeProjectId) {
            const row = rankingData.find((r: any) => r.name === rowName);
            return row ? row.rankPosition : null;
        }
        const baselineProject = comparisonStats.find(cs => cs.project.id === deltaBaselineId);
        if (baselineProject && baselineProject.question) {
            const { expectedName, numericValue } = alignChoice(rowName, question, baselineProject.question);
            const row = baselineProject.stats?.chartData?.find((r: any) => 
                r.name === expectedName || 
                normalizeChoiceName(r.name) === normalizeChoiceName(expectedName) ||
                normalizeChoiceName(r.name) === normalizeChoiceName(rowName) ||
                (numericValue !== null && String(r.name) === numericValue) ||
                (numericValue !== null && String(r.name) === String(numericValue + ".0"))
            ) as any;
            return row ? row.rankPosition : null;
        }
        return null;
    };

    const maxRank = stats.maxRank || question.maxRank || 3;
    const rankCols = Array.from({ length: maxRank }, (_, i) => String(i + 1));

    const getTrophyColor = (rank: number) => {
        if (rank === 1) return "text-yellow-500";
        if (rank === 2) return "text-slate-400";
        if (rank === 3) return "text-amber-700";
        return "text-slate-300";
    };

    return (
        <div className="w-full overflow-x-auto">
            <table className={`w-full text-sm text-left border-collapse ${comparisonMode ? 'table-fixed' : ''}`} style={{ minWidth: comparisonMode ? `max(100%, ${200 + maxRank * 96 + (comparisonStats.length + 1) * 120}px)` : '700px' }}>
                <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                        <th className={`py-4 pl-4 pr-4 font-bold text-slate-700 dark:text-slate-300 uppercase text-[10px] text-left align-bottom ${comparisonMode ? 'w-[200px]' : 'w-1/3'}`}>Choices</th>
                        {/* Dynamic Rank Headers */}
                        {!comparisonMode && rankCols.map(r => (
                            <th key={r} className={`py-4 px-2 text-center w-24 align-top transition-all duration-300 opacity-100`}>
                                <div className="flex flex-col items-center gap-2">
                                    <Trophy className={`w-5 h-5 ${getTrophyColor(parseInt(r))}`} />
                                    <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Rank {r}</span>
                                </div>
                            </th>
                        ))}
                        
                        {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                            <th 
                                className={`${!comparisonMode ? 'w-24' : ''} py-4 px-2 font-black text-brand-600 dark:text-brand-400 text-center uppercase text-[10px] align-bottom transition-all duration-300 opacity-100`}
                            >
                                <div className={`flex flex-col items-center justify-center gap-1 ${!comparisonMode ? 'cursor-pointer group' : ''}`} onClick={!comparisonMode ? onShowProtocol : undefined}>
                                    {comparisonMode && (
                                        <div 
                                            className={`relative p-1.5 rounded-lg transition-all cursor-pointer ${deltaBaselineId === activeProjectId ? 'bg-purple-50 dark:bg-purple-900/20 ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-slate-900' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                                            onDoubleClick={() => activeProjectId && onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === activeProjectId ? null : activeProjectId)}
                                            title={deltaBaselineId === activeProjectId ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                        >
                                            <ProjectIdentityBadge 
                                                mode={identityDisplayMode}
                                                logoUrl={projectLogoUrl}
                                                projectName={projectName || "Main Project"}
                                                year={activeProjectYear}
                                                imageClassName="h-7 w-auto object-contain hover:scale-110 transition-transform"
                                            />
                                        </div>
                                    )}
                                    <div className="flex items-center gap-1 mt-0.5">
                                        <span className="text-[10px] text-slate-400 font-medium tracking-wider">Overall Rank</span>
                                        {!comparisonMode && authoritativeRule && (<Info className="w-3.5 h-3.5 text-blue-500/70 dark:text-blue-400/70 group-hover:opacity-80 transition-opacity" />)}
                                    </div>
                                </div>
                            </th>
                        )}

                        {comparisonMode && comparisonStats.map((cs, i) => {
                            const pid = cs.project.id;
                            if (!pid) return null;
                            return (
                                <th 
                                    key={i} 
                                    className={`py-4 px-2 font-black text-brand-600 dark:text-brand-400 text-center uppercase text-[10px] align-bottom transition-all duration-300 opacity-100`}
                                >
                                    <div className="flex flex-col items-center gap-1">
                                        <div 
                                            className={`relative p-1.5 rounded-lg transition-all cursor-pointer ${deltaBaselineId === pid ? 'bg-purple-50 dark:bg-purple-900/20 ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-slate-900' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                                            onDoubleClick={() => onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === pid ? null : pid)}
                                            title={deltaBaselineId === pid ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                        >
                                            <ProjectIdentityBadge
                                                mode={identityDisplayMode}
                                                logoUrl={cs.project.logoUrl}
                                                projectName={cs.project.name}
                                                year={cs.project.year}
                                                imageClassName="h-7 w-auto object-contain hover:scale-110 transition-transform"
                                            />
                                        </div>
                                        <div className="flex items-center gap-1 mt-0.5">
                                            <span className="text-[10px] text-slate-400 font-medium tracking-wider">Overall Rank</span>
                                        </div>
                                    </div>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rankingData.map((row: any) => {
                        const totalVotes = row.total || 1;
                        const isActive = activeFilters.includes(row.filterArg || row.name);

                        return (
                            <tr 
                                key={row.name} 
                                onClick={() => onToggleFilter && onToggleFilter(row.filterArg || row.name)}
                                className={`cursor-pointer transition-colors ${isActive ? 'bg-accent-50 dark:bg-accent-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                            >
                                <td className={`py-4 pl-4 pr-4 font-medium leading-snug align-middle ${isActive ? 'text-accent-500 dark:text-accent-400' : 'text-slate-700 dark:text-slate-300'}`}>{row.name}</td>
                                
                                {/* Dynamic Rank Cells */}
                                {!comparisonMode && rankCols.map(r => {
                                    const p = totalVotes > 0 ? ((row[r] || 0) / totalVotes) * 100 : 0;
                                    return (
                                        <td key={r} className={`py-3 px-2 text-center align-top transition-all duration-300 opacity-100`}>
                                            <div className="flex flex-col items-center gap-1">
                                                <span className="text-sm font-black text-brand-600 dark:text-brand-400">{p.toFixed(1)}%</span>
                                                <span className="text-[10px] font-bold text-slate-400">{row[r] || 0}</span>
                                                <div className="w-12 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full mt-1 overflow-hidden">
                                                    <div className="h-full bg-brand-500" style={{ width: `${p}%` }}></div>
                                                </div>
                                            </div>
                                        </td>
                                    );
                                })}

                                {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                                    <td className={`py-4 text-center font-black text-slate-800 dark:text-slate-200 border-l border-slate-50 dark:border-slate-800 align-middle transition-all duration-300 opacity-100`}>
                                        <div className="flex items-center justify-center gap-1">
                                            {(() => {
                                                if (isDeltaMode && deltaBaselineId !== activeProjectId && row.rankPosition) {
                                                    const baselineVal = getBaselineValue(row.name);
                                                    if (baselineVal !== null) {
                                                        const delta = row.rankPosition - baselineVal;
                                                        if (delta === 0) {
                                                            return <span className="text-sm text-slate-400">-</span>;
                                                        } else if (delta > 0) {
                                                            // active rank is higher number (worse)
                                                            return <span className="text-sm text-rose-600 dark:text-rose-400 font-bold">▼ {delta}</span>;
                                                        } else {
                                                            // active rank is lower number (better)
                                                            return <span className="text-sm text-emerald-600 dark:text-emerald-400 font-bold">▲ {Math.abs(delta)}</span>;
                                                        }
                                                    }
                                                }
                                                
                                                return (
                                                    <>
                                                        {row.rankPosition === 1 && <span className="text-xl">🥇</span>}
                                                        {row.rankPosition === 2 && <span className="text-xl">🥈</span>}
                                                        {row.rankPosition === 3 && <span className="text-xl">🥉</span>}
                                                        <span className="text-sm">{row.rankLabel}</span>
                                                    </>
                                                );
                                            })()}
                                        </div>
                                    </td>
                                )}

                                {comparisonMode && comparisonStats.map((cs, i) => {
                                    const pid = cs.project.id;
                                    if (!pid) return null;
                                    
                                    const { expectedName, numericValue } = alignChoice(row.name, question, cs.question);
                                    
                                    const cpRow = cs.stats?.chartData?.find((r: any) => 
                                        r.name === expectedName || 
                                        normalizeChoiceName(r.name) === normalizeChoiceName(expectedName) ||
                                        normalizeChoiceName(r.name) === normalizeChoiceName(row.name) ||
                                        (numericValue !== null && String(r.name) === numericValue) ||
                                        (numericValue !== null && String(r.name) === String(numericValue + ".0"))
                                    ) as any;
                                    
                                    let displayValue: React.ReactNode = (
                                        <>
                                            {cpRow?.rankPosition === 1 && <span className="text-xl">🥇</span>}
                                            {cpRow?.rankPosition === 2 && <span className="text-xl">🥈</span>}
                                            {cpRow?.rankPosition === 3 && <span className="text-xl">🥉</span>}
                                            <span className="text-sm">{cpRow ? cpRow.rankLabel : '-'}</span>
                                        </>
                                    );
                                    
                                    if (isDeltaMode && deltaBaselineId !== pid && cpRow && cpRow.rankPosition) {
                                        const baselineVal = getBaselineValue(row.name);
                                        if (baselineVal !== null) {
                                            const delta = cpRow.rankPosition - baselineVal;
                                            if (delta === 0) {
                                                displayValue = <span className="text-sm text-slate-400">-</span>;
                                            } else if (delta > 0) {
                                                // cp rank is higher number (worse)
                                                displayValue = <span className="text-sm text-rose-600 dark:text-rose-400 font-bold">▼ {delta}</span>;
                                            } else {
                                                // cp rank is lower number (better)
                                                displayValue = <span className="text-sm text-emerald-600 dark:text-emerald-400 font-bold">▲ {Math.abs(delta)}</span>;
                                            }
                                        }
                                    }

                                    return (
                                        <td key={i} className={`py-4 text-center font-black text-slate-500 dark:text-slate-400 border-l border-slate-50 dark:border-slate-800 align-middle transition-all duration-300 opacity-100`}>
                                            <div className="flex items-center justify-center gap-1">
                                                {displayValue}
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};
