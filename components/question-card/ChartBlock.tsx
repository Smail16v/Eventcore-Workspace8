import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

interface ChartBlockProps {
    data: any[];
    colorMap?: any;
    isDarkMode?: boolean;
    type?: string;
    height?: number;
}

const COLORS = ['#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#eab308', '#f43f5e'];

export const ChartBlock: React.FC<ChartBlockProps> = ({ 
    data, 
    colorMap, 
    isDarkMode, 
    type = 'chart',
    height = 300 
}) => {
    const isMatrix = type === 'matrix';
    
    // Custom Tooltip
    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-white dark:bg-slate-800 p-3 border border-slate-100 dark:border-slate-700 shadow-lg rounded-lg text-xs">
                    <p className="font-bold text-slate-900 dark:text-white mb-1">{label}</p>
                    {payload.map((entry: any, index: number) => (
                        <div key={index} className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }}></span>
                            <span>{entry.name}:</span>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                                {entry.value.toLocaleString()}
                            </span>
                        </div>
                    ))}
                </div>
            );
        }
        return null;
    };

    if (isMatrix) {
        // For Matrix, we might want a different visualization or just fallback to table for now
        // But if we must chart, maybe a simple bar of averages if available, or just the first column?
        // Matrix chart is complex without transforming data. 
        // Let's return a message or a simplified chart if possible.
        // Assuming data is rows with columns.
        return (
            <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                Matrix charts coming soon. Please use Table view.
            </div>
        );
    }

    return (
        <div style={{ width: '100%', height: height }}>
            <ResponsiveContainer>
                <BarChart
                    data={data}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke={isDarkMode ? '#334155' : '#e2e8f0'} />
                    <XAxis type="number" hide />
                    <YAxis 
                        dataKey="name" 
                        type="category" 
                        width={150} 
                        tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: isDarkMode ? '#1e293b' : '#f1f5f9' }} />
                    <Bar dataKey={type === 'ranking' ? 'score' : 'value'} radius={[0, 4, 4, 0]} barSize={20}>
                        {data.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};
