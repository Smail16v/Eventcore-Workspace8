import React, { useState } from 'react';
import { QuestionDef, CardLayoutConfig } from '../../types';
import { useTextAnalysis } from '../../hooks/useTextAnalysis';
import { useQuestionCardLogic } from '../../hooks/useQuestionCardLogic';
import { WordCloud } from '../visualizations/WordCloud';
import { TextInsightsBlock } from './TextInsightsBlock';
import { ResponseList } from '../visualizations/ResponseList';

interface Props {
    projectId?: string;
    projectName?: string;
    projectLogoUrl?: string;
    question: QuestionDef;
    stats: any;
    layoutConfig?: CardLayoutConfig;
    theme: string;
    viewMode: string;
    showSentiment: boolean;
    showThemes: boolean;
    showSummary: boolean;
}

export const ComparisonVerbatimColumn: React.FC<Props> = ({
    projectId, projectName, projectLogoUrl, question, stats, layoutConfig, theme, viewMode,
    showSentiment, showThemes, showSummary
}) => {
    const [verbatimSearch, setVerbatimSearch] = useState('');

    // 1. Isolate the AI Analysis for this specific event's data
    const { textAnalysis, isAnalyzing, handleAnalyzeText } = useTextAnalysis(
        projectId, projectName, question.id, question.text, question.type, stats,
        { showSentiment, showThemes, showSummary, showHighlights: false, showPainPoints: false, showSuggestions: false, showTrends: false }
    );

    // 2. Isolate the Word Cloud generation for this specific event's data
    const { wordCloudData } = useQuestionCardLogic(
        question.id, question.text, question.type, question.block, true, stats, undefined, verbatimSearch
    );

    return (
        <div className="flex-none w-full md:w-[400px] flex flex-col gap-4 bg-slate-50 dark:bg-slate-800/30 rounded-xl p-5 border border-slate-200 dark:border-slate-700/50 snap-center">
            
            {/* Header: Event Identity & N-Size */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2">
                    {projectLogoUrl ? (
                        <img src={projectLogoUrl} alt={projectName} className="h-6 w-auto object-contain" referrerPolicy="no-referrer" />
                    ) : (
                        <span className="font-bold text-sm text-slate-800 dark:text-slate-200">{projectName}</span>
                    )}
                </div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-white dark:bg-slate-900 px-2 py-1 rounded-md shadow-sm border border-slate-100 dark:border-slate-800">
                    N={stats?.total?.toLocaleString() || 0}
                </span>
            </div>

            {/* Content: Chart Mode (Word Cloud) */}
            {viewMode === 'chart' && (
                <div className="h-[300px] w-full">
                    <WordCloud wordCloudData={wordCloudData} theme={theme} />
                </div>
            )}

            {/* Content: Table/List Mode (AI Summary + Raw List) */}
            {(viewMode === 'table' || viewMode === 'list') && (
                <div className="flex flex-col gap-4 h-[600px]">
                    <div className="flex-none">
                        <TextInsightsBlock 
                            question={question}
                            stats={stats}
                            insights={textAnalysis}
                            onGenerate={handleAnalyzeText}
                            isGenerating={isAnalyzing}
                            showSentiment={showSentiment}
                            showThemes={showThemes}
                            showSummary={showSummary}
                            isCompact={true}
                        />
                    </div>
                    <div className="flex-1 overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800">
                        <ResponseList 
                            responses={stats?.responses as string[] || []} 
                            searchTerm={verbatimSearch}
                            onSearchChange={setVerbatimSearch}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};
