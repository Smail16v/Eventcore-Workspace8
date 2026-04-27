import React, { useState, useMemo } from 'react';
import { Project, CanonicalKey, QuestionDef } from '../../types';
import { X, Search, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';

interface RemapModalProps {
    remappingTarget: { projectId: string; questionId: string; questionText: string; } | null;
    onClose: () => void;
    canonicalIndex: CanonicalKey[];
    onRemap: (newKeyId: string) => Promise<void>;
    onUnmap: () => Promise<void>;
}

export const RemapModal: React.FC<RemapModalProps> = ({
    remappingTarget,
    onClose,
    canonicalIndex,
    onRemap,
    onUnmap
}) => {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredIndexes = useMemo(() => {
        const term = searchTerm.toLowerCase();
        return canonicalIndex.filter(k => 
            k.label.toLowerCase().includes(term) || 
            k.category.toLowerCase().includes(term) ||
            k.description?.toLowerCase().includes(term)
        );
    }, [canonicalIndex, searchTerm]);

    if (!remappingTarget) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                            Remap Question
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-1">
                            Mapping <strong className="text-brand-600 dark:text-brand-400">{remappingTarget.questionId}</strong>: {remappingTarget.questionText}
                        </p>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center gap-4">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search canonical indexes..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition-all dark:text-white"
                            autoFocus
                        />
                    </div>
                    <button 
                        onClick={async () => { await onUnmap(); onClose(); }}
                        className="flex items-center gap-2 px-4 py-2.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl text-sm font-bold transition-colors"
                    >
                        <Trash2 className="w-4 h-4" /> Unmap
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-2 bg-slate-50/30 dark:bg-slate-950/30">
                    {filteredIndexes.map(key => (
                        <button
                            key={key.id}
                            onClick={async () => {
                                await onRemap(key.id);
                                onClose();
                            }}
                            className="w-full text-left p-4 rounded-xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-md transition-all duration-200 flex items-center justify-between group"
                        >
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">{key.category}</div>
                                <div className="text-sm font-bold text-slate-900 dark:text-white">{key.label}</div>
                                <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">{key.description}</div>
                            </div>
                            <CheckCircle2 className="w-5 h-5 text-slate-200 dark:text-slate-800 group-hover:text-brand-500" />
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
