import { MousePointer2, Filter } from 'lucide-react';
import { GroupBy } from '../types';

interface CustomSelectionBarProps {
    groupBy: GroupBy;
    isCustomModeConfirmed: boolean;
    customSelectionSize: number;
    setGroupBy: (groupBy: GroupBy) => void;
    setIsCustomModeConfirmed: (confirmed: boolean) => void;
}

export function CustomSelectionBar({
    groupBy,
    isCustomModeConfirmed,
    customSelectionSize,
    setGroupBy,
    setIsCustomModeConfirmed
}: CustomSelectionBarProps) {
    if (groupBy !== 'custom') return null;

    return (
        <>
            {/* CUSTOM SELECTION ACTION BAR (STICKY BOTTOM) */}
            {!isCustomModeConfirmed && (
                <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[70] animate-in slide-in-from-bottom-10 fade-in duration-500">
                    <div className="bg-slate-900/90 dark:bg-slate-800/90 backdrop-blur-md text-white p-2 pr-2 pl-6 rounded-full shadow-2xl border border-slate-700/50 flex items-center gap-6">
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-brand-500 animate-pulse"></span>
                            <span className="text-xs font-bold uppercase tracking-widest">{customSelectionSize} Projects Selected</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button 
                                onClick={() => setGroupBy('none')}
                                className="px-4 py-2 rounded-full text-xs font-bold text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={() => setIsCustomModeConfirmed(true)}
                                disabled={customSelectionSize === 0}
                                className="px-6 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-full text-xs font-bold transition-all shadow-lg hover:shadow-brand-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                <MousePointer2 className="w-3.5 h-3.5" /> Apply Filter
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* CUSTOM VIEW CLEAR BUTTON (FLOATING) */}
            {isCustomModeConfirmed && (
                <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[60] animate-in fade-in duration-500">
                    <button 
                        onClick={() => setIsCustomModeConfirmed(false)}
                        className="flex items-center gap-2 px-6 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-full shadow-xl hover:scale-105 transition-all font-bold text-xs uppercase tracking-widest group"
                    >
                        <Filter className="w-4 h-4 text-brand-500" /> 
                        Change Selection
                        <span className="bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 px-1.5 py-0.5 rounded ml-1 text-[9px] group-hover:bg-brand-200 dark:group-hover:bg-brand-900/50 transition-colors">{customSelectionSize}</span>
                    </button>
                </div>
            )}
        </>
    );
}
