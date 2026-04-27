import React from 'react';
import { Sparkles, Upload, X, Loader2 } from 'lucide-react';

interface ProjectAIFillProps {
  autoFillTerm: string;
  onAutoFillTermChange: (term: string) => void;
  onAutoFill: () => void;
  analyzing: boolean;
}

export const ProjectAIFill: React.FC<ProjectAIFillProps> = ({
  autoFillTerm,
  onAutoFillTermChange,
  onAutoFill,
  analyzing,
}) => {
  return (
    <div className="flex-1 w-full bg-brand-50/50 dark:bg-brand-900/10 rounded-2xl p-5 border border-brand-100 dark:border-brand-900/20">
      <div className="flex items-center gap-4 mb-4">
        <span className="text-xs font-bold text-brand-600 dark:text-brand-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" /> AI AUTO-FILL
        </span>
        <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
          <Upload className="w-3.5 h-3.5" /> QUALTRICS IMPORT
        </span>
      </div>
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder="Paste URL or Event Name..."
            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 pr-9 text-sm outline-none focus:ring-2 focus:ring-brand-500 dark:text-white"
            value={autoFillTerm}
            onChange={(e) => onAutoFillTermChange(e.target.value)}
          />
          {autoFillTerm && (
            <button
              onClick={() => onAutoFillTermChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <button
          onClick={onAutoFill}
          disabled={analyzing}
          className="bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-6 py-2.5 rounded-xl font-bold text-sm hover:opacity-90 transition-opacity"
        >
          {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Fill'}
        </button>
      </div>
    </div>
  );
};
