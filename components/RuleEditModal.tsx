
import React, { useState, useEffect } from 'react';
import { X, Sparkles, Save, Loader2, Play, Copy, Check, List, Type, Tag } from 'lucide-react';
import { CanonicalKey, Blueprint } from '../types';
import { generateRuleFromExamples } from '../services/geminiService';

interface RuleEditModalProps {
  onClose: () => void;
  onSave: (key: CanonicalKey) => void;
  initialData?: CanonicalKey;
}

const AVAILABLE_TYPES = ['Single', 'Multi', 'Matrix', 'Numeric', 'Verbatim', 'Info', 'ItemSelectionList'];

export const RuleEditModal: React.FC<RuleEditModalProps> = ({ onClose, onSave, initialData }) => {
  const [mode, setMode] = useState<'manual' | 'ai' | 'external'>('manual');
  const [loading, setLoading] = useState(false);
  const [examples, setExamples] = useState('');
  const [externalJson, setExternalJson] = useState('');
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'intent' | 'structure'>('intent');

  // Metadata State
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  
  // Blueprint State
  const [keywords, setKeywords] = useState('');
  const [negativeKeywords, setNegativeKeywords] = useState('');

  useEffect(() => {
      if (initialData) {
          setLabel(initialData.label);
          setCategory(initialData.category);
          setDescription(initialData.description || '');
          
          const bp = initialData.blueprint;
          const rc = initialData.ruleConfig;

          // Hydrate from Blueprint (Primary) or Legacy RuleConfig (Fallback)
          if (bp) {
              setKeywords(bp.keywords.join(', '));
              setNegativeKeywords(bp.negativeKeywords.join(', '));
              if (bp.description) setDescription(bp.description);
          } else if (rc) {
              // Auto-Migrate Legacy to Blueprint format in UI
              setKeywords(rc.keywords.join(', '));
              setNegativeKeywords(rc.negativeKeywords.join(', '));
          }
      }
  }, [initialData]);

  const handleGenerate = async () => {
    if (!examples.trim()) return;
    setLoading(true);
    try {
        const result = await generateRuleFromExamples(examples);
        if (result.label) setLabel(result.label);
        if (result.category) setCategory(result.category);
        if (result.description) setDescription(result.description);
        
        // Handle AI generated blueprint
        if (result.blueprint) {
            setKeywords(result.blueprint.keywords?.join(', ') || '');
            setNegativeKeywords(result.blueprint.negativeKeywords?.join(', ') || '');
            if (result.blueprint.description) setDescription(result.blueprint.description);
        } else if (result.ruleConfig) {
            // Fallback if AI returned old format
            setKeywords(result.ruleConfig.keywords.join(', '));
            setNegativeKeywords(result.ruleConfig.negativeKeywords.join(', '));
        }
        setMode('manual');
    } catch (e) {
        alert("Failed to generate rules. Please try again.");
    } finally {
        setLoading(false);
    }
  };

  const handleExternalImport = () => {
      try {
          const result = JSON.parse(externalJson);
          if (result.label || result.title) setLabel(result.label || result.title);
          if (result.category) setCategory(result.category);
          if (result.blueprint) {
              setKeywords(result.blueprint.keywords?.join(', ') || '');
              setNegativeKeywords(result.blueprint.negativeKeywords?.join(', ') || '');
              if (result.blueprint.description) setDescription(result.blueprint.description);
          }
          setMode('manual');
      } catch (e) {
          alert("Invalid JSON format.");
      }
  };

  const handleSave = () => {
      if (!label || !category) {
          alert("Label and Category are required.");
          return;
      }

      const blueprint: Blueprint = {
          keywords: keywords.split(',').map(s => s.trim()).filter(Boolean),
          negativeKeywords: negativeKeywords.split(',').map(s => s.trim()).filter(Boolean),
          description: description || label
      };

      const newKey: CanonicalKey = {
          id: initialData?.id || label.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, ''),
          label,
          category,
          description: description || label,
          expectedType: 'text', // Defaulting since removed from UI
          blueprint
      };

      onSave(newKey);
  };

  const promptTemplate = `You are an expert Data Surveyor. I need to standardize survey questions into a "Canonical Index".

INPUT DATA (Pipe-delimited):
Q# | Label | Type | Text | Choices
[PASTE YOUR EXAMPLES HERE]

TASK: Generate a JSON Blueprint.

OUTPUT JSON FORMAT:
{
  "label": "Canonical Name",
  "category": "Category",
  "description": "Short description of the intent",
  "blueprint": {
    "keywords": ["keyword1", "keyword2"],
    "negativeKeywords": ["exclude1"],
    "description": "Short description of the intent"
  }
}`;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose}></div>
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-3xl rounded-[32px] shadow-2xl flex flex-col max-h-[90vh] border border-transparent dark:border-slate-800 animate-in zoom-in-95">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 rounded-t-[32px]">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              {initialData ? 'Edit Blueprint' : 'New Blueprint'}
            </h2>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest opacity-60">Soft Matching Engine Configuration</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-slate-100 dark:border-slate-800">
            <button onClick={() => setMode('manual')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest transition-colors ${mode === 'manual' ? 'bg-white dark:bg-slate-900 text-brand-600 border-b-2 border-brand-500' : 'bg-slate-50 dark:bg-slate-950 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'}`}>Designer</button>
            <button onClick={() => setMode('ai')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2 ${mode === 'ai' ? 'bg-white dark:bg-slate-900 text-purple-600 border-b-2 border-purple-500' : 'bg-slate-50 dark:bg-slate-950 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'}`}><Sparkles className="w-3.5 h-3.5" /> AI Generator</button>
            <button onClick={() => setMode('external')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest transition-colors ${mode === 'external' ? 'bg-white dark:bg-slate-900 text-amber-600 border-b-2 border-amber-500' : 'bg-slate-50 dark:bg-slate-900 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'}`}>Import JSON</button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-0 bg-white dark:bg-slate-900">
            
            {mode === 'manual' && (
                <div className="flex flex-col h-full">
                    {/* Metadata Section */}
                    <div className="p-6 grid grid-cols-2 gap-6 border-b border-slate-100 dark:border-slate-800">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Metric Label</label>
                            <input type="text" value={label} onChange={e => setLabel(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-brand-500" placeholder="e.g. Overall Satisfaction" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Category</label>
                            <input type="text" value={category} onChange={e => setCategory(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-brand-500" placeholder="e.g. Demographics" />
                        </div>
                        <div className="col-span-2 space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Description</label>
                            <input type="text" value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm font-medium outline-none focus:ring-2 focus:ring-brand-500" placeholder="Short description" />
                        </div>
                    </div>

                    <div className="p-6 flex-1 bg-white dark:bg-slate-900 space-y-6">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex justify-between">
                                <span>Positive Keywords</span>
                                <span className="text-[9px] text-slate-300">Comma separated</span>
                            </label>
                            <input type="text" value={keywords} onChange={e => setKeywords(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm font-mono outline-none focus:ring-2 focus:ring-brand-500" placeholder="e.g. age, how old" />
                            <p className="text-[10px] text-slate-400">Words used to filter candidates before AI semantic matching.</p>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase flex justify-between">
                                <span>Negative Keywords</span>
                                <span className="text-[9px] text-slate-300">Comma separated</span>
                            </label>
                            <input type="text" value={negativeKeywords} onChange={e => setNegativeKeywords(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm font-mono outline-none focus:ring-2 focus:ring-red-500 text-red-600 dark:text-red-400" placeholder="e.g. tenure, how long" />
                            <p className="text-[10px] text-slate-400">If any of these words appear, the question is excluded from candidates.</p>
                        </div>
                    </div>
                </div>
            )}

            {mode === 'ai' && (
                <div className="p-6 space-y-6 flex flex-col h-full">
                    <div className="p-4 bg-purple-50 dark:bg-purple-900/10 border border-purple-100 dark:border-purple-900/20 rounded-xl">
                        <p className="text-sm text-purple-800 dark:text-purple-300 font-medium leading-relaxed">
                            Paste example questions below. AI will extract the Blueprint.<br/>
                            <span className="text-xs opacity-70">Include question text, choices, and negative examples for best results.</span>
                        </p>
                    </div>
                    <textarea 
                        value={examples} 
                        onChange={e => setExamples(e.target.value)} 
                        className="flex-1 w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-sm font-mono outline-none focus:ring-2 focus:ring-purple-500 resize-none min-h-[200px]" 
                        placeholder={`Q3 | Demographics | Single | How old are you? | Under 18;18-24...\nQ6 | U - Age | Single | Which age range are you in? | 12 years or under...\n\nBUT NOT THIS:\nQ16 | Ticketing | Single | How many years have you been attending?`}
                    />
                    <button 
                        onClick={handleGenerate} 
                        disabled={loading || !examples.trim()}
                        className="w-full py-3 bg-purple-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-purple-700 transition-colors shadow-lg disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        Generate Blueprint
                    </button>
                </div>
            )}

            {mode === 'external' && (
                <div className="p-6 space-y-6 flex flex-col h-full">
                    <div className="p-4 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 rounded-xl flex items-start gap-4">
                        <div className="flex-1">
                            <p className="text-xs text-amber-800 dark:text-amber-300 font-bold uppercase tracking-widest mb-2">JSON Template</p>
                            <code className="block bg-white dark:bg-slate-950 p-2 rounded border border-amber-200 dark:border-amber-800 text-[10px] font-mono text-slate-600 dark:text-slate-400 whitespace-pre-wrap max-h-32 overflow-y-auto custom-scrollbar">
                                {promptTemplate}
                            </code>
                        </div>
                        <button onClick={() => { navigator.clipboard.writeText(promptTemplate); setCopied(true); setTimeout(() => setCopied(false), 2000); }} className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-600 hover:text-amber-700 transition-colors shadow-sm">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}</button>
                    </div>
                    <textarea value={externalJson} onChange={e => setExternalJson(e.target.value)} className="flex-1 w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-sm font-mono outline-none focus:ring-2 focus:ring-amber-500 resize-none min-h-[150px]" placeholder="Paste JSON here..." />
                    <button onClick={handleExternalImport} disabled={!externalJson.trim()} className="w-full py-3 bg-amber-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-amber-700 transition-colors shadow-lg disabled:opacity-50"><Play className="w-4 h-4" /> Import Blueprint</button>
                </div>
            )}

        </div>

        {/* Footer */}
        {mode === 'manual' && (
            <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50/50 dark:bg-slate-800/50 rounded-b-[32px]">
                <button onClick={onClose} className="px-6 py-2.5 text-sm font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">Cancel</button>
                <button onClick={handleSave} className="px-8 py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg hover:scale-105 active:scale-95 transition-all">
                    <Save className="w-4 h-4" /> {initialData ? 'Update Blueprint' : 'Create Blueprint'}
                </button>
            </div>
        )}
      </div>
    </div>
  );
};
