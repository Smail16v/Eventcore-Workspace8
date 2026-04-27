
import React from 'react';
import { EyeOff, Check, BarChart2, Table, Globe, AlignLeft, LineChart, MessageSquare, CheckSquare, Square } from 'lucide-react';
import { CardLayoutConfig, QuestionDef } from '../../types';

import { SURVEY_DAY_ID, TIME_OF_DAY_ID } from '../../hooks/useProjectData';

interface LayoutOverlayProps {
    isLayoutMode: boolean;
    isHidden: boolean;
    isGeo: boolean;
    isText: boolean;
    isSurveyDay: boolean; // This prop now represents "isVirtualTemporal" from QuestionCard
    allQuestions: QuestionDef[];
    layoutConfig?: CardLayoutConfig;
    onLayoutChange?: (changes: Partial<CardLayoutConfig>) => void;
    comparisonMode?: boolean; 
}

export const LayoutOverlay: React.FC<LayoutOverlayProps> = ({ 
    isLayoutMode, isHidden, isGeo, isText, isSurveyDay, allQuestions, layoutConfig, onLayoutChange, comparisonMode 
}) => {
    if (!isLayoutMode) return null;

    const vConfig = layoutConfig?.verbatimConfig || {};
    const toggleVerbatim = (key: keyof NonNullable<CardLayoutConfig['verbatimConfig']>) => {
        if (!onLayoutChange) return;
        const currentVal = vConfig[key] ?? (key === 'showThemes');
        onLayoutChange({
            verbatimConfig: {
                ...vConfig,
                [key]: !currentVal
            }
        });
    };

    const renderToggle = (label: string, key: keyof NonNullable<CardLayoutConfig['verbatimConfig']>) => {
        const isActive = vConfig[key] ?? (key === 'showThemes');
        return (
            <button 
                onClick={(e) => { e.stopPropagation(); toggleVerbatim(key); }}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-[10px] font-bold transition-all w-full ${isActive ? 'bg-brand-500 text-white border-brand-600 shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300'}`}
            >
                {isActive ? <CheckSquare className="w-3 h-3" /> : <Square className="w-3 h-3" />}
                {label}
            </button>
        );
    };

    return (
        <div 
          onClick={() => onLayoutChange && onLayoutChange({ hidden: !isHidden })}
          className="absolute inset-0 z-50 rounded-xl flex flex-col justify-between p-4 bg-transparent"
        >
            {/* Top Right Selection Indicator */}
            <div className="self-end">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-lg transition-all ${isHidden ? 'bg-slate-200 dark:bg-slate-700 text-slate-400' : 'bg-brand-500 text-white scale-110'}`}>
                    {isHidden ? <EyeOff className="w-4 h-4" /> : <Check className="w-5 h-5 stroke-[3]" />}
                </div>
            </div>

            {/* View Selectors - Only visible if active */}
            {!isHidden && (
                <div 
                  onClick={(e) => e.stopPropagation()} 
                  className="self-center flex flex-col items-center gap-2 w-full max-w-sm"
                >
                    {/* View Mode Switcher */}
                    <div className="bg-white dark:bg-slate-800 p-1.5 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 flex gap-2 animate-in fade-in slide-in-from-bottom-2 mb-2">
                        <button onClick={() => onLayoutChange && onLayoutChange({ defaultView: 'chart' })} className={`p-3 rounded-lg transition-all ${layoutConfig?.defaultView === 'chart' ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 shadow-inner' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'}`} title="Chart"><BarChart2 className="w-5 h-5" /></button>
                        <button onClick={() => onLayoutChange && onLayoutChange({ defaultView: 'table' })} className={`p-3 rounded-lg transition-all ${layoutConfig?.defaultView === 'table' ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 shadow-inner' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'}`} title="Table"><Table className="w-5 h-5" /></button>
                        {isGeo && <button onClick={() => onLayoutChange && onLayoutChange({ defaultView: 'map' })} className={`p-3 rounded-lg transition-all ${layoutConfig?.defaultView === 'map' ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 shadow-inner' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'}`} title="Map"><Globe className="w-5 h-5" /></button>}
                        {isText && <button onClick={() => onLayoutChange && onLayoutChange({ defaultView: 'list' })} className={`p-3 rounded-lg transition-all ${layoutConfig?.defaultView === 'list' ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 shadow-inner' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'}`} title="List"><AlignLeft className="w-5 h-5" /></button>}
                    </div>

                    {/* --- VERBATIM CONFIGURATION --- */}
                    {isText && (
                        <div 
                            className="bg-white/95 dark:bg-slate-800/95 p-4 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full animate-in fade-in slide-in-from-bottom-2 backdrop-blur-sm"
                            onClick={(e) => e.stopPropagation()} 
                        >
                            <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1"><MessageSquare className="w-3 h-3" /> AI Analysis Focus</h5>
                            <div className="grid grid-cols-2 gap-2">
                                {renderToggle("Sentiment", 'showSentiment')}
                                {renderToggle("Themes", 'showThemes')}
                                {renderToggle("Highlights", 'showHighlights')}
                                {renderToggle("Pain Points", 'showPainPoints')}
                                {renderToggle("Suggestions", 'showSuggestions')}
                                {renderToggle("Trends", 'showTrends')}
                                {renderToggle("Exec Summary", 'showSummary')}
                            </div>
                        </div>
                    )}

                    {/* --- TEMPORAL OVERLAY CONFIG --- */}
                    {isSurveyDay && !comparisonMode && (
                        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 w-64 animate-in fade-in slide-in-from-bottom-2">
                            <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1"><LineChart className="w-3 h-3" /> Time-Series Overlay</h5>
                            <div className="space-y-3">
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-slate-500 uppercase">Target Question</label>
                                    <select 
                                        value={layoutConfig?.overlayQuestionId || ''} 
                                        onChange={(e) => onLayoutChange && onLayoutChange({ overlayQuestionId: e.target.value })}
                                        className="w-full text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:border-brand-500 truncate"
                                    >
                                        <option value="--None--">-- None --</option>
                                        {allQuestions.filter(q => q.id !== SURVEY_DAY_ID && q.id !== TIME_OF_DAY_ID).map(q => (
                                            <option key={q.id} value={q.id}>{q.id}: {q.text.substring(0, 40)}...</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
