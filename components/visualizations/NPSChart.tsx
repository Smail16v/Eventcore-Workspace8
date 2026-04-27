
import React, { useEffect, useRef } from 'react';
import getHighcharts from '../../lib/highcharts';

interface Props {
    stats: any;
    theme: string;
}

export const NPSChart: React.FC<Props> = ({ stats, theme }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<any>(null); // Use any to avoid needing Highcharts type here directly if it causes issues, or import type Highcharts from 'highcharts'

    useEffect(() => {
        if (!chartRef.current) return;
        if (chartInstance.current) chartInstance.current.destroy();

        const Highcharts = getHighcharts();

        const score = stats.npsScore;
        const isDark = theme === 'dark';
        const scoreColor = score > 30 ? '#10B981' : score > 0 ? '#F59E0B' : '#EF4444';

        chartInstance.current = Highcharts.chart(chartRef.current, {
            chart: {
                type: 'pie',
                backgroundColor: 'transparent',
                height: 350,
                style: { fontFamily: 'Inter, sans-serif' },
                events: {
                    render() {
                        const chart = this as any;
                        const series = chart.series[0];
                        let customLabel = chart.customLabel;

                        if (!customLabel) {
                            // Updated font-weight to 900 (Black) for the Score Value per request
                            customLabel = chart.customLabel = chart.renderer.label(
                                `<div style="text-align: center;">
                                    <div style="font-size: 10px; font-weight: 900; color: ${isDark ? '#94a3b8' : '#64748b'}; text-transform: uppercase; letter-spacing: 0.1em;">NPS Score</div>
                                    <div style="font-size: 32px; font-weight: 900; color: ${scoreColor}; font-family: 'Nunito', sans-serif;">${score > 0 ? '+' : ''}${score}</div>
                                </div>`,
                                0, 0, undefined, undefined, undefined, true
                            ).add();
                        }

                        if (series && series.center) {
                            const x = series.center[0] + chart.plotLeft - (customLabel.getBBox().width / 2);
                            const y = series.center[1] + chart.plotTop - (customLabel.getBBox().height / 2);
                            customLabel.attr({ x, y });
                        }
                    }
                }
            },
            accessibility: { enabled: false },
            title: { text: undefined },
            credits: { enabled: false },
            series: [{
                name: 'NPS Breakdown',
                data: [
                    { name: 'Promoters', y: stats.npsBreakdown?.promoterPct || 0, color: '#10B981' },
                    { name: 'Passives', y: stats.npsBreakdown?.passivePct || 0, color: '#94A3B8' },
                    { name: 'Detractors', y: stats.npsBreakdown?.detractorPct || 0, color: '#EF4444' }
                ],
                innerSize: '75%',
                dataLabels: {
                    enabled: true,
                    distance: 20,
                    useHTML: true,
                    // Updated formatter to apply the point's color to the text
                    formatter: function(this: any) {
                        const p = this.point as any;
                        return `<div style="text-align: center; color: ${p.color};">
                            <span style="font-weight: 800; font-size: 11px;">${p.name}</span><br/>
                            <span style="font-weight: 600; font-size: 11px;">${p.y}%</span>
                        </div>`;
                    },
                    style: {
                        fontFamily: 'Inter',
                        textOutline: 'none'
                    }
                }
            }],
            tooltip: {
                useHTML: true,
                backgroundColor: isDark ? 'rgba(30, 31, 32, 0.75)' : 'rgba(255, 255, 255, 0.75)',
                borderColor: isDark ? '#334155' : '#e2e8f0',
                borderRadius: 12,
                shadow: false,
                padding: 0,
                formatter: function() {
                    const p = this as any;
                    return `<div style="padding: 12px; font-family: 'Inter', sans-serif; backdrop-filter: blur(8px);">
                        <div style="color: ${p.color}; text-transform: uppercase; font-size: 10px; font-weight: 900; margin-bottom: 4px;">${p.key}</div>
                        <span style="font-size: 16px; font-weight: 900; color: ${isDark ? '#fff' : '#0f172a'};">
                            ${p.y}%
                        </span>
                    </div>`;
                }
            },
            plotOptions: {
                pie: {
                    borderWidth: 2,
                    borderColor: isDark ? '#131314' : '#F8FAFC',
                    borderRadius: 8
                }
            }
        } as any);

        return () => {
            if (chartInstance.current) {
                chartInstance.current.destroy();
                chartInstance.current = null;
            }
        };
    }, [stats, theme]);

    return <div ref={chartRef} className="w-full h-full" />;
};
