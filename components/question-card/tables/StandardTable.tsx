import React, { useMemo } from 'react';
import { QuestionDef, CardLayoutConfig } from '../../../types';
import { ComparisonProjectData } from '../../ComparisonView';
import { calculateQuestionStatistics } from '../../../hooks/useQuestionStatistics';
import { ProjectIdentityBadge } from '../../ProjectIdentityBadge';

const normalizeChoiceName = (name: string) => {
    if (!name) return '';
    // Only strip if the number is followed by a delimiter like '.', ')', or '-'
    let clean = String(name).replace(/^[0-9]+[\.\)\-]\s*/, '').trim().toLowerCase();
    if (clean === 'shopping only') return 'shopping';
    return clean;
};

const alignChoice = (activeName: string, activeQ: QuestionDef, cpQ?: QuestionDef) => {
    if (!cpQ) return { expectedName: activeName, numericValue: null };
    
    let index = -1;
    if (activeQ.choices && activeQ.choices.length > 0) {
        index = activeQ.choices.findIndex(c => c === activeName || normalizeChoiceName(c) === normalizeChoiceName(activeName));
        if (index !== -1 && cpQ.choices && cpQ.choices[index]) {
            return { expectedName: cpQ.choices[index], numericValue: String(index + 1) };
        }
    } else if (activeQ.rows && activeQ.rows.length > 0) {
        index = activeQ.rows.findIndex(r => r === activeName || normalizeChoiceName(r) === normalizeChoiceName(activeName));
        if (index !== -1 && cpQ.rows && cpQ.rows[index]) {
            return { expectedName: cpQ.rows[index], numericValue: String(index + 1) };
        }
    }
    return { expectedName: activeName, numericValue: null };
};

interface StandardTableProps {
    question: QuestionDef;
    stats: any;
    isDarkMode: boolean;
    activeFilters?: string[];
    onToggleFilter?: (val: string) => void;
    isSurveyDay?: boolean;
    layoutConfig?: CardLayoutConfig;
    allQuestions?: QuestionDef[];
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
    activeProjectMapping?: Record<string, string>;
}

export const StandardTable: React.FC<StandardTableProps> = ({ 
    question, 
    stats, 
    isDarkMode,
    activeFilters = [],
    onToggleFilter,
    isSurveyDay = false,
    layoutConfig,
    allQuestions = [],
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
    activeProjectMapping
}) => {
    const isDeltaMode = !!deltaBaselineId;
    // Use chartData from stats
    const tableData = stats.chartData || [];

    // Calculate stats for comparison projects
    const comparisonStats = useMemo(() => {
        if (!comparisonMode || !comparisonProjectsData.length) return [];
        const canonicalKeyId = activeProjectMapping ? activeProjectMapping[question.id] : null;

        return comparisonProjectsData
            .filter(cp => cp.project.id && !hiddenProjectIds.includes(cp.project.id))
            .map(cp => {
                let cpQuestion: QuestionDef | undefined;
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
                
                const cpStats = calculateQuestionStatistics(cpQuestion, cp.enrichedResponses, layoutConfig, cp.project.meansTable, cp.questions);
                return { project: cp.project, stats: cpStats, question: cpQuestion };
            });
    }, [comparisonMode, comparisonProjectsData, question, layoutConfig, hiddenProjectIds, activeProjectMapping]);

    const getBaselineValue = (rowName: string) => {
        if (!deltaBaselineId) return null;
        if (deltaBaselineId === activeProjectId) {
            const row = tableData.find((r: any) => r.name === rowName);
            return row ? parseFloat(row.pct) : null;
        }
        const baselineProject = comparisonStats.find(cs => cs.project.id === deltaBaselineId);
        if (baselineProject && baselineProject.question) {
            const { expectedName, numericValue } = alignChoice(rowName, question, baselineProject.question as QuestionDef);
            const row = baselineProject.stats?.chartData?.find((r: any) => 
                r.name === expectedName || 
                normalizeChoiceName(r.name) === normalizeChoiceName(expectedName) ||
                normalizeChoiceName(r.name) === normalizeChoiceName(rowName) ||
                (numericValue !== null && String(r.name) === numericValue) ||
                (numericValue !== null && String(r.name) === String(numericValue + ".0"))
            ) as any;
            return row ? parseFloat(row.pct) : null;
        }
        return null;
    };

    const getBaselineNps = () => {
        if (!deltaBaselineId) return null;
        if (deltaBaselineId === activeProjectId) {
            return stats.npsScore !== undefined ? stats.npsScore : null;
        }
        const baselineProject = comparisonStats.find(cs => cs.project.id === deltaBaselineId);
        if (baselineProject && baselineProject.stats?.npsScore !== undefined) {
            return baselineProject.stats.npsScore;
        }
        return null;
    };

    return (
        <div className="w-full overflow-x-auto">
            <table className={`w-full text-sm border-collapse ${comparisonMode ? 'table-fixed' : ''}`} style={{ minWidth: comparisonMode ? `max(100%, ${250 + (comparisonStats.length + 1) * 120}px)` : '100%' }}>
                <thead>
                    <tr className="text-left text-[10px] text-slate-400 dark:text-slate-500 uppercase border-b border-slate-100 dark:border-slate-800 tracking-wider">
                        <th className={`pb-2 font-semibold ${comparisonMode ? 'w-[250px]' : 'w-1/2'}`}>
                            {isSurveyDay ? (
                                layoutConfig?.overlayQuestionId && layoutConfig.overlayQuestionId !== '--None--' 
                                ? `Segment: ${allQuestions.find(q => q.id === layoutConfig.overlayQuestionId)?.text || 'Group'}`
                                : question.text
                            ) : 'Option'}
                        </th>
                        {!comparisonMode && <th className="pb-2 font-semibold text-right">Count</th>}
                        
                        {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                            <th 
                                className="pb-2 font-semibold text-right transition-all duration-300 opacity-100"
                            >
                                {comparisonMode ? (
                                    <div className="flex flex-col items-end gap-1">
                                        {projectLogoUrl ? (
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
                                        ) : (
                                            <div 
                                                className={`cursor-pointer transition-all inline-block font-bold text-sm ${deltaBaselineId === activeProjectId ? 'text-purple-600 dark:text-purple-400 underline decoration-purple-500 decoration-2' : 'text-brand-600 dark:text-brand-400 hover:opacity-80'}`}
                                                onDoubleClick={() => activeProjectId && onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === activeProjectId ? null : activeProjectId)}
                                                title={deltaBaselineId === activeProjectId ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                            >
                                                {projectName || 'Active'}
                                            </div>
                                        )}
                                        <span className="text-[10px] text-slate-400 font-medium mt-0.5">N = {stats.total?.toLocaleString() || 0}</span>
                                    </div>
                                ) : 'Percentage'}
                            </th>
                        )}

                        {comparisonMode && comparisonStats.map((cs, i) => {
                            const pid = cs.project.id;
                            if (!pid) return null;
                            return (
                                <th 
                                    key={i} 
                                    className="pb-2 font-semibold text-right text-brand-600 dark:text-brand-400 transition-all duration-300 opacity-100"
                                >
                                    <div className="flex flex-col items-end gap-1">
                                        {cs.project.logoUrl ? (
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
                                        ) : (
                                            <div 
                                                className={`cursor-pointer transition-all inline-block font-bold text-sm ${deltaBaselineId === pid ? 'text-purple-600 dark:text-purple-400 underline decoration-purple-500 decoration-2' : 'text-slate-700 dark:text-slate-300 hover:opacity-80'}`}
                                                onDoubleClick={() => onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === pid ? null : pid)}
                                                title={deltaBaselineId === pid ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                            >
                                                {cs.project.name}
                                            </div>
                                        )}
                                        <span className="text-[10px] text-slate-400 font-medium mt-0.5">N = {cs.stats?.total?.toLocaleString() || 0}</span>
                                    </div>
                                </th>
                            );
                        })}
                        {!comparisonMode && <th className="pb-2 font-semibold w-1/4 pl-4">Distribution</th>}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50">
                    {tableData.map((row: any) => {
                        const activePct = parseFloat(row.pct);
                        
                        let mainDisplayValue = `${activePct.toFixed(1)}%`;
                        let mainTextColorClass = activeFilters.includes(row.filterArg || row.name) ? 'text-accent-500 dark:text-accent-400' : 'text-slate-900 dark:text-slate-100';
                        
                        if (isDeltaMode && deltaBaselineId !== activeProjectId) {
                            const baselineVal = getBaselineValue(row.name);
                            if (baselineVal !== null) {
                                const delta = activePct - baselineVal;
                                const sign = delta > 0 ? '+' : '';
                                mainDisplayValue = `${sign}${delta.toFixed(1)}%`;
                                if (delta > 0) mainTextColorClass = 'text-emerald-600 dark:text-emerald-400';
                                else if (delta < 0) mainTextColorClass = 'text-rose-600 dark:text-rose-400';
                            }
                        }

                        return (
                            <tr 
                                key={row.name} 
                                onClick={() => onToggleFilter && onToggleFilter(row.filterArg || row.name)} 
                                className={`cursor-pointer transition-colors ${activeFilters.includes(row.filterArg || row.name) ? 'bg-accent-50 dark:bg-accent-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'}`}
                            >
                                <td className="py-2 pr-2 text-slate-900 dark:text-slate-200 font-medium">{row.name}</td>
                                {!comparisonMode && <td className="py-2 text-right text-slate-600 dark:text-slate-400 font-nunito font-medium text-xs">{row.value.toLocaleString()}</td>}
                                
                                {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                                    <td className={`py-2 text-right font-bold transition-all duration-300 opacity-100 ${mainTextColorClass}`}>
                                    {mainDisplayValue}
                                </td>
                                )}
                                
                                {comparisonMode && comparisonStats.map((cs, i) => {
                                    const pid = cs.project.id;
                                    if (!pid) return null;
                                    
                                    const { expectedName, numericValue } = alignChoice(row.name, question, cs.question as QuestionDef | undefined);
                                    
                                    const cpRow = cs.stats?.chartData?.find((r: any) => 
                                        r.name === expectedName || 
                                        normalizeChoiceName(r.name) === normalizeChoiceName(expectedName) ||
                                        normalizeChoiceName(r.name) === normalizeChoiceName(row.name) ||
                                        (numericValue !== null && String(r.name) === numericValue) ||
                                        (numericValue !== null && String(r.name) === String(numericValue + ".0"))
                                    ) as any;
                                    const cpPct = cpRow ? parseFloat(cpRow.pct) : 0;
                                    
                                    let displayValue = `${cpPct.toFixed(1)}%`;
                                    let textColorClass = 'text-slate-500 dark:text-slate-400';
                                    
                                    if (isDeltaMode && deltaBaselineId !== pid) {
                                        const baselineVal = getBaselineValue(row.name);
                                        if (baselineVal !== null) {
                                            const delta = cpPct - baselineVal;
                                            const sign = delta > 0 ? '+' : '';
                                            displayValue = `${sign}${delta.toFixed(1)}%`;
                                            if (delta > 0) textColorClass = 'text-emerald-600 dark:text-emerald-400';
                                            else if (delta < 0) textColorClass = 'text-rose-600 dark:text-rose-400';
                                        }
                                    }

                                    return (
                                        <td key={i} className={`py-2 text-right font-bold transition-all duration-300 ${textColorClass} opacity-100`}>
                                            {displayValue}
                                        </td>
                                    );
                                })}

                                {!comparisonMode && (
                                    <td className="py-2 pl-4">
                                        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <div className="h-full bg-brand-500 transition-all duration-500" style={{ width: `${row.pct}%` }}></div>
                                        </div>
                                    </td>
                                )}
                            </tr>
                        );
                    })}

                    {/* Summary Row for NPS */}
                    {stats.npsScore !== null && stats.npsScore !== undefined && (
                        <tr className="bg-slate-50/50 dark:bg-slate-800/20 border-t-2 border-slate-100 dark:border-slate-800">
                            <td className="py-3 px-2 font-bold text-slate-900 dark:text-slate-100 italic">Net Promoter Score (NPS)</td>
                            {!comparisonMode && <td className="py-3 text-right">-</td>}
                            
                            {/* Active Project Column */}
                            {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                                <td className={`py-3 text-right font-black ${stats.npsScore > 40 ? 'text-emerald-600 dark:text-emerald-400' : (stats.npsScore > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')}`}>
                                    {stats.npsScore > 0 ? '+' : ''}{stats.npsScore}
                                </td>
                            )}
                            
                            {/* Comparison Columns */}
                            {comparisonMode && comparisonStats.map((cs, i) => (
                                <td key={i} className={`py-3 text-right font-black ${cs.stats?.npsScore !== null && cs.stats?.npsScore !== undefined ? (cs.stats.npsScore > 40 ? 'text-emerald-600 dark:text-emerald-400' : (cs.stats.npsScore > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')) : 'text-slate-500 dark:text-slate-400'}`}>
                                    {cs.stats?.npsScore !== null && cs.stats?.npsScore !== undefined ? `${cs.stats.npsScore > 0 ? '+' : ''}${cs.stats.npsScore}` : '-'}
                                </td>
                            ))}
                            {!comparisonMode && <td className="py-3"></td>}
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};
