import React, { useState } from 'react';

interface GeoSummaryTableProps {
    geoData: any[];
    total: number;
    comparisonMode?: boolean;
    comparisonProjectsData?: any[];
}

export const GeoSummaryTable: React.FC<GeoSummaryTableProps> = ({ geoData, total, comparisonMode = false, comparisonProjectsData = [] }) => {
    const [groupBy, setGroupBy] = useState<'state' | 'city'>('state');

    const counts: Record<string, number> = {};
    let intlCount = 0;
    let canadaCount = 0;
    let usCount = 0;

    // Aggregate Data using clustered count (p.z)
    geoData.forEach(p => {
        const zCount = p.z || 1;
        const country = (p.country || '').toUpperCase().trim();
        
        if (country === 'CA' || country === 'CANADA') {
            canadaCount += zCount;
        } else if (country && country !== 'US' && country !== 'USA' && country !== 'UNITED STATES') {
            intlCount += zCount;
        } else {
            usCount += zCount;
            const key = groupBy === 'state' 
                ? (p.province || 'Unknown Location') 
                : (p.name || 'Unknown Location'); // p.name is formatted City, State
            counts[key] = (counts[key] || 0) + zCount;
        }
    });

    const isCanada = canadaCount > usCount;
    const stateLabel = isCanada ? 'By Province' : 'By State / Province';

    const threshold = total * 0.05; // 5% rule
    let otherCount = 0;
    let unknownCount = 0;
    const otherNames: string[] = [];
    const rows: { name: string, count: number, pct: number }[] = [];

    // Apply 5% Rule
    Object.entries(counts).forEach(([name, count]) => {
        if (name === 'Unknown Location') {
            unknownCount += count;
        } else if (count >= threshold) {
            rows.push({ name, count, pct: (count / total) * 100 });
        } else {
            otherCount += count;
            if (groupBy === 'state') otherNames.push(name); 
        }
    });

    // Sort Descending
    rows.sort((a, b) => b.count - a.count);

    // Format the "<5%" label
    let otherLabel = groupBy === 'state' ? (isCanada ? 'Other Provinces (<5%)' : 'Other States (<5%)') : 'Other Cities (<5%)';
    if (groupBy === 'state' && otherNames.length > 0) {
        otherLabel = `${isCanada ? 'Other Provinces' : 'Other States'} (<5%): ${otherNames.join(', ')}`;
    }

    // Helper to render a styled row
    const renderRow = (label: string, count: number, isSub = false) => {
        if (count === 0) return null;
        const pct = total > 0 ? (count / total) * 100 : 0;
        return (
            <tr key={label} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${isSub ? 'bg-slate-50/50 dark:bg-slate-800/20 italic' : ''}`}>
                <td className="px-6 py-4 font-medium text-slate-900 dark:text-slate-100 max-w-[250px] truncate" title={label}>{label}</td>
                {!comparisonMode && (
                    <td className="px-6 py-4 text-right font-mono text-xs text-slate-600 dark:text-slate-300">{count.toLocaleString()}</td>
                )}
                <td className="px-6 py-4 text-right font-bold text-brand-600 dark:text-brand-400 w-24">{pct.toFixed(1)}%</td>
                <td className="px-6 py-4 w-1/3">
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full transition-all duration-500 ${isSub ? 'bg-slate-400' : 'bg-brand-500'}`} style={{ width: `${pct}%` }}></div>
                    </div>
                </td>
            </tr>
        );
    };

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex justify-end mb-4">
                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                    <button 
                        onClick={() => setGroupBy('state')} 
                        className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${groupBy === 'state' ? 'bg-white dark:bg-slate-950 shadow-sm text-brand-600 dark:text-brand-400' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                    >
                        {stateLabel}
                    </button>
                    <button 
                        onClick={() => setGroupBy('city')} 
                        className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${groupBy === 'city' ? 'bg-white dark:bg-slate-950 shadow-sm text-brand-600 dark:text-brand-400' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                    >
                        By City
                    </button>
                </div>
            </div>
            
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                <table className="w-full text-sm text-left">
                    <thead className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                            <th className="px-6 py-4 font-bold">Location</th>
                            {!comparisonMode && <th className="px-6 py-4 font-bold text-right">Count</th>}
                            <th className="px-6 py-4 font-bold text-right">%</th>
                            <th className="px-6 py-4 font-bold">Distribution</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                        {rows.map(row => renderRow(row.name, row.count))}
                        {renderRow(otherLabel, otherCount, true)}
                        {renderRow('Unknown Location', unknownCount, true)}
                        {renderRow('Canada', canadaCount, true)}
                        {renderRow('International', intlCount, true)}
                    </tbody>
                </table>
            </div>
        </div>
    );
};
