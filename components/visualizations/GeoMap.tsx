
import React, { useEffect, useRef, useState } from 'react';
import getHighcharts from '../../lib/highcharts';
import { Maximize, Minimize, LocateFixed, BoxSelect } from 'lucide-react';
import Loader from '../Loader';

interface Props {
    geoPoints: any[];
    isLoading: boolean;
    mapViewType?: 'density' | 'regional';
    theme?: 'light' | 'dark';
}

export const GeoMap: React.FC<Props> = ({ geoPoints, isLoading, mapViewType = 'density', theme = 'light' }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<any>(null);
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [countryTotals, setCountryTotals] = useState<Record<string, number>>({ 'US': 0, 'Canada': 0, 'International': 0 });

    useEffect(() => {
        const newCountryTotals: Record<string, number> = { 'US': 0, 'Canada': 0, 'International': 0 };
        geoPoints.forEach(p => {
            const country = (p.country || 'us').toLowerCase();
            const isUS = country === 'us' || country === 'usa' || country === 'united states';
            const isCanada = country === 'ca' || country === 'canada';
            
            if (isUS) newCountryTotals['US'] += (p.z || 0);
            else if (isCanada) newCountryTotals['Canada'] += (p.z || 0);
            else newCountryTotals['International'] += (p.z || 0);
        });
        setCountryTotals(newCountryTotals);
    }, [geoPoints]);

    useEffect(() => {
        if (!chartRef.current) return;
        
        // Cleanup existing chart
        if (chartInstance.current) {
            chartInstance.current.destroy();
            chartInstance.current = null;
        }

        const Highcharts = getHighcharts();

        const initMap = async () => {
            if (mapViewType === 'regional') {
                try {
                    // 1. Detect Country from Data
                    let countryCode = geoPoints.length > 0 ? (geoPoints[0].country || 'us').toLowerCase() : 'us';
                    if (countryCode === 'usa' || countryCode === 'united states') countryCode = 'us';
                    if (countryCode === 'canada') countryCode = 'ca';
                    const countryLabel = countryCode === 'ca' ? 'Canada' : 'USA';

                    // 2. Aggregate by State/Province
                    const regionalData: Record<string, number> = {};

                    geoPoints.forEach(p => {
                        if (p.province) {
                            const code = p.province.toUpperCase();
                            regionalData[code] = (regionalData[code] || 0) + (p.z || 0);
                        }
                    });

                    // Calculate total for percentages
                    const totalRespondents = Object.values(regionalData).reduce((sum, val) => sum + val, 0);

                    // Convert to array format expected by Highcharts, handling "Other"
                    const data: any[] = [];

                    Object.entries(regionalData).forEach(([code, value]) => {
                        if (value > 0) {
                            data.push({
                                code,
                                value,
                                percentage: totalRespondents > 0 ? ((value / totalRespondents) * 100).toFixed(1) : '0.0'
                            });
                        }
                    });

                    // 3. Fetch Topology
                    // Force US focus
                    const topoUrl = `https://code.highcharts.com/mapdata/countries/${countryCode}/${countryCode}-all.topo.json`;
                    const topology = await fetch(topoUrl).then(res => res.json());

                    if (!chartRef.current) return;

                    chartInstance.current = Highcharts.mapChart(chartRef.current, {
                        chart: {
                            map: topology,
                            backgroundColor: 'transparent',
                        },
                        accessibility: { enabled: false },
                        title: {
                            text: undefined
                        },
                        credits: { enabled: false },
                        legend: {
                            enabled: false
                        },
                        mapNavigation: {
                            enabled: true,
                            buttonOptions: {
                                verticalAlign: 'bottom'
                            }
                        },
                        colorAxis: {
                            min: 1,
                            type: 'linear',
                            minColor: theme === 'dark' ? '#1e293b' : '#EFEFFF',
                            maxColor: '#0C91F3',
                            stops: [
                                [0, theme === 'dark' ? '#1e293b' : '#EFEFFF'],
                                [0.5, '#7DD3FC'],
                                [1, '#0C91F3']
                            ]
                        },
                        series: [{
                            animation: {
                                duration: 1000
                            },
                            data: data,
                            joinBy: ['postal-code', 'code'],
                            dataLabels: {
                                enabled: true,
                                formatter: function(this: any) {
                                    const point = this.point;
                                    return point && point.value > 0 ? `${point.code}<br/>${point.percentage}%` : null;
                                },
                                style: {
                                    fontSize: '9px',
                                    fontWeight: 'bold',
                                    color: theme === 'dark' ? '#ffffff' : '#1e293b',
                                    textOutline: '1px contrast'
                                }
                            },
                            name: 'Respondents',
                            tooltip: {
                                pointFormat: '{point.code}: {point.value} Respondents ({point.percentage}%)'
                            }
                        }]
                    } as any);

                } catch (e) {
                    console.error("Failed to initialize regional map", e);
                }
            } else {
                // Density Map Logic (Existing)
                // Default to US center and zoom
                let center: [number, number] = [-98.5795, 39.8283]; // [Lon, Lat]
                let zoom = 4;

                if (geoPoints.length > 0) {
                    const lats = geoPoints.map(p => p.lat);
                    const lons = geoPoints.map(p => p.lon);
                    const minLat = Math.min(...lats);
                    const maxLat = Math.max(...lats);
                    const minLon = Math.min(...lons);
                    const maxLon = Math.max(...lons);
                    
                    // Calculate center [lon, lat]
                    center = [(minLon + maxLon) / 2, (minLat + maxLat) / 2];

                    // Calculate zoom based on the bounding box size
                    const latDiff = maxLat - minLat;
                    const lonDiff = maxLon - minLon;
                    const maxDiff = Math.max(latDiff, lonDiff);

                    if (maxDiff > 0) {
                        // Rough heuristic for zoom level based on coordinate spread
                        // 360 degrees is zoom 0, 180 is zoom 1, 90 is zoom 2, etc.
                        zoom = Math.max(4, Math.min(12, Math.floor(Math.log2(360 / maxDiff))));
                    }
                }

                if (!chartRef.current) return;

                chartInstance.current = Highcharts.mapChart(chartRef.current, {
                    chart: { backgroundColor: 'transparent', },
                    accessibility: { enabled: false },
                    title: { text: undefined },
                    mapNavigation: { enabled: true, buttonOptions: { verticalAlign: 'bottom' } },
                    mapView: { 
                        projection: { name: 'WebMercator' },
                        center: center, 
                        zoom: zoom 
                    },
                    plotOptions: { 
                        mapbubble: {
                            dataLabels: { enabled: false },
                            marker: { lineWidth: 1, lineColor: '#fff', symbol: 'circle' }
                        }
                    },
                    series: [
                        { 
                            type: 'tiledwebmap', 
                            name: 'Basemap Tiles', 
                            provider: { type: 'OpenStreetMap', theme: 'Standard' }, 
                            opacity: 0.7,
                            showInLegend: false 
                        }, 
                        { 
                            type: 'mapbubble', 
                            name: 'Respondents', 
                            data: geoPoints.map(p => ({ ...p })), 
                            minSize: 5, 
                            maxSize: 30, 
                            color: '#3b82f6',
                            showInLegend: false, 
                            tooltip: { headerFormat: '', pointFormat: '<b>{point.name}</b>: {point.z} Respondents' } 
                        }
                    ]
                } as any);
            }
        };

        initMap();

        return () => {
            if (chartInstance.current) {
                chartInstance.current.destroy();
                chartInstance.current = null;
            }
        };
    }, [geoPoints, mapViewType, theme]);

    const totalRespondents = Object.values(countryTotals).reduce((a, b) => a + b, 0);

    return (
        <div className={`mb-6 animate-in fade-in zoom-in-95 duration-300 ${isFullScreen ? 'fixed inset-0 z-[100] bg-white dark:bg-slate-950 p-4' : ''}`}>
            <div className={`w-full rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 relative transition-all ${isFullScreen ? 'h-[calc(100vh-120px)]' : 'h-[400px]'}`}>
                <div ref={chartRef} className="w-full h-full"></div>
                <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
                    <button onClick={() => setIsFullScreen(!isFullScreen)} className="p-2.5 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 transition-all hover:scale-105 active:scale-95" title={isFullScreen ? "Exit Full Screen" : "Full Screen View"}>{isFullScreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}</button>
                </div>
                {isLoading && (<div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 flex items-center justify-center z-20 backdrop-blur-sm"><div className="flex flex-col items-center gap-2"><Loader label="Map Resolution" /><span className="text-xs font-bold uppercase tracking-widest text-slate-500 mt-4">Resolving Coordinates...</span></div></div>)}
            </div>
            <div className="mt-2 flex flex-col gap-2 text-[10px] text-slate-400 font-medium px-2">
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        {mapViewType === 'density' 
                            ? 'Bubbles represent respondent density' 
                            : 'Color intensity represents respondent volume'}
                    </span>
                    {isFullScreen && (
                        <button onClick={() => setIsFullScreen(false)} className="font-bold text-brand-500 uppercase tracking-widest hover:underline">
                            Close Full Screen
                        </button>
                    )}
                </div>
                <div className="flex gap-4">
                    <span>USA: {totalRespondents > 0 ? ((countryTotals['US'] / totalRespondents) * 100).toFixed(1) : '0.0'}%</span>
                    <span>Canada: {totalRespondents > 0 ? ((countryTotals['Canada'] / totalRespondents) * 100).toFixed(1) : '0.0'}%</span>
                    <span>International: {totalRespondents > 0 ? ((countryTotals['International'] / totalRespondents) * 100).toFixed(1) : '0.0'}%</span>
                </div>
            </div>
        </div>
    );
};
