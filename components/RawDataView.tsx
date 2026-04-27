
import React, { useState, useMemo, useEffect } from 'react';
import { Search, Database, Download, Clock, ShieldCheck, ShieldAlert, ChevronDown, Layers } from 'lucide-react';
import Papa from 'papaparse';
import { QuestionDef, SurveyResponse } from '../types';
import { logActivity } from '../services/loggingService';
import { auth } from '../services/firebase';

interface Props {
  data: SurveyResponse[];
  questions: QuestionDef[];
  canViewPII?: boolean;
  searchTerm?: string;
  projectId?: string;
  projectName?: string;
}

const CHOICE_COLORS = [
  'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  'bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  'bg-lime-50 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300',
  'bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300',
  'bg-orange-50 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
];

const getChoiceColor = (value: string) => {
  if (!value) return '';
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = value.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % CHOICE_COLORS.length;
  return CHOICE_COLORS[index];
};

export const RawDataView: React.FC<Props> = ({ data, questions, canViewPII = false, searchTerm = '', projectId, projectName }) => {
  const [visibleCount, setVisibleCount] = useState(50);

  // Reset pagination when search or data changes
  useEffect(() => {
    setVisibleCount(50);
  }, [searchTerm, data]);

  // SENSITIVITY FILTER: Identify and exclude PII from the raw data view
  const privacyKeys = [
    'email', 'phone', 'mobile', 'cell', 'telephone', 'fname', 'lname', 
    'first name', 'last name', 'address', 'street', 'ipaddress', 
    'recipientemail', 'recipientfirstname', 'recipientlastname', 
    'externaldatareference', 'locationlatitude', 'locationlongitude'
  ];

  // Only show questions that are not info screens and are not PII (if shield is active)
  const dataColumns = useMemo(() => {
    // 1. Filter out info screens and PII from formal questions
    const questionCols = questions.filter(q => {
      const type = q.type.toLowerCase();
      const idLower = q.id.toLowerCase();
      const textLower = q.text.toLowerCase();
      
      const isInfo = type === 'info' || type === 'itemselectionlist';
      
      // If shield is active, check if sensitive
      if (!canViewPII) {
          const isSensitive = privacyKeys.some(key => idLower.includes(key) || textLower.includes(key));
          if (isSensitive) return false;
      }
      
      return !isInfo;
    });

    // 2. Metadata injection: Find the "Take Time" source key
    const metadataCols: QuestionDef[] = [];
    if (data.length > 0) {
      const firstRow = data[0];
      const timeKey = Object.keys(firstRow).find(k => 
        k === 'TakeTime' || k === 'StartDate' || k === 'RecordedDate'
      );

      if (timeKey) {
        metadataCols.push({
          id: timeKey,
          text: 'Submission Timestamp',
          type: 'Metadata',
          choices: [],
          block: 'METADATA'
        });
      }
    }

    return [...metadataCols, ...questionCols];
  }, [questions, data, canViewPII]);

  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(row => 
      Object.values(row).some(val => String(val).toLowerCase().includes(lower))
    );
  }, [data, searchTerm]);

  const visibleRows = useMemo(() => {
    return filteredData.slice(0, visibleCount);
  }, [filteredData, visibleCount]);

  const handleExportCsv = async () => {
    if (filteredData.length === 0) return;

    // Prepare data for export: include only the visible columns
    const exportRows = filteredData.map(row => {
      const exportRow: Record<string, string> = {};
      dataColumns.forEach(q => {
        exportRow[q.id] = row[q.id] || "";
      });
      return exportRow;
    });

    const csv = Papa.unparse(exportRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    
    link.setAttribute("href", url);
    link.setAttribute("download", `RawData_Export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (auth.currentUser) {
        await logActivity(
            auth.currentUser.uid, 
            auth.currentUser.email || 'unknown', 
            'EXPORT_DATA', 
            `Exported ${filteredData.length} rows`,
            projectId,
            projectName
        );
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col h-[85vh] shadow-sm animate-in fade-in duration-500">
      {/* Table Header / Actions */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50 rounded-t-xl gap-4">
        {/* Placeholder for left side if needed, or keeping it empty to align right */}
        <div className="flex-1"></div>
        
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            <Database className="w-4 h-4 text-brand-500" />
            Showing {filteredData.length.toLocaleString()} of {data.length.toLocaleString()} records
          </div>
          
          <button 
            onClick={handleExportCsv}
            className="flex items-center gap-2 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-bold uppercase tracking-widest transition-all shadow-md active:scale-95"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* High-Density Table Container */}
      <div className="flex-1 overflow-auto custom-scrollbar relative">
        <table className="w-full text-[11px] text-left border-collapse table-auto">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-sm">
            <tr>
              <th className="w-16 p-3 font-black text-slate-400 uppercase tracking-tighter border-r border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">Row</th>
              {dataColumns.map(q => {
                const isMetadata = q.type === 'Metadata';
                return (
                  <th key={q.id} className="p-3 font-bold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-700 min-w-[150px] max-w-[400px] bg-slate-100 dark:bg-slate-800" title={q.text}>
                    <span className={`${isMetadata ? 'text-amber-600 dark:text-amber-400' : 'text-brand-600 dark:text-brand-400'} block mb-0.5 flex items-center gap-1.5`}>
                      {isMetadata && <Clock className="w-3 h-3" />}
                      {q.id}
                    </span>
                    <span className="block font-medium text-slate-400 dark:text-slate-500 truncate leading-tight">{q.text}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-brand-50/30 dark:hover:bg-brand-900/10 transition-colors group">
                <td className="p-3 text-slate-400 font-mono border-r border-slate-200 dark:border-slate-700 group-hover:text-brand-600 bg-white dark:bg-slate-900 sticky left-0">{idx + 1}</td>
                {dataColumns.map(q => {
                  const isMetadata = q.type === 'Metadata';
                  const val = row[q.id];
                  const isVerbatim = q.type.toLowerCase().includes('verbatim') || q.type.toLowerCase().includes('text') || q.type === 'Numeric';
                  
                  return (
                    <td key={q.id} className={`p-3 border-r border-slate-200 dark:border-slate-700 min-w-[150px] max-w-[400px] font-medium ${isMetadata ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-600 dark:text-slate-400'}`}>
                      <div className="truncate" title={val}>
                        {val ? (
                            !isMetadata && !isVerbatim ? (
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-tight shadow-sm ${getChoiceColor(val)}`}>
                                    {val}
                                </span>
                            ) : (
                                val
                            )
                        ) : (
                            <span className="text-slate-300 dark:text-slate-800 italic">...</span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        
        {/* Pagination Trigger */}
        {visibleCount < filteredData.length && (
            <div className="p-4 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-transparent to-slate-50 dark:to-slate-900 sticky bottom-0 z-20 pb-6 pt-12 -mt-12 pointer-events-none">
                <div className="pointer-events-auto flex gap-3 shadow-xl">
                    <button 
                        onClick={() => setVisibleCount(prev => prev + 50)}
                        className="flex items-center gap-2 px-6 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-full font-bold text-xs uppercase tracking-widest transition-all hover:scale-105"
                    >
                        <ChevronDown className="w-4 h-4" /> Load 50 More
                    </button>
                    <button 
                        onClick={() => setVisibleCount(filteredData.length)}
                        className="flex items-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-full font-bold text-xs uppercase tracking-widest transition-all hover:scale-105"
                    >
                        <Layers className="w-4 h-4" /> Load All ({filteredData.length - visibleCount})
                    </button>
                </div>
            </div>
        )}
      </div>
      
      {/* Footer Meta */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/30 text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-center gap-6 relative z-30">
        <span>Scroll horizontally to view all survey columns</span>
        <div className="w-px h-3 bg-slate-200 dark:bg-slate-700"></div>
        <span>{visibleRows.length} of {filteredData.length} currently loaded</span>
        <div className="w-px h-3 bg-slate-200 dark:bg-slate-700"></div>
        {canViewPII ? (
            <span className="text-brand-600 dark:text-brand-500/80 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Administrative View: Full PII Visible
            </span>
        ) : (
            <span className="text-amber-600 dark:text-amber-500/80 flex items-center gap-2 italic">
                <ShieldAlert className="w-4 h-4" /> Privacy Shield Active: PII columns (Email, Phone, etc.) automatically suppressed
            </span>
        )}
      </div>
    </div>
  );
};
