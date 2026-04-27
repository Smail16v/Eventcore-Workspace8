
import React, { useState, useMemo } from 'react';
import { Search, ArrowDownUp, Quote } from 'lucide-react';

interface Props {
    responses: string[];
    searchTerm: string;
    onSearchChange: (val: string) => void;
}

export const ResponseList: React.FC<Props> = ({ responses, searchTerm, onSearchChange }) => {
    const [listSort, setListSort] = useState<'recent' | 'oldest' | 'az' | 'za' | 'long' | 'short'>('recent');

    const visibleVerbatims = useMemo(() => {
        let items = [...responses];
        
        // Filter based on parent-provided search term
        if (searchTerm) {
            const q = searchTerm.toLowerCase();
            items = items.filter(t => t.toLowerCase().includes(q));
        }

        switch(listSort) {
            case 'recent': items.reverse(); break;
            case 'oldest': break;
            case 'az': items.sort((a,b) => a.localeCompare(b)); break;
            case 'za': items.sort((a,b) => b.localeCompare(a)); break;
            case 'short': items.sort((a,b) => a.length - b.length); break;
            case 'long': items.sort((a,b) => b.length - a.length); break;
        }
        return items;
    }, [responses, searchTerm, listSort]);

    return (
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col sm:flex-row gap-3 mb-4 p-1">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                        type="text" 
                        placeholder="Search responses..." 
                        value={searchTerm} 
                        onChange={(e) => onSearchChange(e.target.value)} 
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-brand-500 dark:text-slate-200" 
                    />
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar shrink-0">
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
                {visibleVerbatims.length > 0 ? (visibleVerbatims.map((text, idx) => (
                    <div key={idx} className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-brand-100 transition-colors group">
                        <div className="flex gap-3"> <Quote className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" /> <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{text}</p> </div>
                    </div>
                ))) : (
                    <div className="h-32 flex items-center justify-center border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{searchTerm ? 'No matches found' : 'No cleaned responses available'}</p>
                    </div>
                )}
            </div>
            <div className="mt-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right"> Showing {visibleVerbatims.length} of {responses.length} </div>
        </div>
    );
};
