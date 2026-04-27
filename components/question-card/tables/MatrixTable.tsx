import React, { useMemo } from 'react';
import { QuestionDef } from '../../../types';
import { AlertCircle, Info } from 'lucide-react';
import { getMeanBracket } from '../../../hooks/useQuestionCardLogic';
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

interface MatrixTableProps {
    question: QuestionDef;
    stats: any;
    isDarkMode: boolean;
    authoritativeRule?: any;
    onShowProtocol?: () => void;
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
}

export const MatrixTable: React.FC<MatrixTableProps> = ({ 
    question, 
    stats, 
    isDarkMode, 
    authoritativeRule,
    onShowProtocol,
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
    activeProjectMapping
}) => {
    const isDeltaMode = !!deltaBaselineId;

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
            const row = stats.chartData?.find((r: any) => r.name === rowName);
            return row?.average ? parseFloat(row.average.replace(/[^0-9.-]+/g,"")) : null;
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
            return row?.average ? parseFloat(row.average.replace(/[^0-9.-]+/g,"")) : null;
        }
        return null;
    };

    return (
        <div className="w-full overflow-x-auto">
            <table className={`w-full text-sm text-left border-collapse ${comparisonMode ? 'table-fixed' : ''}`} style={{ minWidth: comparisonMode ? `max(100%, ${250 + (comparisonStats.length + 1) * 120}px)` : '800px' }}>
                <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                        <th className={`py-3 pr-4 font-bold text-slate-700 dark:text-slate-300 text-left align-bottom uppercase text-[10px] ${comparisonMode ? 'w-[250px]' : 'w-1/4'}`}>Option</th>
                        {!comparisonMode && (stats.columns || []).map((c: string) => (<th key={c} className="py-3 px-1 font-bold text-slate-500 dark:text-slate-400 text-center align-bottom leading-tight uppercase text-[10px]">{c}</th>))}
                        
                        {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                            <th 
                                className={`${!comparisonMode ? 'w-24' : ''} py-3 px-2 font-bold text-brand-600 dark:text-brand-400 text-center align-bottom text-[10px] transition-all duration-300 opacity-100`}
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
                                        <span className="text-[10px] text-slate-400 font-medium tracking-wider">Mean</span>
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
                                    className={`py-3 px-2 font-bold text-brand-600 dark:text-brand-400 text-center align-bottom text-[10px] transition-all duration-300 opacity-100`}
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
                                            <span className="text-[10px] text-slate-400 font-medium tracking-wider">Mean</span>
                                        </div>
                                    </div>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {stats.chartData?.map((row: any) => {
                        const bracket = getMeanBracket(row.average, authoritativeRule);
                        const isActive = activeFilters.includes(row.filterArg || row.name);
                        return (
                            <tr 
                                key={row.name} 
                                onClick={() => onToggleFilter && onToggleFilter(row.filterArg || row.name)}
                                className={`border-b border-slate-100 dark:border-slate-800 transition-colors cursor-pointer ${isActive ? 'bg-accent-50 dark:bg-accent-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                            >
                                <td className={`py-4 pr-4 font-medium leading-snug ${isActive ? 'text-accent-500 dark:text-accent-400' : 'text-slate-700 dark:text-slate-300'}`}>{row.name}</td>
                                {!comparisonMode && (stats.columns || []).map((c: string) => { 
                                    const count = row[c] || 0; 
                                    const total = row.total || 1; 
                                    const pctVal = total > 0 ? (count / total) * 100 : 0; 
                                    return (
                                        <td key={c} className="py-3 px-1 text-center align-bottom">
                                            <div className="flex flex-col items-center justify-end w-full">
                                                <span className={`text-sm font-bold ${count > 0 ? 'text-slate-600 dark:text-slate-400' : 'text-slate-300'}`}>{pctVal.toFixed(1)}%</span>
                                                {!comparisonMode && <span className="text-[10px] font-medium text-slate-400 mb-1">{count}</span>}
                                                <div className="h-1.5 w-12 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                    <div className="h-full bg-brand-500" style={{ width: `${pctVal}%` }}></div>
                                                </div>
                                            </div>
                                        </td>
                                    ); 
                                })}
                                
                                {(!comparisonMode || !hiddenProjectIds.includes(activeProjectId || '')) && (
                                    <td className={`py-3 px-2 text-center font-bold align-middle transition-all duration-300 opacity-100`}>
                                        {(() => {
                                            if (isDeltaMode && deltaBaselineId !== activeProjectId && row.average) {
                                                const baselineVal = getBaselineValue(row.name);
                                                const activeVal = parseFloat(row.average.replace(/[^0-9.-]+/g,""));
                                                if (baselineVal !== null && !isNaN(activeVal)) {
                                                    const delta = activeVal - baselineVal;
                                                    const sign = delta > 0 ? '+' : '';
                                                    const colorClass = delta > 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : delta < 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-500 dark:text-slate-400';
                                                    return <span className={colorClass}>{sign}{delta.toFixed(2)}</span>;
                                                }
                                            }
                                            
                                            return bracket ? (
                                                <>
                                                    <span 
                                                        className={`${bracket.colorClass} cursor-help border-b border-dotted border-current`} 
                                                        title={bracket.tooltip}
                                                    >
                                                        {row.average || '-'}
                                                    </span>
                                                    {bracket.maxScale && <span className="text-[10px] text-slate-400 font-normal ml-1">/ {bracket.maxScale}</span>}
                                                </>
                                            ) : (
                                                <span className="text-brand-600 dark:text-brand-400 font-bold">
                                                    {row.average || '-'}
                                                </span>
                                            );
                                        })()}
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
                                    const cpAverageStr = cpRow?.average;
                                    
                                    let displayValue = cpAverageStr || '-';
                                    let textColorClass = 'text-brand-600 dark:text-brand-400 font-bold';
                                    let tooltip = '';
                                    let hasBorder = false;

                                    const cpBracket = getMeanBracket(cpAverageStr, authoritativeRule);
                                    if (isDeltaMode && deltaBaselineId !== pid && cpAverageStr) {
                                        const baselineVal = getBaselineValue(row.name);
                                        const cpVal = parseFloat(cpAverageStr.replace(/[^0-9.-]+/g,""));
                                        if (baselineVal !== null && !isNaN(cpVal)) {
                                            const delta = cpVal - baselineVal;
                                            const sign = delta > 0 ? '+' : '';
                                            displayValue = `${sign}${delta.toFixed(2)}`;
                                            if (delta > 0) textColorClass = 'text-emerald-600 dark:text-emerald-400 font-bold';
                                            else if (delta < 0) textColorClass = 'text-rose-600 dark:text-rose-400 font-bold';
                                            else textColorClass = 'text-slate-500 dark:text-slate-400';
                                        }
                                    } else {
                                        if (cpBracket) {
                                            textColorClass = cpBracket.colorClass;
                                            tooltip = cpBracket.tooltip;
                                            hasBorder = true;
                                        }
                                    }

                                    return (
                                        <td key={i} className={`py-3 px-2 text-center font-bold align-middle transition-all duration-300 opacity-100`}>
                                            <span 
                                                className={`${textColorClass} ${hasBorder ? 'cursor-help border-b border-dotted border-current' : ''}`} 
                                                title={tooltip || undefined}
                                            >
                                                {displayValue}
                                            </span>
                                            {(!isDeltaMode || deltaBaselineId === pid) && cpBracket?.maxScale && (
                                                <span className="text-[10px] text-slate-400 font-normal ml-1">/ {cpBracket.maxScale}</span>
                                            )}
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
