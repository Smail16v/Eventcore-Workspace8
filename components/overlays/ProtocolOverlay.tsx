
import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Settings, Save, Check, CircleOff, Database, Table } from 'lucide-react';
import { QuestionMeanDefinition } from '../../types';
import { updateProjectMeanRule } from '../../services/firebase';
import Loader from '../Loader';

interface ProtocolOverlayProps {
    rule: QuestionMeanDefinition;
    questionId: string;
    projectId?: string;
    allOptions: string[];
    onClose: () => void;
    n: number;
    detailedStats?: any; // New optional prop for passing full ranking stats
    isAdmin?: boolean;
}

export const ProtocolOverlay: React.FC<ProtocolOverlayProps> = ({ rule, questionId, projectId, allOptions, onClose, n, detailedStats, isAdmin = false }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedWeights, setEditedWeights] = useState<Record<string, number>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isScale, setIsScale] = useState<boolean>(true);

  useEffect(() => {
      if (rule && rule.weights) {
          setEditedWeights(rule.weights);
      }
      setIsScale(rule.isScale !== undefined ? rule.isScale : rule.protocol === 'scale');
  }, [rule]);

  const allRows = useMemo(() => {
      const combined = new Set([...allOptions, ...Object.keys(editedWeights)]);
      return Array.from(combined).sort((a, b) => {
          const wA = editedWeights[a] ?? -999;
          const wB = editedWeights[b] ?? -999;
          return wA - wB; 
      });
  }, [allOptions, editedWeights]);

  const explanation = useMemo(() => {
      switch (rule.protocol) {
          case 'monetary': return "Currency values/ranges are converted to numeric midpoints. Upper open-ended ranges (e.g., 'Over $500') apply a 1.2x multiplier for statistical estimation.";
          case 'age': return "Age ranges utilize the numeric midpoint. Upper open-ended ranges (e.g., '65+') add a 5-year buffer to the lower boundary.";
          case 'scale': return "Qualitative satisfaction or agreement options are mapped to sequential integers (e.g., 1-5) based on the scale order to quantify sentiment.";
          case 'nps': return "Net Promoter Score (NPS) logic classifies weights 9-10 as Promoters, 7-8 as Passives, and 0-6 as Detractors.";
          default: return "Response options are assigned specific numeric weights to calculate a valid weighted average.";
      }
  }, [rule.protocol]);

  const handleWeightChange = (label: string, newVal: string) => {
      const num = parseFloat(newVal);
      setEditedWeights(prev => ({
          ...prev,
          [label]: isNaN(num) ? 0 : num
      }));
  };

  const toggleExclusion = (label: string) => {
      setEditedWeights(prev => {
          const next = { ...prev };
          if (next[label] !== undefined && next[label] !== null) {
              delete next[label];
          } else {
              next[label] = 0;
          }
          return next;
      });
  };

  const handleSave = async () => {
      if (!projectId) return;
      setIsSaving(true);
      try {
          const newRule: QuestionMeanDefinition = {
              ...rule,
              protocol: rule.protocol === 'none' ? 'scale' : rule.protocol,
              weights: editedWeights,
              isScale: isScale
          };
          await updateProjectMeanRule(projectId, questionId, newRule);
          setIsEditing(false);
      } catch (e) {
          alert("Failed to save changes.");
      } finally {
          setIsSaving(false);
      }
  };

  // DETAILED RANKING VIEW
  if (detailedStats && detailedStats.type === 'ranking' && detailedStats.chartData) {
      return (
        <div className="w-full bg-slate-50 dark:bg-slate-800/80 rounded-xl p-6 border border-brand-100 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                <div>
                    <h4 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                        <Table className="w-5 h-5 text-brand-500" /> Scoring Breakdown
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Weighted calculation logic for final ranking positions.</p>
                </div>
                <button 
                    onClick={onClose} 
                    className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-500 hover:text-brand-600 transition-colors shadow-sm"
                >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                            <th className="py-3 px-4 font-black uppercase text-[10px] text-slate-400 tracking-wider">Choices</th>
                            <th className="py-3 px-4 font-black uppercase text-[10px] text-slate-400 tracking-wider font-mono">Calculation Formula</th>
                            <th className="py-3 px-4 font-black uppercase text-[10px] text-slate-400 tracking-wider text-right">Total Score</th>
                            <th className="py-3 px-4 font-black uppercase text-[10px] text-slate-400 tracking-wider text-center">Rank</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                        {detailedStats.chartData.map((row: any) => (
                            <tr key={row.name} className="hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors">
                                <td className="py-3 px-4 font-bold text-slate-700 dark:text-slate-200">{row.name}</td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">{row.calculation}</td>
                                <td className="py-3 px-4 text-right font-black text-brand-600 dark:text-brand-400 text-lg">{row.score}</td>
                                <td className="py-3 px-4 text-center font-bold text-slate-600 dark:text-slate-300">
                                    {row.rankLabel}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
      );
  }

  // STANDARD PROTOCOL VIEW
  return (
    <div className="w-full bg-slate-50 dark:bg-slate-800/80 rounded-xl p-6 border border-brand-100 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-200">
       <div className="flex justify-between items-start mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex-1 pr-8">
             <div className="flex items-center gap-2 mb-2">
                <h4 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-white">Mean Calculation Details</h4>
                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest ${
                    rule.protocol === 'monetary' ? 'bg-green-100 text-green-700' :
                    rule.protocol === 'scale' ? 'bg-purple-100 text-purple-700' :
                    'bg-blue-100 text-blue-700'
                }`}>{rule.protocol}</span>
             </div>
             <div className="space-y-3 mb-4">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed italic">
                    "Mean is calculated only for numeric or ordered questions. All blanks, 'N/A', or non-responses are strictly excluded from both the numerator and denominator."
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
                    {explanation}
                </p>
             </div>
             
             {!isEditing && (
                 <div className="flex flex-col gap-2 bg-white dark:bg-slate-900 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-inner">
                    <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                        <span className="font-bold uppercase tracking-wider text-slate-400">Formula:</span>
                        <span className="font-bold text-brand-600 dark:text-brand-400">Mean = Σ (Response Value × Count) ÷ Total Valid Responses</span>
                    </div>
                    <div className="text-[9px] text-slate-400 uppercase font-bold flex items-center gap-2">
                        <Database className="w-3 h-3" /> Valid Population (n) for this calculation: {n.toLocaleString()}
                    </div>
                 </div>
             )}
          </div>
          
          <div className="flex flex-col gap-2 align-end">
              <button 
                onClick={onClose} 
                className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-500 hover:text-brand-600 transition-colors shadow-sm whitespace-nowrap justify-center"
              >
                 <ArrowLeft className="w-3.5 h-3.5" /> Back to Data
              </button>
              
              {projectId && isAdmin && !isEditing && (
                  <button 
                    onClick={() => setIsEditing(true)}
                    className="flex items-center gap-2 px-3 py-1.5 bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors shadow-sm whitespace-nowrap justify-center"
                  >
                     <Settings className="w-3.5 h-3.5" /> Edit Protocol
                  </button>
              )}

              {isEditing && (
                  <div className="flex items-center gap-2 px-2 py-1.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                      <input 
                          type="checkbox" 
                          id="applySentiment" 
                          checked={isScale} 
                          onChange={(e) => setIsScale(e.target.checked)}
                          className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 w-3 h-3"
                      />
                      <label htmlFor="applySentiment" className="text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                          Apply Sentiment Colors
                      </label>
                  </div>
              )}

              {isEditing && (
                  <button 
                    onClick={handleSave}
                    disabled={isSaving}
                    className="flex items-center gap-2 px-3 py-1.5 bg-brand-600 text-white rounded-lg text-xs font-bold hover:bg-brand-700 transition-colors shadow-sm whitespace-nowrap justify-center"
                  >
                     {isSaving ? <Loader minimal className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />} Save Changes
                  </button>
              )}
          </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
          {allRows.map((label) => {
              const weight = editedWeights[label];
              const isExcluded = weight === undefined || weight === null;
              
              return (
                  <div key={label} className={`flex justify-between items-center py-2 border-b border-slate-200 dark:border-slate-700/50 border-dashed hover:bg-white/50 dark:hover:bg-slate-800/50 px-2 rounded transition-colors group ${isExcluded ? 'opacity-50' : ''}`}>
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate pr-4 flex-1" title={label}>{label}</span>
                      
                      {isEditing ? (
                          <div className="flex items-center gap-2 shrink-0">
                              <button 
                                onClick={() => toggleExclusion(label)}
                                className={`p-1.5 rounded transition-colors ${isExcluded ? 'text-slate-400 hover:text-slate-600' : 'text-green-600 bg-green-50 dark:bg-green-900/20'}`}
                                title={isExcluded ? "Click to Include" : "Click to Exclude"}
                              >
                                  {isExcluded ? <CircleOff className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                              </button>
                              
                              {!isExcluded ? (
                                  <input 
                                    type="number" 
                                    value={weight} 
                                    onChange={(e) => handleWeightChange(label, e.target.value)}
                                    className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded focus:ring-2 focus:ring-brand-500 outline-none text-right"
                                  />
                              ) : (
                                  <span className="w-16 text-right text-[10px] uppercase font-bold text-slate-400">Excluded</span>
                              )}
                          </div>
                      ) : (
                          <div className="flex items-center gap-3 shrink-0">
                              {isExcluded ? (
                                  <span className="text-[9px] text-slate-300 dark:text-slate-600 uppercase font-bold tracking-widest">Excluded</span>
                              ) : (
                                  <>
                                    <span className="text-[9px] text-slate-300 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">Value</span>
                                    <span className="text-xs font-bold font-mono text-brand-600 dark:text-brand-400 w-12 text-right">{String(weight)}</span>
                                  </>
                              )}
                          </div>
                      )}
                  </div>
              );
          })}
       </div>
    </div>
  );
};
