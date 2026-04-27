import React, { useState, useEffect } from 'react';
import { X, Shield, Search, User, BarChart2, List as ListIcon } from 'lucide-react';
import { db, collection, query, orderBy, limit, onSnapshot, getDocs } from '../services/firebase';
import Loader from './Loader';
import { UserAnalyticsView } from './UserAnalyticsView';

export const ActivityLogModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<'raw' | 'analytics'>('analytics');
  const [logs, setLogs] = useState<any[]>([]);
  const [projectMap, setProjectMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    // 1. Fetch Project Names
    const fetchNames = async () => {
        try {
            const snap = await getDocs(collection(db, 'projects'));
            const mapping: Record<string, string> = {};
            snap.forEach((doc: any) => { 
                const data = doc.data();
                if (data.name) mapping[doc.id] = data.name; 
            });
            setProjectMap(mapping);
        } catch (e) { 
            console.error("Failed to fetch project names", e); 
        }
    };
    fetchNames();

    // 2. Subscribe to Logs ONLY if tab is raw (or just background load)
    const q = query(collection(db, 'activity_logs'), orderBy('timestamp', 'desc'), limit(200));
    const unsub = onSnapshot(q, (snap: any) => {
      setLogs(snap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = logs.filter(l => 
    (l.email || '').toLowerCase().includes(filter.toLowerCase()) || 
    (l.action || '').includes(filter.toUpperCase())
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose}></div>
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-6xl rounded-[32px] shadow-2xl overflow-hidden flex flex-col h-[85vh] border border-transparent dark:border-slate-800 animate-in zoom-in-95">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-50/50 dark:bg-slate-800/50 z-20">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-brand-500" /> Super Admin Audit History
            </h2>
            <p className="text-xs text-slate-500 mt-1 uppercase font-bold tracking-widest opacity-60">System-wide interaction & behavior</p>
          </div>
          
          <div className="flex items-center gap-4">
              <div className="flex bg-slate-200/50 dark:bg-slate-950 p-1 rounded-xl">
                  <button 
                      onClick={() => setActiveTab('analytics')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === 'analytics' ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                      <BarChart2 className="w-4 h-4" /> Visual Analytics
                  </button>
                  <button 
                      onClick={() => setActiveTab('raw')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === 'raw' ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                      <ListIcon className="w-4 h-4" /> Raw Logs
                  </button>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
          </div>
        </div>
        
        {activeTab === 'analytics' ? (
            <div className="flex-1 overflow-hidden bg-white dark:bg-slate-900">
                <UserAnalyticsView />
            </div>
        ) : (
            <>
                <div className="p-4 bg-white dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 shrink-0">
                  <div className="relative max-w-sm">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="text" placeholder="Filter by email or action..." className="w-full pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-900 rounded-xl text-xs outline-none focus:ring-2 focus:ring-brand-500 transition-all dark:text-white border-transparent" value={filter} onChange={e => setFilter(e.target.value)} />
                  </div>
                </div>

                <div className="flex-1 overflow-auto custom-scrollbar bg-white dark:bg-slate-900">
                  {loading ? <div className="h-full flex items-center justify-center"><Loader label="Fetching Records" /></div> : (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-black text-slate-400 uppercase tracking-tighter z-10">
                        <tr>
                          <th className="p-4">Time</th>
                          <th className="p-4">User</th>
                          <th className="p-4">Action</th>
                          <th className="p-4">Resource</th>
                          <th className="p-4">Context</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filtered.map(log => (
                          <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-brand-900/10 transition-colors group">
                            <td className="p-4 font-mono text-slate-400 whitespace-nowrap">{log.timestamp?.toDate ? log.timestamp.toDate().toLocaleString() : 'Pending...'}</td>
                            <td className="p-4 font-bold text-slate-700 dark:text-slate-200"><div className="flex items-center gap-2"><User className="w-3 h-3 opacity-40" /> {log.email}</div></td>
                            <td className="p-4"><span className="px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 font-black text-[10px] border border-brand-100 dark:border-brand-800">{log.action}</span></td>
                            <td className="p-4 font-medium text-slate-500 truncate max-w-[200px]" title={log.projectId}>
                                {log.resourceName || projectMap[log.projectId] || log.projectId || 'Workspace'}
                            </td>
                            <td className="p-4 text-slate-400 italic dark:text-slate-500">{log.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
            </>
        )}
      </div>
    </div>
  );
};
