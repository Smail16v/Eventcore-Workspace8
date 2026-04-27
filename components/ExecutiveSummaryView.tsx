import React, { useState, useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import { Play, Download, LayoutTemplate, FileText, Edit2, Copy, Check, Trash2, Edit3, X, History } from 'lucide-react';
import { Project, QuestionDef, SurveyResponse, UserProfile } from '../types';
import Loader from './Loader';
import { useExecutiveSummary } from '../hooks/useExecutiveSummary';
import { AutoResizeTextarea } from './executive-summary/AutoResizeTextarea';
import { ParsedInsightsUI } from './executive-summary/ParsedInsightsUI';
import { injectResizeScript } from './executive-summary/utils';

interface Props {
    project: Project;
    questions?: QuestionDef[];
    data?: SurveyResponse[];
    userProfile: UserProfile | null;
    stats?: any;
    meansTable?: any;
    isSettingsMode?: boolean;
    readOnly?: boolean;
    isAdmin?: boolean;
    onFullscreenChange?: (isFullscreen: boolean) => void;
    onCloseSettings?: () => void;
}

export const ExecutiveSummaryView: React.FC<Props> = ({
    project,
    questions,
    data,
    meansTable,
    readOnly,
    isAdmin,
    isSettingsMode,
    onFullscreenChange,
    onCloseSettings,
}) => {
    const exec = useExecutiveSummary(project, questions, data, meansTable, readOnly);
    const [activeSettingsTab, setActiveSettingsTab] = useState<'insights' | 'prompt1' | 'prompt2' | 'prompt3'>('insights');
    const [iframeHeight, setIframeHeight] = useState('100%');
    const [iframeWidth, setIframeWidth] = useState<number | null>(null);

    // Rename state
    const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
    const [editingVersionLabel, setEditingVersionLabel] = useState<string>('');
    const inputRef = useRef<HTMLInputElement>(null);

    const showSettings = isSettingsMode || (exec.reportHistory.length === 0 && exec.infographicHistory.length === 0);

    useEffect(() => {
        if (showSettings && !exec.reportData) {
            exec.fetchToplineData();
        }
    }, [showSettings, exec.reportData]);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            if (event.data && event.data.type === 'resize-iframe') {
                setIframeHeight(`${event.data.height}px`);
                if (event.data.width) setIframeWidth(event.data.width);
            }
        };
        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    // Reset detected width when switching infographic versions
    useEffect(() => {
        setIframeWidth(null);
    }, [exec.currentInfographicVersionId]);

    // Users non-admins are essentially always fullscreen. 
    const isFullScreenEffective = !isAdmin || exec.isFullscreen;

    useEffect(() => {
        if (onFullscreenChange) {
            onFullscreenChange(isFullScreenEffective);
        }
    }, [isFullScreenEffective, onFullscreenChange]);

    if (exec.isLoading) {
        return (
            <div className="flex flex-col items-center justify-center p-12">
                <Loader />
                <p className="mt-4 text-slate-500 dark:text-slate-400">Generating Executive Summary...</p>
            </div>
        );
    }

    const getExpandedContent = (content: string) => {
        const scriptInjected = injectResizeScript(content);
        const autoFluidCss = `
<style>
    body { margin: 0; padding: 0 !important; }
    .max-w-7xl, .max-w-6xl, .max-w-screen-xl, .container { 
        max-width: 100% !important; 
        margin-left: 0 !important;
        margin-right: 0 !important;
    }
    @media (min-width: 768px) {
        .md\\:px-16 { padding-left: 2rem !important; padding-right: 2rem !important; }
        .md\\:p-12 { padding: 1.5rem !important; }
        .md\\:p-16 { padding: 2rem !important; }
    }
    .px-6, .px-8, .px-12, .px-16 { 
        padding-left: 1.5rem !important; 
        padding-right: 1.5rem !important; 
    }
    .py-10, .py-12, .py-16 {
        padding-top: 1.5rem !important;
        padding-bottom: 1.5rem !important;
    }
</style>
<script>
    function syncTheme() {
        if (window.parent.document.documentElement.classList.contains('dark')) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    }
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(window.parent.document.documentElement, { attributes: true, attributeFilter: ['class'] });
</script>
</head>`;
        return scriptInjected.includes('</head>')
            ? scriptInjected.replace('</head>', autoFluidCss)
            : scriptInjected;
    };

    const handleSaveLabel = (type: 'text' | 'infographic') => {
        if (editingVersionId && editingVersionLabel.trim() !== '') {
            exec.handleUpdateVersionLabel(type, editingVersionId, editingVersionLabel.trim());
        }
        setEditingVersionId(null);
    };

    const renderVersionCarousel = (type: 'text' | 'infographic') => {
        const versions = type === 'text' ? exec.reportHistory : exec.infographicHistory;
        const currentVersionId = type === 'text' ? exec.currentVersionId : exec.currentInfographicVersionId;
        const setVersionId = type === 'text' ? exec.setCurrentVersionId : exec.setCurrentInfographicVersionId;

        if (versions.length === 0) return null;

        return (
            <div className={`${isFullScreenEffective ? 'w-full bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800' : ''}`}>
            <div className={`group flex items-center gap-2 overflow-x-auto custom-scrollbar pb-2 pt-1 border-t border-slate-100 dark:border-slate-800 ${isFullScreenEffective ? 'px-4 w-full' : ''}`}>
                {versions.map((v, idx) => {
                    const isSelected = v.id === currentVersionId;
                    const isEditingThis = editingVersionId === v.id;
                    const defaultName = `${type === 'infographic' ? 'Infographic' : 'Report'} ${versions.length - idx}`;
                    const labelDisplay = v.label || defaultName;

                    return (
                        <div key={v.id} className={`flex items-center gap-1 pl-3 pr-1 py-1 rounded-xl transition-all border ${isSelected ? 'bg-brand-600 border-brand-600 shadow-sm' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'} shrink-0`}>
                            {isEditingThis && isAdmin ? (
                                <div className="flex items-center gap-1">
                                    <input
                                        ref={inputRef}
                                        type="text"
                                        value={editingVersionLabel}
                                        onChange={(e) => setEditingVersionLabel(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveLabel(type);
                                            if (e.key === 'Escape') setEditingVersionId(null);
                                        }}
                                        className="text-xs font-bold bg-white dark:bg-slate-700 border border-indigo-300 dark:border-indigo-500 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-indigo-500/50 w-28"
                                        autoFocus
                                    />
                                    <button onClick={() => handleSaveLabel(type)} className="p-1 text-green-600 hover:bg-green-50 rounded"><Check className="w-3 h-3" /></button>
                                    <button onClick={() => setEditingVersionId(null)} className="p-1 text-slate-400 hover:bg-slate-100 rounded"><X className="w-3 h-3" /></button>
                                </div>
                            ) : (
                                <>
                                    <button
                                        onClick={() => setVersionId(v.id)}
                                        className="flex flex-col items-start gap-0.5"
                                    >
                                        <span className={`text-[11px] font-black ${isSelected ? 'text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                                            {labelDisplay}
                                        </span>
                                        <span className={`text-[9px] font-medium ${isSelected ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'}`}>
                                            {new Date(v.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                                        </span>
                                    </button>
                                    {isAdmin && isSelected && (
                                        <button
                                            onClick={() => {
                                                setEditingVersionId(v.id);
                                                setEditingVersionLabel(v.label || labelDisplay);
                                                setTimeout(() => inputRef.current?.focus(), 50);
                                            }}
                                            className={`ml-1 p-1.5 rounded-lg transition-colors ${isSelected ? 'text-white hover:bg-white/20' : 'text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'}`}
                                            title="Rename version"
                                        >
                                            <Edit3 className="w-3 h-3" />
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    );
                })}

                {/* Spacer to push the Exit Full View button to the right */}
                <div className="flex-1 min-w-[20px]"></div>

                {/* EXIT FULL VIEW BUTTON — admins only, hover-reveal */}
                {isAdmin && exec.isFullscreen && (
                    <button
                        onClick={() => exec.setIsFullscreen(false)}
                        className="ml-auto px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold transition-all flex items-center justify-center gap-2 text-sm shadow-md flex-shrink-0 opacity-0 group-hover:opacity-100"
                        title="Return to Editing Mode"
                    >
                        <LayoutTemplate className="w-4 h-4" />
                        Exit Full View
                    </button>
                )}
            </div>
            </div>
        );
    };

    return (
        <div className="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col flex-1 min-h-0 relative border rounded-2xl max-w-7xl mx-auto w-full">
            
            {/* INSTEAD OF HIDING THE NAVBAR ENTIRELY, KEEP IT ADAPTIVE  */}
            <div className={`sticky top-0 z-10 bg-white dark:bg-slate-900 flex flex-col ${isFullScreenEffective ? 'p-0 border-b-0' : 'p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800'}`}>
                
                {/* When Full Screen, Hide the Controls Section completely */}
                {!isFullScreenEffective && (
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-3">
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => { exec.setViewMode('text'); exec.setIsFullscreen(false); onCloseSettings?.(); }}
                                    title="Text Report"
                                    className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${exec.viewMode === 'text' && !showSettings ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
                                >
                                    <FileText className="w-4 h-4" />
                                    {exec.viewMode === 'text' && !showSettings && <span>Text Report</span>}
                                </button>
                                <button
                                    onClick={() => { exec.setViewMode('infographic'); exec.setIsFullscreen(false); onCloseSettings?.(); }}
                                    title="Infographic"
                                    className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${exec.viewMode === 'infographic' && !showSettings ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
                                >
                                    <LayoutTemplate className="w-4 h-4" />
                                    {exec.viewMode === 'infographic' && !showSettings && <span>Infographic</span>}
                                </button>
                            </div>
                    </div>
                    
                    {showSettings && (
                        <div className="flex items-center gap-3">
                            <button
                                onClick={exec.handleSavePrompts}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm shadow-sm whitespace-nowrap"
                            >
                                {exec.isSaved ? <Check className="w-4 h-4 text-green-500" /> : <Check className="w-4 h-4" />}
                                {exec.isSaved ? 'Saved!' : 'Save'}
                            </button>
                            <select 
                                value={exec.selectedModel}
                                onChange={(e) => exec.setSelectedModel(e.target.value)}
                                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 block w-48 p-2"
                            >
                                <option value="claude-sonnet-4-6">Claude Sonnet 4.6</option>
                                <option value="claude-opus-4-6">Claude Opus 4.6</option>
                                <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro</option>
                                <option value="gpt-5.4">ChatGPT 5.4</option>
                            </select>
                            <button
                                onClick={exec.handleGenerateTextReport}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm shadow-sm whitespace-nowrap"
                            >
                                <Play className="w-4 h-4" />
                                {exec.reportHistory.length === 0 ? 'Generate Report' : 'Regenerate Report'}
                            </button>
                        </div>
                    )}
                    
                    {exec.viewMode === 'text' && !showSettings && (
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2">
                                {isAdmin && exec.reportHistory.length > 0 && (
                                    <button
                                        onClick={() => exec.handleDeleteVersion('text')}
                                        className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                                        title="Delete this version"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                            <div className="flex items-center gap-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                                <button
                                    onClick={() => {
                                        if (exec.isEditing) {
                                            exec.setIsEditing(false);
                                        } else {
                                            exec.setEditedContent(exec.currentVersion ? exec.currentVersion.content : '');
                                            exec.setIsEditing(true);
                                        }
                                    }}
                                    title={exec.isEditing ? 'Cancel Edit' : 'Edit'}
                                    className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                                >
                                    <Edit2 className="w-4 h-4" />
                                </button>
                                {exec.isEditing && (
                                    <button
                                        onClick={() => exec.handleSaveEdit('text')}
                                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                                    >
                                        <Check className="w-4 h-4" />
                                        Save
                                    </button>
                                )}
                                <button
                                    onClick={exec.handleCopyText}
                                    className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                                >
                                    {exec.isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                    {exec.isCopied ? 'Copied!' : 'Copy Text'}
                                </button>
                                <button
                                    onClick={exec.handleDownloadMarkdown}
                                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                                    title="Download Markdown"
                                >
                                    <Download className="w-4 h-4" />
                                </button>
                                {isAdmin && !exec.isFullscreen && exec.reportHistory.length > 0 && (
                                    <button
                                        onClick={() => exec.setIsFullscreen(true)}
                                        className="px-3 py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300"
                                        title="Full View"
                                    >
                                        <LayoutTemplate className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {exec.viewMode === 'infographic' && !showSettings && (
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2">
                                {isAdmin && exec.infographicHistory.length > 0 && (
                                    <button
                                        onClick={() => exec.handleDeleteVersion('infographic')}
                                        className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                                        title="Delete this version"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                                <button
                                    onClick={() => {
                                        if (exec.isEditingInfographic) {
                                            exec.setIsEditingInfographic(false);
                                        } else {
                                            exec.setEditedInfographicContent(exec.currentInfographicVersion ? exec.currentInfographicVersion.content : '');
                                            exec.setIsEditingInfographic(true);
                                        }
                                    }}
                                    title={exec.isEditingInfographic ? 'Cancel Edit' : 'Edit'}
                                    className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                                >
                                    <Edit2 className="w-4 h-4" />
                                </button>
                                {exec.isEditingInfographic && (
                                    <button
                                        onClick={() => exec.handleSaveEdit('infographic')}
                                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                                    >
                                        <Check className="w-4 h-4" />
                                        Save
                                    </button>
                                )}
                                <button
                                    onClick={exec.handleGenerateInfographic}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm shadow-sm whitespace-nowrap"
                                >
                                    <Play className="w-4 h-4" />
                                    {exec.infographicHistory.length === 0 ? 'Generate Infographic' : 'Regenerate'}
                                </button>
                                {isAdmin && !exec.isFullscreen && exec.infographicHistory.length > 0 && (
                                    <button
                                        onClick={() => exec.setIsFullscreen(true)}
                                        className="px-3 py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300"
                                        title="Full View"
                                    >
                                        <LayoutTemplate className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
                )}
                
                {/* 2. ADD CAROUSEL NAVIGATION  */}
                {!showSettings && renderVersionCarousel(exec.viewMode)}
            </div>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-h-0 relative overflow-y-auto">
                {showSettings ? (
                    <div className="flex-1 overflow-y-auto p-6 sm:p-8">
                        <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto">
                            {/* Settings Tabs */}
                            <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
                                <button
                                    onClick={() => setActiveSettingsTab('insights')}
                                    className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeSettingsTab === 'insights' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                                >
                                    Data Insights
                                </button>
                                <button
                                    onClick={() => setActiveSettingsTab('prompt1')}
                                    className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeSettingsTab === 'prompt1' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                                >
                                    Report Prompt
                                </button>
                                <button
                                    onClick={() => setActiveSettingsTab('prompt2')}
                                    className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeSettingsTab === 'prompt2' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                                >
                                    Art Director Prompt
                                </button>
                                <button
                                    onClick={() => setActiveSettingsTab('prompt3')}
                                    className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeSettingsTab === 'prompt3' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                                >
                                    Developer Prompt
                                </button>
                            </div>

                            <div className="w-full">
                                {activeSettingsTab === 'insights' && (
                                    exec.reportData ? <ParsedInsightsUI reportData={exec.reportData} /> : <div className="p-12 flex justify-center"><Loader /></div>
                                )}
                                {activeSettingsTab === 'prompt1' && (
                                    <AutoResizeTextarea 
                                        value={exec.prompt1} 
                                        onChange={(e) => exec.setPrompt1(e.target.value)} 
                                        className="w-full p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-sm leading-relaxed"
                                    />
                                )}
                                {activeSettingsTab === 'prompt2' && (
                                    <AutoResizeTextarea 
                                        value={exec.prompt2} 
                                        onChange={(e) => exec.setPrompt2(e.target.value)} 
                                        className="w-full p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-sm leading-relaxed"
                                    />
                                )}
                                {activeSettingsTab === 'prompt3' && (
                                    <AutoResizeTextarea 
                                        value={exec.prompt3} 
                                        onChange={(e) => exec.setPrompt3(e.target.value)} 
                                        className="w-full p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-sm leading-relaxed"
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                ) : exec.viewMode === 'text' ? (
                    <div className={`flex-1 overflow-y-auto ${isFullScreenEffective ? 'bg-white dark:bg-slate-900' : ''}`}>
                        <div className="w-full p-8 sm:p-12 max-w-4xl mx-auto">
                            {exec.isEditing ? (
                                <textarea 
                                    value={exec.editedContent}
                                    onChange={(e) => exec.setEditedContent(e.target.value)}
                                    className="w-full min-h-[800px] p-8 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 font-mono text-sm leading-relaxed focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                            ) : exec.currentVersion ? (
                                <div className="
                                    prose prose-slate dark:prose-invert max-w-none whitespace-pre-wrap
                                    prose-headings:font-bold prose-headings:tracking-tight 
                                    prose-h1:text-4xl prose-h1:mb-8 prose-h1:text-indigo-900 dark:prose-h1:text-indigo-300
                                    prose-h2:text-2xl prose-h2:mt-12 prose-h2:mb-6 prose-h2:pb-2 prose-h2:border-b prose-h2:border-slate-200 dark:prose-h2:border-slate-800
                                    prose-p:text-slate-700 dark:prose-p:text-slate-300 prose-p:leading-relaxed prose-p:text-lg
                                    prose-strong:text-slate-900 dark:prose-strong:text-white
                                    prose-li:text-slate-700 dark:prose-li:text-slate-300
                                    [&>blockquote]:border-l-4 [&>blockquote]:border-indigo-500 [&>blockquote]:pl-4 [&>blockquote]:italic [&>blockquote]:text-slate-600 dark:[&>blockquote]:text-slate-400 [&>blockquote]:my-6
                                ">
                                    <Markdown>{exec.currentVersion.content}</Markdown>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center py-32 text-slate-400">
                                    <FileText className="w-12 h-12 mb-4 opacity-20" />
                                    <p>No text report generated yet. Click "Edit" to write manually or generate one globally in Settings.</p>
                                </div>
                            )}

                            {/* Footer */}
                            <div className="mt-16 pt-8 border-t border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-3">
                                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm font-medium">
                                    <span>Generated by</span>
                                    <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold tracking-tight">
                                        <svg className="w-5 h-5" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <circle cx="16" cy="16" r="16" fill="#2563eb"/>
                                            <path d="M22 16C22 12.6863 19.3137 10 16 10C12.6863 10 10 12.6863 10 16C10 19.3137 12.6863 22 16 22C18.423 22 20.5093 20.5634 21.411 18.5" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
                                            <path d="M10.5 15.5H21.5" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
                                        </svg>
                                        Event Core Intelligence
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : exec.viewMode === 'infographic' ? (
                        <div className="flex-1 flex flex-col relative min-h-0 bg-slate-100/50 dark:bg-slate-900/50">
                            <div className={`flex-1 w-full mx-auto relative flex flex-col min-h-0 ${isFullScreenEffective ? 'p-0' : 'sm:p-6 lg:p-8'} max-w-none`}>
                                <div
                                    className={`mx-auto bg-white dark:bg-[#1E1F20] overflow-hidden relative flex flex-col flex-1 min-h-0 ${isFullScreenEffective ? 'shadow-none border-0' : 'shadow-sm border border-slate-200 dark:border-slate-800 rounded-2xl'}`}
                                    style={{ width: '100%', maxWidth: '1280px' }}
                                >
                                    {!exec.currentInfographicVersion && !exec.isGeneratingInfographic && !exec.isEditingInfographic && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                                            <LayoutTemplate className="w-12 h-12 mb-4 opacity-20" />
                                            <p>Click "Generate Infographic" to build the presentation or "Edit" to paste HTML manually.</p>
                                        </div>
                                    )}
                                    
                                    {exec.isGeneratingInfographic && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm z-10">
                                            <Loader />
                                            <p className="mt-4 text-slate-600 font-medium">{exec.generationStatus}</p>
                                        </div>
                                    )}

                                    {exec.isEditingInfographic && !exec.isGeneratingInfographic && (
                                        <textarea 
                                            value={exec.editedInfographicContent}
                                            onChange={(e) => exec.setEditedInfographicContent(e.target.value)}
                                            className="w-full flex-1 min-h-[600px] h-full p-6 bg-slate-50 dark:bg-slate-800/50 border-0 font-mono text-sm text-slate-800 dark:text-slate-200 focus:ring-0 outline-none resize-none"
                                            placeholder="Paste Infographic HTML here..."
                                        />
                                    )}

                                    {exec.currentInfographicVersion && !exec.isGeneratingInfographic && !exec.isEditingInfographic && (
                                        <iframe 
                                            srcDoc={getExpandedContent(exec.currentInfographicVersion.content)}
                                            className="w-full h-full bg-transparent border-0"
                                            style={{ width: '100%', height: iframeHeight, minHeight: '800px' }}
                                            title="Generated Infographic"
                                            sandbox="allow-scripts allow-same-origin"
                                        />
                                    )}
                                </div>
                            </div>
                        </div>
                ) : null}
            </div>
        </div>
    );
};