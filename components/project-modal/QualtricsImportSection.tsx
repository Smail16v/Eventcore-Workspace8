import React, { useState } from 'react';
import { Loader2, DownloadCloud, RefreshCw, AlertCircle } from 'lucide-react';
import { useQualtricsImport } from '../../hooks/project-modal/useQualtricsImport';
import { Project } from '../../types';

interface QualtricsImportSectionProps {
    isActive: boolean;
    onImportComplete: (schemaFile: File, responsesFile: File, metadata: Partial<Project>) => void;
}

export const QualtricsImportSection: React.FC<QualtricsImportSectionProps> = ({ isActive, onImportComplete }) => {
    const { surveys, loadingSurveys, importing, executeImport, refreshSurveys } = useQualtricsImport(isActive);
    const [selectedSurveyId, setSelectedSurveyId] = useState('');
    const [importError, setImportError] = useState<string | null>(null);

    if (!isActive) return null;

    const handleImport = async () => {
        if (!selectedSurveyId) return;
        setImportError(null);
        try {
            const result = await executeImport(selectedSurveyId);
            if (result) {
                onImportComplete(result.schemaFile, result.responsesFile, result.metadata);
            }
        } catch {
            setImportError("Import failed. Please check your connection and try again.");
        }
    };

    return (
        <div className="mt-6 p-5 bg-brand-50/60 dark:bg-brand-900/10 rounded-2xl border border-brand-100 dark:border-brand-900/30">
            <div className="flex items-center justify-between mb-1">
                <h3 className="text-sm font-bold text-brand-900 dark:text-brand-100">Initial Qualtrics Import</h3>
                {!loadingSurveys && surveys.length > 0 && (
                    <button
                        onClick={refreshSurveys}
                        disabled={importing}
                        className="p-1 text-brand-400 hover:text-brand-600 transition-colors disabled:opacity-50"
                        title="Refresh survey list"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
            <p className="text-xs text-brand-600 dark:text-brand-400 mb-4">
                Select a survey to generate its Schema structure and import baseline responses. Auto-Sync will handle future updates.
            </p>

            {loadingSurveys ? (
                <div className="flex items-center gap-2 py-3 text-sm text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    Loading surveys from Qualtrics...
                </div>
            ) : (
                <div className="space-y-3">
                    <select
                        value={selectedSurveyId}
                        onChange={(e) => { setSelectedSurveyId(e.target.value); setImportError(null); }}
                        disabled={importing}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-brand-500 outline-none disabled:opacity-50"
                    >
                        <option value="">Select a survey…</option>
                        {surveys.map(s => (
                            <option key={s.id} value={s.id}>
                                {s.name}{!s.isActive ? ' (Inactive)' : ''}
                            </option>
                        ))}
                    </select>

                    {importError && (
                        <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-xl px-3 py-2">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {importError}
                        </div>
                    )}

                    {selectedSurveyId && (
                        <button
                            onClick={handleImport}
                            disabled={importing}
                            className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {importing
                                ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing — Generating Schema & Downloading Responses…</>
                                : <><DownloadCloud className="w-4 h-4" /> Run Initial Import</>
                            }
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};
