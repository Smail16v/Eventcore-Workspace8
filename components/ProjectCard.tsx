import React, { useState, useEffect } from 'react';
import { 
  Building, 
  Shield, 
  Pencil, 
  ChevronRight, 
  Users, 
  Clock, 
  CalendarRange, 
  Activity, 
  FileText, 
  Globe, 
  Smartphone, 
  Trophy, 
  ArrowRight,
  Copy,
  Trash2,
  AlertTriangle,
  Check,
  X,
  Sparkles
} from 'lucide-react';
import { Project, ViewMode } from '../types';

interface ProjectCardProps {
  project: Project;
  viewMode: ViewMode;
  onSelect: () => void;
  onEdit: (e: React.MouseEvent) => void;
  onDuplicate: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
  readOnly?: boolean;
  userLastVisit?: number;
  isSelectionMode?: boolean; // New prop for Custom Grouping
  isSelected?: boolean;      // New prop for Custom Grouping
  isAdmin?: boolean;
}

const ProjectCard: React.FC<ProjectCardProps> = ({ 
  project, 
  viewMode, 
  onSelect, 
  onEdit, 
  onDuplicate, 
  onDelete, 
  readOnly, 
  userLastVisit = 0,
  isSelectionMode = false,
  isSelected = false,
  isAdmin = false
}) => {
  const { metrics, prizeInfo } = project;
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  // Logic to determine "New" or "Updated" relative to user's last session
  const isNew = project.createdAt ? project.createdAt > userLastVisit : false;
  const latestUpdate = Math.max(project.lastSyncedAt || 0, project.updatedAt || 0);
  const isUpdated = latestUpdate > userLastVisit && !isNew;

  // Formatting options to include Month and Day to avoid confusion
  const dateFormatOptions: Intl.DateTimeFormatOptions = { 
    month: 'short', 
    day: 'numeric', 
    hour: 'numeric', 
    minute: '2-digit' 
  };

  const updateTime = project.lastSyncedAt 
    ? new Date(project.lastSyncedAt).toLocaleString('en-US', dateFormatOptions) 
    : (project.updatedAt ? new Date(project.updatedAt).toLocaleString('en-US', dateFormatOptions) : (project.createdAt ? new Date(project.createdAt).toLocaleString('en-US', dateFormatOptions) : ''));

  // Logic to check status
  const isProtocolReady = project.meansTable && Object.keys(project.meansTable).length > 0;
  const isPrizeReady = project.prizeMapping && Object.keys(project.prizeMapping).length > 0;
  
  // Integrity Checker Logic
  const hasEventType = !!project.eventType;
  const hasQuestionLabels = isProtocolReady && Object.values(project.meansTable || {}).some(d => !!d.questionLabel);
  const hasData = !!project.responsesUrl && !!project.schemaUrl;
  const hasExecutiveSummary = !!project.executiveSlides && project.executiveSlides.length > 0;
  
  const integrityWarnings = [];
  if (!hasEventType) integrityWarnings.push("Event Type Missing");
  if (!hasQuestionLabels) integrityWarnings.push("Questions Not Mapped");
  if (!hasData) integrityWarnings.push("Data Not Uploaded");
  if (!hasExecutiveSummary) integrityWarnings.push("Missing Executive Summary");

  const isFullyReady = integrityWarnings.length === 0;

  const renderWarning = (isList: boolean = false) => {
    if (!isAdmin) return null;
    if (isFullyReady) {
        // Success State (Green Check) - Auto-hide logic could be added here if needed, 
        // but for now we show it to confirm readiness.
        return (
          <div className={`group/check relative flex items-center justify-center ${isList ? 'ml-1' : 'mt-1'}`}>
            <div className="bg-green-100 dark:bg-green-900/30 p-1 rounded-full animate-in fade-in zoom-in">
              <Check className={`text-green-600 dark:text-green-500 ${isList ? 'w-3 h-3' : 'w-3.5 h-3.5'}`} />
            </div>
            {/* Optional Tooltip for Success */}
             <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-max max-w-[200px] bg-slate-900 text-white text-[10px] rounded-lg p-2 shadow-xl opacity-0 group-hover/check:opacity-100 transition-opacity pointer-events-none z-50">
                <div className="font-bold text-green-400 flex items-center gap-1"><Check className="w-3 h-3" /> All Systems Go</div>
             </div>
          </div>
        );
    }

    return (
      <div className={`group/warning relative flex items-center justify-center ${isList ? 'ml-1' : 'mt-1'}`}>
        <div className={`bg-amber-100 dark:bg-amber-900/30 rounded-full animate-pulse ${isList ? 'p-1' : 'p-2'}`}>
            <AlertTriangle className={`text-amber-600 dark:text-amber-500 ${isList ? 'w-3 h-3' : 'w-7 h-7'}`} />
        </div>
        
        {/* Tooltip */}
        <div className={`absolute z-50 bg-slate-900/95 backdrop-blur-md text-white rounded-xl shadow-2xl opacity-0 group-hover/warning:opacity-100 transition-all duration-200 pointer-events-none border border-slate-700 transform origin-top-left scale-95 group-hover/warning:scale-100 ${isList ? 'bottom-full mb-2 left-1/2 -translate-x-1/2 w-max p-3 text-[10px]' : 'top-0 left-0 mt-10 ml-2 w-64 p-4 text-xs'}`}>
          <div className="font-bold mb-2 border-b border-slate-700 pb-2 text-amber-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Action Required
          </div>
          <ul className="space-y-2">
            <li className={`flex items-center gap-2 ${hasEventType ? 'text-green-400' : 'text-red-400 font-medium'}`}>
                <div className={`p-0.5 rounded-full ${hasEventType ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                    {hasEventType ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                </div>
                Event Type
            </li>
            <li className={`flex items-center gap-2 ${hasQuestionLabels ? 'text-green-400' : 'text-red-400 font-medium'}`}>
                <div className={`p-0.5 rounded-full ${hasQuestionLabels ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                    {hasQuestionLabels ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                </div>
                Questions Mapped
            </li>
            <li className={`flex items-center gap-2 ${hasData ? 'text-green-400' : 'text-red-400 font-medium'}`}>
                <div className={`p-0.5 rounded-full ${hasData ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                    {hasData ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                </div>
                Data Uploaded
            </li>
            <li className={`flex items-center gap-2 ${hasExecutiveSummary ? 'text-green-400' : 'text-red-400 font-medium'}`}>
                <div className={`p-0.5 rounded-full ${hasExecutiveSummary ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                    {hasExecutiveSummary ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                </div>
                Executive Summary
            </li>
          </ul>
          {isList && <div className="absolute bottom-[-4px] left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45"></div>}
        </div>
      </div>
    );
  };

  // Auto-reset confirmation state after 3 seconds
  useEffect(() => {
    if (isConfirmingDelete) {
        const timer = setTimeout(() => setIsConfirmingDelete(false), 3000);
        return () => clearTimeout(timer);
    }
  }, [isConfirmingDelete]);

  const handleDeleteClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!isConfirmingDelete) {
          setIsConfirmingDelete(true);
      } else {
          onDelete(e);
          setIsConfirmingDelete(false);
      }
  };

  const renderSourceLabel = () => {
    const source = metrics?.source || 'Digivey Source';
    const sourceLower = source.toLowerCase();

    // REGULAR USER VIEW: Generic logo only
    if (!isAdmin) {
        if (sourceLower.includes('qualtrics')) {
            return (
              <img 
                src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Qualtrics%20Logo.png?alt=media&token=55316618-b3b9-4806-8d46-6d7f4a970837" 
                alt="Qualtrics" 
                className="h-4 w-auto opacity-70 grayscale group-hover:grayscale-0 transition-all dark:brightness-0 dark:invert dark:group-hover:brightness-100 dark:group-hover:invert-0" 
              />
            );
        }
        if (sourceLower === 'digivey source') {
            return (
              <img 
                src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-logo.svg?alt=media&token=68dbed9c-d471-41fe-8c2a-2443ba78226e" 
                alt="Eventcore" 
                className="h-4 w-auto opacity-70 grayscale group-hover:grayscale-0 group-hover:opacity-100 transition-all dark:brightness-0 dark:invert" 
              />
            );
        }
        return <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">{source}</span>;
    }

    // ADMIN VIEW: Explicit Project Type Labels
    if (sourceLower === 'qualtrics source' || sourceLower === 'qualtrics (direct)') {
      return (
        <div className="flex items-center gap-1.5">
          <img 
            src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Qualtrics%20Logo.png?alt=media&token=55316618-b3b9-4806-8d46-6d7f4a970837" 
            alt="Qualtrics" 
            className="h-4 w-auto opacity-70 grayscale group-hover:grayscale-0 transition-all dark:brightness-0 dark:invert dark:group-hover:brightness-100 dark:group-hover:invert-0" 
          />
          <span className="text-[8px] font-black uppercase tracking-widest text-brand-500 dark:text-brand-400">
             Direct Project
          </span>
        </div>
      );
    }

    if (sourceLower === 'qualtrics subproject' || sourceLower === 'qualtrics (sub-project)') {
        return (
          <div className="flex items-center gap-1.5">
            <img 
              src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Qualtrics%20Logo.png?alt=media&token=55316618-b3b9-4806-8d46-6d7f4a970837" 
              alt="Qualtrics" 
              className="h-3 w-auto opacity-70 grayscale group-hover:grayscale-0 transition-all dark:brightness-0 dark:invert dark:group-hover:brightness-100 dark:group-hover:invert-0" 
            />
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
              Sub-Project
            </span>
          </div>
        );
    }

    if (sourceLower === 'digivey source') {
        return (
          <img 
            src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-logo.svg?alt=media&token=68dbed9c-d471-41fe-8c2a-2443ba78226e" 
            alt="Eventcore" 
            className="h-4 w-auto opacity-70 grayscale group-hover:grayscale-0 group-hover:opacity-100 transition-all dark:brightness-0 dark:invert" 
          />
        );
    }

    return (
      <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
        {source}
      </span>
    );
  };

  const renderBadge = (isList: boolean = false) => {
    if (isNew) {
      return (
        <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-500 text-white font-black uppercase tracking-tighter shadow-sm animate-in fade-in zoom-in-95 ${isList ? 'text-[8px]' : 'text-[9px]'}`}>
           <Sparkles className="w-2.5 h-2.5" /> New
        </span>
      );
    }
    
    if (isUpdated) {
      return (
        <span className={`flex items-center gap-1.5 animate-in fade-in zoom-in-95 ${isList ? 'text-[9px]' : 'text-[10px]'}`}>
           <div className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse shrink-0" />
           <span style={{ fontFamily: 'Georgia, serif' }} className="italic font-normal text-brand-600 dark:text-brand-400">Updated {updateTime}</span>
        </span>
      );
    }

    if (!readOnly && updateTime) {
      return (
        <span style={{ fontFamily: 'Georgia, serif' }} className={`italic font-normal text-slate-400 dark:text-slate-600 ${isList ? 'text-[9px]' : 'text-[10px] px-1'}`}>
          Updated {updateTime}
        </span>
      );
    }

    return null;
  };

  const renderSelectionCheckbox = () => {
      if (!isSelectionMode) return null;
      return (
          <div className={`absolute top-4 right-4 z-30 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${isSelected ? 'bg-brand-500 border-brand-500' : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'}`}>
              {isSelected && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
          </div>
      );
  };

  if (viewMode === 'list') {
    return (
      <div 
        onClick={onSelect} 
        className={`group flex items-center gap-6 p-4 bg-white dark:bg-slate-900 border rounded-2xl transition-all cursor-pointer relative overflow-hidden ${
            isSelectionMode 
                ? (isSelected ? 'border-brand-500 ring-1 ring-brand-500 dark:border-brand-500' : 'border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100')
                : 'border-slate-200 dark:border-slate-800 hover:border-brand-500 dark:hover:border-brand-500 hover:shadow-lg'
        }`}
      >
        {renderSelectionCheckbox()}
        {/* Logo Section */}
        <div className="w-12 h-12 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-center p-1.5 group-hover:bg-brand-50 dark:group-hover:bg-brand-900/20 transition-colors shrink-0">
           <img src={project.logoUrl || "https://picsum.photos/150/150"} alt="" className="max-h-full max-w-full object-contain" />
        </div>
        
        <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
           {/* Primary Info: Name and Timestamp side-by-side */}
           <div className="md:col-span-3 min-w-0">
             <div className="flex flex-col gap-1">
                 <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors leading-tight">{project.name}</h4>
                    {renderBadge(true)}
                 </div>
                 <div className="flex items-center gap-3 text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-tight">
                    <span className="flex items-center gap-1 truncate"><Building className="w-2.5 h-2.5" /> {project.venue}</span>
                    <span className="flex items-center gap-1 truncate"><Shield className="w-2.5 h-2.5" /> {project.promoter}</span>
                 </div>
             </div>
           </div>

           {/* Metrics Grid: Stacked Vertical Pairs */}
           <div className="hidden md:grid md:col-span-4 grid-cols-3 gap-4 border-l border-slate-100 dark:border-slate-800 pl-4">
              {metrics && (
                <>
                  {/* Pair 1: Response Count n and Duration */}
                  <div className="flex flex-col gap-0.5 justify-center">
                      <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"><Users className="w-3 h-3 text-brand-500" /> {metrics.totalRespondents}</span>
                      <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-1.5"><Clock className="w-3 h-3 text-brand-500" /> {metrics.avgDuration}</span>
                  </div>
                  {/* Pair 2: Engagement and Survey Length */}
                  <div className="flex flex-col gap-0.5 justify-center">
                      <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"><Activity className="w-3 h-3 text-brand-500" /> {metrics.engagement}</span>
                      <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-1.5"><FileText className="w-3 h-3 text-brand-500" /> {metrics.surveyLength.replace(' Questions', ' Qs')}</span>
                  </div>
                  {/* Pair 3: Onsite and Online % */}
                  <div className="flex flex-col gap-0.5 justify-center">
                      <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"><Smartphone className="w-3 h-3 text-brand-500" /> {metrics.onsitePercent}% On-site</span>
                      <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-1.5"><Globe className="w-3 h-3 text-brand-500" /> {metrics.onlinePercent}% Online</span>
                  </div>
                </>
              )}
           </div>

           {/* Prize Information: Two lines, wrapping text */}
           <div className="hidden md:flex md:col-span-2 items-center border-l border-slate-100 dark:border-slate-800 pl-4">
              <div className="flex items-start gap-2 max-w-full">
                  <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" /> 
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 italic line-clamp-2 leading-tight">
                    {(prizeInfo && prizeInfo !== "No prize") ? prizeInfo : '-'}
                  </span>
              </div>
           </div>

           {/* Schedule Section: Date (top) and Year (bottom) */}
           <div className="hidden md:flex md:col-span-3 flex-col justify-center text-right border-l border-slate-100 dark:border-slate-800 pl-4">
             <p className="text-[11px] font-black text-brand-600 dark:text-brand-400 leading-none mb-1">{project.dates}</p>
             <p className="text-[9px] text-slate-400 dark:text-slate-500 font-black uppercase tracking-widest leading-none">{project.year}</p>
           </div>
        </div>

        {/* Actions Section */}
        <div className="flex items-center gap-1 pl-4 border-l border-slate-100 dark:border-slate-800 shrink-0">
            {!readOnly && !isSelectionMode && (
                <>
                    <button onClick={onDuplicate} title="Duplicate Project" className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-300 hover:text-brand-600 dark:text-brand-400 transition-colors"><Copy className="w-3.5 h-3.5" /></button>
                    <button onClick={onEdit} title="Edit Project" className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-300 hover:text-brand-600 dark:text-brand-400 transition-colors"><Pencil className="w-3.5 h-3.5" /></button>
                    <button 
                        onClick={handleDeleteClick} 
                        title={isConfirmingDelete ? "Click again to confirm delete" : "Delete Project"} 
                        className={`p-2 rounded-lg transition-all flex items-center gap-1.5 ${isConfirmingDelete ? 'bg-red-500 text-white shadow-md' : 'text-slate-200 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'}`}
                    >
                        {isConfirmingDelete ? (
                            <>
                                <Check className="w-3 h-3" />
                                <span className="text-[8px] font-black uppercase">Confirm?</span>
                            </>
                        ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                        )}
                    </button>
                </>
            )}
            {!isSelectionMode && (
                <ChevronRight className="w-4 h-4 text-slate-200 dark:text-slate-800 group-hover:text-brand-500 dark:group-hover:text-brand-400 group-hover:translate-x-1 transition-all ml-1" />
            )}
        </div>
      </div>
    );
  }

  return (
    <div 
        onClick={onSelect} 
        className={`group bg-white dark:bg-slate-900 rounded-[28px] overflow-hidden shadow-sm transition-all cursor-pointer flex flex-col h-full relative professional-card border ${
            isSelectionMode
                ? (isSelected ? 'border-brand-500 ring-2 ring-brand-500 shadow-xl' : 'border-slate-200 dark:border-slate-800 opacity-60 hover:opacity-100')
                : 'border-slate-200 dark:border-slate-800 hover:shadow-2xl hover:border-slate-300 dark:hover:border-slate-700'
        }`}
    >
      {renderSelectionCheckbox()}
      
      <div className="absolute top-4 left-4 z-20 flex flex-col items-start gap-2">
         {renderBadge()}
         {renderWarning()}
      </div>

      <div className={`h-44 relative flex items-center justify-center p-6 transition-colors border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 ${isSelectionMode && !isSelected ? 'grayscale opacity-80' : ''}`}>
         <img 
           src={project.logoUrl || "https://picsum.photos/150/150"} 
           alt={project.name} 
           className="max-h-full max-w-full object-contain filter drop-shadow-sm group-hover:scale-105 transition-transform duration-500" 
         />
         {!readOnly && !isSelectionMode && (
            <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                <button onClick={onDuplicate} title="Duplicate Project" className="p-2.5 bg-white dark:bg-slate-900 rounded-xl shadow-lg text-slate-400 hover:text-brand-600 transition-all border border-slate-100 dark:border-slate-800">
                    <Copy className="w-4 h-4" />
                </button>
                <button onClick={onEdit} title="Edit Project" className="p-2.5 bg-white dark:bg-slate-900 rounded-xl shadow-lg text-slate-400 hover:text-brand-600 transition-all border border-slate-100 dark:border-slate-800">
                    <Pencil className="w-4 h-4" />
                </button>
                <button 
                    onClick={handleDeleteClick} 
                    title={isConfirmingDelete ? "Click again to confirm delete" : "Delete Project"} 
                    className={`p-2.5 rounded-xl shadow-lg transition-all flex items-center gap-2 border ${isConfirmingDelete ? 'bg-red-600 text-white border-red-500 scale-105' : 'bg-white dark:bg-slate-900 text-slate-300 hover:text-red-500 border-slate-100 dark:border-slate-800'}`}
                >
                    {isConfirmingDelete ? (
                        <>
                            <AlertTriangle className="w-4 h-4" />
                            <span className="text-[10px] font-black uppercase tracking-tight">Delete?</span>
                        </>
                    ) : (
                        <Trash2 className="w-4 h-4" />
                    )}
                </button>
            </div>
         )}
      </div>

      <div className="p-6 flex flex-col flex-1 gap-4 pt-4">
         <h3 className={`font-bold text-xl text-slate-900 dark:text-white leading-tight line-clamp-1 ${!isSelectionMode && 'group-hover:text-brand-500 dark:group-hover:text-brand-400 transition-colors'}`}>{project.name}</h3>
         
         {metrics ? (
           <div className="bg-slate-50 dark:bg-slate-950 rounded-2xl p-5 flex flex-col gap-4 border border-slate-100 dark:border-slate-800">
              
              {/* Header: Respondents & Days */}
              <div className="flex items-center justify-between">
                 <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                    <Users className="w-4 h-4 text-brand-500" /> {metrics.totalRespondents}
                 </div>
                 <span className="text-[10px] font-bold text-brand-600 dark:text-brand-400 uppercase bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1 rounded-md shadow-sm">
                    {metrics.totalDays || '0 days'}
                 </span>
              </div>
              
              {/* Date Range */}
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 -mt-2">
                 <CalendarRange className="w-4 h-4 text-brand-500" /> {metrics.dateRange || '-'}
              </div>

              {/* Row 1: Time, Engagement, Questions */}
              <div className="grid grid-cols-3 gap-4 py-4 border-t border-slate-200 dark:border-slate-800 border-dashed">
                  <div className="flex flex-col items-center gap-2 text-center">
                     <Clock className="w-5 h-5 text-brand-500" strokeWidth={1.5} />
                     <span className="text-xs font-bold text-slate-700 dark:text-slate-300 leading-none">{metrics.avgDuration}</span>
                  </div>
                  <div className="flex flex-col items-center gap-2 text-center border-l border-r border-slate-200 dark:border-slate-800 border-dashed px-2">
                     <Activity className="w-5 h-5 text-brand-500" strokeWidth={1.5} />
                     <span className="text-xs font-bold text-slate-700 dark:text-slate-300 leading-none">{metrics.engagement}</span>
                  </div>
                  <div className="flex flex-col items-center gap-2 text-center">
                     <FileText className="w-5 h-5 text-brand-500" strokeWidth={1.5} />
                     <span className="text-xs font-bold text-slate-700 dark:text-slate-300 leading-none">{metrics.surveyLength}</span>
                  </div>
              </div>

              {/* Row 2: Online, Onsite, Prize */}
              <div className="grid grid-cols-3 gap-4 py-4 border-t border-b border-slate-200 dark:border-slate-800 border-dashed">
                  <div className="flex flex-col items-center gap-2 text-center">
                     <Globe className="w-5 h-5 text-brand-500" strokeWidth={1.5} />
                     <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 leading-none uppercase">{metrics.onlinePercent}% Online</span>
                  </div>
                  <div className="flex flex-col items-center gap-2 text-center border-l border-r border-slate-200 dark:border-slate-800 border-dashed px-2">
                     <Smartphone className="w-5 h-5 text-brand-500" strokeWidth={1.5} />
                     <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 leading-none uppercase">{metrics.onsitePercent}% On-site</span>
                  </div>
                  <div className="flex flex-col items-center gap-2 text-center">
                     <Trophy className="w-5 h-5 text-brand-500" strokeWidth={1.5} />
                     <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 font-bold leading-none line-clamp-1 italic">
                        {(prizeInfo && prizeInfo !== "No prize") ? prizeInfo : '-'}
                     </span>
                  </div>
              </div>

           </div>
         ) : (
           <div className="text-center py-8 text-xs text-slate-400 italic bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
              Initialize hub to see metrics
           </div>
         )}

         <div className="mt-auto pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            {renderSourceLabel()}
            {!isSelectionMode && (
                <div className="flex items-center gap-1 text-[10px] font-bold text-brand-600 dark:text-brand-400 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-all transform translate-x-2 group-hover:translate-x-0">
                   Enter Hub <ArrowRight className="w-3.5 h-3.5" />
                </div>
            )}
         </div>
      </div>
    </div>
  );
};

export default ProjectCard;