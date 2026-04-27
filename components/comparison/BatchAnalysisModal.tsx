import React, { useState } from 'react';
import { Project, CanonicalKey } from '../../types';
import { X, Play, Loader2, AlertTriangle, CheckSquare, Square } from 'lucide-react';

interface BatchAnalysisModalProps {
    isOpen: boolean;
    onClose: () => void;
    onRunAnalysis: (selectedProjectIds: string[], overwrite: boolean, targetIndex?: CanonicalKey | null) => Promise<void>;
    projects: Project[];
    isAnalyzing: boolean;
    targetIndex?: CanonicalKey | null;
}

export const BatchAnalysisModal: React.FC<BatchAnalysisModalProps> = ({
    isOpen,
    onClose,
    onRunAnalysis,
    projects,
    isAnalyzing,
    targetIndex
}) => {
    const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
    const [overwrite, setOverwrite] = useState(false);

    if (!isOpen) return null;

    const handleSelectAll = () => {
        if (selectedProjectIds.length === projects.length) {
            setSelectedProjectIds([]);
        } else {
            setSelectedProjectIds(projects.map(p => p.id!));
        }
    };

    const toggleProject = (id: string) => {
        if (selectedProjectIds.includes(id)) {
            setSelectedProjectIds(selectedProjectIds.filter(pid => pid !== id));
        } else {
            setSelectedProjectIds([...selectedProjectIds, id]);
        }
    };

    const handleRun = async () => {
        if (selectedProjectIds.length === 0) return;
        await onRunAnalysis(selectedProjectIds, overwrite, targetIndex);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                            AI Batch Analysis
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-1">
                            Use Gemini AI to automatically map questions to canonical keys.
                        </p>
                    </div>
                    <button 
                        onClick={onClose}
                        disabled={isAnalyzing}
                        className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-50"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-6">
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-500 shrink-0 mt-0.5" />
                        <div className="text-sm text-amber-800 dark:text-amber-300 font-medium">
                            This process uses AI to analyze schemas and find the best matches. It may take a few moments depending on the number of projects and questions.
                        </div>
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Select Projects</h4>
                            <button 
                                onClick={handleSelectAll}
                                className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300"
                            >
                                {selectedProjectIds.length === projects.length ? 'Deselect All' : 'Select All'}
                            </button>
                        </div>
                        <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                            {projects.map(p => (
                                <label key={p.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                                    <div className="text-brand-600 dark:text-brand-400">
                                        {selectedProjectIds.includes(p.id!) ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-slate-300 dark:text-slate-600" />}
                                    </div>
                                    <input 
                                        type="checkbox" 
                                        className="hidden"
                                        checked={selectedProjectIds.includes(p.id!)}
                                        onChange={() => toggleProject(p.id!)}
                                    />
                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                                        <div className="text-xs text-slate-500 truncate">{p.year} • {p.venue}</div>
                                    </div>
                                </label>
                            ))}
                        </div>
                    </div>

                    <label className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer transition-colors">
                        <div className="text-brand-600 dark:text-brand-400">
                            {overwrite ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-slate-300 dark:text-slate-600" />}
                        </div>
                        <input 
                            type="checkbox" 
                            className="hidden"
                            checked={overwrite}
                            onChange={(e) => setOverwrite(e.target.checked)}
                        />
                        <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">Overwrite existing mappings</div>
                            <div className="text-xs text-slate-500 mt-0.5">If checked, AI will re-evaluate and potentially replace current mappings.</div>
                        </div>
                    </label>
                </div>

                <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end gap-3">
                    <button 
                        onClick={onClose}
                        disabled={isAnalyzing}
                        className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleRun}
                        disabled={isAnalyzing || selectedProjectIds.length === 0}
                        className="flex items-center gap-2 px-6 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-bold transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isAnalyzing ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" /> Analyzing...
                            </>
                        ) : (
                            <>
                                <Play className="w-4 h-4" /> Run Analysis
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};
