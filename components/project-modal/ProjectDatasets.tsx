import React from 'react';
import { FileText, Download, Trash2 } from 'lucide-react';

interface ProjectDatasetsProps {
  selectedFiles: { schema: File | null; responses: File | null };
  uploadedFiles: { schema: boolean; responses: boolean };
  projectName?: string;
  schemaUrl?: string;
  responsesUrl?: string;
  onFileSelect: (type: 'schema' | 'responses', file: File) => void;
  onFileRemove: (type: 'schema' | 'responses') => void;
}

export const ProjectDatasets: React.FC<ProjectDatasetsProps> = ({
  selectedFiles,
  uploadedFiles,
  projectName,
  schemaUrl,
  responsesUrl,
  onFileSelect,
  onFileRemove,
}) => {
  return (
    <div className="mt-10">
      <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
        <FileText className="w-4 h-4" /> Required Datasets
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Schema */}
        <div
          className={`relative p-4 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center gap-2 transition-colors h-32 cursor-pointer group ${
            selectedFiles.schema || uploadedFiles.schema
              ? 'border-brand-500 bg-brand-50/50 dark:border-brand-500 dark:bg-brand-900/10'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
          }`}
        >
          <input
            type="file"
            accept=".csv"
            className="absolute inset-0 opacity-0 cursor-pointer"
            onChange={(e) => e.target.files?.[0] && onFileSelect('schema', e.target.files[0])}
          />
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              selectedFiles.schema || uploadedFiles.schema
                ? 'bg-brand-100 text-brand-600 dark:bg-brand-900 dark:text-brand-400'
                : 'bg-slate-100 text-slate-400 dark:bg-slate-800 group-hover:bg-slate-200 dark:group-hover:bg-slate-700'
            }`}
          >
            <FileText className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold text-slate-700 dark:text-white truncate max-w-full px-2">
            {selectedFiles.schema
              ? selectedFiles.schema.name
              : uploadedFiles.schema
              ? 'Schema CSV Present'
              : 'Schema CSV'}
          </span>

          {uploadedFiles.schema && !selectedFiles.schema && (
            <a
              href={schemaUrl}
              download={`Q_${projectName || 'Schema'}.csv`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2 left-2 p-1.5 bg-white dark:bg-slate-900 text-slate-400 hover:text-brand-600 rounded-full shadow-sm z-20"
              title="Download CSV"
            >
              <Download className="w-3 h-3" />
            </a>
          )}

          {(selectedFiles.schema || uploadedFiles.schema) && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onFileRemove('schema');
              }}
              className="absolute top-2 right-2 p-1 bg-white dark:bg-slate-900 text-slate-400 hover:text-red-500 rounded-full shadow-sm z-20"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Responses */}
        <div
          className={`relative p-4 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center gap-2 transition-colors h-32 cursor-pointer group ${
            selectedFiles.responses || uploadedFiles.responses
              ? 'border-brand-500 bg-brand-50/50 dark:border-brand-500 dark:bg-brand-900/10'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
          }`}
        >
          <input
            type="file"
            accept=".csv"
            className="absolute inset-0 opacity-0 cursor-pointer"
            onChange={(e) => e.target.files?.[0] && onFileSelect('responses', e.target.files[0])}
          />
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              selectedFiles.responses || uploadedFiles.responses
                ? 'bg-brand-100 text-brand-600 dark:bg-brand-900 dark:text-brand-400'
                : 'bg-slate-100 text-slate-400 dark:bg-slate-800 group-hover:bg-slate-200 dark:group-hover:bg-slate-700'
            }`}
          >
            <FileText className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold text-slate-700 dark:text-white truncate max-w-full px-2">
            {selectedFiles.responses
              ? selectedFiles.responses.name
              : uploadedFiles.responses
              ? 'Responses CSV Present'
              : 'Responses CSV'}
          </span>

          {uploadedFiles.responses && !selectedFiles.responses && (
            <a
              href={responsesUrl}
              download={`RawData_${projectName || 'Responses'}.csv`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2 left-2 p-1.5 bg-white dark:bg-slate-900 text-slate-400 hover:text-brand-600 rounded-full shadow-sm z-20"
              title="Download CSV"
            >
              <Download className="w-3 h-3" />
            </a>
          )}

          {(selectedFiles.responses || uploadedFiles.responses) && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onFileRemove('responses');
              }}
              className="absolute top-2 right-2 p-1 bg-white dark:bg-slate-900 text-slate-400 hover:text-red-500 rounded-full shadow-sm z-20"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
