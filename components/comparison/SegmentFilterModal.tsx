import React, { useState } from 'react';
import { X, Check } from 'lucide-react';
import { CanonicalKey } from '../../types';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    canonicalIndex: CanonicalKey[];
    selectedSegments: string[];
    onApply: (segments: string[]) => void;
}

export const SegmentFilterModal: React.FC<Props> = ({ isOpen, onClose, canonicalIndex, selectedSegments, onApply }) => {
    const [localSelected, setLocalSelected] = useState<string[]>(selectedSegments || []);
    const [searchTerm, setSearchTerm] = useState('');

    if (!isOpen) return null;

    const toggleSegment = (id: string) => {
        if (localSelected.includes(id)) {
            setLocalSelected(localSelected.filter(s => s !== id));
        } else {
            setLocalSelected([...localSelected, id]);
        }
    };

    const filteredIndex = canonicalIndex.filter(k => 
        k.label.toLowerCase().includes(searchTerm.toLowerCase()) || 
        k.category.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleApply = () => {
        onApply(localSelected);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-300">
                
                <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30 rounded-t-3xl">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white">Configure Analysis Segments</h3>
                        <p className="text-xs font-medium text-slate-500 mt-1">Select canonical questions to enable cross-tabulation in the Dashboard natively.</p>
                    </div>
                    <button onClick={onClose} className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-all shadow-sm">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto custom-scrollbar flex-1 flex flex-col gap-4">
                    <input 
                        type="search" 
                        placeholder="Search canonical questions..." 
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm focus:border-brand-500 outline-none transition-colors"
                    />
                    
                    <div className="flex flex-col gap-2">
                        {filteredIndex.map(idx => {
                            const isSelected = localSelected.includes(idx.id);
                            return (
                                <button
                                    key={idx.id}
                                    onClick={() => toggleSegment(idx.id)}
                                    className={`flex items-start gap-4 p-4 border rounded-xl transition-all text-left group ${isSelected ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'}`}
                                >
                                    <div className={`w-5 h-5 rounded mt-0.5 border flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'bg-brand-500 border-brand-500 text-white' : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'}`}>
                                        {isSelected && <Check className="w-3.5 h-3.5" />}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 mb-0.5">
                                            <span className={`text-xs font-bold uppercase tracking-widest ${isSelected ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`}>{idx.category}</span>
                                        </div>
                                        <div className={`text-sm font-bold ${isSelected ? 'text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}>{idx.label}</div>
                                    </div>
                                </button>
                            );
                        })}
                        {filteredIndex.length === 0 && (
                            <div className="py-8 text-center text-sm font-medium text-slate-400">No canonical questions found.</div>
                        )}
                    </div>
                </div>

                <div className="px-6 py-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 rounded-b-3xl flex justify-between items-center gap-4">
                    <button onClick={onClose} className="px-6 py-2.5 text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleApply} className="bg-brand-600 hover:bg-brand-700 text-white px-8 py-2.5 rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition-all focus:ring-4 focus:ring-brand-500/30 outline-none flex items-center gap-2">
                        Apply & Save <span className="bg-white/20 px-2 py-0.5 rounded-full text-[10px]">{localSelected.length}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};
