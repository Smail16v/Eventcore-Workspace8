import React, { useState } from 'react';
import { Project } from '../../types';
import { X, Search, CheckSquare, Square, Plus } from 'lucide-react';

interface AddProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    availableProjects: Project[];
    onAdd: (projectId: string) => void;
}

export const AddProjectModal: React.FC<AddProjectModalProps> = ({
    isOpen,
    onClose,
    availableProjects,
    onAdd
}) => {
    const [searchTerm, setSearchTerm] = useState('');

    if (!isOpen) return null;

    const filteredProjects = availableProjects.filter(p => 
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.venue?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.year?.toString().includes(searchTerm)
    );

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                            Add Project to Comparison
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-1">
                            Select a project to load into the comparison table.
                        </p>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 border-b border-slate-100 dark:border-slate-800">
                    <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search projects..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition-all dark:text-white"
                            autoFocus
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-2 bg-slate-50/30 dark:bg-slate-950/30">
                    {filteredProjects.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 dark:text-slate-400 text-sm">
                            No projects found matching your search.
                        </div>
                    ) : (
                        filteredProjects.map(p => (
                            <button 
                                key={p.id} 
                                onClick={() => onAdd(p.id!)}
                                className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-md transition-all bg-white dark:bg-slate-900 text-left"
                            >
                                <div className="w-10 h-10 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-1 flex items-center justify-center shrink-0">
                                    <img src={p.logoUrl || "https://picsum.photos/100/100"} className="max-w-full max-h-full object-contain rounded" alt={p.name} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                                    <div className="text-xs text-slate-500 truncate mt-1">{p.year} • {p.venue}</div>
                                </div>
                                <Plus className="w-5 h-5 text-slate-300 group-hover:text-brand-500" />
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};
