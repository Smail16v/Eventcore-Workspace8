
import React, { useState } from 'react';
import { Gift, Info, ShieldAlert, Sparkles, RotateCcw, Copy, Check, AlignLeft, Globe, BarChart2, Table, PieChart, ChevronRight, BoxSelect, Sigma } from 'lucide-react';
import { ThumbsUp, ThumbsDown, Minus } from 'lucide-react';
import { formatDisplayId } from '../services/parser';
import { SURVEY_DAY_ID, TIME_OF_DAY_ID } from '../hooks/useProjectData';
import Loader from './Loader';

interface QuestionHeaderProps {
    id: string;
    text: string;
    type: string;
    block?: string;
    stats: any;
    isPrizeCard: boolean;
    isGeo: boolean;
    winnersLength: number;
    isDrawing: boolean;
    handleDrawWinners: () => void;
    showProtocol: boolean;
    setShowProtocol: (val: boolean) => void;
    authoritativeRule: any;
    isAnalyzingText: boolean;
    textAnalysis: any;
    handleAnalyzeText: () => void;
    handleResetAnalysis: () => void;
    detectedPII: boolean;
    viewMode: string;
    setViewMode: (val: any) => void;
    handleCopyTable: () => void;
    copied: boolean;
    handleLoadMap: (type: 'density' | 'regional') => void;
    isLoadingMap: boolean;
    mapViewType?: 'density' | 'regional';
    isMinimal?: boolean;
    chartSubtype?: 'bar' | 'column' | 'pie';
    setChartSubtype?: (val: 'bar' | 'column' | 'pie') => void;
    overallBracket?: { colorClass: string; tooltip: string; pct: number; maxScale?: number } | null;
    geoResolvedCount?: number;
    comparisonMode?: boolean;
    showSummary?: boolean;
    onToggleSummary?: (val: boolean) => void;
    canShowSummary?: boolean;
}

export const QuestionHeader: React.FC<QuestionHeaderProps> = ({
    id, text, type, block, stats, isPrizeCard, isGeo, winnersLength, isDrawing, handleDrawWinners,
    showProtocol, setShowProtocol, authoritativeRule, isAnalyzingText, textAnalysis, handleAnalyzeText, handleResetAnalysis,
    detectedPII, viewMode, setViewMode, handleCopyTable, copied, handleLoadMap, isLoadingMap, mapViewType, isMinimal = false,
    chartSubtype, setChartSubtype, overallBracket, geoResolvedCount, comparisonMode = false,
    showSummary, onToggleSummary, canShowSummary
}) => {
    const isSurveyDay = id === SURVEY_DAY_ID;
    const isTimeOfDay = id === TIME_OF_DAY_ID;
    const isVirtualTemporal = isSurveyDay || isTimeOfDay;
    const isInfo = stats.type === 'info';

    // Determines if we can use subtypes (only for standard chart logic, not wordclouds/geo)
    const supportsChartSubtypes = stats.type !== 'text' && stats.type !== 'ranking' && stats.type !== 'matrix' && !isVirtualTemporal && !isGeo;

    return (
      <div className="flex justify-between items-start mb-6">
        <div className="flex-1 pr-4">
          <div className="flex items-center flex-wrap gap-2 mb-2">
            <span className="text-sm font-bold text-slate-400 dark:text-slate-500">{formatDisplayId(id)}</span>
            {!comparisonMode && (
                <span className="text-[10px] uppercase font-black tracking-widest text-accent-600 dark:text-accent-300 bg-accent-50 dark:bg-accent-900/20 px-2 py-0.5 rounded shadow-sm border border-accent-100/50 dark:border-accent-800/30">
                    {stats.type === 'ranking' ? 'RANKING' : (block || type)}
                </span>
            )}

            {/* Restore the deleted badges here, but wrap them in this condition: */}
            {!comparisonMode && (
                <div className="flex items-center flex-wrap gap-3">
                    {/* MEAN DISPLAY */}
                    {stats.mean && (
                        <span className={`text-[11px] font-bold flex items-center gap-1 select-none ${overallBracket ? 'text-slate-500 dark:text-slate-400' : 'text-brand-600 dark:text-brand-400'}`}>
                            {overallBracket ? (
                                <>
                                    Mean: 
                                    <span 
                                        className={`${overallBracket.colorClass} border-b border-dotted border-current cursor-help`}
                                        title={overallBracket.tooltip}
                                    >
                                        {stats.mean}
                                    </span>
                                    {overallBracket.maxScale && (
                                        <span className="text-[10px] text-slate-400 font-normal">
                                            / {overallBracket.maxScale}
                                        </span>
                                    )}
                                </>
                            ) : (
                                <span>
                                    Mean: {stats.mean}
                                </span>
                            )}
                            <span title="Click to view mean calculation details">
                                <Info 
                                    className="w-3.5 h-3.5 opacity-60 cursor-pointer hover:text-brand-500 hover:opacity-100 transition-all ml-0.5 text-slate-400" 
                                    onClick={() => setShowProtocol(true)}
                                />
                            </span>
                        </span>
                    )}

                    {/* NPS SCORE DISPLAY */}
                    {stats.npsScore !== undefined && stats.npsScore !== null && (
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                            stats.npsScore > 30 ? 'text-white bg-emerald-600 dark:bg-emerald-500' :
                            stats.npsScore > 0 ? 'text-white bg-amber-500 dark:bg-amber-400' :
                            'text-white bg-red-500 dark:bg-red-600'
                        }`}>
                            NPS: {stats.npsScore > 0 ? '+' : ''}{stats.npsScore}
                        </span>
                    )}

                    {/* NPS BREAKDOWN (Unchanged) */}
                    {stats.npsBreakdown && (
                        <div className="flex items-center gap-2 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm ml-1">
                            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1" title="Promoters">
                                <ThumbsUp className="w-3 h-3" /> {stats.npsBreakdown.promoterPct}%
                            </span>
                            <div className="w-[1px] h-3 bg-slate-200 dark:bg-slate-700"></div>
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1" title="Passives">
                                <Minus className="w-3 h-3" /> {stats.npsBreakdown.passivePct}%
                            </span>
                            <div className="w-[1px] h-3 bg-slate-200 dark:bg-slate-700"></div>
                            <span className="text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1" title="Detractors">
                                <ThumbsDown className="w-3 h-3" /> {stats.npsBreakdown.detractorPct}%
                            </span>
                        </div>
                    )}
                </div>
            )}
            {isPrizeCard && !isMinimal && (
              <div className="flex gap-2 ml-2">
                <button onClick={handleDrawWinners} disabled={isDrawing} className="text-[10px] font-bold text-yellow-700 dark:text-yellow-400 bg-yellow-100 dark:bg-yellow-900/30 px-3 py-1 rounded flex items-center gap-1 border border-yellow-300 dark:border-yellow-700 shadow-sm transition-all active:scale-95 hover:bg-yellow-200 dark:hover:bg-yellow-900/50 disabled:opacity-50">
                  {isDrawing ? <Loader minimal className="w-3.5 h-3.5" /> : <Gift className="w-3.5 h-3.5" />}
                  {winnersLength > 0 ? 'Draw Again' : 'Draw Winners'}
                </button>
              </div>
            )}
            
            {!isAnalyzingText && !textAnalysis && stats.type === 'text' && (stats.responses as string[])?.length > 0 && !isMinimal && !isGeo && ( 
               detectedPII && !isPrizeCard ? (
                 <span className="ml-2 px-3 py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-800 select-none cursor-help flex items-center gap-1.5" title="Personal Identifiable Information detected">
                    <ShieldAlert className="w-3 h-3" /> No feedback/comments
                 </span>
               ) : ( !isPrizeCard && (
               <button onClick={handleAnalyzeText} className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1 transition-colors border text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/20 hover:bg-purple-100 dark:hover:bg-purple-900/40 border-purple-200 dark:border-purple-800">
                <Sparkles className="w-3 h-3" /> Analyze Text
              </button> ) )
            )}
            {isAnalyzingText && stats.type === 'text' && ( <span className="ml-2 flex items-center gap-1 text-[10px] text-purple-500 font-bold"><Loader minimal className="w-3 h-3" /> Analyzing...</span> )}
            {textAnalysis && !isMinimal && ( <button onClick={handleResetAnalysis} className="ml-2 text-slate-400 hover:text-red-500 transition-colors" title="Reset Analysis"><RotateCcw className="w-3 h-3" /></button> )}
          </div>
          {!isVirtualTemporal && (
            <p className={`font-medium text-slate-800 dark:text-slate-100 leading-snug ${isInfo ? 'italic' : ''}`}>{text}</p>
          )}
        </div>
        {!isMinimal && (
          <div className="flex items-center gap-4 no-print">
            <div className="bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg flex items-center border border-slate-200 dark:border-slate-800">
              
            {/* Summary Toggle Button */}
              {/* The Sigma button MUST be hidden in the Topline View */}
              {comparisonMode && canShowSummary && onToggleSummary && (
                <>
                  <button 
                    onClick={() => onToggleSummary(!showSummary)} 
                    className={`p-1.5 rounded-lg transition-all border ${
                        showSummary 
                            ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-900/30 dark:border-brand-800 dark:text-brand-400' 
                            : 'border-transparent text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300'
                    }`}
                    title={showSummary ? "View Distribution Details" : "View Summary Metrics"}
                  >
                    <Sigma className="w-4 h-4" />
                  </button>
                  <div className="w-px h-3 bg-slate-300 dark:bg-slate-600 mx-1"></div>
                </>
              )}

              {/* Copy Data Button */}
              {!isGeo && (
                <>
                  <button onClick={handleCopyTable} className={`p-1.5 rounded-md transition-all ${copied ? 'text-green-600' : 'text-slate-400 hover:text-brand-600'}`} title="Copy Data">
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <div className="w-px h-3 bg-slate-300 dark:bg-slate-600 mx-1"></div>
                </>
              )}

              {/* Comparison Mode Chart Buttons */}
              {comparisonMode && !isGeo && (
                <div className="flex items-center gap-1">
                  {viewMode !== 'chart' ? (
                    <button 
                      onClick={() => {
                        setViewMode('chart');
                        if (setChartSubtype) setChartSubtype('column');
                      }} 
                      className="p-1.5 rounded-md transition-all text-slate-400 hover:text-brand-600" 
                      title="Chart View"
                    >
                      <BarChart2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 animate-in fade-in slide-in-from-right-2 duration-300">
                      <button 
                        onClick={() => setChartSubtype && setChartSubtype('column')} 
                        className={`p-1.5 rounded-md transition-all ${chartSubtype === 'column' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`}
                        title="Column Chart"
                      >
                        <BarChart2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => setChartSubtype && setChartSubtype('bar')} 
                        className={`p-1.5 rounded-md transition-all ${chartSubtype === 'bar' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`}
                        title="Bar Chart"
                      >
                        <AlignLeft className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Table Button (Comparison Mode) */}
              {comparisonMode && (
                <button 
                  onClick={() => setViewMode('table')} 
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'table' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`} 
                  title="Table View"
                >
                  <Table className="w-4 h-4" />
                </button>
              )}

              {/* List Button (Comparison Mode - Text Only) */}
              {comparisonMode && stats.type === 'text' && (
                <button 
                  onClick={() => setViewMode('list')} 
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'list' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`} 
                  title="Response List"
                >
                  <AlignLeft className="w-4 h-4" />
                </button>
              )}

              {!comparisonMode && !isGeo && stats.type === 'text' && (
                <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition-all ${viewMode === 'list' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-slate-600'}`} title="Response List">
                  <AlignLeft className="w-4 h-4" />
                </button>
              )}
              
              {/* Map / Density Button (Geo Only) */}
              {!comparisonMode && isGeo && (
                <button 
                  onClick={() => { setViewMode('map'); handleLoadMap('density'); }} 
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'map' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`} 
                  title="Density Map"
                >
                  {isLoadingMap && viewMode === 'map' ? <Loader minimal className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                </button>
              )}

              {/* Regional Map Button (Geo Only) */}
              {!comparisonMode && isGeo && (
                  <button 
                    onClick={() => { setViewMode('chart'); handleLoadMap('regional'); }} 
                    className={`p-1.5 rounded-md transition-all ${viewMode === 'chart' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`} 
                    title="Regional Map"
                  >
                    {isLoadingMap && viewMode === 'chart' ? <Loader minimal className="w-4 h-4" /> : <BarChart2 className="w-4 h-4" />}
                  </button>
              )}

              {/* Standard Chart Toggle (Non-Geo) */}
              {!comparisonMode && !isGeo && (
                  <div className="flex items-center gap-1">
                      <button 
                        onClick={() => setViewMode('chart')} 
                        className={`p-1.5 rounded-md transition-all ${viewMode === 'chart' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-slate-600'}`} 
                        title="Chart View"
                      >
                          <BarChart2 className="w-4 h-4" />
                      </button>

                      {viewMode === 'chart' && supportsChartSubtypes && setChartSubtype && (
                          <div className="flex items-center gap-0.5 border-l border-slate-300 dark:border-slate-600 pl-1 ml-1">
                              <button onClick={() => setChartSubtype('bar')} className={`p-1 rounded ${chartSubtype === 'bar' ? 'text-brand-600 bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-400'}`} title="Bar"><AlignLeft className="w-3.5 h-3.5" /></button>
                              <button onClick={() => setChartSubtype('column')} className={`p-1 rounded ${chartSubtype === 'column' ? 'text-brand-600 bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-400'}`} title="Column"><BarChart2 className="w-3.5 h-3.5" /></button>
                              <button onClick={() => setChartSubtype('pie')} className={`p-1 rounded ${chartSubtype === 'pie' ? 'text-brand-600 bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-400'}`} title="Pie"><PieChart className="w-3.5 h-3.5" /></button>
                          </div>
                      )}
                  </div>
              )}

              {/* Table Button */}
              {!comparisonMode && (
                  <button onClick={() => setViewMode('table')} className={`p-1.5 rounded-md transition-all ${viewMode === 'table' ? 'bg-white dark:bg-slate-900 shadow-sm text-brand-600' : 'text-slate-400 hover:text-brand-600'}`} title="Table View">
                    <Table className="w-4 h-4" />
                  </button>
              )}

            </div>
            {!comparisonMode && (
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    n={(isGeo && geoResolvedCount !== undefined && geoResolvedCount > 0 ? geoResolvedCount : (stats.total || 0)).toLocaleString()}
                </span>
            )}
          </div>
        )}
      </div>
    );
};
