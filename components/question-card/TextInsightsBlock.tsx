import React from 'react';
import { QuestionDef } from '../../types';
import { Sparkles, Smile, Meh, Frown, ThumbsUp, ThumbsDown, Flame, AlignLeft, MapPin } from 'lucide-react';

interface TextInsightsBlockProps {
    question: QuestionDef;
    stats: any;
    insights: any;
    onGenerate: () => void;
    isGenerating: boolean;
    showSentiment?: boolean;
    showThemes?: boolean;
    showSummary?: boolean;
    showHighlights?: boolean;
    showPainPoints?: boolean;
    showSuggestions?: boolean;
    showTrends?: boolean;
    isCompact?: boolean;
}

export const TextInsightsBlock: React.FC<TextInsightsBlockProps> = ({
    question,
    stats,
    insights,
    onGenerate,
    isGenerating,
    showSentiment = false,
    showThemes = true,
    showSummary = false,
    showHighlights = false,
    showPainPoints = false,
    showSuggestions = false,
    showTrends = false,
    isCompact = false
}) => {
    // Render Themes Table Helper
    const renderThemesTable = () => {
        if (!insights?.themes || !Array.isArray(insights.themes)) return null;
        const totalThemes = insights.themes.reduce((acc: number, t: any) => acc + t.count, 0);
        const isGeoTable = question.text.toLowerCase().includes('zip') || question.text.toLowerCase().includes('postal');
        const themeHeader = isGeoTable ? "GEO RESOLUTION" : "THEME (AI CATEGORIZED)";
        
        return (
            <div className="w-full overflow-hidden">
                <table className="w-full text-sm border-collapse">
                    <thead>
                        <tr className="text-left text-[10px] text-slate-400 dark:text-slate-500 uppercase border-b border-slate-100 dark:border-slate-800 tracking-wider">
                            <th className="pb-2 font-semibold w-1/2">{themeHeader}</th>
                            <th className="pb-2 font-semibold text-right">COUNT</th>
                            <th className="pb-2 font-semibold text-right">PERCENTAGE</th>
                            <th className="pb-2 font-semibold w-1/4 pl-4">DISTRIBUTION</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50">
                        {insights.themes.map((t: any, idx: number) => {
                            const pct = totalThemes > 0 ? ((t.count / totalThemes) * 100).toFixed(1) : "0.0";
                            return (
                                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                    <td className="py-2 pr-2 text-slate-900 dark:text-slate-200 font-medium">
                                        {isGeoTable && <MapPin className="w-3 h-3 inline-block mr-2 text-slate-400" />}
                                        {t.theme}
                                    </td>
                                    <td className="py-2 text-right text-slate-600 dark:text-slate-400 font-nunito font-medium text-xs">{t.count}</td>
                                    <td className="py-2 text-right font-bold text-slate-600 dark:text-slate-400">{pct}%</td>
                                    <td className="py-2 pl-4">
                                        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <div className="h-full bg-[#9333EA] transition-all duration-500" style={{ width: `${pct}%` }}></div>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        );
    };

    if (!insights && !isGenerating) {
        return (
            <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
                <Sparkles className="w-8 h-8 text-brand-400 mx-auto mb-3" />
                <h4 className="text-sm font-bold text-slate-700 dark:text-white mb-1">AI Text Analysis</h4>
                <p className="text-xs text-slate-500 max-w-xs mx-auto mb-4">
                    Generate themes, sentiment, and actionable insights from {stats.total} text responses.
                </p>
                <button 
                    onClick={onGenerate}
                    className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-brand-500 hover:text-brand-600 rounded-lg text-xs font-bold shadow-sm transition-all"
                >
                    Generate Insights
                </button>
            </div>
        );
    }

    if (isGenerating) {
        return (
            <div className="p-8 text-center animate-pulse">
                <div className="w-8 h-8 bg-brand-200 dark:bg-brand-900 rounded-full mx-auto mb-4"></div>
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4 mx-auto mb-2"></div>
                <div className="h-3 bg-slate-100 dark:bg-slate-900 rounded w-1/2 mx-auto"></div>
            </div>
        );
    }

    return (
        <div className="mb-6 animate-in fade-in slide-in-from-top-2 duration-300 space-y-6">
            {insights.type === 'geo' && insights.geoResults && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="bg-slate-50/50 dark:bg-slate-800/50 px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">Geo Resolution</span>
                        <span className="text-[10px] font-bold text-slate-400">{Object.keys(insights.geoResults).length} Locations</span>
                    </div>
                    <div className="max-h-60 overflow-y-auto">
                        <table className="w-full text-sm">
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {Object.entries(insights.geoResults).map(([code, loc]: [string, any], i) => (
                                    <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                        <td className="px-4 py-2 font-mono text-xs text-brand-600 dark:text-brand-400 font-bold">{code}</td>
                                        <td className="px-4 py-2 text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                            <MapPin className="w-3 h-3 text-slate-400" /> {loc}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {showSentiment && insights.sentiment && (
                <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 animate-in fade-in">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
                        <span className="flex items-center gap-1 text-green-600 dark:text-green-400"><Smile className="w-3 h-3" /> Positive</span>
                        <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400"><Meh className="w-3 h-3" /> Neutral</span>
                        <span className="flex items-center gap-1 text-red-600 dark:text-red-400"><Frown className="w-3 h-3" /> Negative</span>
                    </div>
                    <div className="h-3 w-full rounded-full flex overflow-hidden shadow-inner bg-slate-200 dark:bg-slate-700">
                        <div style={{ width: `${insights.sentiment.positive}%` }} className="bg-green-500 h-full transition-all duration-700"></div>
                        <div style={{ width: `${insights.sentiment.neutral}%` }} className="bg-slate-300 dark:bg-slate-600 h-full transition-all duration-700"></div>
                        <div className="bg-red-500 h-full transition-all duration-700 flex-1"></div>
                    </div>
                    <div className="flex justify-between text-xs font-mono font-bold mt-1">
                        <span className="text-green-600 dark:text-green-400">{insights.sentiment.positive}%</span>
                        <span className="text-slate-500 dark:text-slate-400">{insights.sentiment.neutral}%</span>
                        <span className="text-red-600 dark:text-red-400">{insights.sentiment.negative}%</span>
                    </div>
                </div>
            )}

            {insights.structuredSummary && (showHighlights || showPainPoints || showSuggestions || showTrends) && (
                <div className={(
                    [
                        showHighlights, 
                        showPainPoints, 
                        showSuggestions, 
                        showTrends && insights.structuredSummary.trends?.length > 0
                    ].filter(Boolean).length === 1 
                        ? "grid grid-cols-1 gap-4" 
                        : [
                            showHighlights, 
                            showPainPoints, 
                            showSuggestions, 
                            showTrends && insights.structuredSummary.trends?.length > 0
                        ].filter(Boolean).length === 3
                            ? "grid grid-cols-1 md:grid-cols-3 gap-6"
                            : "grid grid-cols-1 md:grid-cols-2 gap-4"
                )}>
                    {showHighlights && (
                        <div className="p-6 h-full bg-green-50 dark:bg-green-900/10 rounded-xl border border-green-100 dark:border-green-900/30 animate-in fade-in">
                            <h4 className="text-xs font-black uppercase tracking-widest text-green-700 dark:text-green-400 mb-3 flex items-center gap-2"><ThumbsUp className="w-3 h-3" /> Highlights</h4>
                            <ul className="space-y-2">{insights.structuredSummary.positive.map((item: string, i: number) => (<li key={i} className="text-xs text-green-800 dark:text-green-200 leading-snug flex items-start gap-1.5"><span className="mt-1 w-1 h-1 rounded-full bg-green-400 shrink-0"></span> {item}</li>))}</ul>
                        </div>
                    )}
                    {showPainPoints && (
                        <div className="p-6 h-full bg-red-50 dark:bg-red-900/10 rounded-xl border border-red-100 dark:border-red-900/30 animate-in fade-in">
                            <h4 className="text-xs font-black uppercase tracking-widest text-red-700 dark:text-red-400 mb-3 flex items-center gap-2"><ThumbsDown className="w-3 h-3" /> Pain Points</h4>
                            <ul className="space-y-2">{insights.structuredSummary.negative.map((item: string, i: number) => (<li key={i} className="text-xs text-red-800 dark:text-red-200 leading-snug flex items-start gap-1.5"><span className="mt-1 w-1 h-1 rounded-full bg-red-400 shrink-0"></span> {item}</li>))}</ul>
                        </div>
                    )}
                    {showSuggestions && (
                        <div className="p-6 h-full bg-amber-50 dark:bg-amber-900/10 rounded-xl border border-amber-100 dark:border-amber-900/30 animate-in fade-in">
                            <h4 className="text-xs font-black uppercase tracking-widest text-amber-700 dark:text-amber-400 mb-3 flex items-center gap-2"><Sparkles className="w-3 h-3" /> Suggestions</h4>
                            <ul className="space-y-2">{insights.structuredSummary.suggestions.map((item: string, i: number) => (<li key={i} className="text-xs text-amber-800 dark:text-amber-200 leading-snug flex items-start gap-1.5"><span className="mt-1 w-1 h-1 rounded-full bg-amber-400 shrink-0"></span> {item}</li>))}</ul>
                        </div>
                    )}
                    {showTrends && insights.structuredSummary.trends?.length > 0 && (
                        <div className="p-6 h-full bg-blue-50 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30 animate-in fade-in">
                            <h4 className="text-xs font-black uppercase tracking-widest text-blue-700 dark:text-blue-400 mb-3 flex items-center gap-2"><Flame className="w-3 h-3" /> Notable Trends</h4>
                            <ul className="space-y-2">{insights.structuredSummary.trends.map((item: string, i: number) => (<li key={i} className="text-xs text-blue-800 dark:text-blue-200 leading-snug flex items-start gap-1.5"><span className="mt-1 w-1 h-1 rounded-full bg-blue-400 shrink-0"></span> {item}</li>))}</ul>
                        </div>
                    )}
                </div>
            )}
            
            {showThemes && insights.themes && Array.isArray(insights.themes) && (
                <div className="animate-in fade-in">
                    {renderThemesTable()}
                </div>
            )}

            {showSummary && (insights.summary || insights.structuredSummary?.overview) && (
                <div className="bg-purple-50 dark:bg-purple-900/20 rounded-lg p-6 border border-purple-100 dark:border-purple-800 animate-in fade-in">
                    <div className="flex items-start gap-3">
                        <AlignLeft className="w-5 h-5 text-purple-600 dark:text-purple-400 mt-1 flex-shrink-0" />
                        <div>
                            <h4 className="text-sm font-bold text-purple-800 dark:text-purple-300 mb-2">Executive Summary</h4>
                            <p className="text-sm text-purple-900 dark:text-purple-200 leading-relaxed">
                                {insights.summary || insights.structuredSummary?.overview}
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
