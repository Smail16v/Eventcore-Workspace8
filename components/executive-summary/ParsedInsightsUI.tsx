import React from 'react';

interface ParsedInsightsUIProps {
    reportData: string[][];
}

export const ParsedInsightsUI: React.FC<ParsedInsightsUIProps> = ({ reportData }) => {
    if (!reportData || reportData.length === 0) return null;

    const metadata: Record<string, string> = {};
    const questions: any[] = [];
    let currentQuestion: any = null;
    let inTable = false;

    for (let i = 0; i < reportData.length; i++) {
        const row = reportData[i];
        if (row.length === 0) {
            inTable = false;
            continue;
        }

        if (['Report:', 'Event:', 'Year:', 'Dates:', 'Total Respondents:', 'Avg Duration:', 'Engagement:'].includes(row[0])) {
            metadata[row[0].replace(':', '')] = row[1];
            continue;
        }

        if (row[0] === 'Option' && row[1] === 'Percentage') {
            inTable = true;
            continue;
        }

        if (inTable && currentQuestion) {
            currentQuestion.rows.push({ option: row[0], percentage: row[1] });
            continue;
        }

        if (!row[1] || row[1] === '') {
            const match = row[0].match(/^([A-Z0-9_.-]+)\s+(.*)$/i);
            let id = '';
            let title = row[0];
            let mean = '';
            let nps = '';

            if (match) {
                id = match[1];
                title = match[2];
            }

            const meanMatch = title.match(/- Mean ([\d.]+)/);
            if (meanMatch) {
                mean = meanMatch[1];
                title = title.replace(/- Mean [\d.]+/, '').trim();
            }
            const npsMatch = title.match(/- NPS: ([+-]?\d+)/);
            if (npsMatch) {
                nps = npsMatch[1];
                title = title.replace(/- NPS: [+-]?\d+/, '').trim();
            }

            currentQuestion = {
                id,
                title,
                mean,
                nps,
                rows: []
            };
            questions.push(currentQuestion);
        }
    }

    const groupedQuestions: any[] = [];
    for (const q of questions) {
        if (q.id && q.id.endsWith('_TEXT')) {
            const baseId = q.id.replace('_TEXT', '');
            const parent = groupedQuestions.find(g => g.id === baseId);
            if (parent) {
                parent.textQuestion = q;
                continue;
            }
        }
        groupedQuestions.push(q);
    }

    return (
        <div className="flex flex-col gap-12 pb-12">
            {/* Metadata Block */}
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-6 border border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">Event Metadata</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    {metadata['Event'] && (
                        <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Name</div>
                            <div className="text-sm font-medium text-slate-900 dark:text-white">{metadata['Event']}</div>
                        </div>
                    )}
                    {metadata['Year'] && (
                        <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Year</div>
                            <div className="text-sm font-medium text-slate-900 dark:text-white">{metadata['Year']}</div>
                        </div>
                    )}
                    {metadata['Dates'] && (
                        <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Dates</div>
                            <div className="text-sm font-medium text-slate-900 dark:text-white">{metadata['Dates']}</div>
                        </div>
                    )}
                    {metadata['Total Respondents'] && (
                        <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Respondents</div>
                            <div className="text-sm font-medium text-slate-900 dark:text-white">{metadata['Total Respondents']}</div>
                        </div>
                    )}
                </div>
            </div>

            {/* Questions List */}
            <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-6 pb-2 border-b border-slate-200 dark:border-slate-800">Extracted Questions & Metrics</h4>
                <div className="flex flex-col gap-10">
                    {groupedQuestions.map((q, idx) => (
                        <div key={idx} className="flex flex-col gap-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                {/* Main Question */}
                                <div>
                                    <div className="flex items-baseline gap-2 mb-1">
                                        {q.id && <span className="text-blue-600 dark:text-blue-400 font-bold">{q.id}</span>}
                                        <span className="text-slate-900 dark:text-white font-semibold">{q.title}</span>
                                    </div>
                                    {(q.mean || q.nps) && (
                                        <div className="text-sm text-slate-500 dark:text-slate-400 mb-3 flex gap-4">
                                            {q.mean && <span>Mean: <strong className="text-slate-900 dark:text-white">{q.mean}</strong></span>}
                                            {q.nps && <span>NPS: <strong className="text-slate-900 dark:text-white">{q.nps}</strong></span>}
                                        </div>
                                    )}
                                    {q.rows.length > 0 && (
                                        <div className="mt-3 border-l-2 border-slate-200 dark:border-slate-700 pl-4 flex flex-col gap-2">
                                            {q.rows.map((r: any, i: number) => (
                                                <div key={i} className="flex justify-between items-start gap-4 text-sm">
                                                    <span className="text-slate-600 dark:text-slate-300">{r.option}</span>
                                                    <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">{r.percentage}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Text Question (if exists) */}
                                {q.textQuestion && (
                                    <div>
                                        <div className="flex items-baseline gap-2 mb-1">
                                            <span className="text-blue-600 dark:text-blue-400 font-bold">{q.textQuestion.id}</span>
                                            <span className="text-slate-900 dark:text-white font-semibold">{q.textQuestion.title}</span>
                                        </div>
                                        {q.textQuestion.rows.length > 0 && (
                                            <div className="mt-3 border-l-2 border-slate-200 dark:border-slate-700 pl-4 flex flex-col gap-2">
                                                {q.textQuestion.rows.map((r: any, i: number) => (
                                                    <div key={i} className="flex justify-between items-start gap-4 text-sm">
                                                        <span className="text-slate-600 dark:text-slate-300">{r.option}</span>
                                                        <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">{r.percentage}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                            {idx < groupedQuestions.length - 1 && <hr className="border-slate-100 dark:border-slate-800 mt-4" />}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};
