import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Project, CanonicalKey, QuestionDef, SurveyResponse, CardLayoutConfig, ComparisonProject } from '../types';
import { Settings, RotateCcw, BarChart2, Users, Layers, ChevronDown, Check, X } from 'lucide-react';
import { 
    useProjectData, 
    loadProjectDataAsync, 
    enrichProjectData,
    SURVEY_DAY_ID,
    TIME_OF_DAY_ID
} from '../hooks/useProjectData';
import { QuestionCard } from './question-card/QuestionCard';
import Loader from './Loader';
import { getGlobalComparisonState, saveGlobalComparisonState, updateComparisonProject } from '../services/firebase';
import { SegmentationToolbar } from './ToplineSummary';

interface ComparisonViewProps {
    activeProject: Project;
    allProjects: Project[];
    canonicalIndex?: CanonicalKey[];
    isAdmin?: boolean;
    searchTerm?: string;
    showSettings?: boolean;
    onCloseSettings?: () => void;
    isDarkMode?: boolean;
    isLayoutMode?: boolean;
    layoutConfig?: Record<string, CardLayoutConfig>;
    onLayoutChange?: (qId: string, changes: Partial<CardLayoutConfig>) => void;
    comparisonProject: ComparisonProject;
    onComparisonUpdate?: (updated: ComparisonProject) => void;
}

export interface ComparisonProjectData {
    project: Project;
    questions: QuestionDef[];
    enrichedResponses: SurveyResponse[];
}

export const ComparisonView: React.FC<ComparisonViewProps> = ({ 
    activeProject, allProjects, canonicalIndex = [], isAdmin = false, searchTerm = '', showSettings = false, onCloseSettings, isDarkMode = false,
    isLayoutMode = false, 
    layoutConfig = {}, 
    onLayoutChange,
    comparisonProject,
    onComparisonUpdate
}) => {

    const { loading, questions, enrichedResponses, surveyDayQuestion, timeOfDayQuestion } = useProjectData(activeProject);

    const [comparisonProjectsData, setComparisonProjectsData] = useState<ComparisonProjectData[]>([]);
    const [loadingComparison, setLoadingComparison] = useState(false);
    
    // Local state for which projects are currently added to the comparison
    const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(() => {
        const allowedIds = new Set([
            ...(comparisonProject.visibleProjectIds || []),
            ...(comparisonProject.hiddenProjectIds || []),
            activeProject.id!
        ]);

        if (comparisonProject.visibleProjectIds && comparisonProject.visibleProjectIds.length > 0) {
            const initial = comparisonProject.visibleProjectIds.filter(id => id !== activeProject.id);
            return [activeProject.id!, ...initial.slice(0, 3)];
        } else {
            // Pre-select active project and up to 3 other available projects from the group
            const others = allProjects
                .filter(p => allowedIds.has(p.id!) && p.id !== activeProject.id)
                .map(p => p.id!);
            return [activeProject.id!, ...others.slice(0, 3)];
        }
    });

    const availableProjectsInGroup = useMemo(() => {
        const allowedIds = new Set([
            ...(comparisonProject.visibleProjectIds || []),
            ...(comparisonProject.hiddenProjectIds || []),
            activeProject.id!
        ]);
        return allProjects.filter(p => allowedIds.has(p.id!));
    }, [allProjects, comparisonProject.visibleProjectIds, comparisonProject.hiddenProjectIds, activeProject.id]);

    // Local state for Highcharts-style toggling (graying out)
    const [hiddenProjectIds, setHiddenProjectIds] = useState<string[]>([]);
    
    const [deltaBaselineId, setDeltaBaselineId] = useState<string | null>(null);
    
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleToggleProjectSelection = (projectId: string) => {
        if (!comparisonProject.id) return;

        let newSelected = [...selectedProjectIds];
        
        if (newSelected.includes(projectId)) {
            newSelected = newSelected.filter(id => id !== projectId);
            setHiddenProjectIds(prev => prev.filter(id => id !== projectId));
        } else {
            newSelected.push(projectId);
        }
        
        setSelectedProjectIds(newSelected);
    };

    const handleRemoveProject = (projectId: string) => {
        handleToggleProjectSelection(projectId);
    };
    
    // Helper to extract "(Day of week)" from "Day X (Day of week)"
    const extractDayOnly = (val: any) => {
        if (!val) return val;
        const strVal = String(val);
        // Look for text inside parentheses, e.g., "Day 1 (Thursday)" -> "Thursday"
        const match = strVal.match(/\(([^)]+)\)/);
        if (match && match[1]) {
            return match[1].trim();
        }
        // Fallback if no parentheses exist
        return strVal;
    };

    // Normalize Active Project Days
    const normalizedActiveResponses = useMemo(() => {
        return enrichedResponses.map(res => {
            if (res[SURVEY_DAY_ID]) {
                return { ...res, [SURVEY_DAY_ID]: extractDayOnly(res[SURVEY_DAY_ID]) };
            }
            return res;
        });
    }, [enrichedResponses]);

    // Normalize Comparison Projects Days
    const normalizedComparisonProjectsData = useMemo(() => {
        return comparisonProjectsData.map(cp => ({
            ...cp,
            enrichedResponses: cp.enrichedResponses.map(res => {
                if (res[SURVEY_DAY_ID]) {
                    return { ...res, [SURVEY_DAY_ID]: extractDayOnly(res[SURVEY_DAY_ID]) };
                }
                return res;
            })
        }));
    }, [comparisonProjectsData]);

    // --- 1. FILTER STATE ---
    const [activeFilters, setActiveFilters] = useState<Record<string, string[]>>({});

    const handleToggleFilter = (questionId: string, value: string) => {
        setActiveFilters(prev => {
            const current = prev[questionId] || [];
            const updated = current.includes(value)
                ? current.filter(v => v !== value)
                : [...current, value];

            if (updated.length === 0) {
                const newFilters = { ...prev };
                delete newFilters[questionId];
                return newFilters;
            }
            return { ...prev, [questionId]: updated };
        });
    };

    const handleClearFilters = () => setActiveFilters({});

    // --- 2. FILTERING ENGINE ---
    const applyFiltersToData = (responses: SurveyResponse[], filters: Record<string, string[]>) => {
        if (Object.keys(filters).length === 0) return responses;
        
        return responses.filter(res => {
            return Object.entries(filters).every(([qId, selectedValues]) => {
                if (selectedValues.length === 0) return true;
                const val = res[qId];
                // Match exactly as string so "Day 1" matches across different calendar dates
                return val && selectedValues.includes(String(val));
            });
        });
    };

    // Filter Active Project Data
    const filteredActiveResponses = useMemo(() => {
        if (!selectedProjectIds.includes(activeProject.id!)) {
            return [];
        }
        return applyFiltersToData(normalizedActiveResponses, activeFilters); 
    }, [normalizedActiveResponses, activeFilters, selectedProjectIds, activeProject.id]);

    // Filter Comparison Projects Data
    const filteredComparisonProjectsData = useMemo(() => {
        // 🚨 Changed to use normalizedComparisonProjectsData
        return normalizedComparisonProjectsData.map(cp => ({
            ...cp,
            enrichedResponses: applyFiltersToData(cp.enrichedResponses, activeFilters)
        }));
    }, [normalizedComparisonProjectsData, activeFilters]);
    
    const [toast, setToast] = useState<{ message: string, onUndo: () => void } | null>(null);
    const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const handleToggleVisibility = (projectId: string) => {
        setHiddenProjectIds(prev => 
            prev.includes(projectId) 
                ? prev.filter(id => id !== projectId) 
                : [...prev, projectId]
        );
    };

    useEffect(() => {
        const fetchComparisonData = async () => {
            setLoadingComparison(true);
            try {
                // Exclude activeProject from the comparison list to avoid duplicating it
                const projectsToCompare = selectedProjectIds
                    .filter(id => id !== activeProject.id)
                    .map(id => allProjects.find(p => p.id === id))
                    .filter((p): p is Project => p !== undefined);
                
                const loadedData = await Promise.all(projectsToCompare.map(async (p) => {
                    const data = await loadProjectDataAsync(p);
                    
                    // Extract the dynamically generated virtual questions
                    const { enrichedResponses, surveyDayQuestion: cpSurveyDay, timeOfDayQuestion: cpTimeOfDay } = enrichProjectData(p, data.normalizedResponses);
                    
                    let cpQuestions = [...data.questions];
                    
                    // 1. Inject Time of Day into comparison projects
                    if (cpTimeOfDay) {
                        cpQuestions.unshift(cpTimeOfDay);
                    }
                    
                    // 2. Inject & Normalize Survey Day into comparison projects
                    if (cpSurveyDay) {
                        const normalizedCpChoices = Array.from(new Set(
                            cpSurveyDay.choices.map(c => extractDayOnly(c))
                        ));
                        cpQuestions.unshift({
                            ...cpSurveyDay,
                            choices: normalizedCpChoices
                        });
                    }

                    return {
                        project: p,
                        questions: cpQuestions,
                        enrichedResponses
                    };
                }));
                setComparisonProjectsData(loadedData);
            } catch (err) {
                console.error("Failed to load comparison projects data:", err);
            } finally {
                setLoadingComparison(false);
            }
        };

        fetchComparisonData();
    }, [activeProject.id, allProjects, selectedProjectIds]);

    const finalQuestions = useMemo(() => {
        // Strip out info/descriptive types
        let list = questions.filter(q => {
            const t = q.type.toLowerCase();
            return t !== 'info' && t !== 'descriptive text' && t !== 'instruction / information screen';
        });
        
        // Inject Time of Day Question
        if (timeOfDayQuestion) {
            list.unshift(timeOfDayQuestion);
        }

        // 🚨 Inject & Normalize Survey Day Question
        if (surveyDayQuestion) {
            // Strip the dates from the choices and deduplicate them
            const normalizedChoices = Array.from(new Set(
                surveyDayQuestion.choices.map(c => extractDayOnly(c))
            ));
            
            const normalizedDayQuestion = {
                ...surveyDayQuestion,
                choices: normalizedChoices
            };
            
            list.unshift(normalizedDayQuestion);
        }

        // Optional: Keep search filtering if it exists
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            list = list.filter(q => 
                q.id.toLowerCase().includes(lower) || 
                q.text.toLowerCase().includes(lower) ||
                q.type.toLowerCase().includes(lower) ||
                (q.choices && q.choices.some(c => c.toLowerCase().includes(lower)))
            );
        }

        return list;
    }, [questions, surveyDayQuestion, timeOfDayQuestion, searchTerm]);

    // --- AGGREGATED KPIs FOR HEADER ---
    const totalAggregatedRespondents = useMemo(() => {
        let total = filteredActiveResponses.length;
        filteredComparisonProjectsData.forEach(cp => {
            // Only count them if they aren't toggled off in the legend
            if (!hiddenProjectIds.includes(cp.project.id || '')) {
                total += cp.enrichedResponses.length;
            }
        });
        return total;
    }, [filteredActiveResponses, filteredComparisonProjectsData, hiddenProjectIds]);

    const activeComparingCount = useMemo(() => {
        let count = 0;
        if (selectedProjectIds.includes(activeProject.id!) && !hiddenProjectIds.includes(activeProject.id!)) {
            count += 1;
        }
        count += filteredComparisonProjectsData.filter(cp => !hiddenProjectIds.includes(cp.project.id || '')).length;
        return count;
    }, [filteredComparisonProjectsData, hiddenProjectIds, selectedProjectIds, activeProject.id]);

    const comparingCount = comparisonProjectsData.length + 1;

    return (
        <div className="flex flex-col gap-6">
            
            {/* --- 1. EXECUTIVE REPORT HEADER --- */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
                {/* Decorative background glow */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-brand-500/5 dark:bg-brand-400/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>
                
                <div className="flex items-start gap-5 relative z-10">
                    <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-900/20 border border-brand-100 dark:border-brand-800/50 flex items-center justify-center shrink-0 shadow-inner">
                        <BarChart2 className="w-7 h-7 text-brand-600 dark:text-brand-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                            Comparison Report
                        </h1>
                        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
                            Baseline Event: <span className="font-bold text-slate-700 dark:text-slate-300">{activeProject.name}</span>
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-6 relative z-10 bg-slate-50 dark:bg-slate-800/50 px-6 py-4 rounded-xl border border-slate-100 dark:border-slate-700/50">
                    <div className="flex flex-col">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Total Sample Size</span>
                        <div className="flex items-center gap-2">
                            <Users className="w-5 h-5 text-brand-500" />
                            <span className="text-xl font-black text-slate-900 dark:text-white">
                                {totalAggregatedRespondents.toLocaleString()}
                            </span>
                        </div>
                    </div>
                    <div className="w-px h-10 bg-slate-200 dark:bg-slate-700"></div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Events Compared</span>
                        <div className="flex items-center gap-2">
                            <Layers className="w-5 h-5 text-purple-500" />
                            <span className="text-xl font-black text-slate-900 dark:text-white">
                                {activeComparingCount}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- 2. GLOBAL FILTER BAR & LEGEND --- */}
            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-4 relative">
                {/* Legend Bar - Highcharts Style Toggle */}
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-3">
                        {(() => {
                            const MAX_VISIBLE_PILLS = 5;
                            const allSelectedProjects = selectedProjectIds
                                .map(id => {
                                    if (id === activeProject.id) return activeProject;
                                    const cpData = comparisonProjectsData.find(cp => cp.project.id === id);
                                    return cpData ? cpData.project : null;
                                })
                                .filter((p): p is Project => p !== null);

                            const visiblePills = allSelectedProjects.slice(0, MAX_VISIBLE_PILLS);
                            const hiddenPillsCount = Math.max(0, allSelectedProjects.length - MAX_VISIBLE_PILLS);

                            return (
                                <>
                                    {visiblePills.map((p, idx) => {
                                        const isBaseline = p.id === activeProject.id;
                                        const isHidden = hiddenProjectIds.includes(p.id!);
                                        const color = isBaseline ? '#6495ED' : ['#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ef4444'][idx % 6];

                                        return (
                                            <div key={p.id} className={`flex items-center gap-1 px-3 py-1.5 rounded-full border transition-all ${
                                                isHidden
                                                    ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 opacity-50 grayscale'
                                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm'
                                            }`}>
                                                <button
                                                    onClick={() => handleToggleVisibility(p.id!)}
                                                    className="flex items-center gap-2 outline-none"
                                                >
                                                    {p.logoUrl ? (
                                                        <img src={p.logoUrl} alt={p.name} className="w-4 h-4 rounded-full object-cover" referrerPolicy="no-referrer" />
                                                    ) : (
                                                        <div className="w-4 h-4 rounded-full" style={{ backgroundColor: color }} />
                                                    )}
                                                    <span className={`text-xs font-bold text-slate-700 dark:text-slate-300 ${isHidden ? 'line-through' : ''}`}>
                                                        {p.name}
                                                    </span>
                                                </button>
                                                <button 
                                                    onClick={() => handleRemoveProject(p.id!)} 
                                                    className="p-0.5 ml-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </div>
                                        );
                                    })}

                                    {/* +X More / Add Event Dropdown */}
                                    <div className="relative" ref={dropdownRef}>
                                        <button
                                            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                                            className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-xs font-bold text-slate-600 dark:text-slate-400"
                                        >
                                            {hiddenPillsCount > 0 ? `+${hiddenPillsCount} More` : '+ Add Event'}
                                            <ChevronDown className="w-3 h-3" />
                                        </button>

                                        {isDropdownOpen && (
                                            <div className="absolute top-full left-0 mt-2 w-64 max-h-80 overflow-y-auto bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 z-50 p-2 flex flex-col gap-1">
                                                <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                                    Compare Events
                                                </div>
                                                {availableProjectsInGroup.map(p => {
                                                    const isSelected = selectedProjectIds.includes(p.id!);
                                                    return (
                                                        <button
                                                            key={p.id}
                                                            onClick={() => handleToggleProjectSelection(p.id!)}
                                                            className="flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-left"
                                                        >
                                                            <div className="flex items-center gap-2 truncate">
                                                                {p.logoUrl ? (
                                                                    <img src={p.logoUrl} alt={p.name} className="w-5 h-5 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
                                                                ) : (
                                                                    <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0" />
                                                                )}
                                                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                                                                    {p.name}
                                                                </span>
                                                            </div>
                                                            <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                                                isSelected 
                                                                    ? 'bg-brand-500 border-brand-500 text-white' 
                                                                    : 'border-slate-300 dark:border-slate-600'
                                                            }`}>
                                                                {isSelected && <Check className="w-3 h-3" />}
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                </div>
            </div>

            {/* --- 3. PROJECT IDENTITY SETTINGS (LAYOUT MODE ONLY) --- */}
            {isLayoutMode && (
                <div className="bg-brand-50/50 dark:bg-brand-900/10 border border-brand-100 dark:border-brand-900/30 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4">
                    <div>
                        <h4 className="text-sm font-bold text-brand-900 dark:text-brand-300">Project Identity Presentation</h4>
                        <p className="text-xs text-brand-600/70 dark:text-brand-400/70 mt-0.5">Control how events are labeled in comparison cards below.</p>
                    </div>
                    <div className="flex bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/50 p-1 rounded-xl shadow-sm self-stretch md:self-auto">
                        {(['logo', 'year', 'both'] as const).map(mode => {
                            const isActive = (comparisonProject.identityDisplayMode || 'logo') === mode;
                            return (
                                <button
                                    key={mode}
                                    onClick={() => onComparisonUpdate && onComparisonUpdate({...comparisonProject, identityDisplayMode: mode})}
                                    className={`flex-1 md:flex-initial px-5 py-2 text-xs font-bold rounded-lg transition-all capitalize ${isActive ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                >
                                    {mode === 'both' ? 'Logo + Year' : mode}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Cards */}
            {loading || loadingComparison ? (
                <div className="flex justify-center items-center py-24">
                    <Loader />
                </div>
            ) : (
                <>
                    {/* 1. VISUAL FILTER BAR */}
                    <SegmentationToolbar 
                        activeFilters={activeFilters}
                        onClearFilters={handleClearFilters}
                        onRemoveFilter={handleToggleFilter}
                    />

                    <div className="flex flex-col gap-6">
                        {/* 2. MAP OVER FINAL QUESTIONS */}
                        {finalQuestions.map(q => {
                            const isHiddenByDefault = ['TournamentName', 'DayAttended'].some(f => f.toLowerCase() === q.id.toLowerCase());
                            const config = layoutConfig[q.id] || { hidden: isHiddenByDefault };
                            if (!isLayoutMode && config.hidden) return null;

                            return (
                                <QuestionCard 
                                    key={q.id}
                                isAdmin={isAdmin}
                                projectId={activeProject.id}
                                projectName={activeProject.name}
                                question={q}
                                
                                isLayoutMode={isLayoutMode}
                                layoutConfig={config}
                                onLayoutChange={onLayoutChange ? (changes) => onLayoutChange(q.id, changes) : undefined}
                                
                                // 3. PASS FILTERED DATA
                                data={filteredActiveResponses} 
                                populationSize={filteredActiveResponses.length}
                                
                                activeFilters={activeFilters[q.id] || []}
                                
                                // 4. RESTRICTED FILTER TRIGGER
                                onToggleFilter={(val) => {
                                    if (q.id === SURVEY_DAY_ID || q.id === TIME_OF_DAY_ID) {
                                        handleToggleFilter(q.id, val);
                                    }
                                }}
                                
                                allQuestions={questions}
                                prizeMapping={activeProject.prizeMapping}
                                meansTable={activeProject.meansTable}
                                defaultViewMode={config.defaultView || 'table'}
                                isDarkMode={isDarkMode}
                                comparisonMode={true}
                                
                                comparisonProjectsData={filteredComparisonProjectsData} 
                                activeProjectMapping={activeProject.canonicalMapping}
                                
                                projectLogoUrl={activeProject.logoUrl}
                                activeProjectYear={activeProject.year}
                                identityDisplayMode={comparisonProject.identityDisplayMode || 'logo'}
                                hiddenProjectIds={hiddenProjectIds}
                                onToggleVisibility={handleToggleVisibility}
                                deltaBaselineId={deltaBaselineId}
                                onSetDeltaBaseline={setDeltaBaselineId}
                                />
                            );
                        })}
                    </div>
                </>
            )}

            {/* Undo Toast */}
            {toast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
                    <div className="bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-4 border border-slate-700">
                        <span className="text-sm font-medium">{toast.message}</span>
                        <div className="w-px h-4 bg-slate-700"></div>
                        <button 
                            onClick={toast.onUndo}
                            className="flex items-center gap-1.5 text-brand-400 hover:text-brand-300 text-sm font-bold transition-colors"
                        >
                            <RotateCcw className="w-4 h-4" />
                            Undo
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};
