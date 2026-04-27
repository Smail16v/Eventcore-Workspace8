
import React, { useState, useEffect } from 'react';
import { X, Shield, Sparkles, Check, Database, HelpCircle, Loader2 } from 'lucide-react';
import { QuestionDef, CanonicalKey, Project } from '../types';
import { findBestMapping } from '../services/mappingService';
import { updateProjectMapping, fetchCanonicalIndex } from '../services/firebase';
import { suggestCanonicalMappings } from '../services/geminiService';
import { logActivity } from '../services/loggingService';
import { addHistoryLog } from '../services/historyService';
import { auth } from '../services/firebase';
import Loader from './Loader';

interface Props {
  project: Project;
  questions: QuestionDef[];
  onClose: () => void;
  onSave: () => void;
}

export const MappingModal: React.FC<Props> = ({ project, questions, onClose, onSave }) => {
  const [canonicalKeys, setCanonicalKeys] = useState<CanonicalKey[]>([]);
  // Local state tracks KeyID -> QuestionID for UI convenience (1:1 per key representation)
  // Note: Underlying data model supports N:1 (Multiple Questions -> Single Key)
  const [uiMapping, setUiMapping] = useState<Record<string, string>>({}); 
  const [loading, setLoading] = useState(true);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [aiUsed, setAiUsed] = useState(false);

  useEffect(() => {
    const init = async () => {
      const keys = await fetchCanonicalIndex();
      setCanonicalKeys(keys);
      
      // Invert Project Mapping (Q->Key) to UI Mapping (Key->Q)
      // Warning: If multiple questions map to the same key, only the last one wins in this UI view.
      const initialUiMap: Record<string, string> = {};
      if (project.canonicalMapping) {
          Object.entries(project.canonicalMapping).forEach(([qId, keyId]) => {
              initialUiMap[String(keyId)] = qId;
          });
      }
      setUiMapping(initialUiMap);
      
      setLoading(false);
    };
    init();
  }, [project.canonicalMapping]);

  const handleAutoMap = async () => {
    setIsAiThinking(true);
    
    // AI returns { QID: KeyID }
    const aiSuggestions = (await suggestCanonicalMappings(questions, canonicalKeys)) as Record<string, string>;
    
    // Convert to UI format { KeyID: QID }
    const newUiMapping = { ...uiMapping };

    // 1. Apply AI suggestions
    Object.entries(aiSuggestions).forEach(([qId, val]) => {
        const ckId = String(val);
        if (canonicalKeys.some(k => k.id === ckId)) {
            newUiMapping[ckId] = qId;
        }
    });

    // 2. Keyword Fallback
    canonicalKeys.forEach(key => {
        if (!newUiMapping[key.id]) {
            const qMatch = questions.find(q => findBestMapping(q.text, [key]));
            if (qMatch) newUiMapping[key.id] = qMatch.id;
        }
    });

    setUiMapping(newUiMapping);
    setAiUsed(true);
    setIsAiThinking(false);
  };

  const handleSave = async () => {
    if (!project.id) return;
    
    // Convert UI Mapping (Key->Q) back to Storage Format (Q->Key)
    const storageMapping: Record<string, string> = {};
    Object.entries(uiMapping).forEach(([keyId, qId]) => {
        if (qId) storageMapping[String(qId)] = keyId;
    });

    await updateProjectMapping(project.id, storageMapping);
    
    if (auth.currentUser) {
        await logActivity(
            auth.currentUser.uid, 
            auth.currentUser.email || 'unknown', 
            'PERMISSION_CHANGE', 
            `Updated canonical mapping for ${project.name}${aiUsed ? ' using AI-assisted mapping' : ''}`,
            project.id
        );
        await addHistoryLog(
            auth.currentUser.uid, 
            auth.currentUser.email || 'Admin', 
            'MAPPING', 
            `Updated canonical mapping for '${project.name}' ${aiUsed ? '(AI Assisted)' : ''}`,
            project.id
        );
    }
    onSave();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose}></div>
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-4xl rounded-[32px] shadow-2xl flex flex-col h-[85vh] border border-transparent dark:border-slate-800 animate-in zoom-in-95 duration-300">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 rounded-t-[32px]">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-brand-500" /> Canonical Mapper
            </h2>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest opacity-60">Standardize project metrics</p>
          </div>
          <div className="flex gap-2">
             <button 
                onClick={handleAutoMap} 
                disabled={isAiThinking}
                className="flex items-center gap-2 px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-xl text-xs font-bold transition-all shadow-md disabled:opacity-70 disabled:cursor-wait"
             >
                {isAiThinking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isAiThinking ? 'AI Analyzing...' : 'AI Suggest Mappings'}
             </button>
             <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-auto custom-scrollbar p-6 space-y-4 bg-white dark:bg-slate-900">
          {loading ? <div className="h-full flex items-center justify-center"><Loader label="Fetching Schema" /></div> : (
            <div className="grid grid-cols-1 gap-3">
              {canonicalKeys.length === 0 && (
                  <div className="p-8 text-center text-slate-400">
                      <Database className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>No canonical keys defined in the Global Index.</p>
                  </div>
              )}
              {canonicalKeys.map(key => (
                <div key={key.id} className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700 transition-colors hover:border-brand-200 dark:hover:border-slate-600">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded border ${
                            key.expectedType === 'nps' ? 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800' :
                            key.expectedType === 'mean' ? 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800' :
                            'bg-slate-200 text-slate-600 border-slate-300 dark:bg-slate-700 dark:text-slate-400 dark:border-slate-600'
                        }`}>{key.expectedType}</span>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-none">{key.label}</h4>
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium line-clamp-1">{key.description}</p>
                  </div>
                  
                  <div className="relative group min-w-[280px]">
                      <select 
                        value={uiMapping[key.id] || ''} 
                        onChange={e => {
                            const val = e.target.value;
                            setUiMapping(prev => {
                                const next = { ...prev };
                                if (!val) delete next[key.id];
                                else next[key.id] = val;
                                return next;
                            });
                        }}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-brand-500 transition-all appearance-none cursor-pointer hover:border-brand-300 dark:hover:border-brand-700"
                      >
                        <option value="">-- No Mapping --</option>
                        {questions.map(q => (
                            <option key={q.id} value={q.id}>
                                {q.id}: {q.text.length > 60 ? q.text.substring(0, 60) + '...' : q.text}
                            </option>
                        ))}
                      </select>
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                          <svg width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50/50 dark:bg-slate-800/50 rounded-b-[32px]">
          <button onClick={onClose} className="px-6 py-2.5 text-sm font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">Discard Changes</button>
          <button onClick={handleSave} className="px-8 py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg hover:scale-105 active:scale-95 transition-all">
            <Check className="w-4 h-4" /> Save Mappings
          </button>
        </div>
      </div>
    </div>
  );
};
