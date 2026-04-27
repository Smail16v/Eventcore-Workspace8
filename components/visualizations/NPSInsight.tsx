import React from 'react';
import { Sparkles } from 'lucide-react';

interface NPSInsightProps {
    npsScore: number | null | undefined;
    npsBreakdown: {
        promoterPct: number;
        detractorPct: number;
        passivePct: number;
    } | null | undefined;
}

export const NPSInsight: React.FC<NPSInsightProps> = ({ npsScore, npsBreakdown }) => {
    if (npsScore === null || npsScore === undefined || !npsBreakdown) return null;

    let sentiment = "NEUTRAL";
    let sentimentColor = "text-slate-600 dark:text-slate-400";
    
    if (npsScore >= 50) { 
        sentiment = "EXCELLENT"; 
        sentimentColor = "text-emerald-600 dark:text-emerald-400"; 
    } else if (npsScore >= 30) { 
        sentiment = "POSITIVE"; 
        sentimentColor = "text-green-600 dark:text-green-400"; 
    } else if (npsScore > 0) { 
        sentiment = "POSITIVE"; 
        sentimentColor = "text-teal-600 dark:text-teal-400"; 
    } else if (npsScore > -30) { 
        sentiment = "CONCERNING"; 
        sentimentColor = "text-amber-600 dark:text-amber-400"; 
    } else { 
        sentiment = "CRITICAL"; 
        sentimentColor = "text-rose-600 dark:text-rose-400"; 
    }

    const isPositiveScore = npsScore > 0;

    return (
        <div className="mt-4 mb-6 bg-slate-50 dark:bg-slate-900/30 rounded-xl p-5 border border-slate-100 dark:border-slate-800/50 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-start gap-3">
                <div className={`p-1.5 rounded-lg mt-0.5 ${isPositiveScore ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400'}`}>
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Executive Insight</h4>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                        This survey resulted in an NPS score of <span className={`font-black ${sentimentColor}`}>{npsScore}</span>. 
                        Approximately <span className="font-bold text-emerald-600 dark:text-emerald-400">{npsBreakdown.promoterPct}%</span> of respondents are active Promoters, 
                        while <span className="font-bold text-rose-600 dark:text-rose-400">{npsBreakdown.detractorPct}%</span> are Detractors, 
                        indicating a <span className={`font-black uppercase ${sentimentColor}`}>{sentiment}</span> overall sentiment.
                    </p>
                </div>
            </div>
        </div>
    );
};
