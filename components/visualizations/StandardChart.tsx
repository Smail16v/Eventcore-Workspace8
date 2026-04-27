
import React, { useEffect, useRef } from 'react';
import getHighcharts from '../../lib/highcharts';
import type Highcharts from 'highcharts';

interface Props {
    data: any[];
    theme: string;
    onToggleFilter: (val: string) => void;
    activeFilters: string[];
    chartType?: 'bar' | 'column' | 'pie';
}

export const StandardChart: React.FC<Props> = ({ data, theme, onToggleFilter, activeFilters, chartType = 'bar' }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<any>(null);

    useEffect(() => {
        if (!chartRef.current) return;
        if (chartInstance.current) chartInstance.current.destroy();

        const Highcharts = getHighcharts();

        const isDark = theme === 'dark';
        // User requested white text in dark mode
        const textColor = isDark ? '#FFFFFF' : '#334155';
        // User requested "that bluish color" for grid (likely the old text color or similar slate)
        const gridColor = isDark ? '#64748b' : '#e2e8f0'; 

        // Colors from Word Cloud
        const PIE_COLORS = ['#0C91F3', '#6366f1', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899'];

        // Prepare data with color logic
        const seriesData = data.map((d, i) => {
            const isNeutral = ['other', 'none', 'prefer not', "don't know", "n/a"].some(k => d.name.toLowerCase().includes(k));
            
            let color;
            const filterVal = d.filterArg || d.name;
            
            if (activeFilters.length > 0) {
                if (activeFilters.includes(filterVal)) color = '#0C91F3'; // Highlight Active
                else color = isDark ? '#1e293b' : '#cbd5e1'; // Dim inactive
            } else {
                if (chartType === 'pie') {
                    // Use colorful palette for Pie Chart segments
                    color = PIE_COLORS[i % PIE_COLORS.length];
                } else {
                    // Standard Blue/Grey for Bars/Columns
                    color = isNeutral ? '#708090' : '#6495ED'; 
                }
            }

            return {
                name: d.name,
                filterArg: filterVal,
                y: d.value,
                pct: d.pct,
                color: color
            };
        });

        // Dynamic Height Calculation
        let height = 350;
        if (chartType === 'bar') {
            // Increased spacing for thicker bars (groupPadding 0.1)
            // 50px per bar + header/footer space to ensure vertical expansion
            height = Math.max((data.length * 50) + 80, 350); 
        }

        const options: Highcharts.Options = {
            chart: {
                type: chartType,
                backgroundColor: 'transparent',
                height: height,
                style: { fontFamily: 'Inter, sans-serif' },
                animation: true
            },
            accessibility: { enabled: false },
            title: { text: undefined },
            credits: { enabled: false },
            legend: { enabled: false },
            tooltip: {
                backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                borderColor: isDark ? '#334155' : '#e2e8f0',
                borderRadius: 12,
                style: { color: isDark ? '#fff' : '#000' },
                headerFormat: '<span style="font-size: 10px">{point.key}</span><br/>',
                pointFormat: '<b>{point.y}</b> ({point.pct}%)'
            },
            plotOptions: {
                series: {
                    cursor: 'pointer',
                    point: {
                        events: {
                            click: function () {
                                onToggleFilter((this as any).filterArg || this.name);
                            }
                        }
                    },
                    borderWidth: 0,
                    animation: {
                        duration: 500
                    }
                },
                bar: {
                    borderRadius: '50%', // Rounded "Pill" look
                    pointPadding: 0.1, 
                    groupPadding: 0.1, // Thicker bars
                    dataLabels: [
                        {
                            enabled: true,
                            inside: true, // Labels inside the bar
                            align: 'right', // Align to the right end of the bar (internally)
                            format: '{point.pct}%',
                            color: '#FFFFFF', // White text for contrast on blue bars
                            style: { 
                                textOutline: 'none', 
                                fontSize: '12px', 
                                fontWeight: 'bold' 
                            },
                            filter: {
                                property: 'pct',
                                operator: '>',
                                value: 8
                            }
                        },
                        {
                            enabled: true,
                            inside: false, // Labels outside the bar
                            align: 'left',
                            format: '{point.pct}%',
                            color: textColor, // Use theme text color
                            style: { 
                                textOutline: 'none', 
                                fontSize: '12px', 
                                fontWeight: 'bold' 
                            },
                            filter: {
                                property: 'pct',
                                operator: '<=',
                                value: 8
                            }
                        }
                    ]
                },
                column: {
                    borderRadius: 4,
                    pointPadding: 0.1,
                    groupPadding: 0.1,
                    dataLabels: {
                        enabled: true,
                        format: '{point.pct}%',
                        style: { textOutline: 'none', color: textColor, fontSize: '11px', fontWeight: '600' }
                    }
                },
                pie: {
                    borderWidth: 0, // Removed borders as requested
                    borderColor: 'transparent',
                    innerSize: '0%', 
                    dataLabels: {
                        enabled: true,
                        format: '<b>{point.name}</b>: {point.pct}%',
                        distance: 20,
                        style: { textOutline: 'none', color: textColor, fontSize: '11px', fontWeight: 'normal' },
                        connectorColor: gridColor
                    },
                    showInLegend: false
                }
            },
            xAxis: (chartType !== 'pie') ? {
                categories: data.map(d => d.name),
                lineColor: gridColor,
                // Bar Chart Specifics: No gridlines
                lineWidth: chartType === 'bar' ? 0 : 1,
                gridLineWidth: 0, 
                gridLineColor: gridColor,
                labels: {
                    style: { color: textColor, fontSize: '11px', fontWeight: '600' },
                    autoRotation: [-45, -90]
                }
            } : undefined,
            yAxis: (chartType !== 'pie') ? {
                title: { text: null },
                // Bar Chart Specifics: No gridlines
                gridLineWidth: chartType === 'bar' ? 0 : 1, 
                gridLineColor: gridColor,
                labels: { enabled: false }
            } : undefined,
            series: [{
                name: 'Respondents',
                colorByPoint: true,
                data: seriesData
            }] as any
        };

        chartInstance.current = Highcharts.chart(chartRef.current, options);

        return () => {
            if (chartInstance.current) {
                chartInstance.current.destroy();
                chartInstance.current = null;
            }
        };
    }, [data, theme, activeFilters, chartType]);

    return (
        <div className="w-full flex flex-col gap-2 animate-in fade-in duration-500">
            <div ref={chartRef} className="w-full" />
        </div>
    );
};
