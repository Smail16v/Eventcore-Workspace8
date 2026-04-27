import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Table, Sparkles, ThumbsUp, ThumbsDown, Smile, Meh, Frown, AlignLeft, AlertCircle, Trophy, Medal, Flame, Sigma, BarChart2
} from 'lucide-react';
import { QuestionDef, SurveyResponse, Project, CardLayoutConfig } from '../../types';
import { SURVEY_DAY_ID, TIME_OF_DAY_ID } from '../../hooks/useProjectData';
import { useQuestionStatistics, calculateQuestionStatistics } from '../../hooks/useQuestionStatistics';
import { useTextAnalysis } from '../../hooks/useTextAnalysis';
import { useWinners } from '../../hooks/useWinners';
import { useGeoMap } from '../../hooks/useGeoMap';
import { useQuestionCardLogic, getMeanBracket } from '../../hooks/useQuestionCardLogic';
import { QuestionHeader } from '../QuestionHeader';
import { StandardChart } from '../visualizations/StandardChart';
import { TimeSeriesChart } from '../visualizations/TimeSeriesChart';
import { NPSChart } from '../visualizations/NPSChart';
import { MatrixChart } from '../visualizations/MatrixChart';
import { RankingChart } from '../visualizations/RankingChart';
import { WordCloud } from '../visualizations/WordCloud';
import { GeoMap } from '../visualizations/GeoMap';
import { NPSInsight } from '../visualizations/NPSInsight';
import { ResponseList } from '../visualizations/ResponseList';
import { ComparisonChart } from '../visualizations/ComparisonChart';
import { ComparisonResponseList } from '../visualizations/ComparisonResponseList';
import { ComparisonGlobalSummary } from '../visualizations/ComparisonGlobalSummary';
import { WinnersCircle } from '../overlays/WinnersCircle';
import { ProtocolOverlay } from '../overlays/ProtocolOverlay';
import { LayoutOverlay } from '../overlays/LayoutOverlay';
import { RankingTable } from './tables/RankingTable';
import { MatrixTable } from './tables/MatrixTable';
import { StandardTable } from './tables/StandardTable';
import { GeoSummaryTable } from './tables/GeoSummaryTable';
import { TextInsightsBlock } from './TextInsightsBlock';
import { QuestionTypeBadge } from './QuestionTypeBadge';
import { ComparisonProjectData } from '../ComparisonView';
import { ProjectIdentityBadge } from '../ProjectIdentityBadge';

interface QuestionCardProps {
  projectId?: string; 
  projectName?: string;
  question: QuestionDef;
  data: SurveyResponse[];
  populationSize: number;
  activeFilters: string[];
  onToggleFilter: (value: string) => void;
  allQuestions: QuestionDef[];
  defaultViewMode?: string;
  prizeMapping?: Project['prizeMapping'];
  meansTable?: Project['meansTable']; 
  isPrizeCard?: boolean; 
  isLayoutMode?: boolean;
  layoutConfig?: CardLayoutConfig;
  onLayoutChange?: (changes: Partial<CardLayoutConfig>) => void;
  isAdmin?: boolean;
  isDarkMode?: boolean;
  filterState?: any;
  onDrillDown?: any;
  onExclude?: any;
  colorMap?: any;
  comparisonMode?: boolean;
  comparisonProjectsData?: ComparisonProjectData[];
  activeProjectMapping?: Record<string, string>;
  projectLogoUrl?: string;
  activeProjectYear?: string;
  identityDisplayMode?: 'logo' | 'year' | 'both';
  hiddenProjectIds?: string[];
  onToggleVisibility?: (projectId: string) => void;
  deltaBaselineId?: string | null;
  onSetDeltaBaseline?: (projectId: string | null) => void;
  isBatchAnalyzing?: boolean;
  onBatchAnalysisComplete?: () => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({ 
    projectId, projectName, question, data, populationSize, activeFilters, onToggleFilter, allQuestions, 
    defaultViewMode = 'table', prizeMapping, meansTable, isPrizeCard = false,
    isLayoutMode = false, layoutConfig, onLayoutChange, isAdmin = false, isDarkMode = false,
    comparisonMode = false, comparisonProjectsData = [], activeProjectMapping, 
    projectLogoUrl, activeProjectYear, identityDisplayMode = 'logo',
    hiddenProjectIds, 
    onToggleVisibility,
    deltaBaselineId = null, onSetDeltaBaseline,
    isBatchAnalyzing = false, onBatchAnalysisComplete
}) => {

  const { id, text, type, choices, block } = question;
  const theme = isDarkMode ? 'dark' : 'light';

  // Determine if question is inherently text/verbatim based
  const isVerbatimType = useMemo(() => {
      const t = type.toLowerCase();
      return t.includes('verbatim') || t.includes('text') || id.includes('_TEXT') || id.includes('OTHER') || t === 'itemselectionlist' || t.includes('nps');
  }, [type, id]);

  // Layout Config Derived
  const isHidden = layoutConfig?.hidden ?? false;
  // Default to Chart (Word Cloud) for Verbatim types unless overridden
  const initialView = layoutConfig?.defaultView || (isVerbatimType ? 'chart' : defaultViewMode);

  // Verbatim Configuration Defaults
  const vConfig = layoutConfig?.verbatimConfig || {};
  const showSentiment = vConfig.showSentiment ?? false;
  const showThemes = vConfig.showThemes ?? true;
  const showVerbatimSummary = vConfig.showSummary ?? false;
  const showHighlights = vConfig.showHighlights ?? false;
  const showPainPoints = vConfig.showPainPoints ?? false;
  const showSuggestions = vConfig.showSuggestions ?? false;
  const showTrends = vConfig.showTrends ?? false;

  // Hooks
  const stats = useQuestionStatistics(question, data, layoutConfig, meansTable, allQuestions);
  
  // Local State
  const [viewMode, setViewMode] = useState<string>(comparisonMode ? (stats.type === 'text' ? 'chart' : 'table') : initialView);
  const [chartSubtype, setChartSubtype] = useState<'bar' | 'column' | 'pie'>('bar');
  const [showSummary, setShowSummary] = useState(comparisonMode ? true : false);

  const { textAnalysis, isAnalyzing, handleAnalyzeText, handleResetAnalysis } = useTextAnalysis(
      projectId, 
      projectName, 
      id, 
      text, 
      type, 
      stats,
      {
        showSentiment,
        showThemes,
        showSummary: showVerbatimSummary,
        showHighlights,
        showPainPoints,
        showSuggestions,
        showTrends
      }
  );
  
  const { winners, resolvedLocations, isDrawing, handleDrawWinners, handleResetWinners } = useWinners(data, prizeMapping, id);
  
  const [showProtocol, setShowProtocol] = useState(false); 
  const [verbatimSearch, setVerbatimSearch] = useState('');

  useEffect(() => {
      if (isBatchAnalyzing && onBatchAnalysisComplete) {
          const needsAnalysis = isText && !textAnalysis && (showSentiment || showThemes || showVerbatimSummary || showHighlights || showPainPoints || showSuggestions || showTrends);
          if (needsAnalysis) {
              handleAnalyzeText(true).then(() => {
                  onBatchAnalysisComplete();
              });
          } else {
              onBatchAnalysisComplete();
          }
      }
  }, [isBatchAnalyzing]);

  // Derived Properties
  const authoritativeRule = meansTable ? meansTable[id] : undefined;
  const isGeo = useMemo(() => 
      text.toLowerCase().includes('zip') || 
      text.toLowerCase().includes('postal') || 
      id === 'GEO_SUMMARY_CARD', 
  [text, id]);
  const isSurveyDay = id === SURVEY_DAY_ID;
  const isTimeOfDay = id === TIME_OF_DAY_ID;
  const isText = stats.type === 'text';

  const canShowSummary = useMemo(() => {
    const isNPS = type.toLowerCase() === 'nps' || (stats.npsScore !== null && stats.npsScore !== undefined);
    const hasMean = stats.mean !== null && stats.mean !== undefined;
    return isNPS || hasMean;
  }, [type, stats.npsScore, stats.mean]);

  // Calculate stats for comparison projects for the summary table
  const comparisonStats = useMemo(() => {
    if (!comparisonMode || !comparisonProjectsData.length) return [];
    
    // Determine the Canonical Key for the active project's question
    const canonicalKeyId = activeProjectMapping ? activeProjectMapping[question.id] : null;

    return comparisonProjectsData
        .filter(cp => cp.project.id && !hiddenProjectIds?.includes(cp.project.id))
        .map(cp => {
            let cpQuestion: QuestionDef | undefined;
            const hasCanonicalMapping = cp.project.canonicalMapping && Object.keys(cp.project.canonicalMapping).length > 0;

            // Priority 1: Map using the Canonical Index (if it exists)
            if (hasCanonicalMapping && canonicalKeyId) {
                const cpLocalId = Object.keys(cp.project.canonicalMapping!).find(
                    localId => cp.project.canonicalMapping![localId] === canonicalKeyId
                );
                if (cpLocalId) {
                    cpQuestion = cp.questions.find(q => q.id === cpLocalId);
                }
            } 
            
            // Priority 2: Fallback to exact Question ID mapping (if no index exists, or for virtual questions)
            if (!cpQuestion) {
                cpQuestion = cp.questions.find(q => q.id === question.id);
            }

            if (!cpQuestion) return { project: cp.project, stats: null };
            
            const cpStats = calculateQuestionStatistics(
                cpQuestion, 
                cp.enrichedResponses, 
                layoutConfig, 
                cp.project.meansTable, 
                cp.questions
            );
            return { project: cp.project, stats: cpStats };
        });
  }, [comparisonMode, comparisonProjectsData, question, layoutConfig, hiddenProjectIds, activeProjectMapping]);

  // Safe access helper for TS
  const safeStats = stats as any;

  const parseMeanValue = (val: any) => {
    if (val === null || val === undefined) return null;
    if (typeof val === 'number') return val;
    const parsed = parseFloat(String(val).replace(/[^0-9.-]+/g, ""));
    return isNaN(parsed) ? null : parsed;
  };

  const getBaselineMean = () => {
    if (!deltaBaselineId) return null;
    if (deltaBaselineId === projectId) {
        return parseMeanValue(stats.mean);
    }
    const baselineProject = comparisonStats.find(cs => cs.project.id === deltaBaselineId);
    if (baselineProject && baselineProject.stats?.mean) {
        return parseMeanValue(baselineProject.stats.mean);
    }
    return null;
  };

  const getBaselineNps = () => {
    if (!deltaBaselineId) return null;
    if (deltaBaselineId === projectId) {
        return stats.npsScore !== undefined ? stats.npsScore : null;
    }
    const baselineProject = comparisonStats.find(cs => cs.project.id === deltaBaselineId);
    if (baselineProject && baselineProject.stats?.npsScore !== undefined) {
        return baselineProject.stats.npsScore;
    }
    return null;
  };

  const getBaselineTier = (tier: 'promoterPct' | 'passivePct' | 'detractorPct') => {
    if (!deltaBaselineId) return null;
    if (deltaBaselineId === projectId) {
        return stats.npsBreakdown?.[tier] !== undefined ? stats.npsBreakdown[tier] : null;
    }
    const baselineProject = comparisonStats.find(cs => cs.project.id === deltaBaselineId);
    if (baselineProject && baselineProject.stats?.npsBreakdown?.[tier] !== undefined) {
        return baselineProject.stats.npsBreakdown[tier];
    }
    return null;
  };

  const {
    geoPoints,
    isLoadingMap,
    mapViewType,
    geoResolvedCount,
    handleLoadMap
  } = useGeoMap(question.stats, safeStats.responses);

  const {
    copied,
    handleCopyTable,
    detectedPII,
    wordCloudData
  } = useQuestionCardLogic(
    id,
    text,
    type,
    block,
    isText,
    safeStats,
    authoritativeRule,
    verbatimSearch
  );

  const overallBracket = useMemo(() => 
      getMeanBracket(safeStats.mean || null, authoritativeRule), 
      [safeStats.mean, authoritativeRule]
  );

  // Effects
  
  // 1. Set the initial view mode 
  // Updated to respect the layout config's default view first, even in comparison mode.
  useEffect(() => {
    if (initialView) {
        setViewMode(initialView);
    } else if (comparisonMode) {
        // Fallback for comparison mode if no custom layout is defined
        setViewMode(isText ? 'chart' : 'table');
    }
  }, [comparisonMode, initialView, isText]);

  const hasAttemptedMapLoad = useRef(false);

  // 2. Handle map auto-loading safely separated from view mode logic.
  useEffect(() => {
    if (isGeo && geoPoints.length === 0 && !isLoadingMap && !comparisonMode && !hasAttemptedMapLoad.current) {
        hasAttemptedMapLoad.current = true;
        handleLoadMap(mapViewType);
    }
  }, [isGeo, geoPoints.length, isLoadingMap, mapViewType, handleLoadMap, comparisonMode]);

  // Container Classes
  const containerClasses = useMemo(() => {
      let base = "rounded-xl p-8 transition-all duration-300 relative";
      if (stats.type === 'info') base += " bg-transparent border border-slate-300 dark:border-slate-700 professional-card";
      else base += " bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 report-card";

      if (isLayoutMode) {
          base += " cursor-pointer group";
          if (isHidden) {
              base += " grayscale opacity-60 border-2 border-dashed border-slate-300 dark:border-slate-700 shadow-none hover:opacity-80";
          } else {
              base += " ring-4 ring-brand-500/20 border-2 border-brand-500 shadow-xl scale-[1.01] z-10";
          }
      } else {
          base += " hover:shadow-md";
      }
      return base;
  }, [stats.type, isLayoutMode, isHidden]);

  if (stats.type === 'info') {
    if (comparisonMode) return null;
    return (
      <div className={containerClasses}>
        <LayoutOverlay isLayoutMode={isLayoutMode} isHidden={isHidden} isGeo={isGeo} isText={isText} isSurveyDay={isSurveyDay || isTimeOfDay} allQuestions={allQuestions} layoutConfig={layoutConfig} onLayoutChange={onLayoutChange} comparisonMode={comparisonMode} />
        <QuestionHeader 
          id={id} text={text} type={type} block={block} stats={stats} isPrizeCard={isPrizeCard} isGeo={isGeo} 
          winnersLength={winners.length} isDrawing={isDrawing} handleDrawWinners={handleDrawWinners} 
          showProtocol={showProtocol} setShowProtocol={setShowProtocol} authoritativeRule={authoritativeRule} 
          isAnalyzingText={isAnalyzing} textAnalysis={textAnalysis} handleAnalyzeText={handleAnalyzeText} 
          handleResetAnalysis={handleResetAnalysis} detectedPII={detectedPII} 
          viewMode={viewMode} setViewMode={setViewMode} 
          handleCopyTable={handleCopyTable} copied={copied} 
          handleLoadMap={handleLoadMap} isLoadingMap={isLoadingMap} isMinimal={true} 
          chartSubtype={chartSubtype} setChartSubtype={setChartSubtype}
          overallBracket={overallBracket}
        />
        <div className="flex items-center gap-4 w-full opacity-40 mt-auto"><span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-[0.2em] whitespace-nowrap">INSTRUCTION / INFORMATION SCREEN</span><div className="h-px bg-slate-300 dark:bg-slate-700 flex-1"></div></div>
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      <QuestionTypeBadge isAdmin={isAdmin} isGeo={isGeo} type={question.type} />
        <LayoutOverlay isLayoutMode={isLayoutMode} isHidden={isHidden} isGeo={isGeo} isText={isText} isSurveyDay={isSurveyDay || isTimeOfDay} allQuestions={allQuestions} layoutConfig={layoutConfig} onLayoutChange={onLayoutChange} comparisonMode={comparisonMode} />
        <QuestionHeader 
            id={id} text={text} type={type} block={block} stats={stats} isPrizeCard={isPrizeCard} isGeo={isGeo} 
            winnersLength={winners.length} isDrawing={isDrawing} handleDrawWinners={handleDrawWinners} 
            showProtocol={showProtocol} setShowProtocol={setShowProtocol} authoritativeRule={authoritativeRule} 
            isAnalyzingText={isAnalyzing} textAnalysis={textAnalysis} handleAnalyzeText={handleAnalyzeText} 
            handleResetAnalysis={handleResetAnalysis} detectedPII={detectedPII} 
            viewMode={viewMode} setViewMode={setViewMode} 
            handleCopyTable={handleCopyTable} copied={copied} 
            handleLoadMap={handleLoadMap} isLoadingMap={isLoadingMap} mapViewType={mapViewType}
            chartSubtype={chartSubtype} setChartSubtype={setChartSubtype}
            overallBracket={overallBracket}
            geoResolvedCount={geoPoints.reduce((acc, p) => acc + (p.z || 1), 0)}
            comparisonMode={comparisonMode}
            showSummary={showSummary}
            onToggleSummary={setShowSummary}
            canShowSummary={canShowSummary}
        />
        
        {isPrizeCard && <WinnersCircle winners={winners} isDrawing={isDrawing} onDraw={handleDrawWinners} onReset={handleResetWinners} prizeMapping={prizeMapping} resolvedLocations={resolvedLocations} questionId={id} allQuestions={allQuestions} />}

        {/* RANKING OR PROTOCOL OVERLAY */}
        {/* Updated: ProtocolOverlay now accepts full detailedStats to render specific calculations if provided */}
        {(showProtocol || (stats.type === 'ranking' && showProtocol)) && (
            <div className="mb-6">
                <ProtocolOverlay 
                    rule={authoritativeRule || { protocol: 'none', weights: {} }} 
                    questionId={id} 
                    projectId={projectId} 
                    allOptions={stats.type === 'matrix' ? (question.columns || []) : ((safeStats.chartData as any[])?.map((d: any) => d.name) || [])} 
                    onClose={() => setShowProtocol(false)} 
                    n={safeStats.total}
                    detailedStats={safeStats} 
                    isAdmin={isAdmin}
                />
            </div>
        )}

        {/* TEXT ANALYSIS BLOCK */}
        {isText && !isGeo && comparisonMode ? (
            <div className="w-full animate-in fade-in duration-500">
                {viewMode === 'chart' && (
                    <div className={`grid grid-cols-1 ${
                        {
                            1: 'md:grid-cols-1',
                            2: 'md:grid-cols-2',
                            3: 'md:grid-cols-3',
                            4: 'md:grid-cols-4'
                        }[Math.min((hiddenProjectIds?.includes(projectId || '') ? 0 : 1) + comparisonProjectsData.filter(cp => !hiddenProjectIds?.includes(cp.project.id || '')).length, 4)] || 'md:grid-cols-4'
                    } gap-4 pb-2 pt-2`}>
                        {/* Active Project Card */}
                        {!hiddenProjectIds?.includes(projectId || '') && (() => {
                            return (
                                <div 
                                    className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col transition-all justify-center shadow-sm`}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center justify-center shrink-0">
                                            <ProjectIdentityBadge 
                                                mode={identityDisplayMode}
                                                logoUrl={projectLogoUrl}
                                                projectName={projectName || "Active Project"}
                                                year={activeProjectYear}
                                                imageClassName="h-8 w-auto max-w-[120px] object-contain" 
                                            />
                                        </div>
                                        <div className="flex flex-col items-end justify-center min-w-0">
                                            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 whitespace-nowrap">Sample Size</span>
                                            <span 
                                                className="text-2xl md:text-3xl font-light text-slate-800 dark:text-slate-100 leading-none truncate max-w-full"
                                                title={((stats.responses as string[])?.filter(r => typeof r === 'string' && r.trim()).length || 0).toLocaleString()}
                                            >
                                                {((stats.responses as string[])?.filter(r => typeof r === 'string' && r.trim()).length || 0).toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                        {/* Comparison Projects Cards */}
                        {comparisonProjectsData.map((cp) => {
                            if (hiddenProjectIds?.includes(cp.project.id || '')) return null;
                            const cpQuestion = cp.questions.find(q => q.id === question.id);
                            if (!cpQuestion) return null;
                            const cpStats = calculateQuestionStatistics(cpQuestion, cp.enrichedResponses, layoutConfig, cp.project.meansTable, cp.questions);
                            
                            return (
                                <div 
                                    key={cp.project.id} 
                                    className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col transition-all justify-center shadow-sm`}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center justify-center shrink-0">
                                            <ProjectIdentityBadge 
                                                mode={identityDisplayMode}
                                                logoUrl={cp.project.logoUrl}
                                                projectName={cp.project.name}
                                                year={cp.project.year}
                                                imageClassName="h-8 w-auto max-w-[120px] object-contain" 
                                            />
                                        </div>
                                        <div className="flex flex-col items-end justify-center min-w-0">
                                            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 whitespace-nowrap">Sample Size</span>
                                            <span 
                                                className="text-2xl md:text-3xl font-light text-slate-800 dark:text-slate-100 leading-none truncate max-w-full"
                                                title={((cpStats.responses as string[])?.filter(r => typeof r === 'string' && r.trim()).length || 0).toLocaleString()}
                                            >
                                                {((cpStats.responses as string[])?.filter(r => typeof r === 'string' && r.trim()).length || 0).toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {viewMode === 'table' && (
                    <ComparisonGlobalSummary 
                        questionId={id}
                        questionText={text}
                        activeProjectName={projectName || 'Active Project'}
                        activeProjectLogoUrl={projectLogoUrl}
                        activeProjectYear={activeProjectYear}
                        identityDisplayMode={identityDisplayMode}
                        activeProjectId={projectId}
                        activeStats={stats}
                        comparisonProjectsData={comparisonProjectsData.filter(cp => !hiddenProjectIds?.includes(cp.project.id || ''))}
                    />
                )}

                {viewMode === 'list' && (
                    <ComparisonResponseList 
                        questionId={id}
                        activeProjectName={projectName || 'Active Project'}
                        activeStats={stats}
                        comparisonProjectsData={comparisonProjectsData.filter(cp => !hiddenProjectIds?.includes(cp.project.id || ''))}
                    />
                )}
            </div>
        ) : isText && !isGeo && !comparisonMode ? (
            <>
                {viewMode === 'map' && <GeoMap geoPoints={geoPoints} isLoading={isLoadingMap} mapViewType={mapViewType} theme={theme} />}
                {viewMode === 'chart' && <WordCloud wordCloudData={wordCloudData} theme={theme} />}
                {viewMode === 'list' && (
                    <ResponseList 
                        responses={safeStats.responses as string[] || []} 
                        searchTerm={verbatimSearch}
                        onSearchChange={setVerbatimSearch}
                    />
                )}
                {textAnalysis && viewMode !== 'map' && viewMode !== 'list' && viewMode !== 'chart' && (
                    <TextInsightsBlock 
                        question={question}
                        stats={stats}
                        insights={textAnalysis}
                        onGenerate={handleAnalyzeText}
                        isGenerating={isAnalyzing}
                        showSentiment={showSentiment}
                        showThemes={showThemes}
                        showSummary={showVerbatimSummary}
                        showHighlights={showHighlights}
                        showPainPoints={showPainPoints}
                        showSuggestions={showSuggestions}
                        showTrends={showTrends}
                    />
                )}
                {!textAnalysis && viewMode !== 'map' && viewMode !== 'list' && viewMode !== 'chart' && (
                    <div className="h-40 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center">
                        {isPrizeCard && winners.length === 0 ? ( <p className="text-slate-400 italic text-sm">Prize draw data ready. Click 'Draw Winners' above.</p> ) : (
                            <div className="flex flex-col items-center gap-2">
                                <button 
                                    onClick={() => setViewMode('list')}
                                    className="flex items-center gap-2 px-5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm hover:shadow-md hover:border-brand-500 dark:hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-all group"
                                >
                                    <AlignLeft className="w-4 h-4 text-slate-400 group-hover:text-brand-500 transition-colors" />
                                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">View Response List</span>
                                </button>
                                <p className="text-slate-400/60 text-[10px] mt-2 uppercase tracking-widest font-bold">
                                    or use "Analyze Text" for AI insights
                                </p> 
                            </div>
                        )}
                    </div>
                )}
            </>
        ) : null}

        {/* CHART VISUALIZATIONS */}
        {viewMode === 'chart' && !isText && !isGeo && (
            <>
                <div className="mb-6 min-h-[350px] w-full animate-in fade-in zoom-in-95 duration-500">
                    {comparisonMode ? (
                        <ComparisonChart 
                            question={question}
                            stats={stats}
                            theme={theme}
                            comparisonProjectsData={comparisonProjectsData}
                            projectName={projectName}
                            activeProjectId={projectId}
                            chartType={chartSubtype === 'pie' ? 'column' : chartSubtype}
                            layoutConfig={layoutConfig}
                            hiddenProjectIds={hiddenProjectIds}
                            deltaBaselineId={deltaBaselineId}
                            onSetDeltaBaseline={onSetDeltaBaseline}
                            activeFilters={activeFilters}
                            onToggleFilter={['matrix', 'ranking'].includes(stats.type) ? undefined : onToggleFilter}
                            showSummary={showSummary && canShowSummary}
                        />
                    ) : (
                        (isSurveyDay || isTimeOfDay) ? (
                            <TimeSeriesChart stats={stats} theme={theme} onToggleFilter={onToggleFilter} activeFilters={activeFilters} />
                        ) : safeStats.npsScore !== null && safeStats.npsScore !== undefined ? (
                            <NPSChart stats={stats} theme={theme} />
                        ) : (stats.type === 'matrix') ? (
                            <MatrixChart stats={stats} theme={theme} activeFilters={activeFilters} />
                        ) : (stats.type === 'ranking') ? (
                            <RankingChart 
                                data={safeStats.chartData} 
                                activeFilters={activeFilters} 
                            />
                        ) : (
                            <StandardChart data={safeStats.chartData} theme={theme} onToggleFilter={onToggleFilter} activeFilters={activeFilters} chartType={chartSubtype} />
                        )
                    )}
                </div>
                {!comparisonMode && <NPSInsight npsScore={safeStats.npsScore} npsBreakdown={safeStats.npsBreakdown} />}
            </>
        )}

        {/* RANKING TABLE - UPDATED FOR 3 RANKS + ICONS */}
        {stats.type === 'ranking' && viewMode === 'table' && (
            <>
                <RankingTable 
                    question={question} 
                    stats={stats} 
                    isDarkMode={isDarkMode} 
                    comparisonMode={comparisonMode} 
                    comparisonProjectsData={comparisonProjectsData} 
                    projectLogoUrl={projectLogoUrl} 
                    activeProjectYear={activeProjectYear}
                    identityDisplayMode={identityDisplayMode}
                    projectName={projectName} 
                    hiddenProjectIds={hiddenProjectIds}
                    onToggleVisibility={onToggleVisibility}
                    activeProjectId={projectId}
                    deltaBaselineId={deltaBaselineId}
                    onSetDeltaBaseline={onSetDeltaBaseline}
                    activeFilters={activeFilters}
                    activeProjectMapping={activeProjectMapping}
                    onShowProtocol={() => setShowProtocol(true)}
                    authoritativeRule={authoritativeRule}
                />
            </>
        )}

        {/* MATRIX TABLE VIEW */}
        {stats.type === 'matrix' && viewMode === 'table' && (
            <MatrixTable 
                question={question} 
                stats={stats} 
                isDarkMode={isDarkMode} 
                authoritativeRule={authoritativeRule}
                onShowProtocol={() => setShowProtocol(true)}
                comparisonMode={comparisonMode}
                comparisonProjectsData={comparisonProjectsData}
                projectLogoUrl={projectLogoUrl}
                activeProjectYear={activeProjectYear}
                identityDisplayMode={identityDisplayMode}
                projectName={projectName}
                hiddenProjectIds={hiddenProjectIds}
                onToggleVisibility={onToggleVisibility}
                activeProjectId={projectId}
                deltaBaselineId={deltaBaselineId}
                onSetDeltaBaseline={onSetDeltaBaseline}
                activeFilters={activeFilters}
                activeProjectMapping={activeProjectMapping}
            />
        )}

        {/* STANDARD TABLE VIEW */}
        {viewMode === 'table' && safeStats.chartData && stats.type !== 'ranking' && stats.type !== 'matrix' && id !== 'GEO_SUMMARY_CARD' && (
          showSummary && canShowSummary ? (
            <div className="w-full overflow-x-auto animate-in fade-in duration-500">
                <table className="w-full text-sm border-collapse table-fixed" style={{ minWidth: comparisonMode ? `max(100%, ${200 + (comparisonStats.length + 1) * 120}px)` : '100%' }}>
                    <thead>
                        <tr className="text-left text-[10px] text-slate-400 dark:text-slate-500 uppercase border-b border-slate-100 dark:border-slate-800 tracking-wider">
                            <th className="pb-3 font-semibold w-[200px]">Metric</th>
                            
                            {/* Active Project Column */}
                            {(!comparisonMode || !hiddenProjectIds?.includes(projectId || '')) && (
                                <th className="pb-3 font-semibold text-right">
                                    <div className="flex flex-col items-end gap-1">
                                        {comparisonMode && (
                                            <>
                                                {projectLogoUrl ? (
                                                    <div 
                                                        className={`relative p-1.5 rounded-lg transition-all cursor-pointer ${deltaBaselineId === projectId ? 'bg-purple-50 dark:bg-purple-900/20 ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-slate-900' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                                                        onDoubleClick={() => projectId && onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === projectId ? null : projectId)}
                                                        title={deltaBaselineId === projectId ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                                    >
                                                        <ProjectIdentityBadge
                                                            mode={identityDisplayMode}
                                                            logoUrl={projectLogoUrl}
                                                            projectName={projectName || "Main Project"}
                                                            year={activeProjectYear}
                                                            imageClassName="h-7 w-auto object-contain hover:scale-110 transition-transform"
                                                        />
                                                    </div>
                                                ) : (
                                                    <div 
                                                        className={`cursor-pointer transition-all inline-block font-bold text-sm ${deltaBaselineId === projectId ? 'text-purple-600 dark:text-purple-400 underline decoration-purple-500 decoration-2' : 'text-brand-600 dark:text-brand-400 hover:opacity-80'}`}
                                                        onDoubleClick={() => projectId && onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === projectId ? null : projectId)}
                                                        title={deltaBaselineId === projectId ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                                    >
                                                        {projectName || 'Active'}
                                                    </div>
                                                )}
                                            </>
                                        )}
                                        <span className="text-[9px] opacity-60 font-medium tracking-widest uppercase">N={stats.total?.toLocaleString()}</span>
                                    </div>
                                </th>
                            )}

                            {/* Comparison Project Columns */}
                            {comparisonMode && comparisonStats.map((cs, i) => {
                                const pid = cs.project.id;
                                if (!pid) return null;
                                return (
                                    <th key={i} className="pb-3 font-semibold text-right">
                                        <div className="flex flex-col items-end gap-1">
                                            {cs.project.logoUrl ? (
                                                <div 
                                                    className={`relative p-1.5 rounded-lg transition-all cursor-pointer ${deltaBaselineId === pid ? 'bg-purple-50 dark:bg-purple-900/20 ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-slate-900' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                                                    onDoubleClick={() => onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === pid ? null : pid)}
                                                    title={deltaBaselineId === pid ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                                >
                                                    <ProjectIdentityBadge
                                                        mode={identityDisplayMode}
                                                        logoUrl={cs.project.logoUrl}
                                                        projectName={cs.project.name}
                                                        year={cs.project.year}
                                                        imageClassName="h-7 w-auto object-contain hover:scale-110 transition-transform"
                                                    />
                                                </div>
                                            ) : (
                                                <div 
                                                    className={`cursor-pointer transition-all inline-block font-bold text-sm ${deltaBaselineId === pid ? 'text-purple-600 dark:text-purple-400 underline decoration-purple-500 decoration-2' : 'text-slate-700 dark:text-slate-300 hover:opacity-80'}`}
                                                    onDoubleClick={() => onSetDeltaBaseline && onSetDeltaBaseline(deltaBaselineId === pid ? null : pid)}
                                                    title={deltaBaselineId === pid ? "Baseline for comparison (Double-click to clear)" : "Double-click to set as baseline"}
                                                >
                                                    {cs.project.name}
                                                </div>
                                            )}
                                            <span className="text-[9px] opacity-60 font-medium tracking-widest uppercase">N={cs.stats?.total?.toLocaleString()}</span>
                                        </div>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50">
                        {/* Mean Row */}
                        {(stats.mean || comparisonStats.some(cs => cs.stats?.mean)) && (
                            <tr className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                                <td className="py-4 font-medium text-slate-600 dark:text-slate-400">Average (Mean)</td>
                                {(!comparisonMode || !hiddenProjectIds?.includes(projectId || '')) && (() => {
                                    let meanVal = parseMeanValue(stats.mean);
                                    let displayVal = stats.mean || '-';
                                    let colorClass = overallBracket?.colorClass || 'text-brand-600 dark:text-brand-400';

                                    let isDelta = false;
                                    if (deltaBaselineId && deltaBaselineId !== projectId && meanVal !== null) {
                                        const baselineMean = getBaselineMean();
                                        if (baselineMean !== null) {
                                            isDelta = true;
                                            const delta = meanVal - baselineMean;
                                            const isCurrency = typeof stats.mean === 'string' && stats.mean.includes('$');
                                            const prefix = isCurrency ? '$' : '';
                                            const sign = delta > 0 ? '+' : (delta < 0 ? '-' : '');
                                            displayVal = `${sign}${prefix}${Math.abs(delta).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
                                            if (delta > 0) colorClass = 'text-emerald-600 dark:text-emerald-400';
                                            else if (delta < 0) colorClass = 'text-rose-600 dark:text-rose-400';
                                            else colorClass = 'text-slate-500 dark:text-slate-400';
                                        }
                                    }
                                    return (
                                        <td className={`py-4 text-right font-bold ${colorClass}`}>
                                            {!isDelta && overallBracket ? (
                                                <span 
                                                    className="cursor-help border-b border-dotted border-current" 
                                                    title={overallBracket.tooltip}
                                                >
                                                    {displayVal}
                                                </span>
                                            ) : (
                                                <span>{displayVal}</span>
                                            )}
                                            {!isDelta && overallBracket?.maxScale && (
                                                <span className="text-xs text-slate-400 font-normal ml-1">/ {overallBracket.maxScale}</span>
                                            )}
                                        </td>
                                    );
                                })()}
                                {comparisonMode && comparisonStats.map((cs, i) => {
                                    const pid = cs.project.id;
                                    let meanVal = parseMeanValue(cs.stats?.mean);
                                    let displayVal = cs.stats?.mean || '-';
                                    const cpBracket = getMeanBracket(cs.stats?.mean || null, authoritativeRule);
                                    let colorClass = cpBracket?.colorClass || 'text-brand-600 dark:text-brand-400';

                                    let isDelta = false;
                                    if (deltaBaselineId && deltaBaselineId !== pid && meanVal !== null) {
                                        const baselineMean = getBaselineMean();
                                        if (baselineMean !== null) {
                                            isDelta = true;
                                            const delta = meanVal - baselineMean;
                                            const isCurrency = typeof cs.stats?.mean === 'string' && cs.stats.mean.includes('$');
                                            const prefix = isCurrency ? '$' : '';
                                            const sign = delta > 0 ? '+' : (delta < 0 ? '-' : '');
                                            displayVal = `${sign}${prefix}${Math.abs(delta).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
                                            if (delta > 0) colorClass = 'text-emerald-600 dark:text-emerald-400';
                                            else if (delta < 0) colorClass = 'text-rose-600 dark:text-rose-400';
                                            else colorClass = 'text-slate-500 dark:text-slate-400';
                                        }
                                    }
                                    return (
                                        <td key={i} className={`py-4 text-right font-bold ${colorClass}`}>
                                            {!isDelta && cpBracket ? (
                                                <span 
                                                    className="cursor-help border-b border-dotted border-current" 
                                                    title={cpBracket.tooltip}
                                                >
                                                    {displayVal}
                                                </span>
                                            ) : (
                                                <span>{displayVal}</span>
                                            )}
                                            {!isDelta && cpBracket?.maxScale && (
                                                <span className="text-xs text-slate-400 font-normal ml-1">/ {cpBracket.maxScale}</span>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        )}

                        {/* NPS Score Row */}
                        {((stats.npsScore !== null && stats.npsScore !== undefined) || comparisonStats.some(cs => cs.stats?.npsScore !== null && cs.stats?.npsScore !== undefined)) && (
                            <tr className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                                <td className="py-4 font-medium text-slate-600 dark:text-slate-400">Net Promoter Score (NPS)</td>
                                
                                {/* Active Project NPS */}
                                {(!comparisonMode || !hiddenProjectIds?.includes(projectId || '')) && (() => {
                                    const npsVal = stats.npsScore;
                                    let displayVal = npsVal !== null && npsVal !== undefined ? `${npsVal > 0 ? '+' : ''}${npsVal}` : '-';
                                    let colorClass = npsVal !== null && npsVal !== undefined 
                                        ? (npsVal > 40 ? 'text-emerald-600 dark:text-emerald-400' : (npsVal > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')) 
                                        : 'text-slate-500 dark:text-slate-400';

                                    if (deltaBaselineId && deltaBaselineId !== projectId && npsVal !== null && npsVal !== undefined) {
                                        const baselineNps = getBaselineNps();
                                        if (baselineNps !== null && baselineNps !== undefined) {
                                            const delta = npsVal - baselineNps;
                                            displayVal = `${delta > 0 ? '+' : ''}${delta.toFixed(0)}`;
                                            colorClass = delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : (delta < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400');
                                        }
                                    }
                                    return <td className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                })()}

                                {/* Comparison Projects NPS */}
                                {comparisonMode && comparisonStats.map((cs, i) => {
                                    const cpNps = cs.stats?.npsScore;
                                    let displayVal = cpNps !== null && cpNps !== undefined ? `${cpNps > 0 ? '+' : ''}${cpNps}` : '-';
                                    let colorClass = cpNps !== null && cpNps !== undefined 
                                        ? (cpNps > 40 ? 'text-emerald-600 dark:text-emerald-400' : (cpNps > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')) 
                                        : 'text-slate-500 dark:text-slate-400';

                                    if (deltaBaselineId && cs.project.id !== deltaBaselineId && cpNps !== null && cpNps !== undefined) {
                                        const baselineNps = getBaselineNps();
                                        if (baselineNps !== null && baselineNps !== undefined) {
                                            const delta = cpNps - baselineNps;
                                            displayVal = `${delta > 0 ? '+' : ''}${delta.toFixed(0)}`;
                                            colorClass = delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : (delta < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400');
                                        }
                                    }
                                    return <td key={i} className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                })}
                            </tr>
                        )}

                        {/* NPS Breakdown Rows */}
                        {(stats.npsBreakdown || comparisonStats.some(cs => cs.stats?.npsBreakdown)) && (
                            <>
                                {/* PROMOTERS */}
                                <tr className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                                    <td className="py-4 font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                                        <ThumbsUp className="w-3.5 h-3.5 text-emerald-500" /> Promoters (9-10)
                                    </td>
                                    {(!comparisonMode || !hiddenProjectIds?.includes(projectId || '')) && (() => {
                                        const val = stats.npsBreakdown?.promoterPct;
                                        let displayVal = val !== undefined ? `${val}%` : '-';
                                        let colorClass = 'text-emerald-600 dark:text-emerald-400';
                                        if (deltaBaselineId && deltaBaselineId !== projectId && val !== undefined) {
                                            const baselineVal = getBaselineTier('promoterPct');
                                            if (baselineVal !== null) {
                                                const delta = val - baselineVal;
                                                displayVal = `${delta > 0 ? '+' : ''}${delta}%`;
                                                if (delta > 0) colorClass = 'text-emerald-600 dark:text-emerald-400';
                                                else if (delta < 0) colorClass = 'text-rose-600 dark:text-rose-400';
                                            }
                                        }
                                        return <td className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                    })()}
                                    {comparisonMode && comparisonStats.map((cs, i) => {
                                        const pid = cs.project.id;
                                        const val = cs.stats?.npsBreakdown?.promoterPct;
                                        let displayVal = val !== undefined ? `${val}%` : '-';
                                        let colorClass = 'text-emerald-600 dark:text-emerald-400';
                                        if (deltaBaselineId && deltaBaselineId !== pid && val !== undefined) {
                                            const baselineVal = getBaselineTier('promoterPct');
                                            if (baselineVal !== null) {
                                                const delta = val - baselineVal;
                                                displayVal = `${delta > 0 ? '+' : ''}${delta}%`;
                                                if (delta > 0) colorClass = 'text-emerald-600 dark:text-emerald-400';
                                                else if (delta < 0) colorClass = 'text-rose-600 dark:text-rose-400';
                                            }
                                        }
                                        return <td key={i} className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                    })}
                                </tr>

                                {/* PASSIVES */}
                                <tr className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                                    <td className="py-4 font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                                        <div className="w-3.5 h-3.5 flex items-center justify-center"><div className="w-2 h-0.5 bg-slate-400"></div></div> Passives (7-8)
                                    </td>
                                    {(!comparisonMode || !hiddenProjectIds?.includes(projectId || '')) && (() => {
                                        const val = stats.npsBreakdown?.passivePct;
                                        let displayVal = val !== undefined ? `${val}%` : '-';
                                        let colorClass = 'text-slate-500 dark:text-slate-400';
                                        if (deltaBaselineId && deltaBaselineId !== projectId && val !== undefined) {
                                            const baselineVal = getBaselineTier('passivePct');
                                            if (baselineVal !== null) {
                                                const delta = val - baselineVal;
                                                displayVal = `${delta > 0 ? '+' : ''}${delta}%`;
                                                // Passives usually stay neutral color even with delta
                                            }
                                        }
                                        return <td className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                    })()}
                                    {comparisonMode && comparisonStats.map((cs, i) => {
                                        const pid = cs.project.id;
                                        const val = cs.stats?.npsBreakdown?.passivePct;
                                        let displayVal = val !== undefined ? `${val}%` : '-';
                                        let colorClass = 'text-slate-500 dark:text-slate-400';
                                        if (deltaBaselineId && deltaBaselineId !== pid && val !== undefined) {
                                            const baselineVal = getBaselineTier('passivePct');
                                            if (baselineVal !== null) {
                                                const delta = val - baselineVal;
                                                displayVal = `${delta > 0 ? '+' : ''}${delta}%`;
                                            }
                                        }
                                        return <td key={i} className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                    })}
                                </tr>

                                {/* DETRACTORS (INVERTED COLORS: + is Red, - is Green) */}
                                <tr className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                                    <td className="py-4 font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                                        <ThumbsDown className="w-3.5 h-3.5 text-rose-500" /> Detractors (0-6)
                                    </td>
                                    {(!comparisonMode || !hiddenProjectIds?.includes(projectId || '')) && (() => {
                                        const val = stats.npsBreakdown?.detractorPct;
                                        let displayVal = val !== undefined ? `${val}%` : '-';
                                        let colorClass = 'text-rose-600 dark:text-rose-400';
                                        if (deltaBaselineId && deltaBaselineId !== projectId && val !== undefined) {
                                            const baselineVal = getBaselineTier('detractorPct');
                                            if (baselineVal !== null) {
                                                const delta = val - baselineVal;
                                                displayVal = `${delta > 0 ? '+' : ''}${delta}%`;
                                                if (delta > 0) colorClass = 'text-rose-600 dark:text-rose-400'; // More detractors = Bad
                                                else if (delta < 0) colorClass = 'text-emerald-600 dark:text-emerald-400'; // Fewer detractors = Good
                                            }
                                        }
                                        return <td className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                    })()}
                                    {comparisonMode && comparisonStats.map((cs, i) => {
                                        const pid = cs.project.id;
                                        const val = cs.stats?.npsBreakdown?.detractorPct;
                                        let displayVal = val !== undefined ? `${val}%` : '-';
                                        let colorClass = 'text-rose-600 dark:text-rose-400';
                                        if (deltaBaselineId && deltaBaselineId !== pid && val !== undefined) {
                                            const baselineVal = getBaselineTier('detractorPct');
                                            if (baselineVal !== null) {
                                                const delta = val - baselineVal;
                                                displayVal = `${delta > 0 ? '+' : ''}${delta}%`;
                                                if (delta > 0) colorClass = 'text-rose-600 dark:text-rose-400';
                                                else if (delta < 0) colorClass = 'text-emerald-600 dark:text-emerald-400';
                                            }
                                        }
                                        return <td key={i} className={`py-4 text-right font-bold ${colorClass}`}>{displayVal}</td>;
                                    })}
                                </tr>
                            </>
                        )}
                    </tbody>
                </table>
            </div>
          ) : (
            <StandardTable 
              question={question} 
              stats={stats} 
              isDarkMode={isDarkMode}
              activeFilters={activeFilters}
              onToggleFilter={onToggleFilter}
              isSurveyDay={isSurveyDay}
              layoutConfig={layoutConfig}
              allQuestions={allQuestions}
              comparisonMode={comparisonMode}
              comparisonProjectsData={comparisonProjectsData}
              projectLogoUrl={projectLogoUrl}
              activeProjectYear={activeProjectYear}
              identityDisplayMode={identityDisplayMode}
              projectName={projectName}
              hiddenProjectIds={hiddenProjectIds}
              onToggleVisibility={onToggleVisibility}
              activeProjectId={projectId}
              deltaBaselineId={deltaBaselineId}
              onSetDeltaBaseline={onSetDeltaBaseline}
              activeProjectMapping={activeProjectMapping}
            />
          )
        )}

        {/* UNIFIED GEO SUMMARY VISUALIZATIONS & TABLE */}
        {isGeo && geoPoints.length > 0 && (
            <div className="w-full">
                {viewMode === 'map' && (
                    <div className="mb-6 w-full animate-in fade-in zoom-in-95 duration-500">
                        <GeoMap geoPoints={geoPoints} isLoading={isLoadingMap} mapViewType="density" theme={theme} />
                    </div>
                )}
                {viewMode === 'chart' && (
                    <div className="mb-6 w-full animate-in fade-in zoom-in-95 duration-500">
                        <GeoMap geoPoints={geoPoints} isLoading={isLoadingMap} mapViewType="regional" theme={theme} />
                    </div>
                )}
                {viewMode === 'table' && (
                    <GeoSummaryTable 
                        geoData={geoPoints} 
                        total={geoResolvedCount} 
                        comparisonMode={comparisonMode}
                        comparisonProjectsData={comparisonProjectsData}
                    />
                )}
            </div>
        )}
    </div>
  );
};
