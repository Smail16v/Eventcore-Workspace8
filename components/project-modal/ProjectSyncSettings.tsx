import React from 'react';
import { Project, SyncSettings } from '../../types';

interface ProjectSyncSettingsProps {
    syncSettings?: SyncSettings;
    onChange: (settings: SyncSettings) => void;
    projects: Project[];
}

export function ProjectSyncSettings({ syncSettings, onChange, projects }: ProjectSyncSettingsProps) {
    const settings = syncSettings || {
        autoSyncEnabled: true,
        isMasterProject: false,
        subProjectMappings: []
    };

    const updateSettings = (updates: Partial<SyncSettings>) => {
        onChange({ ...settings, ...updates });
    };

    const formatDate = (timestamp?: number) => {
        if (!timestamp) return '';
        const d = new Date(timestamp);
        return d.toISOString().split('T')[0];
    };

    const parseDate = (dateString: string) => {
        if (!dateString) return undefined;
        return new Date(dateString).getTime();
    };

    return (
        <div className="mt-8 p-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Smart Sync & Dispatcher</h3>
            
            <div className="space-y-6">
                {/* Auto Sync Toggle */}
                <div className="flex items-center justify-between">
                    <div>
                        <p className="font-medium text-slate-900 dark:text-white">Auto-Sync</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Automatically fetch responses from Qualtrics</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input 
                            type="checkbox" 
                            className="sr-only peer"
                            checked={settings.autoSyncEnabled || false}
                            onChange={(e) => updateSettings({ autoSyncEnabled: e.target.checked })}
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-brand-500"></div>
                    </label>
                </div>

                {settings.autoSyncEnabled && (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Start Date</label>
                                <input 
                                    type="date" 
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                                    value={formatDate(settings.syncStartDate)}
                                    onChange={(e) => updateSettings({ syncStartDate: parseDate(e.target.value) })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">End Date</label>
                                <input 
                                    type="date" 
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                                    value={formatDate(settings.syncEndDate)}
                                    onChange={(e) => updateSettings({ syncEndDate: parseDate(e.target.value) })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Interval (Hours)</label>
                                <input 
                                    type="number" 
                                    min="1"
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                                    value={settings.syncIntervalHours || ''}
                                    onChange={(e) => updateSettings({ syncIntervalHours: parseInt(e.target.value) || undefined })}
                                    placeholder="e.g., 12"
                                />
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
