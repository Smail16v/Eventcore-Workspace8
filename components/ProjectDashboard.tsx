
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronRight, Settings, Search, Database, LayoutPanelTop, Table as TableIcon, ChevronLeft, ChevronUp, CalendarDays, X, Eye, EyeOff, BarChart2, List as ListIcon, Map as MapIcon, Save, FileText, Download, Sparkles, FileSpreadsheet, Zap } from 'lucide-react';
import { getComparisonProjects, updateComparisonProject } from '../services/firebase';
import { Project, QuestionDef, SurveyResponse, FilterState, UserProfile, CardLayoutConfig, CanonicalKey, ComparisonProject } from '../types';
import { ToplineSummary, SegmentationToolbar } from './ToplineSummary';
import { QuestionCard } from './question-card/QuestionCard';
import { RawDataView } from './RawDataView';
import { ExecutiveSummaryView } from './ExecutiveSummaryView';
import { ComparisonView } from './ComparisonView';
import Loader from './Loader';
import { generateToplineCSV } from '../services/exportService';

// Custom Hooks
import { useProjectData, SURVEY_DAY_ID, TIME_OF_DAY_ID } from '../hooks/useProjectData';
import { useDashboardLayout } from '../hooks/useDashboardLayout';
import { usePopulationFilters } from '../hooks/usePopulationFilters';
import { useTelemetry, useTelemetryViewTrack } from '../hooks/useTelemetry';

interface ProjectDashboardProps {
  project: Project;
  allProjects?: Project[];
  canonicalIndex?: CanonicalKey[];
  onBack: () => void;
  readOnly?: boolean;
  userProfile: UserProfile | null;
  isDarkMode?: boolean;
}

const ProjectDashboard: React.FC<ProjectDashboardProps> = ({ project, allProjects = [], canonicalIndex = [], onBack, readOnly, userProfile, isDarkMode = false }) => {
  const isAdmin = userProfile?.accessLevel === 'all' || userProfile?.accessLevel === 'super-admin';
  
  // 4. Comparison Linking Logic
  const [linkedComparisonProject, setLinkedComparisonProject] = useState<ComparisonProject | null>(null);

  // Batch AI Analysis State
  const [batchAnalysisQueue, setBatchAnalysisQueue] = useState<string[]>([]);
  const [isBatchAnalyzing, setIsBatchAnalyzing] = useState(false);
  const [batchTotal, setBatchTotal] = useState(0);

  const availableViews = useMemo<('topline' | 'executive' | 'raw' | 'comparison')[]>(() => {
    if (!userProfile || isAdmin) {
      return linkedComparisonProject 
        ? ['topline', 'executive', 'raw', 'comparison'] 
        : ['topline', 'executive', 'raw'];
    }
    const permissions = userProfile.viewPermissions?.[project.id!];
    if (!permissions) {
      return linkedComparisonProject 
        ? ['topline', 'executive', 'raw', 'comparison'] 
        : ['topline', 'executive', 'raw'];
    }
    const views: ('topline' | 'executive' | 'raw' | 'comparison')[] = [];
    if (permissions.topline) views.push('topline');
    if (permissions.executive) views.push('executive');
    if (permissions.raw) views.push('raw');
    
    // Dynamic Comparison Visibility
    if (linkedComparisonProject) {
        views.push('comparison'); 
    }
    
    if (views.length === 0) return ['topline']; // Fallback
    return views;
  }, [userProfile, project.id, isAdmin, linkedComparisonProject]);

  const [viewMode, setViewMode] = useState<'topline' | 'raw' | 'executive' | 'comparison'>(availableViews[0]);
  const [isExecutiveFullscreen, setIsExecutiveFullscreen] = useState(false);

  const telemetry = useTelemetry();
  useTelemetryViewTrack(`VIEW_${viewMode.toUpperCase()}`, project.id);

  useEffect(() => {
      const checkComparisonLink = async () => {
          try {
              const cps = await getComparisonProjects();
              // Find the first comparison project that includes this project
              const linked = cps.find(cp => 
                  cp.visibleProjectIds?.includes(project.id!) || 
                  cp.hiddenProjectIds?.includes(project.id!)
              );
              setLinkedComparisonProject(linked || null);
          } catch (e) {
              console.error("Failed to fetch comparison projects", e);
          }
      };
      if (project.id) {
          checkComparisonLink();
      }
  }, [project.id]);

  // 1. Data Fetching Hook
  const { loading, questions, rawResponses, enrichedResponses, surveyDayQuestion, timeOfDayQuestion } = useProjectData(project);

  // 2. Layout Configuration Hook
  const isComparisonMode = viewMode === 'comparison';
  const { isLayoutMode, setIsLayoutMode, layoutConfig, isSavingLayout, updateCardConfig, bulkUpdateCardConfigs, handleSaveLayout } = useDashboardLayout(
      project.id, 
      isComparisonMode ? linkedComparisonProject?.layoutConfig : project.layoutConfig,
      isComparisonMode,
      linkedComparisonProject?.id,
      async (groupId, config) => {
          if (linkedComparisonProject?.id) {
              await updateComparisonProject(linkedComparisonProject.id, { layoutConfig: config });
              // Update local state to reflect the saved changes
              setLinkedComparisonProject(prev => prev ? { ...prev, layoutConfig: config } : null);
          }
      }
  );

  // 3. Population & Filtering Hook
  const { filters, handleToggleFilter, handleClearFilters, globalPopulation } = usePopulationFilters(enrichedResponses);

  const handleRunAllAIAnalysis = () => {
      const textQuestions = questions.filter(q => {
          const config = layoutConfig[q.id] || {};
          if (config.hidden) return false;
          const t = q.type.toLowerCase();
          const isText = t.includes('verbatim') || t.includes('text') || q.id.toLowerCase().includes('_text') || q.id.toLowerCase().includes('other') || t === 'itemselectionlist' || t.includes('nps');
          
          if (!isText) return false;

          const vConfig = config.verbatimConfig || {};
          const hasAIEnabled = vConfig.showSentiment || (vConfig.showThemes ?? true) || vConfig.showSummary || vConfig.showHighlights || vConfig.showPainPoints || vConfig.showSuggestions || vConfig.showTrends;
          
          return hasAIEnabled;
      }).map(q => q.id);

      if (textQuestions.length === 0) {
          alert("No visible text questions configured for AI analysis found.");
          return;
      }

      telemetry.trackInteraction('EXECUTE_BATCH_AI', project.id, { totalQuestions: textQuestions.length });

      setSearchQuery(''); // Clear search to ensure all questions in queue are rendered
      setBatchAnalysisQueue(textQuestions);
      setBatchTotal(textQuestions.length);
      setIsBatchAnalyzing(true);
  };

  // Returns true if q is a Verbatim or ZIP/Postal question
  const isNoiseQuestion = (q: { id: string; type: string; text: string }) => {
      const type = q.type.toLowerCase();
      const text = q.text.toLowerCase();
      const isVerbatim = type.includes('verbatim');

      // ZIP detection via question text
      const isZipByText = (text.includes('zip') || text.includes('postal') || text.includes('post code')) &&
                          !text.includes('latitude') && !text.includes('longitude');

      // ZIP detection via canonical mapping label/id
      const mappedKeyId = project.canonicalMapping?.[q.id];
      const canonicalKey = mappedKeyId ? canonicalIndex.find(k => k.id === mappedKeyId) : undefined;
      const isZipByCanonical = canonicalKey
          ? (() => {
              const label = canonicalKey.label.toLowerCase();
              const id = canonicalKey.id.toLowerCase();
              return label.includes('zip') || label.includes('postal') || id.includes('zip') || id.includes('postal');
          })()
          : false;

      return isVerbatim || isZipByText || isZipByCanonical;
  };

  // True when every noise question is currently hidden
  const noiseQuestionsHidden = questions.length > 0 && questions
      .filter(isNoiseQuestion)
      .every(q => (layoutConfig[q.id] ?? {}).hidden === true);

  const handleToggleNoise = () => {
      const targets = questions.filter(isNoiseQuestion);
      if (targets.length === 0) return;
      const hide = !noiseQuestionsHidden;
      const updates: Record<string, { hidden: boolean }> = {};
      targets.forEach(q => { updates[q.id] = { hidden: hide }; });
      bulkUpdateCardConfigs(updates);
  };

  // Auto-hide noise questions when entering Comparison view for the first time
  // (only if no explicit layout config exists for them yet)
  const noiseDefaultApplied = useRef<string | null>(null);
  useEffect(() => {
      if (!isComparisonMode || questions.length === 0) return;
      const key = linkedComparisonProject?.id ?? '__no_comparison__';
      if (noiseDefaultApplied.current === key) return;

      const savedConfig = (isComparisonMode ? linkedComparisonProject?.layoutConfig : project.layoutConfig) ?? {};
      const noiseQs = questions.filter(isNoiseQuestion);
      if (noiseQs.length === 0) { noiseDefaultApplied.current = key; return; }

      const hasAnySavedNoiseConfig = noiseQs.some(q => savedConfig[q.id] !== undefined);
      if (!hasAnySavedNoiseConfig) {
          const updates: Record<string, { hidden: boolean }> = {};
          noiseQs.forEach(q => { updates[q.id] = { hidden: true }; });
          bulkUpdateCardConfigs(updates);
      }
      noiseDefaultApplied.current = key;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isComparisonMode, questions.length, linkedComparisonProject?.id]);

  // UI State
  const [isExporting, setIsExporting] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [surveyTitle, setSurveyTitle] = useState(project.name);
  
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showComparisonSettings, setShowComparisonSettings] = useState(false);
  const [isExecutiveSettingsMode, setIsExecutiveSettingsMode] = useState(false);

  // Handle Scroll to Top Visibility
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 500);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Question Visibility Filter
  const visibleQuestions = useMemo(() => {
    // Phase 1: Filter by User Permission (UserManagementModal)
    let filtered = questions;
    if (userProfile && (userProfile.accessLevel !== 'all' && userProfile.accessLevel !== 'super-admin')) {
        const pid = project.id || '';
        const hiddenByUser = (userProfile.hiddenQuestions && userProfile.hiddenQuestions[pid]) || [];
        filtered = questions.filter(q => !hiddenByUser.includes(q.id));
    }
    return filtered;
  }, [questions, userProfile, project.id]);

  // Calculate Survey Length based on Response Columns (Max Q#)
  const maxQuestionId = useMemo(() => {
      if (rawResponses.length === 0) return 0;
      let max = 0;
      // Scan header row for Q# pattern (e.g. Q57)
      const headers = Object.keys(rawResponses[0]);
      headers.forEach(k => {
          const match = k.match(/^Q(\d+)/);
          if (match) max = Math.max(max, parseInt(match[1]));
      });
      // Use max found, otherwise fallback to schema length if no Q# pattern found
      return max > 0 ? max : questions.length;
  }, [rawResponses, questions]);

  // V1-Core Optimized Metrics
  const liveMetrics = useMemo(() => {
    const activeData = globalPopulation.activeResponses;
    let dateRangeStr = project.metrics?.dateRange || project.dates; 
    const yearStr = project.year;

    if (activeData.length === 0) {
      return { 
        dateRange: dateRangeStr, 
        year: yearStr, 
        avgEngagement: '0.0', 
        questionCount: maxQuestionId,
        avgDuration: '0m' // Add default duration
      };
    }

    let totalAnswers = 0;
    let minTime = Infinity;
    let maxTime = -Infinity;
    let totalDurationSeconds = 0; // Track total duration
    let validDurationCount = 0;   // Track how many records have a valid duration

    activeData.forEach(r => {
        // Dynamic Date Range Calculation
        const t = new Date(r.TakeTime || r.StartDate || r.RecordedDate).getTime();
        if (!isNaN(t)) {
            if (t < minTime) minTime = t;
            if (t > maxTime) maxTime = t;
        }

        // --- NEW: Dynamic Duration Calculation ---
        // Qualtrics standard field is "Duration (in seconds)"
        const durationRaw = r['Duration (in seconds)'];
        if (durationRaw) {
            const durationSecs = parseInt(String(durationRaw).replace(/,/g, ''), 10);
            if (!isNaN(durationSecs) && durationSecs > 0) {
                totalDurationSeconds += durationSecs;
                validDurationCount++;
            }
        }

        // Engagement Calc
        questions.forEach(q => {
            const val = r[q.id];
            // Updated validity check to include common Qualtrics system values
            if (val && val.trim() !== '' && val !== '.empty.' && val !== '.Timeout.' && val !== '.Dropped.') {
                totalAnswers++;
            }
        });
    });
    
    // Apply dynamic format if valid times found
    if (minTime !== Infinity && maxTime !== -Infinity) {
        const fmt = (t: number) => new Date(t).toLocaleString('en-US', { 
            month: 'short', 
            day: 'numeric', 
            hour: 'numeric', 
            minute: '2-digit' 
        });
        dateRangeStr = `${fmt(minTime)} - ${fmt(maxTime)}`;
    }
    
    const avgEngagement = (totalAnswers / activeData.length).toFixed(1);

    // --- NEW: Format the dynamic average duration (Minutes and Seconds) ---
    let avgDurationStr = project.metrics?.avgDuration || '-'; 
    if (validDurationCount > 0) {
        const avgTotalSeconds = Math.round(totalDurationSeconds / validDurationCount);
        const minutes = Math.floor(avgTotalSeconds / 60);
        const seconds = avgTotalSeconds % 60;
        
        // Pad the seconds with a leading zero so it's always 2 digits (e.g., '09' instead of '9')
        const paddedSeconds = seconds.toString().padStart(2, '0');
        
        // Format as "20m 22s"
        avgDurationStr = `${minutes}m ${paddedSeconds}s`; 
    }

    return { 
      dateRange: dateRangeStr, 
      year: yearStr, 
      avgEngagement, 
      questionCount: maxQuestionId,
      avgDuration: avgDurationStr 
    };
  }, [globalPopulation.activeResponses, questions, project, maxQuestionId]);

  // Prize Card Identification
  const prizeQuestionId = useMemo(() => {
    if (project.prizeMapping?.prizeQuestionId) return project.prizeMapping.prizeQuestionId;
    if (project.prizeMapping?.phoneQuestionId) return project.prizeMapping.phoneQuestionId;

    const candidates = visibleQuestions.filter(q => {
        const text = q.text.toLowerCase();
        const type = q.type.toLowerCase();
        const isInput = type.includes('verbatim') || type.includes('text') || type.includes('numeric') || q.id.includes('_TEXT');
        if (!isInput) return false;

        const hasKeywords = 
            (q.block || '').toLowerCase().includes('prize') || 
            (q.block || '').toLowerCase().includes('entry') || 
            ((text.includes('win') || text.includes('drawing')) && 
             (text.includes('phone') || text.includes('email')));
        
        return hasKeywords;
    });

    return candidates.length > 0 ? candidates[candidates.length - 1].id : null;
  }, [visibleQuestions, project.prizeMapping]);

  const finalQuestions = useMemo(() => {
    let list = [...visibleQuestions];
    
    // Inject Time of Day Question
    if (timeOfDayQuestion) {
        list.unshift(timeOfDayQuestion);
    }

    // Inject Survey Day Question at the absolute top (before Q1)
    if (surveyDayQuestion) {
        list.unshift(surveyDayQuestion);
    }

    if (!searchQuery) return list;
    const lower = searchQuery.toLowerCase();
    
    // ENHANCED SEARCH LOGIC
    return list.filter(q => 
        q.id.toLowerCase().includes(lower) || 
        q.text.toLowerCase().includes(lower) ||
        q.type.toLowerCase().includes(lower) ||
        (q.choices && q.choices.some(c => c.toLowerCase().includes(lower))) ||
        (q.rows && q.rows.some(r => r.toLowerCase().includes(lower))) ||
        (q.columns && q.columns.some(c => c.toLowerCase().includes(lower)))
    );
  }, [visibleQuestions, surveyDayQuestion, timeOfDayQuestion, searchQuery]);

  // Check Export Permission
  const canExport = useMemo(() => {
      if (!userProfile) return false;
      if (userProfile.accessLevel === 'all' || userProfile.accessLevel === 'super-admin') return true;
      return userProfile.allowedExports?.includes(project.id || '') ?? false;
  }, [userProfile, project.id]);

  const handleExportClick = () => {
      setExportModalOpen(true);
  };

  const confirmExport = async (verbatimMode: 'raw' | 'summary', isLight: boolean = false) => {
      setExportModalOpen(false);
      setIsExporting(true);
      try {
          await generateToplineCSV(project, finalQuestions, globalPopulation.activeResponses, project.meansTable, verbatimMode, isLight);
      } catch (e) {
          console.error(e);
          alert("Failed to export report.");
      } finally {
          setIsExporting(false);
      }
  };

  // Render Logic
  return (
    <div className={`flex-1 mx-auto flex flex-col transition-all duration-300 ${viewMode === 'raw' ? 'w-full max-w-[98%] px-4 py-8 gap-6' : 'w-full max-w-7xl px-6 md:px-10 py-8 gap-6'}`}>
       
       <div className={`fixed bottom-10 left-1/2 -translate-x-1/2 w-full pointer-events-none z-[60] px-6 md:px-10 transition-all duration-300 ${viewMode === 'raw' ? 'max-w-[98%]' : 'max-w-7xl'}`}>
         <div className="flex justify-end w-full">
            {showScrollTop && (
               <button 
                 onClick={scrollToTop}
                 className="pointer-events-auto p-4 bg-brand-500 text-white rounded-full shadow-2xl hover:bg-brand-600 hover:scale-110 active:scale-95 transition-all animate-in fade-in slide-in-from-bottom-6 duration-500 flex items-center justify-center border-4 border-white dark:border-slate-800 group"
                 title="Scroll to Top"
               >
                 <ChevronUp className="w-6 h-6 stroke-[3] group-hover:animate-bounce" />
               </button>
            )}
         </div>
       </div>

       {/* STICKY DASHBOARD HEADER */}
       <div className={`sticky top-20 z-40 bg-[#EEEEEE] dark:bg-slate-950 transition-colors -mt-8 py-6 ${viewMode === 'executive' && isExecutiveFullscreen ? 'z-50' : ''}`}>
           <div className="mx-auto">
               <div className={`flex flex-col md:flex-row items-center justify-between bg-white dark:bg-slate-900 border shadow-sm transition-all p-2 rounded-2xl gap-4 ${isLayoutMode ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="flex items-center gap-4 pl-2 w-full md:w-auto">
                    {!isLayoutMode && (
                        <button onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 transition-colors shrink-0">
                            <ChevronLeft className="w-4 h-4" /> Back
                        </button>
                    )}
                    <div className="h-8 w-px bg-slate-100 dark:bg-slate-800 hidden md:block"></div>
                    <div className="flex items-center gap-3 overflow-hidden">
                        <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 p-1.5 bg-white dark:bg-slate-900 shadow-sm shrink-0">
                            <img src={project.logoUrl || "https://picsum.photos/100/100"} className="max-h-full max-w-full object-contain mx-auto" alt="Logo" />
                        </div>
                        {isLayoutMode && (
                            <div className="min-w-0">
                                <h1 className="font-black text-lg tracking-tight text-slate-900 dark:text-white leading-none truncate">
                                    Layout Configuration
                                </h1>
                                <p className="text-[10px] font-bold uppercase text-brand-500 tracking-widest mt-0.5 animate-pulse">Edit Mode Active</p>
                            </div>
                        )}
                    </div>
               </div>

               {/* Center: Search is always visible now (EXCEPT in Executive Summary view) */}
               <div className={`flex-1 min-w-[150px] md:min-w-[250px] md:px-6 w-full md:w-auto ${viewMode === 'executive' ? 'hidden' : ''}`}>
                    <div className="relative group w-full">
                        <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${isLayoutMode ? 'text-brand-500' : 'text-slate-400'}`} />
                        <input 
                            type="text" 
                            placeholder={isLayoutMode ? "Find hidden questions..." : (viewMode === 'topline' || viewMode === 'comparison' ? "Search metrics..." : "Search raw responses...")} 
                            className={`pl-9 pr-9 py-2 bg-slate-50 dark:bg-slate-900 border rounded-xl text-sm outline-none w-full transition-all ${isLayoutMode ? 'border-brand-200 dark:border-brand-900 focus:ring-2 focus:ring-brand-500 bg-white dark:bg-slate-900' : 'border-slate-200 dark:border-slate-800 focus:ring-2 focus:ring-brand-500 dark:text-slate-100'}`}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                            <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
                                <X className="w-3 h-3" />
                            </button>
                        )}
                    </div>
               </div>

               <div className="flex items-center gap-2 w-full md:w-auto justify-end shrink-0">
                    {isLayoutMode ? (
                        /* LAYOUT MODE ACTIONS */
                        <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-4">
                            <button
                                onClick={handleRunAllAIAnalysis}
                                disabled={isBatchAnalyzing}
                                className="flex items-center gap-2 px-4 py-2.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:text-indigo-400 dark:hover:bg-indigo-900/50 rounded-xl text-xs font-bold uppercase tracking-widest transition-all whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Sparkles className={`w-4 h-4 ${isBatchAnalyzing ? 'animate-spin-slow' : ''}`} />
                                {isBatchAnalyzing ? 'Analyzing...' : 'Run All AI'}
                            </button>
                            {isComparisonMode && (
                            <button
                                onClick={handleToggleNoise}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all whitespace-nowrap border ${
                                    noiseQuestionsHidden
                                        ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100 dark:bg-amber-900/20 dark:border-amber-800/50 dark:text-amber-400 dark:hover:bg-amber-900/40'
                                        : 'bg-white border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:border-amber-700 dark:hover:text-amber-400'
                                }`}
                                title={noiseQuestionsHidden ? 'Show Verbatim & ZIP Code questions' : 'Hide Verbatim & ZIP Code questions'}
                            >
                                {noiseQuestionsHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                {noiseQuestionsHidden ? 'Show Verbatim & ZIP' : 'Hide Verbatim & ZIP'}
                            </button>
                            )}
                            <button
                                onClick={() => {
                                    setIsLayoutMode(false);
                                    setIsBatchAnalyzing(false);
                                    setBatchAnalysisQueue([]);
                                }}
                                className="px-4 py-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white text-xs font-bold uppercase tracking-widest transition-colors whitespace-nowrap"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleSaveLayout}
                                disabled={isSavingLayout || isBatchAnalyzing}
                                className="flex items-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg hover:shadow-brand-500/30 transition-all whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isSavingLayout ? <Loader minimal className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                                Save Layout
                            </button>
                        </div>
                    ) : (
                        /* NORMAL MODE ACTIONS */
                        <>
                            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0">
                                {availableViews.includes('topline') && (
                                    <button 
                                        onClick={() => { setViewMode('topline'); setSearchQuery(''); setIsExecutiveSettingsMode(false); }}
                                        title="Topline"
                                        className={`flex items-center justify-center h-8 transition-all duration-300 ease-in-out rounded-lg text-xs font-black uppercase tracking-widest ${viewMode === 'topline' ? 'px-3 gap-2 bg-white dark:bg-slate-950 text-brand-600 dark:text-brand-400 shadow-sm' : 'w-8 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'}`}
                                    >
                                        <LayoutPanelTop className="w-4 h-4 shrink-0" />
                                        {viewMode === 'topline' && <span className="truncate">Topline</span>}
                                    </button>
                                )}
                                {availableViews.includes('executive') && (
                                    <button 
                                        onClick={() => { setViewMode('executive'); setSearchQuery(''); setIsExecutiveSettingsMode(false); }}
                                        title="Executive Summary"
                                        className={`flex items-center justify-center h-8 transition-all duration-300 ease-in-out rounded-lg text-xs font-black uppercase tracking-widest ${viewMode === 'executive' ? 'px-3 gap-2 bg-white dark:bg-slate-950 text-brand-600 dark:text-brand-400 shadow-sm' : 'w-8 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'}`}
                                    >
                                        <FileText className="w-4 h-4 shrink-0" />
                                        {viewMode === 'executive' && <span className="truncate">Executive Summary</span>}
                                    </button>
                                )}
                                {availableViews.includes('raw') && (
                                    <button 
                                        onClick={() => { setViewMode('raw'); setSearchQuery(''); setIsExecutiveSettingsMode(false); }}
                                        title="Raw Data"
                                        className={`flex items-center justify-center h-8 transition-all duration-300 ease-in-out rounded-lg text-xs font-black uppercase tracking-widest ${viewMode === 'raw' ? 'px-3 gap-2 bg-white dark:bg-slate-950 text-brand-600 dark:text-brand-400 shadow-sm' : 'w-8 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'}`}
                                    >
                                        <TableIcon className="w-4 h-4 shrink-0" />
                                        {viewMode === 'raw' && <span className="truncate">Raw Data</span>}
                                    </button>
                                )}
                                {availableViews.includes('comparison') && (
                                    <button 
                                        onClick={() => { setViewMode('comparison'); setSearchQuery(''); setIsExecutiveSettingsMode(false); }}
                                        title="Comparison"
                                        className={`flex items-center justify-center h-8 transition-all duration-300 ease-in-out rounded-lg text-xs font-black uppercase tracking-widest ${viewMode === 'comparison' ? 'px-3 gap-2 bg-white dark:bg-slate-950 text-brand-600 dark:text-brand-400 shadow-sm' : 'w-8 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'}`}
                                    >
                                        <BarChart2 className="w-4 h-4 shrink-0" />
                                        {viewMode === 'comparison' && <span className="truncate">Comparison</span>}
                                    </button>
                                )}
                            </div>

                            {viewMode === 'topline' && canExport && (
                                <button
                                    onClick={handleExportClick}
                                    disabled={isExporting}
                                    className="p-2.5 rounded-xl transition-all border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-brand-50 dark:hover:bg-brand-900/10 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 shrink-0 shadow-sm"
                                    title="Export Topline Report CSV"
                                >
                                    {isExporting ? <Loader minimal className="w-5 h-5" /> : <Download className="w-5 h-5" />}
                                </button>
                            )}
                            
                            {!readOnly && (viewMode === 'topline' || viewMode === 'comparison' || viewMode === 'executive') && (
                                <button 
                                    onClick={() => {
                                        if (viewMode === 'executive') {
                                            setIsExecutiveSettingsMode(!isExecutiveSettingsMode);
                                        } else {
                                            setIsLayoutMode(!isLayoutMode);
                                        }
                                    }}
                                    className={`p-2.5 rounded-xl transition-all border border-transparent hover:border-slate-200 dark:hover:border-slate-700 shrink-0 ${
                                        (viewMode === 'executive' ? isExecutiveSettingsMode : isLayoutMode) 
                                            ? 'bg-brand-500 text-white' 
                                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500'
                                    }`}
                                    title={viewMode === 'executive' ? "Executive Summary Settings" : "Configure Layout"}
                                >
                                    <Settings className={`w-5 h-5 ${(viewMode === 'executive' ? isExecutiveSettingsMode : isLayoutMode) ? 'animate-spin-slow' : ''}`} />
                                </button>
                            )}
                        </>
                    )}
               </div>
           </div>
           </div>
       </div>

       {/* BATCH ANALYSIS PROGRESS BANNER */}
       {isBatchAnalyzing && (
           <div className="fixed bottom-6 right-6 z-50 bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-2xl border border-indigo-100 dark:border-indigo-900/50 w-80 animate-in slide-in-from-bottom-4">
               <div className="flex items-center justify-between mb-3">
                   <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
                       <Sparkles className="w-4 h-4 animate-pulse" />
                       Batch AI Analysis
                   </div>
                   <button onClick={() => { setIsBatchAnalyzing(false); setBatchAnalysisQueue([]); }} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
                       <X className="w-4 h-4" />
                   </button>
               </div>
               <div className="text-xs text-slate-500 dark:text-slate-400 mb-3 font-medium">
                   Analyzing question {batchTotal - batchAnalysisQueue.length + 1} of {batchTotal}
               </div>
               <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 mb-2 overflow-hidden">
                   <div 
                       className="bg-indigo-500 h-2 rounded-full transition-all duration-500 ease-out" 
                       style={{ width: `${((batchTotal - batchAnalysisQueue.length) / batchTotal) * 100}%` }}
                   ></div>
               </div>
               <div className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                   {Math.round(((batchTotal - batchAnalysisQueue.length) / batchTotal) * 100)}% Complete
               </div>
           </div>
       )}

       {/* EXPORT CONFIG MODAL */}
       {exportModalOpen && (
           <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
               <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setExportModalOpen(false)}></div>
               <div className="relative bg-white dark:bg-slate-900 w-full max-w-sm rounded-[24px] shadow-2xl p-6 border border-slate-200 dark:border-slate-800 animate-in zoom-in-95">
                   <div className="text-center mb-6">
                       <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">Export Topline CSV</h3>
                       <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">How should text responses be exported?</p>
                   </div>
                   
                   <div className="space-y-3">
                       <button 
                           onClick={() => confirmExport('summary')}
                           className="w-full p-4 rounded-xl bg-purple-50 dark:bg-purple-900/10 border border-purple-100 dark:border-purple-900/30 hover:border-purple-300 dark:hover:border-purple-700 transition-all group flex items-center gap-4 text-left"
                       >
                           <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                               <Sparkles className="w-5 h-5" />
                           </div>
                           <div>
                               <div className="font-bold text-purple-700 dark:text-purple-300 group-hover:text-purple-900 dark:group-hover:text-white transition-colors">Summarized</div>
                               <div className="text-[10px] text-purple-500 dark:text-purple-400 font-bold uppercase tracking-wide">Includes AI Insights & Themes</div>
                           </div>
                       </button>

                       <button 
                           onClick={() => confirmExport('raw')}
                           className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-all group flex items-center gap-4 text-left"
                       >
                           <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                               <FileSpreadsheet className="w-5 h-5" />
                           </div>
                           <div>
                               <div className="font-bold text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">Raw Data</div>
                               <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Full Verbatim Text</div>
                           </div>
                       </button>

                       {/* LIGHT EXPORT OPTION */}
                       <button 
                           onClick={() => confirmExport('summary', true)}
                           className="w-full p-4 rounded-xl bg-teal-50 dark:bg-teal-900/10 border border-teal-100 dark:border-teal-900/30 hover:border-teal-300 dark:hover:border-teal-700 transition-all group flex items-center gap-4 text-left"
                       >
                           <div className="w-10 h-10 rounded-full bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                               <Zap className="w-5 h-5" />
                           </div>
                           <div>
                               <div className="font-bold text-teal-700 dark:text-teal-300 group-hover:text-teal-900 dark:group-hover:text-white transition-colors">Light Export</div>
                               <div className="text-[10px] text-teal-500 dark:text-teal-400 font-bold uppercase tracking-wide">Mean Only (No Counts/Base)</div>
                           </div>
                       </button>
                   </div>

                   <button 
                       onClick={() => setExportModalOpen(false)}
                       className="mt-6 w-full py-3 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                   >
                       Cancel
                   </button>
               </div>
           </div>
       )}

       <div className={`flex-1 min-h-[60vh] flex flex-col items-center ${loading || questions.length === 0 ? 'justify-center' : 'justify-start'}`}>
          {loading ? (
             <Loader label="Analyzing Project Data" />
          ) : questions.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center">
                <Database className="w-12 h-12 text-slate-300 mb-4" />
                <h4 className="font-bold text-xl text-slate-900 dark:text-white mb-2">No Data Available</h4>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">Please ensure this project has both Schema and Response CSVs uploaded.</p>
            </div>
          ) : (
             <div className={`w-full animate-in fade-in duration-500 ${viewMode === 'executive' ? 'flex-1 flex flex-col min-h-0' : 'space-y-8'}`}>
                {viewMode === 'topline' ? (
                   <>
                      <ToplineSummary 
                          surveyTitle={surveyTitle}
                          onTitleChange={setSurveyTitle}
                          year={liveMetrics.year}
                          dateRange={liveMetrics.dateRange}
                          respondentCount={globalPopulation.populationSize}
                          totalCount={globalPopulation.totalSize}
                          avgDuration={liveMetrics.avgDuration}
                          avgEngagement={liveMetrics.avgEngagement}
                          questionCount={liveMetrics.questionCount}
                          logoUrl={project.logoUrl}
                          isQualtrics={
                              !!project.qualtricsSurveyId || 
                              project.metrics?.source === 'Qualtrics (Direct)' || 
                              project.metrics?.source === 'Qualtrics (Sub-Project)'
                          }
                      />
                      
                      {/* Sticky Segmentation Bar */}
                      <SegmentationToolbar 
                          activeFilters={filters}
                          onClearFilters={handleClearFilters}
                          onRemoveFilter={handleToggleFilter}
                      />

                      <div className="flex flex-col gap-8">
                          {finalQuestions.map((q, idx) => {
                              // Determine default visibility logic
                              // Metadata fields injected manually should be hidden by default
                              const isHiddenByDefault = ['TournamentName', 'DayAttended'].some(f => f.toLowerCase() === q.id.toLowerCase());
                              
                              // Logic Change: Do not force defaultView to 'table' in the config object.
                              // This allows QuestionCard to apply its own logic (e.g. Verbatim -> Chart).
                              const config = layoutConfig[q.id] || { hidden: isHiddenByDefault };
                              
                              // Logic to detect if this is a follow-up to the previous question
                              let isFollowUp = false;
                              const isOther = q.id.toLowerCase().includes('_text');
                              const qTextLower = q.text.toLowerCase();
                              const isVerbatim = q.type.toLowerCase().includes('verbatim') || q.type.toLowerCase().includes('text');
                              
                              if (idx > 0) {
                                  const prevQ = finalQuestions[idx - 1];
                                  if (isOther && q.id.startsWith(prevQ.id)) { isFollowUp = true; } 
                                  else if (isVerbatim && !prevQ.type.toLowerCase().includes('verbatim')) {
                                      const isGenericPrompt = qTextLower.includes('other') || qTextLower.includes('specify') || qTextLower.includes('comment') || qTextLower.includes('reason') || qTextLower.includes('explain') || qTextLower.includes('verbatim');
                                      if (isGenericPrompt) { isFollowUp = true; }
                                  }
                              }

                              // Layout Mode: Show everything (filtered by search)
                              // Normal Mode: Skip hidden questions
                              if (!isLayoutMode && config.hidden) return null;

                              // Dynamic Filter Targeting for Survey Day Overlay Mode
                              // If we are in "Crosstab Mode" (Survey Day + Overlay), filters should target the Overlay ID (Dimension), not the Date ID.
                              let filterTargetId = q.id;
                              if ((q.id === SURVEY_DAY_ID || q.id === TIME_OF_DAY_ID) && config.overlayQuestionId && config.overlayQuestionId !== '--None--') {
                                  filterTargetId = config.overlayQuestionId;
                              }

                              // STRICT FILTERING LOGIC:
                              // Always use the global population which has ALL filters applied.
                              // This ensures that if a user filters by "Option A", the card for that question
                              // will show 100% for "Option A" and 0% for others.
                              const cardData = globalPopulation.activeResponses;

                              return (
                                <div key={q.id} className={`transition-all duration-300 ${isFollowUp && !isLayoutMode ? "-mt-6" : ""}`}>
                                  <QuestionCard 
                                      isAdmin={isAdmin}
                                      projectId={project.id}
                                      projectName={project.name}
                                      question={q}
                                      data={cardData}
                                      populationSize={globalPopulation.populationSize}
                                      activeFilters={filters[filterTargetId] || []}
                                      onToggleFilter={(val) => handleToggleFilter(filterTargetId, val)}
                                      allQuestions={visibleQuestions}
                                      prizeMapping={project.prizeMapping}
                                      meansTable={project.meansTable}
                                      isPrizeCard={q.id === prizeQuestionId}
                                      defaultViewMode={config.defaultView || 'table'}
                                      isDarkMode={isDarkMode}
                                      // Layout Mode Props
                                      isLayoutMode={isLayoutMode}
                                      layoutConfig={config}
                                      onLayoutChange={(changes) => updateCardConfig(q.id, changes)}
                                      isBatchAnalyzing={isBatchAnalyzing && batchAnalysisQueue[0] === q.id}
                                      onBatchAnalysisComplete={() => {
                                          setBatchAnalysisQueue(prev => {
                                              if (prev.length === 0) return prev; // Already cancelled
                                              const next = prev.slice(1);
                                              if (next.length === 0) {
                                                  setIsBatchAnalyzing(false);
                                                  handleSaveLayout();
                                              }
                                              return next;
                                          });
                                      }}
                                  />
                                </div>
                              );
                          })}
                      </div>
                   </>
                ) : viewMode === 'raw' ? (
                   <RawDataView 
                      data={globalPopulation.activeResponses} 
                      questions={visibleQuestions} 
                      canViewPII={userProfile?.showPII || userProfile?.accessLevel === 'all' || userProfile?.accessLevel === 'super-admin'}
                      searchTerm={searchQuery}
                      projectId={project.id}
                      projectName={project.name}
                   />
                ) : viewMode === 'comparison' && linkedComparisonProject ? (
                   <ComparisonView 
                      activeProject={project}
                      allProjects={allProjects}
                      canonicalIndex={canonicalIndex}
                      isAdmin={isAdmin}
                      searchTerm={searchQuery}
                      showSettings={showComparisonSettings}
                      onCloseSettings={() => setShowComparisonSettings(false)}
                      isDarkMode={isDarkMode}
                      isLayoutMode={isLayoutMode}
                      layoutConfig={layoutConfig}
                      onLayoutChange={(qId, changes) => updateCardConfig(qId, changes)}
                      comparisonProject={linkedComparisonProject}
                      onComparisonUpdate={setLinkedComparisonProject}
                   />
                ) : (
                   <ExecutiveSummaryView 
                      project={project}
                      questions={finalQuestions} // Pass the visible questions
                      data={globalPopulation.activeResponses} // Pass the active responses
                      meansTable={project.meansTable} // Pass means table for calculations
                      userProfile={userProfile}
                      stats={{
                          n: globalPopulation.populationSize,
                          avgTime: liveMetrics.avgDuration, // Using engagement as a proxy or fetch real avgTime if available
                          engagement: liveMetrics.avgEngagement,
                          dateRange: liveMetrics.dateRange,
                          surveyLength: project.metrics?.surveyLength || '0'
                      }}
                      isSettingsMode={isExecutiveSettingsMode}
                      onCloseSettings={() => setIsExecutiveSettingsMode(false)}
                      readOnly={readOnly}
                      isAdmin={isAdmin}
                      onFullscreenChange={setIsExecutiveFullscreen}
                   />
                )}
             </div>
          )}
       </div>
    </div>
  );
};

export default ProjectDashboard;
