import React, { useState, useMemo, useEffect } from 'react';
import { Sparkles, BarChart2, AlertCircle, RefreshCw, ExternalLink } from 'lucide-react';
import { ComparisonProjectData } from '../ComparisonView';
import { generateText } from '../../services/ai';
import { getAnalysisResult, saveComparisonAnalysisResult, getComparisonAnalysisResult } from '../../services/firebase';
import { ProjectIdentityBadge } from '../ProjectIdentityBadge';

interface Props {
    questionId: string;
    questionText: string;
    activeProjectName: string;
    activeProjectLogoUrl?: string;
    activeProjectYear?: string;
    identityDisplayMode?: 'logo' | 'year' | 'both';
    activeProjectId?: string;
    activeStats: any;
    comparisonProjectsData: ComparisonProjectData[];
}

export const ComparisonGlobalSummary: React.FC<Props> = ({ 
    questionId, 
    questionText, 
    activeProjectName, 
    activeProjectLogoUrl,
    activeProjectYear,
    identityDisplayMode = 'logo',
    activeProjectId,
    activeStats, 
    comparisonProjectsData 
}) => {
    const [summaryData, setSummaryData] = useState<Record<string, { summary: string, tags: string[] }> | null>(null);
    const [projectSummaries, setProjectSummaries] = useState<Record<string, string>>({});
    const [isGenerating, setIsGenerating] = useState(false);
    const [isLoadingSummaries, setIsLoadingSummaries] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // 1. Gather counts and basic info
    const eventData = useMemo(() => {
        const data: { id: string, name: string, count: number, logoUrl?: string, year?: string }[] = [];
        
        // Active Project
        const activeResponses = (activeStats?.responses || []).filter((r: any) => typeof r === 'string' && r.trim());
        data.push({
            id: activeProjectId || 'active',
            name: activeProjectName || 'Active Project',
            count: activeResponses.length,
            logoUrl: activeProjectLogoUrl,
            year: activeProjectYear
        });

        // Comparison Projects
        comparisonProjectsData.forEach(cp => {
            const cpQuestion = cp.questions.find(q => q.id === questionId);
            if (cpQuestion) {
                const responses = cp.enrichedResponses.map(r => r[questionId]).filter(r => typeof r === 'string' && r.trim()) as string[];
                data.push({
                    id: cp.project.id || '',
                    name: cp.project.name,
                    count: responses.length,
                    logoUrl: cp.project.logoUrl,
                    year: cp.project.year
                });
            }
        });

        return data;
    }, [activeStats, comparisonProjectsData, questionId, activeProjectName, activeProjectLogoUrl, activeProjectYear, activeProjectId]);

    // Create a unique signature for this exact comparison
    const comparisonSignature = useMemo(() => {
        const ids = [activeProjectId || 'active', ...comparisonProjectsData.map(cp => cp.project.id || '')].sort();
        return `${questionId}_${ids.join('_')}`.replace(/[^a-zA-Z0-9_]/g, '_');
    }, [activeProjectId, comparisonProjectsData, questionId]);

    // 2. Fetch existing summaries from Topline analysis and Comparison Analysis
    useEffect(() => {
        const fetchSummaries = async () => {
            setIsLoadingSummaries(true);
            const summaries: Record<string, string> = {};
            
            // Fetch individual project summaries
            await Promise.all(eventData.map(async (e) => {
                if (e.id) {
                    const result = await getAnalysisResult(e.id === 'active' ? activeProjectId! : e.id, questionId);
                    if (result && result.summary) {
                        summaries[e.name] = result.summary;
                    }
                }
            }));
            
            setProjectSummaries(summaries);

            // Fetch cross-event comparison summary if it exists
            const savedComparison = await getComparisonAnalysisResult(comparisonSignature);
            if (savedComparison) {
                setSummaryData(savedComparison);
            }

            setIsLoadingSummaries(false);
        };

        if (activeProjectId) {
            fetchSummaries();
        }
    }, [eventData, questionId, activeProjectId, comparisonSignature]);

    const missingSummaries = useMemo(() => {
        return eventData.filter(e => !projectSummaries[e.name]);
    }, [eventData, projectSummaries]);

    // 3. Generate Global AI Summary (Summarizing on top of summaries)
    const generateSummary = async () => {
        if (missingSummaries.length > 0) return;

        setIsGenerating(true);
        setError(null);
        try {
            const promptData = Object.entries(projectSummaries)
                .map(([name, summary]) => `EVENT: ${name}\nEXISTING SUMMARY: ${summary}`)
                .join('\n\n');
            
            const prompt = `You are an expert data analyst. I have provided AI-generated summaries of qualitative feedback for the question: "${questionText}" across multiple events.
            
            Your task is to compare these summaries and identify the "Key Differences" for EACH event relative to the others. 
            
            Provide the output in a clean JSON format where the keys are the EXACT event names and the values are an object containing a "summary" (2-3 sentences max explaining what makes that event's feedback unique) and "tags" (an array of 1-2 short pill tags, e.g., "🏆 Best Networking" or "⚠️ Venue Issues").
            
            Example Format:
            {
              "Event Name 1": {
                "summary": "This event stood out for its high praise of technical content but showed more frustration with venue logistics compared to the others.",
                "tags": ["🏆 Technical Content", "⚠️ Venue Logistics"]
              },
              "Event Name 2": {
                "summary": "Unlike the other events, feedback here was heavily focused on networking opportunities, with significantly fewer mentions of the mobile app.",
                "tags": ["🏆 Networking", "📉 App Usage"]
              }
            }
            
            Keep it strictly analytical and extremely brief. Here is the data:
            
            ${promptData}`;

            const result = await generateText(prompt);
            const jsonStr = result.replace(/```json/g, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(jsonStr);
            setSummaryData(parsed);
            await saveComparisonAnalysisResult(comparisonSignature, parsed);
        } catch (err) {
            console.error("Failed to generate global summary:", err);
            setError("Failed to synthesize summaries. Please try again.");
        } finally {
            setIsGenerating(false);
        }
    };

    if (isLoadingSummaries) {
        return (
            <div className="flex flex-col items-center justify-center py-12 space-y-3 opacity-50">
                <RefreshCw className="w-6 h-6 animate-spin text-brand-500" />
                <p className="text-xs font-bold uppercase tracking-widest">Loading project summaries...</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-8 mt-4">
            {/* Header */}
            <div className="flex items-center justify-between px-2">
                <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-brand-500" />
                    <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Cross-Event Key Differences</h3>
                </div>
                {missingSummaries.length === 0 && summaryData && (
                    <button 
                        onClick={generateSummary} 
                        disabled={isGenerating}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 text-slate-400"
                        title="Regenerate Synthesis"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                    </button>
                )}
            </div>

            {missingSummaries.length > 0 ? (
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-10 text-center">
                    <div className="max-w-md mx-auto space-y-4">
                        <div className="w-12 h-12 rounded-full bg-brand-50 dark:bg-brand-900/20 flex items-center justify-center mx-auto">
                            <AlertCircle className="w-6 h-6 text-brand-500" />
                        </div>
                        <div className="space-y-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Summaries Missing</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                To generate a cross-event comparison, you must first summarize this question in the <strong>Topline</strong> view for each event:
                            </p>
                            <ul className="text-[10px] font-medium text-brand-600 dark:text-brand-400 space-y-1">
                                {missingSummaries.map(e => (
                                    <li key={e.id} className="flex items-center justify-center gap-1">
                                        • {e.name}
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className="pt-2">
                            <p className="text-[10px] text-slate-400 italic flex items-center justify-center gap-1">
                                <ExternalLink className="w-3 h-3" />
                                Go to Topline → Analyze Text → Return here
                            </p>
                        </div>
                    </div>
                </div>
            ) : !summaryData && !isGenerating ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-4">
                    <div className="w-16 h-16 rounded-full bg-brand-50 dark:bg-brand-900/20 flex items-center justify-center mx-auto mb-2">
                        <Sparkles className="w-8 h-8 text-brand-500" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Cross-Event AI Synthesis</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                        Generate a high-level comparison of the qualitative feedback across all selected events to instantly identify key differences and unique trends.
                    </p>
                    <button
                        onClick={generateSummary}
                        disabled={isGenerating}
                        className="mt-4 flex items-center gap-2 px-6 py-3 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Sparkles className="w-4 h-4" />
                        Generate Synthesis
                    </button>
                </div>
            ) : (
                <div className={`grid grid-cols-1 ${
                    {
                        1: 'md:grid-cols-1',
                        2: 'md:grid-cols-2',
                        3: 'md:grid-cols-3',
                        4: 'md:grid-cols-4'
                    }[Math.min(eventData.length, 4)] || 'md:grid-cols-4'
                } gap-8`}>
                    {eventData.map((e, idx) => (
                        <div key={idx} className="flex flex-col space-y-4">
                            {/* Column Header: Logo + N */}
                            <div className="flex flex-col items-center text-center space-y-3">
                                <ProjectIdentityBadge 
                                    mode={identityDisplayMode}
                                    logoUrl={e.logoUrl}
                                    projectName={e.name}
                                    year={e.year}
                                    className="h-16 w-16"
                                    imageClassName="w-full h-full object-contain"
                                />
                                <div className="bg-brand-50 dark:bg-brand-900/20 px-3 py-1 rounded-full">
                                    <span className="text-[11px] font-mono font-black text-brand-600 dark:text-brand-400">
                                        n={e.count.toLocaleString()}
                                    </span>
                                </div>
                            </div>

                            {/* Column Content: AI Differences */}
                            <div className="flex-1">
                                {isGenerating ? (
                                    <div className="flex flex-col items-center justify-center py-8 space-y-3 opacity-50">
                                        <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                                        <span className="text-[9px] font-bold uppercase tracking-widest">Synthesizing...</span>
                                    </div>
                                ) : error ? (
                                    <div className="text-rose-500 text-[10px] text-center p-4 bg-rose-50 dark:bg-rose-900/10 rounded-xl">
                                        {error}
                                    </div>
                                ) : summaryData && summaryData[e.name] ? (
                                    <div className="flex flex-col space-y-3">
                                        {summaryData[e.name].tags && summaryData[e.name].tags.length > 0 && (
                                            <div className="flex flex-wrap justify-center gap-1.5 mb-2">
                                                {summaryData[e.name].tags.map((tag, tIdx) => (
                                                    <span key={tIdx} className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold rounded-md border border-slate-200 dark:border-slate-700">
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed text-center px-2">
                                            {summaryData[e.name].summary}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center py-8 text-slate-400 text-[10px] italic">
                                        Waiting for synthesis...
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
