import React from 'react';
import { Sparkles, Globe, Loader2, Check, AlertTriangle, RefreshCw } from 'lucide-react';
import { MeansTable } from '../../types';

interface ProjectProcessingStatusProps {
  isProcessingSchema: boolean;
  schemaProgress: number;
  generatedMeans: MeansTable | null;
  uploadedFiles: { schema: boolean; responses: boolean };
  selectedFiles: { schema: File | null; responses: File | null };
  onManualAnalysis: (e: React.MouseEvent) => void;
  
  isProcessingGeo: boolean;
  geoStats: any;
  onGeoAnalysis: (e: React.MouseEvent) => void;

  manualSource: string;
  onManualSourceChange: (source: string) => void;
  isSubProject?: boolean;
}

export const ProjectProcessingStatus: React.FC<ProjectProcessingStatusProps> = ({
  isProcessingSchema,
  schemaProgress,
  generatedMeans,
  uploadedFiles,
  selectedFiles,
  onManualAnalysis,
  
  isProcessingGeo,
  geoStats,
  onGeoAnalysis,

  manualSource,
  onManualSourceChange,
  isSubProject
}) => {
  // Automatically set source to Qualtrics (Sub-Project) if it's a subproject
  React.useEffect(() => {
    if (isSubProject && manualSource !== 'Qualtrics (Sub-Project)') {
      onManualSourceChange('Qualtrics (Sub-Project)');
    }
  }, [isSubProject, manualSource, onManualSourceChange]);

  return (
    <div className="mt-6 flex flex-col gap-3">
      {/* Protocol AI */}
      <div className="flex items-center gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 transition-colors">
        <Sparkles
          className={`w-5 h-5 ${
            isProcessingSchema ? 'text-brand-500 animate-pulse' : 'text-purple-500'
          }`}
        />
        <div className="flex flex-col">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Protocol AI Processor
          </span>
          {isProcessingSchema ? (
            <span className="text-[10px] text-slate-400 font-medium">
              Analyzing statistical types...
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 font-medium">
              Auto-detects mean calculation rules
            </span>
          )}
        </div>
        <div className="flex-1"></div>

        {isProcessingSchema ? (
          <span className="text-xs font-bold text-brand-600 dark:text-brand-400 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> {schemaProgress}%
          </span>
        ) : (
          <div className="flex items-center gap-3">
            {generatedMeans && Object.keys(generatedMeans).length > 0 ? (
              <span className="text-xs font-bold text-green-600 dark:text-green-400 flex items-center gap-1">
                <Check className="w-4 h-4" /> Ready ({Object.keys(generatedMeans).length})
              </span>
            ) : uploadedFiles.schema || selectedFiles.schema ? (
              <span className="text-xs font-bold text-amber-500 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> Not Analyzed
              </span>
            ) : (
              <span className="text-xs font-bold text-slate-400">Waiting for Schema</span>
            )}

            {(uploadedFiles.schema || selectedFiles.schema) && (
              <button
                onClick={onManualAnalysis}
                disabled={isProcessingSchema}
                className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-400 hover:text-brand-600 hover:border-brand-200 transition-all shadow-sm"
                title="Re-run Protocol Analysis"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Geographic Intelligence */}
      <div className="flex items-center gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 transition-colors">
        <Globe
          className={`w-5 h-5 ${
            isProcessingGeo ? 'text-brand-500 animate-pulse' : 'text-blue-500'
          }`}
        />
        <div className="flex flex-col">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Geographic Intelligence
          </span>
          {isProcessingGeo ? (
            <span className="text-[10px] text-slate-400 font-medium">
              Enriching global cache...
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 font-medium">
              Auto-detects location data
            </span>
          )}
        </div>
        <div className="flex-1"></div>

        {isProcessingGeo ? (
          <span className="text-xs font-bold text-brand-600 dark:text-brand-400 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Enriching...
          </span>
        ) : (
          <div className="flex items-center gap-3">
            {geoStats ? (
              <span className="text-xs font-bold text-green-600 dark:text-green-400 flex items-center gap-1">
                <Check className="w-4 h-4" /> Ready ({geoStats.cached} cached)
              </span>
            ) : uploadedFiles.responses || selectedFiles.responses ? (
              <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
                Not Analyzed
              </span>
            ) : (
              <span className="text-xs font-bold text-slate-400">Waiting for Data</span>
            )}

            {(uploadedFiles.responses || selectedFiles.responses) && (
              <button
                onClick={onGeoAnalysis}
                disabled={isProcessingGeo}
                className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-400 hover:text-brand-600 hover:border-brand-200 transition-all shadow-sm"
                title="Run Geo Analysis"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
            Data Source Override
          </label>
          <select
            value={manualSource}
            onChange={(e) => onManualSourceChange(e.target.value)}
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
          >
            <option value="Digivey Source">Digivey Source</option>
            <option value="Qualtrics (Direct)">Qualtrics (Direct)</option>
            <option value="Qualtrics (Sub-Project)">Qualtrics (Sub-Project)</option>
            <option value="Manual Import">Manual Import</option>
          </select>
        </div>
      </div>
    </div>
  );
};
