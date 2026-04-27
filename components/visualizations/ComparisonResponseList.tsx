import React, { useState, useMemo } from 'react';
import { Search, Filter, ArrowDownUp, Quote } from 'lucide-react';
import { ComparisonProjectData } from '../ComparisonView';

interface Props {
    questionId: string;
    activeProjectName: string;
    activeStats: any;
    comparisonProjectsData: ComparisonProjectData[];
}

export const ComparisonResponseList: React.FC<Props> = ({ questionId, activeProjectName, activeStats, comparisonProjectsData }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedEvent, setSelectedEvent] = useState<string>('All');
    const [listSort, setListSort] = useState<'recent' | 'oldest' | 'az' | 'za' | 'long' | 'short'>('recent');

    // Aggregate all responses with their source event name
    const allResponses = useMemo(() => {
        const aggregated: { event: string, text: string }[] = [];
        
        // Add active project responses
        if (activeStats?.responses && Array.isArray(activeStats.responses)) {
            activeStats.responses.forEach((r: string) => {
                if (r && r.trim()) aggregated.push({ event: activeProjectName || 'Active Project', text: r });
            });
        }

        // Add comparison projects responses
        comparisonProjectsData.forEach(cp => {
            const cpQuestion = cp.questions.find(q => q.id === questionId);
            if (cpQuestion) {
                // Safely extract responses from enriched data
                const responses = cp.enrichedResponses.map(r => r[questionId]).filter(Boolean);
                responses.forEach(r => {
                    if (typeof r === 'string' && r.trim()) aggregated.push({ event: cp.project.name, text: r });
                });
            }
        });

        return aggregated;
    }, [activeStats, comparisonProjectsData, questionId, activeProjectName]);

    // Get unique event names for the filter dropdown
    const eventNames = ['All', ...Array.from(new Set(allResponses.map(r => r.event)))];

    // Filter and sort responses
    const visibleVerbatims = useMemo(() => {
        let items = [...allResponses];
        
        // Filter by search term
        if (searchTerm) {
            const q = searchTerm.toLowerCase();
            items = items.filter(r => r.text.toLowerCase().includes(q));
        }

        // Filter by event
        if (selectedEvent !== 'All') {
            items = items.filter(r => r.event === selectedEvent);
        }

        // Sort
        switch(listSort) {
            case 'recent': items.reverse(); break;
            case 'oldest': break;
            case 'az': items.sort((a,b) => a.text.localeCompare(b.text)); break;
            case 'za': items.sort((a,b) => b.text.localeCompare(a.text)); break;
            case 'short': items.sort((a,b) => a.text.length - b.text.length); break;
            case 'long': items.sort((a,b) => b.text.length - a.text.length); break;
        }
        return items;
    }, [allResponses, searchTerm, selectedEvent, listSort]);

    return (
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col sm:flex-row gap-3 mb-4 p-1">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                        type="text" 
                        placeholder="Search all feedback across all events..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-brand-500 dark:text-slate-200" 
                    />
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar shrink-0">
                    <div className="relative group">
                        <select 
                            value={selectedEvent}
                            onChange={(e) => setSelectedEvent(e.target.value)}
                            className="pl-3 pr-8 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 outline-none focus:ring-2 focus:ring-brand-500 appearance-none cursor-pointer hover:border-brand-500 transition-colors w-full sm:w-auto"
                        >
                            {eventNames.map(name => (
                                <option key={name} value={name}>{name === 'All' ? 'All Events' : name}</option>
                            ))}
                        </select>
                        <Filter className="w-3 h-3 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                    <div className="relative group">
                        <select value={listSort} onChange={(e) => setListSort(e.target.value as any)} className="pl-3 pr-8 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 outline-none focus:ring-2 focus:ring-brand-500 appearance-none cursor-pointer hover:border-brand-500 transition-colors w-full sm:w-auto" >
                            <option value="recent">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="az">A-Z</option>
                            <option value="za">Z-A</option>
                            <option value="long">Longest</option>
                            <option value="short">Shortest</option>
                        </select>
                        <ArrowDownUp className="w-3 h-3 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                </div>
            </div>
            <div className="max-h-[400px] overflow-y-auto custom-scrollbar space-y-2 pr-2">
                {visibleVerbatims.length > 0 ? (visibleVerbatims.map((r, idx) => (
                    <div key={idx} className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-brand-100 transition-colors group flex flex-col gap-2">
                        <div className="flex items-center">
                            <span className="inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold tracking-wide bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400 border border-brand-200 dark:border-brand-800">
                                {r.event}
                            </span>
                        </div>
                        <div className="flex gap-3"> 
                            <Quote className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" /> 
                            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{r.text}</p> 
                        </div>
                    </div>
                ))) : (
                    <div className="h-32 flex items-center justify-center border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{searchTerm ? 'No matches found' : 'No cleaned responses available'}</p>
                    </div>
                )}
            </div>
            <div className="mt-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right"> Showing {visibleVerbatims.length} of {allResponses.length} </div>
        </div>
    );
};
