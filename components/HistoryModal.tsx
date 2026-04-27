
import React from 'react';
import { X, Clock } from 'lucide-react';
import { HistoryTable } from './HistoryTable';

interface HistoryModalProps {
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose}></div>
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-7xl h-[85vh] rounded-[32px] shadow-2xl overflow-hidden flex flex-col border border-transparent dark:border-slate-800 animate-in zoom-in-95">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-brand-500" /> History Record
            </h2>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest opacity-60">Complete audit trail of workspace changes</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        {/* Content Area */}
        <div className="flex-1 bg-slate-50 dark:bg-slate-950 p-6 overflow-hidden">
            <HistoryTable />
        </div>
      </div>
    </div>
  );
};
