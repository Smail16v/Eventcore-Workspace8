
import React, { useEffect, useRef } from 'react';
import getHighcharts from '../../lib/highcharts';
import { Cloud } from 'lucide-react';

interface Props {
    wordCloudData: any[];
    theme: string;
}

export const WordCloud: React.FC<Props> = ({ wordCloudData, theme }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<any>(null);

    useEffect(() => {
        if (!chartRef.current) return;
        if (chartInstance.current) chartInstance.current.destroy();

        const Highcharts = getHighcharts();

        const isDark = theme === 'dark';
        const colors = ['#0C91F3', '#6366f1', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899'];

        chartInstance.current = Highcharts.chart(chartRef.current, {
            chart: { type: 'wordcloud', backgroundColor: 'transparent', height: 320, style: { fontFamily: 'Inter, sans-serif' } },
            accessibility: { enabled: false },
            title: { text: undefined },
            series: [{ type: 'wordcloud', data: wordCloudData, name: 'Occurrences', colors: colors, minFontSize: 16, maxFontSize: 60, rotation: { from: 0, to: 0, orientations: 1 }, style: { fontFamily: 'Inter', fontWeight: '800' } }],
            tooltip: { backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)', borderColor: isDark ? '#334155' : '#e2e8f0', borderRadius: 8, style: { color: isDark ? '#fff' : '#000' }, headerFormat: '', pointFormat: '<span style="color:{point.color}">●</span> <b>{point.name}</b>: {point.weight}' },
            credits: { enabled: false }
        } as any);

        return () => {
            if (chartInstance.current) {
                chartInstance.current.destroy();
                chartInstance.current = null;
            }
        };
    }, [wordCloudData, theme]);

    return (
        <div className="mb-6 animate-in fade-in zoom-in-95 duration-500">
            <div className="relative w-full h-[320px] bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden flex items-center justify-center">
                <div ref={chartRef} className="w-full h-full"></div>
                <div className="absolute bottom-3 right-4 text-[9px] font-black text-slate-300 dark:text-slate-600 uppercase tracking-widest flex items-center gap-1">
                    <Cloud className="w-3 h-3" /> Frequency Cloud
                </div>
            </div>
        </div>
    );
};
