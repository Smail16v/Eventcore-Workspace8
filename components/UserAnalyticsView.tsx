import React, { useState, useEffect, useMemo } from 'react';
import { collection, getDocs, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell } from 'recharts';
import { ChevronLeft, Clock, Activity, MousePointer2, RefreshCw } from 'lucide-react';
import Loader from './Loader';

// Helper to format ms to readable duration
const formatDuration = (ms: number) => {
    if (!ms) return '0m';
    const totalMinutes = Math.floor(ms / 60000);
    if (totalMinutes < 60) return `${totalMinutes}m`;
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return `${hours}h ${mins}m`;
};

// Helper colors
const COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#64748b'];

export const UserAnalyticsView: React.FC = () => {
    const [loading, setLoading] = useState(true);
    const [usersData, setUsersData] = useState<any[]>([]);
    const [selectedUser, setSelectedUser] = useState<any | null>(null);
    const [drilldownData, setDrilldownData] = useState<any[]>([]);
    const [drilldownLoading, setDrilldownLoading] = useState(false);

    // Fetch High-Level Data
    const loadHighLevelData = async () => {
        setLoading(true);
        try {
            // 1. Get users mapping
            const usersSnap = await getDocs(collection(db, 'users'));
            const userMap: Record<string, any> = {};
            usersSnap.forEach(doc => {
                userMap[doc.id] = { uid: doc.id, ...doc.data() };
            });

            // 2. Get sessions
            const sessionsSnap = await getDocs(query(collection(db, 'telemetry_sessions'), limit(1000)));
            const aggregated: Record<string, number> = {};
            
            sessionsSnap.forEach(doc => {
                const data = doc.data();
                if (data.userId && data.totalDurationMs) {
                    aggregated[data.userId] = (aggregated[data.userId] || 0) + data.totalDurationMs;
                }
            });

            // 3. Format strictly for chart
            const chartData = Object.keys(aggregated).map(uid => {
                const user = userMap[uid];
                return {
                    uid,
                    name: user?.fullName || user?.email || 'Unknown User',
                    email: user?.email || '',
                    durationMs: aggregated[uid],
                    durationMinutes: Math.round(aggregated[uid] / 60000)
                };
            }).filter(d => d.durationMinutes > 0).sort((a, b) => b.durationMs - a.durationMs);

            setUsersData(chartData);
        } catch (e) {
            console.error("Failed to load high-level analytics", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadHighLevelData();
    }, []);

    // Fetch Drill-down Data
    const loadDrilldownData = async (uid: string) => {
        setDrilldownLoading(true);
        try {
            const eventsSnap = await getDocs(
                query(collection(db, 'telemetry_events'), where('userId', '==', uid), where('eventType', '==', 'NAVIGATION'))
            );
            
            const featureMs: Record<string, number> = {
                'Topline': 0,
                'Executive Summary': 0,
                'Comparison View': 0,
                'Raw Data': 0,
                'Other': 0
            };

            eventsSnap.forEach(doc => {
                const data = doc.data();
                if (data.actionId && data.durationMs) {
                    const action = data.actionId;
                    if (action.includes('TOPLINE')) featureMs['Topline'] += data.durationMs;
                    else if (action.includes('EXECUTIVE')) featureMs['Executive Summary'] += data.durationMs;
                    else if (action.includes('COMPARISON')) featureMs['Comparison View'] += data.durationMs;
                    else if (action.includes('RAW')) featureMs['Raw Data'] += data.durationMs;
                    else featureMs['Other'] += data.durationMs;
                }
            });

            const breakdown = Object.keys(featureMs).map(key => ({
                feature: key,
                durationMs: featureMs[key],
                durationMinutes: Math.round(featureMs[key] / 60000)
            })).filter(d => d.durationMinutes > 0).sort((a, b) => b.durationMs - a.durationMs);

            setDrilldownData(breakdown);
        } catch (e) {
            console.error("Failed to load drilldown data", e);
        } finally {
            setDrilldownLoading(false);
        }
    };

    const handleUserClick = (userData: any) => {
        setSelectedUser(userData);
        loadDrilldownData(userData.uid);
    };

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            const data = payload[0].payload;
            return (
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-lg shadow-xl text-xs font-bold">
                    <p className="text-slate-900 dark:text-white mb-1">{data.name || data.feature}</p>
                    <p className="text-brand-600 dark:text-brand-400">Total Time: {formatDuration(data.durationMs)}</p>
                </div>
            );
        }
        return null;
    };

    if (loading) return <div className="h-full flex items-center justify-center min-h-[400px]"><Loader label="Analyzing User Behavior..." /></div>;

    if (selectedUser) {
        return (
            <div className="h-full flex flex-col p-4">
                <button 
                    onClick={() => setSelectedUser(null)} 
                    className="self-start flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                    <ChevronLeft className="w-4 h-4" /> Back to Global View
                </button>
                <div className="mt-6 flex flex-col items-center">
                    <div className="w-16 h-16 rounded-full bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 text-2xl font-black mb-3 border border-brand-200/50">
                        {selectedUser.name.charAt(0)}
                    </div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white">{selectedUser.name}</h2>
                    <p className="text-sm text-slate-500 font-bold bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full mt-2">
                        Total System Time: <span className="text-brand-600 dark:text-brand-400 ml-1">{formatDuration(selectedUser.durationMs)}</span>
                    </p>
                </div>

                <div className="mt-10 flex-1 min-h-[300px]">
                    {drilldownLoading ? (
                        <div className="h-full flex items-center justify-center"><Loader minimal /></div>
                    ) : drilldownData.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-slate-400 text-sm font-bold bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                            No granular module entry/exit data recorded for this user yet.
                        </div>
                    ) : (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={drilldownData} margin={{ top: 20, right: 30, left: 0, bottom: 50 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                                <XAxis dataKey="feature" axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 'bold' }} dy={10} />
                                <YAxis hide />
                                <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
                                <Bar dataKey="durationMinutes" radius={[6, 6, 0, 0]} maxBarSize={80}>
                                    {drilldownData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="h-full flex p-6 gap-8">
            {/* Left side list */}
            <div className="w-1/3 border-r border-slate-200 dark:border-slate-800 pr-6 flex flex-col h-full">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest">Active Users By Time</h3>
                    <button onClick={loadHighLevelData} className="p-1 hover:bg-slate-100 rounded text-slate-400"><RefreshCw className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
                    {usersData.length === 0 ? (
                        <div className="text-xs text-slate-400 italic">No session data recorded yet.</div>
                    ) : (
                        usersData.map((d, idx) => (
                            <div 
                                key={d.uid} 
                                onClick={() => handleUserClick(d)}
                                className="p-3 bg-slate-50 dark:bg-slate-800/50 hover:bg-brand-50 dark:hover:bg-brand-900/20 border border-slate-100 dark:border-slate-700/50 hover:border-brand-200 dark:hover:border-brand-800 outline-none rounded-xl cursor-pointer transition-all flex items-center group"
                            >
                                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-500 font-bold shrink-0 text-xs">
                                    {idx + 1}
                                </div>
                                <div className="ml-3 flex-1 min-w-0">
                                    <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate group-hover:text-brand-600 transition">{d.name}</h4>
                                    <div className="flex items-center gap-2 mt-0.5 opacity-60">
                                        <Clock className="w-3 h-3 text-slate-500" />
                                        <span className="text-[10px] font-bold text-slate-500">{formatDuration(d.durationMs)}</span>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
            
            {/* Right side chart */}
            <div className="flex-1 flex flex-col h-full">
                <div className="mb-4">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <Activity className="w-5 h-5 text-brand-500" /> System Resource Allocation
                    </h3>
                    <p className="text-xs font-bold text-slate-500 mt-1 pb-4">Double-click a user in the sidebar to view their precise module usage breakdown.</p>
                </div>
                <div className="flex-1 w-full bg-slate-50 dark:bg-slate-900/50 rounded-3xl p-6 border border-slate-100 dark:border-slate-800">
                    {usersData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={usersData} margin={{ top: 20, right: 30, left: 0, bottom: 60 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 'bold' }} angle={-45} textAnchor="end" dy={10} />
                                <YAxis hide />
                                <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(59, 130, 246, 0.05)' }} />
                                <Bar dataKey="durationMinutes" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 font-bold text-sm">
                            Sufficient data has not accumulated to display global engagement charts.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
