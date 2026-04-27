
import React, { useState } from 'react';
import { Calendar, Clock, Database, Activity, Hash, Filter, Pencil, X } from 'lucide-react';
import { FilterState } from '../types';

interface ToplineProps {
  surveyTitle: string;
  onTitleChange: (newTitle: string) => void;
  year: string;
  dateRange: string;
  respondentCount: number;
  totalCount: number;
  avgDuration: string;
  avgEngagement: string;
  questionCount: number;
  logoUrl?: string;
  isQualtrics?: boolean;
}

export const ToplineSummary: React.FC<ToplineProps> = ({
  surveyTitle,
  onTitleChange,
  year,
  dateRange,
  respondentCount,
  totalCount,
  avgDuration,
  avgEngagement,
  questionCount,
  logoUrl,
  isQualtrics
}) => {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div className="bg-surface-light dark:bg-surface-dark rounded-[28px] shadow-sm border border-slate-200 dark:border-slate-800 p-8 mb-8 break-after-avoid transition-colors relative overflow-hidden">
      
      {/* Center Attribution Section - Absolute Positioned */}
      <div className="hidden lg:block absolute left-1/2 -translate-x-1/2 top-6 z-10 pointer-events-none">
             <a 
                href="https://eventcore.co" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[10px] font-black text-brand-500 uppercase tracking-[0.25em] hover:text-brand-400 transition-colors cursor-pointer pointer-events-auto"
             >
                Created by Eventcore Intelligence
             </a>
      </div>

      {/* Top Section */}
      <div className="flex flex-col lg:flex-row justify-between items-start mb-4 relative z-0">
        <div className="flex-1 mt-4 lg:mt-6">
            <h1 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white tracking-tighter mb-3 font-display">
                Survey Topline Report
            </h1>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-center gap-2">
                    {isEditing ? (
                        <input 
                            type="text" 
                            value={surveyTitle}
                            onChange={(e) => onTitleChange(e.target.value)}
                            onBlur={() => setIsEditing(false)}
                            onKeyDown={(e) => e.key === 'Enter' && setIsEditing(false)}
                            autoFocus
                            className="text-xl font-bold text-brand-500 border-b-2 border-brand-500 outline-none bg-transparent font-display"
                        />
                    ) : (
                        <h2 
                            onClick={() => setIsEditing(true)}
                            className="text-xl font-bold text-brand-500 flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity font-display"
                        >
                            {surveyTitle} {year && !surveyTitle.includes(year) && <span className="text-slate-400 font-medium">{year}</span>}
                        </h2>
                    )}
                </div>

                {/* Date Range - Now inline with title */}
                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 self-start sm:self-center">
                    <Calendar className="w-3.5 h-3.5 text-brand-500" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {dateRange}
                    </span>
                </div>
            </div>
        </div>
        
        {/* Dynamic Logo Section */}
        <div className="mt-6 lg:mt-0 flex flex-col items-end gap-1">
            {/* Event Logo */}
            <div className="flex-shrink-0 flex items-center justify-end">
                {logoUrl ? (
                    <img 
                        src={logoUrl} 
                        alt="Event Logo" 
                        className="max-h-32 object-contain filter dark:drop-shadow-[0_0_2px_rgba(255,255,255,0.2)]" 
                    />
                ) : (
                    <img src="https://eventcore.co/hubfs/Logo_eventcore_Primary_Horiz_RGB.svg" alt="Eventcore" className="h-16 w-auto object-right dark:brightness-0 dark:invert" />
                )}
            </div>

            {/* Powered By Qualtrics Logo */}
            {isQualtrics && (
                <div className="flex items-center gap-1 opacity-80 hover:opacity-100 transition-opacity origin-right">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Powered by</span>
                    <img 
                        src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/qxm_%20color.svg?alt=media&token=3822d1bb-1e45-402b-a16d-d438e21a5b5c" 
                        alt="Qualtrics" 
                        className="h-12 w-auto dark:hidden" 
                    />
                    <img 
                        src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/qxm_white.svg?alt=media&token=e79007f1-dfe8-43a3-96da-da8d56420f47" 
                        alt="Qualtrics" 
                        className="h-12 w-auto hidden dark:block" 
                    />
                </div>
            )}
        </div>
      </div>

      {/* KPI Grid - High Contrast for Light Mode */}
      <div className="grid grid-cols-4 gap-3">
         {/* RESPONDENTS - Blue Icon */}
         <div className="p-4 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400">
                    <Database className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-500 tracking-wider font-mono">Respondents</span>
            </div>
            <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter font-nunito">
                    {respondentCount.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">/ {totalCount.toLocaleString()}</span>
            </div>
         </div>

         {/* AVG DURATION - Red Icon */}
         <div className="p-4 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400">
                    <Clock className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-500 tracking-wider font-mono">Avg Duration</span>
            </div>
            <div>
                <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter font-nunito">
                    {avgDuration}
                </span>
            </div>
         </div>

         {/* ENGAGEMENT - Green Icon */}
         <div className="p-4 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400">
                    <Activity className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-500 tracking-wider font-mono">Engagement</span>
            </div>
            <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter font-nunito">
                    {avgEngagement}
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Qs</span>
            </div>
         </div>

         {/* SURVEY LENGTH - Amber Icon */}
         <div className="p-4 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400">
                    <Hash className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-500 tracking-wider font-mono">Survey Length</span>
            </div>
            <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter font-nunito">
                    {questionCount}
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Questions</span>
            </div>
         </div>
      </div>
    </div>
  );
};

export const SegmentationToolbar: React.FC<{
    activeFilters: FilterState;
    onClearFilters: () => void;
    onRemoveFilter: (qId: string, value: string) => void;
}> = ({ activeFilters, onClearFilters, onRemoveFilter }) => {
    const hasFilters = Object.keys(activeFilters).length > 0;

    return (
        <div className={`z-30 transition-all duration-300 shadow-sm rounded-xl border mb-8 ${
            hasFilters 
                ? 'sticky top-40 bg-brand-50/95 dark:bg-surface-dark/95 border-brand-100 dark:border-slate-700 backdrop-blur-md' 
                : 'relative bg-surface-light dark:bg-surface-dark border-slate-200 dark:border-slate-800'
        }`}>
            <div className="p-4 md:p-6">
                {hasFilters ? (
                    <div>
                        <div className="flex justify-between items-center mb-4">
                            <div className="flex items-center gap-2 text-[10px] font-black text-brand-500 dark:text-brand-400 uppercase tracking-widest font-mono">
                                <Filter className="w-4 h-4" /> Segmentation Applied
                            </div>
                            <button 
                                onClick={onClearFilters}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-surface-highlight border border-brand-200 dark:border-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wide text-slate-500 hover:text-red-500 hover:border-red-200 dark:hover:border-red-900 transition-all shadow-sm active:scale-95"
                            >
                                <X className="w-3.5 h-3.5" /> Clear All Filters
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {Object.entries(activeFilters).flatMap(([qId, vals]) => 
                                (vals as string[]).map(val => (
                                    <span key={`${qId}-${val}`} className="bg-white dark:bg-slate-900 border border-brand-200 dark:border-slate-700 text-brand-500 dark:text-brand-400 text-xs font-black px-4 py-2 rounded-full shadow-sm flex items-center gap-2 animate-in fade-in zoom-in-95">
                                        <span className="text-slate-400">{qId}:</span> {val}
                                        <button 
                                            onClick={() => onRemoveFilter(qId, val)}
                                            className="ml-1 p-0.5 rounded-full hover:bg-red-50 hover:text-red-500 transition-colors"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </span>
                                ))
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center justify-center gap-3 text-xs text-slate-400 font-bold uppercase tracking-widest py-1 font-mono">
                        <Filter className="w-4 h-4 text-brand-500" /> Total Population Insight &bull; No Filters Active
                    </div>
                )}
            </div>
        </div>
    );
};