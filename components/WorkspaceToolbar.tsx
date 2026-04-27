import { RefObject } from 'react';
import { 
  LayoutGrid, 
  List, 
  Search, 
  Filter,
  ArrowUpDown,
  X
} from 'lucide-react';
import { ViewMode, GroupBy } from '../types';
import { SortOption } from '../types';

interface WorkspaceToolbarProps {
    searchTerm: string;
    setSearchTerm: (term: string) => void;
    isSortOpen: boolean;
    setIsSortOpen: (open: boolean) => void;
    sortBy: SortOption;
    setSortBy: (sort: SortOption) => void;
    sortRef: RefObject<HTMLDivElement>;
    sortOptions: readonly { value: SortOption; label: string }[];
    groupBy: GroupBy;
    setGroupBy: (group: GroupBy) => void;
    groupOptions: readonly { id: GroupBy; label: string }[];
    viewMode: ViewMode;
    setViewMode: (mode: ViewMode) => void;
}

export function WorkspaceToolbar({
    searchTerm,
    setSearchTerm,
    isSortOpen,
    setIsSortOpen,
    sortBy,
    setSortBy,
    sortRef,
    sortOptions,
    groupBy,
    setGroupBy,
    groupOptions,
    viewMode,
    setViewMode
}: WorkspaceToolbarProps) {
    return (
        <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center gap-2 md:gap-6 mb-4 transition-colors">
            {/* Search */}
            <div className="relative group w-full md:w-64 shrink-0 pl-2">
                <Search className="w-4 h-4 absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
                <input 
                    type="text" 
                    placeholder="Search projects..." 
                    value={searchTerm} 
                    onChange={(e) => setSearchTerm(e.target.value)} 
                    className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm font-medium outline-none focus:ring-2 focus:ring-brand-500/20 text-slate-600 dark:text-slate-200 placeholder:text-slate-400 transition-all" 
                />
                {searchTerm && (
                    <button onClick={() => setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                        <X className="w-3 h-3" />
                    </button>
                )}
            </div>

            {/* Sort - CUSTOM DROPDOWN */}
            <div className="relative" ref={sortRef}>
                <button 
                    onClick={() => setIsSortOpen(!isSortOpen)}
                    className="flex items-center gap-2 cursor-pointer group px-2 outline-none"
                >
                    <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors">
                        <ArrowUpDown className="w-4 h-4 text-brand-500" />
                    </div>
                    <span className="text-sm font-bold text-slate-600 dark:text-slate-300 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">Sort</span>
                </button>
                
                {isSortOpen && (
                    <div className="absolute top-full left-0 mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 origin-top-left">
                        <div className="p-1.5 flex flex-col gap-0.5">
                            {sortOptions.map((opt) => (
                                <button
                                    key={opt.value}
                                    onClick={() => { setSortBy(opt.value); setIsSortOpen(false); }}
                                    className={`w-full text-left px-3 py-2.5 text-xs font-bold rounded-lg transition-colors flex items-center justify-between group ${
                                        sortBy === opt.value 
                                        ? 'bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400' 
                                        : 'text-slate-900 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {opt.label}
                                    {sortBy === opt.value && <div className="w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0"></div>}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Separator */}
            <div className="h-8 w-px bg-slate-100 dark:bg-slate-800 hidden md:block"></div>

            {/* Group Options */}
            <div className="flex-1 flex items-center gap-4 w-full md:w-auto overflow-hidden">
                <div className="shrink-0 text-slate-400">
                    <Filter className="w-4 h-4" />
                </div>
                <div className="flex flex-wrap gap-1 w-full">
                    {groupOptions.map((opt) => (
                        <button
                            key={opt.id}
                            onClick={() => setGroupBy(opt.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                groupBy === opt.id 
                                ? 'bg-brand-500 text-white shadow-md shadow-brand-500/20' 
                                : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* View Toggles */}
            <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 p-1 rounded-xl shrink-0 border border-slate-100 dark:border-slate-800">
                <button onClick={() => setViewMode('grid')} className={`p-2 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-white dark:bg-slate-800 text-brand-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><LayoutGrid className="w-4 h-4" /></button>
                <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-white dark:bg-slate-800 text-brand-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><List className="w-4 h-4" /></button>
            </div>
        </div>
    );
}
