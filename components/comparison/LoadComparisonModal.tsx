import React from 'react';
import { ComparisonProject } from '../../types';
import { X, Database, Plus, Trash2 } from 'lucide-react';

interface LoadComparisonModalProps {
    isOpen: boolean;
    onClose: () => void;
    savedProjects: ComparisonProject[];
    onLoad: (project: ComparisonProject) => void;
    onDelete: (e: React.MouseEvent, id: string) => void;
    onNewComparison: () => void;
}

export const LoadComparisonModal: React.FC<LoadComparisonModalProps> = ({
    isOpen,
    onClose,
    savedProjects,
    onLoad,
    onDelete,
    onNewComparison
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-white dark:bg-slate-900 w-full max-w-md rounded-[24px] shadow-2xl flex flex-col max-h-[80vh] border border-transparent dark:border-slate-800 animate-in zoom-in-95">
                <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 rounded-t-[24px]">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center">
                            <Database className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                        </div>
                        <div>
                            <h3 className="text-lg font-black text-slate-900 dark:text-white">Load Comparison</h3>
                            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">Select a saved workspace</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
                        <X className="w-5 h-5 text-slate-400" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
                    {savedProjects.length === 0 ? (
                        <div className="text-center py-8 text-slate-400 text-sm italic">
                            No saved comparisons found.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {savedProjects.map(comp => (
                                <div key={comp.id} className="group flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-brand-300 dark:hover:border-brand-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all">
                                    <button 
                                        onClick={() => onLoad(comp)}
                                        className="flex-1 text-left min-w-0"
                                    >
                                        <div className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">{comp.name}</div>
                                        <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mt-1">
                                            {comp.visibleProjectIds.length} projects
                                        </div>
                                    </button>
                                    <button 
                                        onClick={(e) => onDelete(e, comp.id)}
                                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                                        title="Delete Comparison"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 rounded-b-[24px]">
                    <button 
                        onClick={onNewComparison}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-bold transition-colors shadow-lg"
                    >
                        <Plus className="w-5 h-5" /> Start New Comparison
                    </button>
                </div>
            </div>
        </div>
    );
};
