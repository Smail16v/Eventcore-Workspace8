
import React, { useState, useMemo } from 'react';
import Papa from 'papaparse';
import { Project, QuestionMeanDefinition } from '../types';
import { Search, X, Check, AlertCircle, FileText, Gift, Database, RefreshCw, Loader2, Download } from 'lucide-react';
import { parseSchemaCsv } from '../services/parser';
import { processSchemaForMeans } from '../services/schemaProcessorService';
import { extractPrizeInfo, identifyPrizeMapping } from '../services/geminiService';

interface ProtocolAIViewProps {
  projects: Project[];
  onClose: () => void;
  onUpdateProject: (projectId: string, updates: Partial<Project>) => void;
}

export const ProtocolAIView: React.FC<ProtocolAIViewProps> = ({ projects, onClose, onUpdateProject }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const filteredProjects = projects.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.venue.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExport = () => {
    const data: any[] = [];
    
    filteredProjects.forEach(p => {
      if (p.meansTable) {
        Object.entries(p.meansTable).forEach(([qId, def]) => {
          data.push({
            "Project": p.name,
            "Venue": p.venue,
            "Year": p.year,
            "Question ID": qId,
            "Protocol": def.protocol,
            "Is Scale": def.isScale ? 'Yes' : 'No',
            "Question Label": def.questionLabel || ''
          });
        });
      }
    });

    if (data.length === 0) {
      alert("No protocol data available to export for the selected projects.");
      return;
    }

    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `protocol_analysis_export_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRunAnalysis = async (project: Project) => {
      if (!project.id || !project.schemaUrl) return;
      
      setProcessingIds(prev => new Set(prev).add(project.id!));
      try {
          // 1. Fetch Schema
          const res = await fetch(project.schemaUrl);
          if (!res.ok) throw new Error("Failed to fetch schema");
          const text = await res.text();
          
          // 2. Parse
          const qDefs = await parseSchemaCsv(text);
          
          // 3. Process
          const means = await processSchemaForMeans(qDefs, (p, t) => {});
          
          // 4. Update
          onUpdateProject(project.id, { meansTable: means });
          
      } catch (e: any) {
          console.error(e);
          if (e.message?.includes('429') || e.message?.includes('exhausted')) {
              alert("AI Rate Limit Exceeded. Please try again in a minute.");
          } else {
              alert("Analysis failed. Please ensure schema is accessible and try again.");
          }
      } finally {
          setProcessingIds(prev => {
              const next = new Set(prev);
              next.delete(project.id!);
              return next;
          });
      }
  };

  const selectedProject = useMemo(() => 
    projects.find(p => p.id === selectedProjectId) || null
  , [projects, selectedProjectId]);

  return (
    <div className="fixed inset-0 z-[100] bg-slate-100 dark:bg-slate-950 flex flex-col animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-6 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
                <Database className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">Protocol AI View</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Global view of all AI-processed project metadata</p>
            </div>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
            <X className="w-6 h-6 text-slate-400" />
        </button>
      </div>

      {/* Toolbar */}
      <div className="p-6 pb-0 max-w-7xl mx-auto w-full flex items-center justify-between gap-4">
        <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
                type="text" 
                placeholder="Search projects..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
        </div>
        <button 
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-brand-600 hover:border-brand-200 transition-all shadow-sm"
        >
            <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {/* Table Content */}
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-7xl mx-auto w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800">
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 w-64">Project</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Respondents</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Engagement</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Duration</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Protocol Status</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Prize Logic</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Exec Summary</th>
                        <th className="p-4 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Last Sync</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredProjects.map(p => (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                            <td className="p-4">
                                <div className="font-bold text-slate-900 dark:text-white">{p.name}</div>
                                <div className="text-xs text-slate-500">{p.venue} • {p.year}</div>
                            </td>
                            <td className="p-4">
                                <div className="font-mono text-sm font-bold text-slate-700 dark:text-slate-300">
                                    {p.metrics?.totalRespondents || '-'}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] mt-1">
                                    <span className="text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-900/20 px-1.5 py-0.5 rounded">On: {p.metrics?.onlinePercent}%</span>
                                    <span className="text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-900/20 px-1.5 py-0.5 rounded">Site: {p.metrics?.onsitePercent}%</span>
                                </div>
                            </td>
                            <td className="p-4">
                                <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
                                    {p.metrics?.engagement ? `${p.metrics.engagement}%` : '-'}
                                </div>
                            </td>
                            <td className="p-4">
                                <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
                                    {p.metrics?.avgDuration || '-'}
                                </div>
                            </td>
                            <td className="p-4">
                                {(() => {
                                    const isProcessing = p.id && processingIds.has(p.id);
                                    const hasTable = p.meansTable && Object.keys(p.meansTable).length > 0;
                                    const isComplete = hasTable && Object.values(p.meansTable!).every(def => def.questionLabel && def.questionLabel.trim().length > 0);
                                    
                                    if (isProcessing) {
                                        return (
                                            <span className="flex items-center gap-2 text-xs font-bold text-brand-600 dark:text-brand-400 animate-pulse">
                                                <Loader2 className="w-3 h-3 animate-spin" /> Analyzing...
                                            </span>
                                        );
                                    }

                                    if (hasTable) {
                                        return (
                                            <div className="flex items-center gap-2">
                                                <button 
                                                    onClick={() => setSelectedProjectId(p.id || null)}
                                                    className={`flex items-center gap-1.5 text-xs font-bold px-2 py-1 rounded-lg w-fit transition-colors ${
                                                        isComplete 
                                                            ? 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/40' 
                                                            : 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                                                    }`}
                                                >
                                                    {isComplete ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                                                    {isComplete ? 'Ready' : 'Incomplete'} ({Object.keys(p.meansTable!).length})
                                                </button>
                                                <button 
                                                    onClick={() => handleRunAnalysis(p)}
                                                    className="p-1 text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                                                    title="Re-run Analysis"
                                                >
                                                    <RefreshCw className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        );
                                    }

                                    return (
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs text-slate-400">Not Analyzed</span>
                                            {p.schemaUrl && (
                                                <button 
                                                    onClick={() => handleRunAnalysis(p)}
                                                    className="p-1 text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                                                    title="Run Analysis"
                                                >
                                                    <RefreshCw className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}
                            </td>
                            <td className="p-4">
                                <div className="flex flex-col gap-1">
                                    {p.prizeMapping?.prizeQuestionId ? (
                                        <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                                            <Check className="w-3 h-3" /> Mapped
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                                            <AlertCircle className="w-3 h-3" /> No Mapping
                                        </div>
                                    )}
                                    {p.prizeInfo && (
                                        <div className="text-[10px] text-slate-500 truncate max-w-[150px]" title={p.prizeInfo}>
                                            {p.prizeInfo}
                                        </div>
                                    )}
                                </div>
                            </td>
                            <td className="p-4">
                                {p.executiveSlides && p.executiveSlides.length > 0 ? (
                                    <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-900/20 px-2 py-1 rounded-lg w-fit">
                                        <FileText className="w-3 h-3" /> {p.executiveSlides.length} Slide(s)
                                    </div>
                                ) : (
                                    <span className="text-xs text-slate-400">-</span>
                                )}
                            </td>
                            <td className="p-4 text-xs text-slate-500 font-mono">
                                {p.lastSyncedAt ? new Date(p.lastSyncedAt).toLocaleDateString() : '-'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>

      {/* Details Modal */}
      {selectedProject && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedProjectId(null)}></div>
            <div className="relative bg-white dark:bg-slate-900 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200 dark:border-slate-800">
                <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">{selectedProject.name}</h3>
                        <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-1">Protocol Analysis Details</p>
                    </div>
                    <button onClick={() => setSelectedProjectId(null)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="p-0 max-h-[60vh] overflow-y-auto custom-scrollbar">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0 z-10 shadow-sm">
                            <tr>
                                <th className="p-4 font-bold text-slate-500 text-[10px] uppercase tracking-widest w-24">Question ID</th>
                                <th className="p-4 font-bold text-slate-500 text-[10px] uppercase tracking-widest w-32">Protocol</th>
                                <th className="p-4 font-bold text-slate-500 text-[10px] uppercase tracking-widest w-16">Scale</th>
                                <th className="p-4 font-bold text-slate-500 text-[10px] uppercase tracking-widest">Question Label</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {selectedProject.meansTable && Object.entries(selectedProject.meansTable)
                                .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
                                .map(([qId, def]: [string, any]) => (
                                <tr key={qId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                                    <td className="p-4 font-mono text-xs font-bold text-slate-700 dark:text-slate-300">{qId}</td>
                                    <td className="p-4">
                                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${
                                            def.protocol === 'nps' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' :
                                            def.protocol === 'scale' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
                                            'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                        }`}>
                                            {def.protocol}
                                        </span>
                                    </td>
                                    <td className="p-4 text-xs text-slate-500 font-medium">
                                        {def.isScale ? 'Yes' : '-'}
                                    </td>
                                    <td className="p-4">
                                        <input 
                                            type="text" 
                                            defaultValue={def.questionLabel || ''}
                                            placeholder="Add question label..."
                                            className="bg-transparent border-b border-transparent group-hover:border-slate-200 focus:border-blue-500 outline-none text-xs w-full transition-colors placeholder:text-slate-300 dark:placeholder:text-slate-700"
                                            onBlur={(e) => {
                                                const newValue = e.target.value.trim();
                                                if (newValue !== (def.questionLabel || '')) {
                                                    if (!selectedProject.id) return;
                                                    const newMeansTable = { ...selectedProject.meansTable };
                                                    newMeansTable[qId] = { ...def, questionLabel: newValue };
                                                    onUpdateProject(selectedProject.id, { meansTable: newMeansTable });
                                                }
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.currentTarget.blur();
                                                }
                                            }}
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};
