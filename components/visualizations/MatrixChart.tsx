
import React, { useEffect, useRef } from 'react';
import getHighcharts from '../../lib/highcharts';

interface Props {
    stats: any;
    theme: string;
    activeFilters?: string[];
    onToggleFilter?: (value: string) => void;
}

export const MatrixChart: React.FC<Props> = ({ stats, theme, activeFilters = [], onToggleFilter }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<any>(null);

    useEffect(() => {
        if (!chartRef.current) return;
        if (chartInstance.current) chartInstance.current.destroy();

        const Highcharts = getHighcharts();

        const isDark = theme === 'dark';
        const categories = stats.chartData.map((d: any) => d.name);
        const barData = stats.chartData.map((d: any) => d.value);
        const isMatrix = stats.type === 'matrix';
        let series: any[] = [];
        
        if (isMatrix && stats.columns) {
            const MATRIX_PALETTE = [
              '#B0E0E6', '#9BE0FC', '#89CFF0', '#6495ED', '#B2BEB5', '#EEE8AA', '#FFD700', '#FFBF00', '#FFC87C', '#E2725B'
            ];
            const NEUTRAL_COLOR = '#708090'; 
            const colCount = stats.columns.length;

            series = stats.columns.map((colName: string, idx: number) => ({
                name: colName,
                data: stats.chartData.map((row: any) => {
                    const total = row.total || 1;
                    const count = row[colName] || 0;
                    const filterVal = row.filterArg || row.name;
                    const isActive = activeFilters.includes(filterVal);
                    return {
                        y: parseFloat(((count / total) * 100).toFixed(1)),
                        filterArg: filterVal,
                        opacity: activeFilters.length > 0 && !isActive ? 0.3 : 1
                    };
                }),
                color: (() => {
                    const lowLabel = colName.toLowerCase();
                    if (lowLabel.includes('n/a') || lowLabel.includes('too early') || lowLabel.includes("don't know")) {
                        return NEUTRAL_COLOR;
                    }
                    const paletteIndex = colCount > 1 
                      ? Math.min(Math.floor((idx / (colCount - 1)) * (MATRIX_PALETTE.length - 1)), MATRIX_PALETTE.length - 1)
                      : 0;
                    return MATRIX_PALETTE[paletteIndex];
                })()
            }));
        } else {
            series = [{ 
                name: 'Count', 
                data: stats.chartData.map((row: any) => {
                    const filterVal = row.filterArg || row.name;
                    const isActive = activeFilters.includes(filterVal);
                    return {
                        y: row.value,
                        filterArg: filterVal,
                        opacity: activeFilters.length > 0 && !isActive ? 0.3 : 1
                    };
                }), 
                color: '#0C91F3', 
                showInLegend: false 
            }];
        }

        const calculatedHeight = isMatrix ? Math.max((categories.length * 45) + 120, 350) : Math.max(350, categories.length * 30);

        chartInstance.current = Highcharts.chart(chartRef.current, {
            chart: { 
                type: isMatrix ? 'bar' : 'column', 
                backgroundColor: 'transparent', 
                height: calculatedHeight, 
                style: { fontFamily: 'Inter, sans-serif' },
                marginRight: isMatrix ? 90 : undefined 
            },
            accessibility: { enabled: false },
            title: { text: undefined },
            credits: { enabled: false },
            xAxis: { 
                categories: categories, 
                lineColor: isDark ? '#334155' : '#e2e8f0', 
                labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' }, step: 1 } 
            },
            yAxis: { 
                min: 0,
                max: isMatrix ? 100 : undefined,
                title: { text: isMatrix ? undefined : 'Count', style: { color: isDark ? '#cbd5e1' : '#64748b' } }, 
                gridLineColor: isDark ? '#334155' : '#e2e8f0', 
                labels: { enabled: !isMatrix, style: { color: isDark ? '#cbd5e1' : '#64748b' } },
                reversedStacks: false
            },
            legend: { 
                reversed: false,
                itemStyle: { color: isDark ? '#cbd5e1' : '#64748b' }, 
                itemHoverStyle: { color: isDark ? '#fff' : '#000' } 
            },
            tooltip: { 
                shared: !isMatrix, 
                backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)', 
                borderColor: isDark ? '#334155' : '#e2e8f0', 
                borderRadius: 12, 
                style: { color: isDark ? '#fff' : '#000' },
                headerFormat: isMatrix ? '<span style="font-size: 10px; font-weight: bold; text-transform: uppercase;">{point.key}</span><br/>' : undefined,
                pointFormat: isMatrix ? '<span style="color:{series.color}">●</span> {series.name}: <b>{point.y:.1f}%</b><br/>' : undefined
            },
            plotOptions: { 
                column: { borderRadius: 4, borderWidth: 0 }, 
                bar: { 
                    borderRadius: 4, 
                    borderWidth: 0, 
                    stacking: 'percent' 
                },
                series: {
                    cursor: onToggleFilter ? 'pointer' : 'default',
                    point: {
                        events: {
                            click: function() {
                                if (onToggleFilter) {
                                    onToggleFilter((this as any).filterArg || (this as any).category as string);
                                }
                            }
                        }
                    },
                    borderWidth: 1,
                    borderColor: isDark ? '#1e1f20' : '#fff',
                    animation: false,
                    dataLabels: isMatrix ? {
                        enabled: true,
                        align: 'center',
                        inside: true,
                        format: '{point.y:.0f}%',
                        style: {
                            fontFamily: "'Nunito', sans-serif",
                            fontSize: '10px',
                            fontWeight: '500',
                            color: '#ffffff',
                            textOutline: 'none'
                        },
                        filter: {
                            property: 'y',
                            operator: '>',
                            value: 5
                        }
                    } : undefined
                }
            },
            series: series
        } as any);

        return () => {
            if (chartInstance.current) {
                chartInstance.current.destroy();
                chartInstance.current = null;
            }
        };
    }, [stats, theme, activeFilters, onToggleFilter]);

    return <div ref={chartRef} className="w-full h-full" />;
};
