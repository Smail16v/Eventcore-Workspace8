import React from 'react';
import { Project } from '../../types';
import { Plus, RefreshCw, Download, Filter, Save, Search, Eye, EyeOff, Loader2, BarChart2, Sparkles, Tag, PlusCircle } from 'lucide-react';

interface ComparisonToolbarProps {
    displayedProjectsCount: number;
    isProjectFilterOpen: boolean;
    setIsProjectFilterOpen: (val: boolean) => void;
    filterSearchTerm: string;
    setFilterSearchTerm: (val: string) => void;
    filteredActiveProjects: Project[];
    hiddenProjectIds: Set<string>;
    toggleProjectVisibility: (id: string) => void;
    handleShowAll: () => void;
    handleHideAll: () => void;
    handleSaveView: () => void;
    savingView: boolean;
    handleRefreshAutoMap: () => void;
    harmonizing: boolean;
    handleExport: () => void;
    filterRef: React.RefObject<HTMLDivElement>;
    onOpenAddProject: () => void;
    onOpenBatchAnalysis: () => void;
    onOpenTagFilter: () => void;
    activeTagCount: number;
}

export const ComparisonToolbar: React.FC<ComparisonToolbarProps> = ({
    displayedProjectsCount,
    isProjectFilterOpen,
    setIsProjectFilterOpen,
    filterSearchTerm,
    setFilterSearchTerm,
    filteredActiveProjects,
    hiddenProjectIds,
    toggleProjectVisibility,
    handleShowAll,
    handleHideAll,
    handleSaveView,
    savingView,
    handleRefreshAutoMap,
    harmonizing,
    handleExport,
    filterRef,
    onOpenAddProject,
    onOpenBatchAnalysis,
    onOpenTagFilter,
    activeTagCount
}) => {
    return (
        <div className="px-6 md:px-10 py-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-brand-500 flex items-center justify-center shadow-lg shadow-brand-500/20 shrink-0">
                    <BarChart2 className="w-6 h-6 text-white" />
                </div>
                <div>
                    <h2 className="text-2xl font-black tracking-tighter text-slate-900 dark:text-white flex items-center gap-3">
                        Comparison Table
                    </h2>
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest opacity-60 mt-1">Cross-project schema harmonization</p>
                </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shadow-sm">
                    <button 
                        onClick={onOpenAddProject}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-all"
                    >
                        <PlusCircle className="w-3.5 h-3.5" /> Add Project
                    </button>
                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                    <button 
                        onClick={onOpenBatchAnalysis}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg transition-all"
                    >
                        <Sparkles className="w-3.5 h-3.5" /> AI Batch
                    </button>
                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                    <button 
                        onClick={onOpenTagFilter}
                        className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${activeTagCount > 0 ? 'text-brand-600 bg-brand-50 dark:text-brand-400 dark:bg-brand-900/20' : 'text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20'}`}
                    >
                        <Tag className="w-3.5 h-3.5" /> Tags {activeTagCount > 0 && `(${activeTagCount})`}
                    </button>
                </div>

                <div className="relative" ref={filterRef}>
                    <button 
                        onClick={() => setIsProjectFilterOpen(!isProjectFilterOpen)}
                        className={`flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all shadow-sm group ${isProjectFilterOpen ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-900/20 dark:border-brand-800 dark:text-brand-400' : 'bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:border-brand-300 dark:hover:border-brand-700'}`}
                    >
                        <Filter className="w-3.5 h-3.5" /> {displayedProjectsCount} Projects
                    </button>
                    {isProjectFilterOpen && (
                        <div className="absolute top-full right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-[70] animate-in fade-in zoom-in-95 origin-top-right overflow-hidden flex flex-col max-h-[400px]">
                            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input 
                                        type="text" 
                                        placeholder="Search visible projects..." 
                                        value={filterSearchTerm}
                                        onChange={(e) => setFilterSearchTerm(e.target.value)}
                                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs font-medium outline-none focus:border-brand-500 dark:text-slate-200"
                                    />
                                </div>
                            </div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
                                {filteredActiveProjects.length === 0 ? (
                                    <div className="p-4 text-center text-xs text-slate-400 italic">No matching loaded projects.</div>
                                ) : (
                                    filteredActiveProjects.map(p => {
                                        const isVisible = !hiddenProjectIds.has(p.id!);
                                        return (
                                            <button 
                                                key={p.id} 
                                                onClick={() => toggleProjectVisibility(p.id!)}
                                                className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors text-left ${isVisible ? 'bg-brand-50 dark:bg-brand-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                            >
                                                <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isVisible ? 'bg-brand-500 border-brand-500 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'}`}>
                                                    <Plus className="w-3 h-3" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className={`text-xs font-bold truncate ${isVisible ? 'text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-300'}`}>{p.name}</div>
                                                    <div className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{p.year} • {p.venue}</div>
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                            <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-between gap-2">
                                <button onClick={handleShowAll} className="flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-colors border border-transparent hover:border-brand-100 dark:hover:border-brand-900/30 flex items-center justify-center gap-1.5"><Eye className="w-3 h-3" /> Show All</button>
                                <button onClick={handleHideAll} className="flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors border border-transparent hover:border-slate-300 dark:hover:border-slate-600 flex items-center justify-center gap-1.5"><EyeOff className="w-3 h-3" /> Hide All</button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="w-px h-8 bg-slate-200 dark:bg-slate-800 mx-1 hidden md:block"></div>

                <button onClick={handleSaveView} disabled={savingView} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group disabled:opacity-50">
                    {savingView ? <Loader2 className="w-4 h-4 animate-spin text-brand-500" /> : <Save className="w-4 h-4 text-slate-400 group-hover:text-brand-500" />}
                    {savingView ? 'Saving...' : 'Save View'}
                </button>

                <button onClick={handleRefreshAutoMap} disabled={harmonizing} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all shadow-sm group disabled:opacity-50" title="Auto-fill empty slots">
                    <RefreshCw className={`w-4 h-4 text-slate-400 group-hover:text-brand-500 ${harmonizing ? 'animate-spin' : ''}`} /> 
                    Refresh Rules
                </button>

                <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border border-transparent rounded-xl text-xs font-bold hover:bg-slate-800 dark:hover:bg-white transition-all shadow-md group">
                    <Download className="w-4 h-4" /> Export CSV
                </button>
            </div>
        </div>
    );
};

