import React, { useEffect, useRef } from 'react';
import getHighcharts from '../../lib/highcharts';
import { ComparisonProjectData } from '../ComparisonView';
import { CardLayoutConfig } from '../../types';
import { calculateQuestionStatistics } from '../../hooks/useQuestionStatistics';

interface Props {
    question: any;
    stats: any;
    theme: string;
    comparisonProjectsData?: ComparisonProjectData[];
    projectName?: string;
    activeProjectId?: string;
    chartType?: 'bar' | 'column' | 'pie';
    layoutConfig?: CardLayoutConfig;
    hoveredProjectId?: string | null;
    hiddenProjectIds?: string[];
    deltaBaselineId?: string | null;
    onSetDeltaBaseline?: (projectId: string | null) => void;
    activeFilters?: string[];
    onToggleFilter?: (val: string) => void;
    showSummary?: boolean;
}

export const ComparisonChart: React.FC<Props> = ({ 
    question, stats, theme, comparisonProjectsData = [], projectName, activeProjectId, 
    chartType = 'column', layoutConfig, hiddenProjectIds, 
    deltaBaselineId, onSetDeltaBaseline, activeFilters = [], onToggleFilter, showSummary = false
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartInstances = useRef<any[]>([]);

    useEffect(() => {
        if (!containerRef.current) return;

        // Clean up previous charts and DOM elements safely
        chartInstances.current.forEach(chart => {
            try {
                if (chart && typeof chart.destroy === 'function') {
                    chart.destroy();
                }
            } catch (e) {
                // Silently catch Highcharts internal teardown errors
            }
        });
        chartInstances.current = [];
        containerRef.current.innerHTML = '';

        const Highcharts = getHighcharts();
        const isDark = theme === 'dark';
        const colors = ['#0C91F3', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ef4444'];

        // FORMATTING HELPER: Clean up long decimals
        const formatVal = (val: any, decimals: number = 1) => {
            if (val === null || val === undefined) return null;
            const num = parseFloat(val);
            return isNaN(num) ? null : Number(num.toFixed(decimals));
        };

        // --- SUMMARY VIEW (MULTI-CHART LOGIC) ---
        if (showSummary && ['single', 'multi', 'nps'].includes(question.type.toLowerCase())) {
            const isNps = question.type.toLowerCase() === 'nps' || (stats?.npsScore !== null && stats?.npsScore !== undefined);
            const isBar = chartType === 'bar';

            const createChartConfig = (title: string, categories: string[], dataExtractor: (s: any) => any[], isPercentage: boolean = false) => {
                let colorIndex = 0;
                const series: any[] = [];

                if (!hiddenProjectIds?.includes(activeProjectId || '')) {
                    series.push({
                        name: projectName || 'Active Project',
                        color: colors[colorIndex++],
                        data: dataExtractor(stats)
                    });
                }

                comparisonProjectsData?.forEach((cp) => {
                    if (hiddenProjectIds?.includes(cp.project.id || '')) return;
                    const cpQuestion = cp.questions.find(q => q.id === question.id);
                    if (!cpQuestion) return;
                    const cpStats = calculateQuestionStatistics(cpQuestion, cp.enrichedResponses, layoutConfig, cp.project.meansTable, cp.questions);
                    series.push({
                        name: cp.project.name,
                        color: colors[colorIndex % colors.length],
                        data: dataExtractor(cpStats)
                    });
                    colorIndex++;
                });

                // SCROLLING MATH: Calculate space needed based on data points to prevent squishing
                const numBars = categories.length * series.length;
                const customRequiredSize = Math.max(250, numBars * 40 + 100); // 40px per bar + 100px padding

                return {
                    customRequiredSize, // Store for DOM creation
                    chart: { type: chartType || 'column', backgroundColor: 'transparent', style: { fontFamily: 'Inter, sans-serif' } },
                    accessibility: { enabled: false },
                    credits: { enabled: false },
                    title: { text: isNps ? title : undefined, style: { color: isDark ? '#fff' : '#000', fontSize: '13px', fontWeight: 'bold' } },
                    xAxis: { categories, lineColor: isDark ? '#334155' : '#e2e8f0', labels: { style: { color: isDark ? '#cbd5e1' : '#64748b', fontWeight: 'bold' } } },
                    yAxis: { 
                        title: { text: null }, 
                        gridLineColor: isDark ? '#334155' : '#e2e8f0', 
                        labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' }, format: isPercentage ? '{value}%' : '{value}' } 
                    },
                    legend: { enabled: true, itemStyle: { color: isDark ? '#cbd5e1' : '#64748b' }, itemHoverStyle: { color: isDark ? '#fff' : '#000' } },
                    tooltip: { 
                        shared: true, backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)', 
                        borderColor: isDark ? '#334155' : '#e2e8f0', borderRadius: 12, style: { color: isDark ? '#fff' : '#000' },
                        pointFormat: `<span style="color:{point.color}">●</span> {series.name}: <b>{point.y}${isPercentage ? '%' : ''}</b><br/>`
                    },
                    plotOptions: {
                        column: { 
                            maxPointWidth: 40, // Limits maximum thickness when there is plenty of space
                            borderRadius: 4, borderWidth: 0, 
                            dataLabels: { enabled: true, format: isPercentage ? '{y}%' : '{y}', color: isDark ? '#fff' : '#000', style: { textOutline: 'none', fontSize: '11px', fontWeight: 'bold' }, rotation: 0, crop: false, overflow: 'allow' as const } 
                        },
                        bar: { 
                            maxPointWidth: 40, // Limits maximum thickness when there is plenty of space
                            borderRadius: 4, borderWidth: 0, 
                            dataLabels: { enabled: true, format: isPercentage ? '{y}%' : '{y}', color: isDark ? '#fff' : '#000', style: { textOutline: 'none', fontSize: '11px', fontWeight: 'bold' }, rotation: 0, crop: false, overflow: 'allow' as const } 
                        }
                    },
                    series
                };
            };

            const configs = [];
            if (isNps) {
                configs.push(createChartConfig('Average (Mean)', ['Mean'], s => [formatVal(s?.mean, 2)], false));
                configs.push(createChartConfig('NPS Score', ['NPS Score'], s => [formatVal(s?.npsScore, 0)], false)); // NPS is integer
                configs.push(createChartConfig('NPS Breakdown', ['Promoters %', 'Passives %', 'Detractors %'], s => [
                    formatVal(s?.npsBreakdown?.promoterPct, 1),
                    formatVal(s?.npsBreakdown?.passivePct, 1),
                    formatVal(s?.npsBreakdown?.detractorPct, 1)
                ], true));
                
                containerRef.current.className = `w-full flex gap-6 ${isBar ? 'flex-col md:flex-row min-h-[350px]' : 'flex-col'}`;
            } else {
                configs.push(createChartConfig('Average (Mean)', ['Average (Mean)'], s => [formatVal(s?.mean, 2)], false));
                containerRef.current.className = `w-full flex-col h-[350px]`;
            }

            configs.forEach((options: any) => {
                const wrapper = document.createElement('div');
                wrapper.style.flex = '1';
                wrapper.style.minHeight = isBar && isNps ? '100%' : '250px';
                wrapper.style.width = '100%';
                
                // Add scrollbar classes to wrapper to allow internal scrolling without overflowing the parent flexbox
                wrapper.style.overflowX = !isBar ? 'auto' : 'hidden';
                wrapper.style.overflowY = isBar ? 'auto' : 'hidden';
                wrapper.classList.add('custom-scrollbar');

                const div = document.createElement('div');
                if (isBar) {
                    div.style.minHeight = `${options.customRequiredSize}px`; // Force scroll if too many items
                    div.style.width = '100%';
                } else {
                    div.style.minWidth = `${options.customRequiredSize}px`; // Force scroll if too many items
                    div.style.height = '100%';
                }
                
                wrapper.appendChild(div);
                containerRef.current!.appendChild(wrapper);
                
                // Remove custom properties before passing to Highcharts
                const hcOptions = { ...options };
                delete hcOptions.customRequiredSize;
                
                chartInstances.current.push(Highcharts.chart(div, hcOptions));
            });

        } else {
            // --- STANDARD DISTRIBUTION VIEW ---
            const isMatrix = question.type.toLowerCase() === 'matrix';
            const categories = (stats.chartData as any[]).map(d => d.name);
            const series: any[] = [];
            let colorIndex = 0;

            const mapData = (chartData: any[]) => chartData.map(d => {
                let yVal = null;
                let displayVal = null;
                if (isMatrix) {
                    yVal = d.average ? parseFloat(d.average.replace(/[^0-9.-]+/g,"")) : null;
                    displayVal = d.average || null;
                } else {
                    yVal = formatVal(d.pct !== undefined ? d.pct : d.value, 1);
                    displayVal = yVal !== null ? `${yVal}%` : null;
                }
                return {
                    y: yVal,
                    displayVal: displayVal,
                    filterArg: d.filterArg || d.name
                };
            });

            if (!hiddenProjectIds?.includes(activeProjectId || '')) {
                const data = mapData(stats.chartData as any[]);
                series.push({ name: projectName || 'Active Project', color: colors[colorIndex++], data });
            }

            comparisonProjectsData?.forEach((cp) => {
                if (hiddenProjectIds?.includes(cp.project.id || '')) return;
                const cpQuestion = cp.questions.find(q => q.id === question.id);
                if (!cpQuestion) return;
                const cpStats = calculateQuestionStatistics(cpQuestion, cp.enrichedResponses, layoutConfig, cp.project.meansTable, cp.questions);
                const data = mapData(cpStats.chartData as any[]);
                series.push({ name: cp.project.name, color: colors[colorIndex % colors.length], data });
                colorIndex++;
            });

            // SCROLLING MATH: Calculate space needed
            const numBars = categories.length * series.length;
            const requiredSize = Math.max(350, numBars * 40 + 100);

            // Make the outer container scrollable
            containerRef.current.className = `w-full h-full min-h-[350px] overflow-${chartType === 'column' ? 'x' : 'y'}-auto custom-scrollbar`;
            
            const div = document.createElement('div');
            if (chartType === 'column') {
                div.style.minWidth = `${requiredSize}px`;
                div.style.height = '100%';
            } else {
                div.style.minHeight = `${requiredSize}px`;
                div.style.width = '100%';
            }
            containerRef.current.appendChild(div);

            const chartOptions = {
                chart: { type: chartType || 'column', backgroundColor: 'transparent', style: { fontFamily: 'Inter, sans-serif' } },
                accessibility: { enabled: false },
                credits: { enabled: false }, title: { text: undefined },
                xAxis: { categories, lineColor: isDark ? '#334155' : '#e2e8f0', labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' } } },
                yAxis: { 
                    title: { text: isMatrix ? 'Score' : 'Percentage (%)' }, 
                    gridLineColor: isDark ? '#334155' : '#e2e8f0', 
                    labels: { style: { color: isDark ? '#cbd5e1' : '#64748b' }, format: isMatrix ? '{value}' : '{value}%' } 
                },
                legend: { enabled: true, itemStyle: { color: isDark ? '#cbd5e1' : '#64748b' }, itemHoverStyle: { color: isDark ? '#fff' : '#000' } },
                tooltip: { 
                    shared: true, backgroundColor: isDark ? 'rgba(30, 31, 32, 0.9)' : 'rgba(255, 255, 255, 0.9)', 
                    borderColor: isDark ? '#334155' : '#e2e8f0', borderRadius: 12, style: { color: isDark ? '#fff' : '#000' },
                    pointFormat: `<span style="color:{point.color}">●</span> {series.name}: <b>{point.displayVal}</b><br/>`
                },
                plotOptions: {
                    column: { 
                        maxPointWidth: 40, // Prevents fat bars
                        borderRadius: 4, borderWidth: 0, 
                        dataLabels: { enabled: true, format: '{point.displayVal}', color: isDark ? '#fff' : '#000', style: { textOutline: 'none', fontSize: '11px', fontWeight: 'bold' }, rotation: 0, crop: false, overflow: 'allow' as const },
                        cursor: onToggleFilter ? 'pointer' : 'default', events: { click: function(e: any) { if (onToggleFilter && e.point.filterArg) onToggleFilter(e.point.filterArg); } } 
                    },
                    bar: { 
                        maxPointWidth: 40, // Prevents fat bars
                        borderRadius: 4, borderWidth: 0, 
                        dataLabels: { enabled: true, format: '{point.displayVal}', color: isDark ? '#fff' : '#000', style: { textOutline: 'none', fontSize: '11px', fontWeight: 'bold' }, rotation: 0, crop: false, overflow: 'allow' as const },
                        cursor: onToggleFilter ? 'pointer' : 'default', events: { click: function(e: any) { if (onToggleFilter && e.point.filterArg) onToggleFilter(e.point.filterArg); } } 
                    }
                },
                series
            };
            
            chartInstances.current.push(Highcharts.chart(div, chartOptions));
        }

        return () => {
            chartInstances.current.forEach(chart => {
                try {
                    if (chart && typeof chart.destroy === 'function') {
                        chart.destroy();
                    }
                } catch (e) {
                    // Silently catch Highcharts internal teardown errors
                }
            });
        };
    }, [question, stats, theme, comparisonProjectsData, projectName, activeProjectId, chartType, layoutConfig, hiddenProjectIds, deltaBaselineId, activeFilters, showSummary]);

    return <div ref={containerRef} />;
};
