import React, { useState, useEffect } from 'react';
import { Project, SyncSettings } from '../../types';
import { Search, Loader2, Sparkles } from 'lucide-react';
import { extractCsvHeaders, extractUniqueValuesWithCounts } from '../../utils/csvSplitter';
import { autoMapKeywordsToProjects } from '../../services/geminiService';

interface ProjectDispatcherSettingsProps {
    formData: Partial<Project>;
    onChange: (updates: Partial<Project>) => void;
    allProjects: Project[];
    detectedKeywords: string[];
    setDetectedKeywords: (k: string[]) => void;
    isScanning: boolean;
    setIsScanning: (s: boolean) => void;
    responsesUrl?: string; // We need the URL to fetch and scan the CSV
}

export const ProjectDispatcherSettings: React.FC<ProjectDispatcherSettingsProps> = ({
    formData, onChange, allProjects, detectedKeywords, setDetectedKeywords, isScanning, setIsScanning, responsesUrl
}) => {
    const settings = formData.syncSettings || { autoSyncEnabled: false };
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [keywordCounts, setKeywordCounts] = useState<Record<string, number>>({});
    const [isLoadingHeaders, setIsLoadingHeaders] = useState(false);

    useEffect(() => {
        const fetchHeaders = async () => {
            if (!responsesUrl || !settings.isMasterProject) return;
            setIsLoadingHeaders(true);
            try {
                const res = await fetch(responsesUrl);
                const text = await res.text();
                const headers = extractCsvHeaders(text);
                setCsvHeaders(headers);
            } catch (e) {
                console.error("Failed to fetch CSV headers", e);
            } finally {
                setIsLoadingHeaders(false);
            }
        };
        fetchHeaders();
    }, [responsesUrl, settings.isMasterProject]);

    const handleScanCsv = React.useCallback(async (autoMapping = true) => {
        if (!responsesUrl) {
            if (!autoMapping) alert("No Responses CSV found. Please upload responses or Sync first.");
            return;
        }
        if (!settings.splitColumnName) {
            if (!autoMapping) alert("Please select a Column Name to split by.");
            return;
        }

        setIsScanning(true);
        try {
            const res = await fetch(responsesUrl);
            const text = await res.text();
            const uniqueWithCounts = extractUniqueValuesWithCounts(text, settings.splitColumnName);
            
            const unique = uniqueWithCounts.map(u => u.keyword);
            setDetectedKeywords(unique);
            
            const countsMap: Record<string, number> = {};
            uniqueWithCounts.forEach(u => countsMap[u.keyword] = u.count);
            setKeywordCounts(countsMap);
            
            // Auto-initialize mappings if they don't exist, using AI fuzzy matching
            if (unique.length > 0) {
                const currentMappings = settings.subProjectMappings || [];
                
                // STRICT FILTERING: Only pass projects that match the Master's Year and Survey Length
                const masterYear = formData.year;
                const masterSurveyLength = formData.metrics?.surveyLength;

                const projectList = allProjects
                    .filter(p => p.id !== formData.id) // Exclude self
                    .filter(p => p.year === masterYear) // MUST match year
                    .filter(p => !masterSurveyLength || p.metrics?.surveyLength === masterSurveyLength) // MUST match survey length if it exists
                    .map(p => ({ 
                        id: p.id!, 
                        name: p.name,
                        year: p.year,
                        surveyLength: p.metrics?.surveyLength
                    }));

                const aiMappings = await autoMapKeywordsToProjects(unique, projectList);

                const newMappings = unique.map(kw => {
                    const existing = currentMappings.find(m => m.keyword === kw);
                    if (existing && existing.childProjectId) return existing; // Keep existing valid mappings
                    
                    const suggestedProjectId = aiMappings[kw];
                    
                    // STRICT RULE: Ignore test values, corrupted metadata, and unmapped events.
                    if (!suggestedProjectId) return null; 
                    
                    return { keyword: kw, childProjectId: suggestedProjectId };
                }).filter(Boolean) as { keyword: string; childProjectId: string }[]; // Filter out the nulls

                updateSettings({ subProjectMappings: newMappings });
                
                // Alert the user if garbage rows were filtered out
                if (!autoMapping) {
                    const ignoredCount = unique.length - newMappings.length;
                    if (ignoredCount > 0) {
                        alert(`Found ${newMappings.length} valid projects. Ignored ${ignoredCount} invalid or unmapped keywords.`);
                    }
                }
            } else if (!autoMapping) {
                alert("No keywords found in that column.");
            }
        } catch (e) {
            console.error(e);
            if (!autoMapping) alert("Failed to scan CSV.");
        } finally {
            setIsScanning(false);
        }
    }, [responsesUrl, settings.splitColumnName, settings.isMasterProject, settings.subProjectMappings, formData.id, allProjects, setDetectedKeywords, setIsScanning]);

    const updateSettings = React.useCallback((updates: Partial<SyncSettings>) => {
        onChange({ syncSettings: { ...settings, ...updates } });
    }, [onChange, settings]);

    const updateMapping = (keyword: string, childProjectId: string) => {
        const currentMappings = settings.subProjectMappings || [];
        const updated = currentMappings.map(m => 
            m.keyword === keyword ? { ...m, childProjectId } : m
        );
        updateSettings({ subProjectMappings: updated });
    };

    return (
        <div className="space-y-4 mt-6 p-6 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-xl">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-sm font-black text-blue-900 dark:text-blue-400 uppercase tracking-widest">Master Dispatcher Setup</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Route data from this project to others based on a column</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                        type="checkbox" 
                        className="sr-only peer"
                        checked={settings.isMasterProject || false}
                        onChange={(e) => updateSettings({ isMasterProject: e.target.checked })}
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600"></div>
                </label>
            </div>
            
            {settings.isMasterProject && (
                <>
                    <div className="flex items-end gap-4 pt-4 border-t border-blue-100 dark:border-blue-900/30">
                        <div className="flex-1 space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Split Column Header Name</label>
                            {isLoadingHeaders ? (
                                <div className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-400 flex items-center gap-2">
                                    <Loader2 className="w-4 h-4 animate-spin" /> Loading headers...
                                </div>
                            ) : csvHeaders.length > 0 ? (
                                <select
                                    value={settings.splitColumnName || ''}
                                    onChange={(e) => updateSettings({ splitColumnName: e.target.value })}
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500"
                                >
                                    <option value="">-- Select a Column --</option>
                                    {csvHeaders.map((header, idx) => (
                                        <option key={idx} value={header}>{header}</option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    type="text"
                                    value={settings.splitColumnName || ''}
                                    onChange={(e) => updateSettings({ splitColumnName: e.target.value })}
                                    placeholder="e.g., TournamentName"
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500"
                                />
                            )}
                        </div>
                        <button 
                            onClick={() => handleScanCsv(false)}
                            disabled={isScanning || !settings.splitColumnName}
                            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
                        >
                            {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                            Auto-Map Projects
                        </button>
                    </div>

                    {settings.subProjectMappings && settings.subProjectMappings.length > 0 && (
                        <div className="mt-4 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-900">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-50 dark:bg-slate-800 text-[10px] uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">CSV Keyword</th>
                                        <th className="px-4 py-3">Target Workspace Project</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {settings.subProjectMappings.map((mapping, idx) => (
                                        <tr key={idx}>
                                            <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                                                <div className="flex items-center justify-between">
                                                    <span>{mapping.keyword}</span>
                                                    {keywordCounts[mapping.keyword] !== undefined && (
                                                        <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-0.5 rounded-full">
                                                            {keywordCounts[mapping.keyword]} rows
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <select
                                                    value={mapping.childProjectId}
                                                    onChange={(e) => updateMapping(mapping.keyword, e.target.value)}
                                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-3 py-1.5 outline-none focus:border-blue-500"
                                                >
                                                    <option value="">-- Do Not Sync --</option>
                                                    {allProjects.filter(p => p.id !== formData.id).map(p => (
                                                        <option key={p.id} value={p.id}>{p.name}</option>
                                                    ))}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
