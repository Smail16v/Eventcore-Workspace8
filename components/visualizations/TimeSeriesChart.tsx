
import React, { useEffect, useRef } from 'react';
import getHighcharts from '../../lib/highcharts';

interface Props {
    stats: any;
    theme: string;
    onToggleFilter?: (val: string) => void;
    activeFilters?: string[];
}

export const TimeSeriesChart: React.FC<Props> = ({ stats, theme, onToggleFilter, activeFilters = [] }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<any>(null);

    useEffect(() => {
        if (!chartRef.current) return;
        if (chartInstance.current) {
            chartInstance.current.destroy();
        }

        const Highcharts = getHighcharts();

        const isDark = theme === 'dark';
        const mode = stats.mode; 
        let chartOptions: any = {};

        if (mode === 'simple_timeseries') {
            const categories = stats.chartData.map((d: any) => d.name);
            const data = stats.chartData.map((d: any) => {
                const isActive = activeFilters.length === 0 || activeFilters.includes(d.filterArg || d.name);
                return {
                    y: d.value,
                    color: isActive ? '#0C91F3' : (isDark ? '#1e293b' : '#cbd5e1'),
                    filterArg: d.filterArg || d.name
                };
            });
            
            chartOptions = {
                chart: { type: 'column', backgroundColor: 'transparent', height: 350, style: { fontFamily: 'Inter, sans-serif' } },
                accessibility: { enabled: false },
                credits: { enabled: false }, title: { text: undefined },
                xAxis: { categories: categories, lineColor: isDark ? '#334155' : '#e2e8f0', labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' } } },
                yAxis: { title: { text: 'Submissions', style: { color: isDark ? '#cbd5e1' : '#64748b' } }, gridLineColor: isDark ? '#334155' : '#e2e8f0', labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' } } },
                legend: { enabled: false },
                tooltip: { backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)', borderColor: isDark ? '#334155' : '#e2e8f0', borderRadius: 12, style: { color: isDark ? '#fff' : '#000' } },
                plotOptions: { 
                    column: { 
                        borderRadius: 4, 
                        borderWidth: 0,
                        cursor: 'pointer',
                        events: {
                            click: function(e: any) {
                                if (onToggleFilter && e.point.filterArg) {
                                    onToggleFilter(e.point.filterArg);
                                }
                            }
                        }
                    } 
                },
                series: [{ name: 'Count', data: data }]
            };
        } else {
            const series = stats.chartSeries.map((s: any) => {
                const data = s.data.map((y: number | null, i: number) => {
                    if (y === null) return null;
                    const category = stats.chartCategories[i];
                    const isActive = activeFilters.length === 0 || activeFilters.includes(category);
                    return {
                        y,
                        marker: {
                            radius: isActive ? 6 : 4,
                            fillColor: isActive ? s.color : (isDark ? '#1e293b' : '#cbd5e1'),
                            lineColor: isActive ? '#fff' : 'transparent',
                            lineWidth: isActive ? 2 : 0
                        }
                    };
                });
                return {
                    ...s,
                    data,
                    color: s.color,
                    opacity: 1
                };
            });

            chartOptions = {
                chart: { type: 'spline', backgroundColor: 'transparent', height: 350, style: { fontFamily: 'Inter, sans-serif' } },
                accessibility: { enabled: false },
                credits: { enabled: false }, title: { text: undefined },
                xAxis: { 
                    categories: stats.chartCategories, 
                    lineColor: isDark ? '#334155' : '#e2e8f0',
                    labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' } }
                },
                yAxis: { 
                    title: { text: undefined }, 
                    gridLineColor: isDark ? '#334155' : '#e2e8f0',
                    labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' } }
                },
                legend: { reversed: true, itemStyle: { color: isDark ? '#cbd5e1' : '#64748b' }, itemHoverStyle: { color: isDark ? '#fff' : '#000' } },
                tooltip: { shared: true, backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)', borderColor: isDark ? '#334155' : '#e2e8f0', borderRadius: 12, style: { color: isDark ? '#fff' : '#000' } },
                plotOptions: {
                    spline: {
                        marker: { radius: 4, lineColor: '#fff', lineWidth: 1 },
                        connectNulls: false,
                        cursor: 'pointer',
                        events: {
                            click: function(e: any) {
                                if (onToggleFilter && e.point.category) {
                                    onToggleFilter(e.point.category);
                                }
                            }
                        },
                        dataLabels: { 
                            enabled: true, 
                            style: { textOutline: 'none', color: isDark ? '#e2e8f0' : '#334155', fontSize: '10px', fontWeight: 'bold' },
                            formatter: function() { const p = this as any; return p.y > 0 ? p.y : null; } 
                        }
                    }
                },
                series: series
            };
        }

        chartInstance.current = Highcharts.chart(chartRef.current, chartOptions);

        return () => {
            if (chartInstance.current) {
                chartInstance.current.destroy();
                chartInstance.current = null;
            }
        };
    }, [stats, theme]);

    return <div ref={chartRef} className="w-full h-full" />;
};
