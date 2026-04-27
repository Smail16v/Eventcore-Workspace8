
import React, { useMemo, useState, useEffect } from 'react';
import { HistoryLog, HistoryActionType } from '../types';
import { subscribeToHistoryLogs } from '../services/historyService';
import { Loader2, Activity, Layout, GitBranch, Database } from 'lucide-react';

export const HistoryTable: React.FC = () => {
  const [logs, setLogs] = useState<HistoryLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToHistoryLogs((data) => {
      setLogs(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const groupedLogs = useMemo(() => {
    const groups: Record<string, HistoryLog[]> = {};
    logs.forEach(log => {
      const date = new Date(log.timestamp).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
      if (!groups[date]) groups[date] = [];
      groups[date].push(log);
    });
    return groups;
  }, [logs]);

  // Determine Badge Styles
  const getBadgeStyle = (type: HistoryActionType) => {
    switch (type) {
      case 'PROJECT': return 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800';
      case 'STRUCTURE': return 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800';
      case 'MAPPING': return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800';
      case 'SYSTEM': return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getIcon = (type: HistoryActionType) => {
      switch (type) {
          case 'PROJECT': return <Activity className="w-3 h-3" />;
          case 'STRUCTURE': return <Layout className="w-3 h-3" />;
          case 'MAPPING': return <GitBranch className="w-3 h-3" />;
          case 'SYSTEM': return <Database className="w-3 h-3" />;
      }
  };

  if (loading) {
    return (
        <div className="flex h-full items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-slate-300" />
        </div>
    );
  }

  if (Object.keys(groupedLogs).length === 0) {
      return (
          <div className="flex h-full items-center justify-center text-slate-400 text-sm font-medium italic">
              No history recorded yet.
          </div>
      );
  }

  return (
    <div className="flex h-full w-full overflow-x-auto custom-scrollbar pb-2">
      <div className="flex gap-4 px-4 min-w-full">
        {Object.entries(groupedLogs).map(([date, dayLogs]: [string, HistoryLog[]]) => (
          <div key={date} className="flex-shrink-0 w-80 bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
            <div className="p-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center sticky top-0 z-10">
              <span className="text-xs font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider">{date}</span>
              <span className="text-[10px] font-bold bg-white dark:bg-slate-900 px-2 py-0.5 rounded-full text-slate-400 border border-slate-200 dark:border-slate-700">{dayLogs.length}</span>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
              {dayLogs.map(log => (
                <div key={log.id} className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow group">
                  <div className="flex justify-between items-start mb-2">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${getBadgeStyle(log.actionType)}`}>
                        {getIcon(log.actionType)} {log.actionType}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed mb-2">
                    {log.description}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-50 dark:border-slate-800 mt-2">
                      <span className="text-[10px] font-bold text-slate-400 truncate max-w-[120px]" title={log.user}>{log.user}</span>
                      {log.projectId !== 'Global' && (
                          <span className="text-[9px] text-slate-300 dark:text-slate-600 font-mono truncate max-w-[80px]">{log.projectId?.substring(0,8)}</span>
                      )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
