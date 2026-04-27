import React from 'react';
import { X, Tag, CheckSquare, Square, XCircle } from 'lucide-react';

interface TagFilterModalProps {
    isOpen: boolean;
    onClose: () => void;
    allTags: string[];
    selectedTags: string[];
    onToggleTag: (tag: string) => void;
    onClearAll: () => void;
}

export const TagFilterModal: React.FC<TagFilterModalProps> = ({
    isOpen,
    onClose,
    allTags,
    selectedTags,
    onToggleTag,
    onClearAll
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <Tag className="w-5 h-5 text-brand-500" /> Filter by Tags
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-1">
                            Select tags to filter the canonical index.
                        </p>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto custom-scrollbar max-h-96">
                    {allTags.length === 0 ? (
                        <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-sm">
                            No tags available in the current index.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {allTags.map(tag => (
                                <label key={tag} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                                    <div className="text-brand-600 dark:text-brand-400">
                                        {selectedTags.includes(tag) ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-slate-300 dark:text-slate-600" />}
                                    </div>
                                    <input 
                                        type="checkbox" 
                                        className="hidden"
                                        checked={selectedTags.includes(tag)}
                                        onChange={() => onToggleTag(tag)}
                                    />
                                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{tag}</div>
                                </label>
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-between items-center gap-3">
                    <button 
                        onClick={onClearAll}
                        disabled={selectedTags.length === 0}
                        className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <XCircle className="w-4 h-4" /> Clear All
                    </button>
                    <button 
                        onClick={onClose}
                        className="px-6 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-bold transition-all shadow-sm"
                    >
                        Apply Filters
                    </button>
                </div>
            </div>
        </div>
    );
};
