import React, { useState, useEffect } from 'react';
import { X, Check, Settings, Search, Eye, EyeOff, Loader2, Database, LayoutDashboard, FileText, BarChart2 } from 'lucide-react';
import { UserProfile, Project, QuestionDef, ComparisonProject } from '../types';
import { parseSchemaCsv } from '../services/parser';
import { db } from '../services/firebase';
import { collection, getDocs } from 'firebase/firestore';
import Loader from './Loader';

interface VisibilitySettingsModalProps {
    user: UserProfile;
    project: Project;
    availableProjects?: Project[];
    onClose: () => void;
    onSave: (hiddenIds: string[], viewPermissions: { topline: boolean, executive: boolean, raw: boolean, comparisonAllowedProjects?: string[] }) => Promise<void>;
}

type TabType = 'topline' | 'executive' | 'raw' | 'comparison';

const VisibilitySettingsModal: React.FC<VisibilitySettingsModalProps> = ({ user, project, availableProjects = [], onClose, onSave }) => {
    const [questions, setQuestions] = useState<QuestionDef[]>([]);
    const [loading, setLoading] = useState(true);
    const [hiddenIds, setHiddenIds] = useState<string[]>([]);
    
    const [viewPermissions, setViewPermissions] = useState<{
        topline: boolean, 
        executive: boolean, 
        raw: boolean, 
        comparisonAllowedProjects: string[]
    }>({
        topline: true,
        executive: true,
        raw: true,
        comparisonAllowedProjects: []
    });
    
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState<TabType>('topline');
    const [linkedProjects, setLinkedProjects] = useState<Project[]>([]);

    useEffect(() => {
        const loadData = async () => {
            // Load Schema
            if (project.schemaUrl) {
                try {
                    const res = await fetch(project.schemaUrl);
                    const text = await res.text();
                    const parsed = await parseSchemaCsv(text);
                    setQuestions(parsed);
                } catch (e) {
                    console.error("Failed to load schema", e);
                }
            }

            // Load Existing Permissions
            setHiddenIds(user.hiddenQuestions?.[project.id!] || []);
            if (user.viewPermissions?.[project.id!]) {
                const vp = user.viewPermissions[project.id!];
                setViewPermissions({
                    topline: vp.topline ?? true,
                    executive: vp.executive ?? true,
                    raw: vp.raw ?? true,
                    comparisonAllowedProjects: vp.comparisonAllowedProjects || []
                });
            }

            // Load Linked Comparison Projects
            try {
                const compsRef = collection(db, 'comparison_projects');
                const snapshot = await getDocs(compsRef);
                const linkedIds = new Set<string>();
                snapshot.docs.forEach(doc => {
                    const comp = doc.data() as ComparisonProject;
                    if (comp.visibleProjectIds?.includes(project.id!)) {
                        comp.visibleProjectIds.forEach(id => {
                            if (id !== project.id) linkedIds.add(id);
                        });
                    }
                });
                setLinkedProjects(availableProjects.filter(p => linkedIds.has(p.id!)));
            } catch (e) {
                console.error("Failed to load comparison links", e);
            }

            setLoading(false);
        };
        loadData();
    }, [project, user, availableProjects]);

    const handleToggleQuestion = (id: string) => {
        setHiddenIds(prev => prev.includes(id) ? prev.filter(hid => hid !== id) : [...prev, id]);
    };

    const handleToggleProjectAccess = (id: string) => {
        setViewPermissions(prev => {
            const current = prev.comparisonAllowedProjects;
            const updated = current.includes(id) ? current.filter(pid => pid !== id) : [...current, id];
            return { ...prev, comparisonAllowedProjects: updated };
        });
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            await onSave(hiddenIds, viewPermissions);
            onClose();
        } catch (e) {
            alert("Failed to save visibility settings.");
        } finally {
            setSaving(false);
        }
    };

    const filteredQuestions = questions.filter(q => 
        q.text.toLowerCase().includes(searchTerm.toLowerCase()) || 
        q.id.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const isCurrentModuleEnabled = activeTab !== 'comparison' ? viewPermissions[activeTab] : true;

    const toggleCurrentModule = () => {
        if (activeTab === 'comparison') return;
        setViewPermissions(prev => ({ ...prev, [activeTab]: !prev[activeTab] }));
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={onClose}></div>
            <div className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-[32px] shadow-2xl flex flex-col max-h-[85vh] border border-transparent dark:border-slate-800 animate-in zoom-in-95 duration-200">
                
                {/* Header */}
                <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 rounded-t-[32px]">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/30 flex items-center justify-center text-brand-600">
                            <Settings className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight">Access & Visibility</h3>
                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{project.name} &bull; {user.fullName}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
                </div>

                {/* Navigation Tabs */}
                <div className="flex p-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 gap-1">
                    <button onClick={() => setActiveTab('topline')} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'topline' ? 'bg-white dark:bg-slate-800 shadow-sm text-brand-600 dark:text-brand-400 border border-slate-200 dark:border-slate-700' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                        <LayoutDashboard className="w-4 h-4" /> Topline
                    </button>
                    <button onClick={() => setActiveTab('executive')} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'executive' ? 'bg-white dark:bg-slate-800 shadow-sm text-brand-600 dark:text-brand-400 border border-slate-200 dark:border-slate-700' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                        <FileText className="w-4 h-4" /> Exec Summary
                    </button>
                    <button onClick={() => setActiveTab('raw')} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'raw' ? 'bg-white dark:bg-slate-800 shadow-sm text-brand-600 dark:text-brand-400 border border-slate-200 dark:border-slate-700' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                        <Database className="w-4 h-4" /> Raw Data
                    </button>
                    <button onClick={() => setActiveTab('comparison')} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'comparison' ? 'bg-white dark:bg-slate-800 shadow-sm text-brand-600 dark:text-brand-400 border border-slate-200 dark:border-slate-700' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                        <BarChart2 className="w-4 h-4" /> Comparison
                    </button>
                </div>

                {/* Module Control Bar */}
                {activeTab !== 'comparison' && (
                    <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                        <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white capitalize px-2">{activeTab} Access</h4>
                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider px-2 mt-0.5">Allow user to enter this module directly</p>
                        </div>
                        <div 
                            onClick={toggleCurrentModule}
                            className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors relative flex items-center ${isCurrentModuleEnabled ? 'bg-brand-500' : 'bg-slate-200 dark:bg-slate-800'}`}
                        >
                            <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform ${isCurrentModuleEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                        </div>
                    </div>
                )}
                {activeTab === 'comparison' && (
                    <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white capitalize px-2">Allowed Comparison Targets</h4>
                        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider px-2 mt-0.5" style={{lineHeight: 1.6}}>
                            Select which external projects this user can cross-reference when initiating a Comparison View from <strong className="text-slate-700 dark:text-slate-300">{project.name}</strong>.
                        </p>
                    </div>
                )}

                {/* Search Bar (Only for questions) */}
                {activeTab !== 'comparison' && (
                    <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-100 dark:border-slate-800">
                        <div className="relative">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input 
                                type="text" 
                                placeholder="Filter restricted canonical questions..." 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-brand-500 transition-all dark:text-white" 
                            />
                        </div>
                    </div>
                )}

                {/* List Container */}
                <div className="flex-1 overflow-auto custom-scrollbar p-6 space-y-2 bg-slate-50 dark:bg-slate-950/50">
                    {loading ? <div className="h-40 flex items-center justify-center"><Loader minimal /></div> : (
                        activeTab !== 'comparison' ? (
                            !isCurrentModuleEnabled ? (
                                <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                                    <EyeOff className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-4" />
                                    <h5 className="text-sm font-bold text-slate-900 dark:text-white">Module Disabled</h5>
                                    <p className="text-xs text-slate-500 mt-2 max-w-sm">The user is entirely restricted from accessing this module. Individual question visibility controls are suspended until access is granted.</p>
                                </div>
                            ) : (
                                filteredQuestions.map((q, idx) => {
                                    const isVisible = !hiddenIds.includes(q.id);
                                    return (
                                        <div 
                                            key={`${q.id}-${idx}`} 
                                            onClick={() => handleToggleQuestion(q.id)}
                                            className={`flex items-center gap-4 p-3 rounded-xl border cursor-pointer transition-all ${isVisible ? 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 shadow-sm' : 'bg-slate-100 dark:bg-slate-900/30 border-dashed border-slate-200 dark:border-slate-800 opacity-60'}`}
                                        >
                                            <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${isVisible ? 'bg-brand-500 border-brand-500' : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'}`}>
                                                {isVisible ? <Eye className="w-3.5 h-3.5 text-white" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-[9px] font-black bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500 dark:text-slate-400">{q.id}</span>
                                                    <span className="text-[9px] font-black uppercase tracking-tighter text-slate-400">{q.type}</span>
                                                </div>
                                                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 line-clamp-1">{q.text}</p>
                                            </div>
                                        </div>
                                    );
                                })
                            )
                        ) : (
                            // Comparison Projects View
                            linkedProjects.length === 0 ? (
                                <div className="text-center py-12 text-slate-500">
                                    <p className="text-sm font-bold">No Comparison Sets Found</p>
                                    <p className="text-xs mt-2">This project is not currently part of any global Comparison Groups.</p>
                                </div>
                            ) : (
                                linkedProjects.map(p => {
                                    const isAllowed = viewPermissions.comparisonAllowedProjects.includes(p.id!);
                                    return (
                                        <div 
                                            key={p.id} 
                                            onClick={() => handleToggleProjectAccess(p.id!)}
                                            className={`flex items-center gap-4 p-4 rounded-xl border cursor-pointer transition-all ${isAllowed ? 'bg-brand-50/50 dark:bg-brand-900/20 border-brand-200 dark:border-brand-800' : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-slate-300'}`}
                                        >
                                            <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${isAllowed ? 'bg-brand-500 border-brand-500' : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'}`}>
                                                {isAllowed && <Check className="w-3.5 h-3.5 text-white" />}
                                            </div>
                                            <div className="flex items-center gap-3">
                                                {p.logoUrl ? (
                                                    <div className="w-8 h-8 rounded-lg overflow-hidden bg-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                                        <img src={p.logoUrl} alt={p.name} className="w-full h-full object-contain p-1" />
                                                    </div>
                                                ) : (
                                                    <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold shrink-0">
                                                        {(p.name || 'P')[0]}
                                                    </div>
                                                )}
                                                <div>
                                                    <p className="text-sm font-bold text-slate-900 dark:text-white">{p.name}</p>
                                                    <p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mt-0.5">{p.year || 'No Year'} &bull; {p.venue || 'No Venue'}</p>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })
                            )
                        )
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900 rounded-b-[32px]">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hidden sm:block">
                        {activeTab !== 'comparison' 
                            ? `${questions.length - hiddenIds.length} of ${questions.length} Questions Visible`
                            : `${viewPermissions.comparisonAllowedProjects.length} of ${linkedProjects.length} Projects Allowed`}
                    </div>
                    <div className="flex gap-3 w-full sm:w-auto justify-end">
                        <button onClick={onClose} className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors">Cancel</button>
                        <button 
                            onClick={handleSave} 
                            disabled={saving}
                            className="px-8 py-2.5 bg-brand-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-brand-700 transition-all shadow-md disabled:opacity-50"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            Apply Settings
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default VisibilitySettingsModal;
