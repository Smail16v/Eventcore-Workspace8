import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Upload, Search, Image as ImageIcon, Save } from 'lucide-react';
import { IconMapping } from '../types';
import { fetchIconMappings, saveIconMapping, deleteIconMapping } from '../services/firebase';

export const IconLibrary: React.FC = () => {
    const [mappings, setMappings] = useState<IconMapping[]>([]);
    const [isAdding, setIsAdding] = useState(false);
    const [newKeyword, setNewKeyword] = useState('');
    const [newIconUrl, setNewIconUrl] = useState('');
    const [newCategory, setNewCategory] = useState<'event' | 'metric' | 'general'>('general');
    const [filter, setFilter] = useState('');
    const [loading, setLoading] = useState(true);

    const loadMappings = async () => {
        setLoading(true);
        const data = await fetchIconMappings();
        if (data.length > 0) {
            setMappings(data);
        } else {
            // Default mappings
            const defaults: IconMapping[] = [
                { keyword: 'golf', iconUrl: 'https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/golfer_clean_no_lines.png?alt=media&token=b66317c1-33f8-4b83-9a7e-e5fee3d1454e', category: 'event', createdAt: Date.now() },
                { keyword: 'money', iconUrl: 'https://cdn-icons-png.flaticon.com/512/2454/2454269.png', category: 'metric', createdAt: Date.now() },
                { keyword: 'income', iconUrl: 'https://cdn-icons-png.flaticon.com/512/2454/2454269.png', category: 'metric', createdAt: Date.now() },
                { keyword: 'thumbs up', iconUrl: 'https://cdn-icons-png.flaticon.com/512/456/456115.png', category: 'general', createdAt: Date.now() },
            ];
            setMappings(defaults);
            // Seed defaults to Firebase
            for (const m of defaults) {
                await saveIconMapping(m);
            }
            // Reload to get IDs
            const seeded = await fetchIconMappings();
            setMappings(seeded);
        }
        setLoading(false);
    };

    useEffect(() => {
        loadMappings();
    }, []);

    const handleSave = async () => {
        if (!newKeyword || !newIconUrl) return;

        const newMapping: IconMapping = {
            keyword: newKeyword.toLowerCase(),
            iconUrl: newIconUrl,
            category: newCategory,
            createdAt: Date.now()
        };

        await saveIconMapping(newMapping);
        await loadMappings();
        
        // Reset form
        setNewKeyword('');
        setNewIconUrl('');
        setIsAdding(false);
    };

    const handleDelete = async (id?: string) => {
        if (!id) return;
        if (window.confirm('Are you sure you want to delete this icon mapping?')) {
            await deleteIconMapping(id);
            await loadMappings();
        }
    };

    const filteredMappings = mappings.filter(m => m.keyword.includes(filter.toLowerCase()));

    return (
        <div className="p-8 bg-white dark:bg-slate-900 min-h-screen">
            <div className="max-w-4xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Icon Library</h1>
                        <p className="text-slate-500 dark:text-slate-400">Manage icons and keywords for Executive Summaries.</p>
                    </div>
                    <button 
                        onClick={() => setIsAdding(true)}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                    >
                        <Plus className="w-4 h-4" /> Add Icon
                    </button>
                </div>

                {/* Add New Form */}
                {isAdding && (
                    <div className="bg-slate-50 dark:bg-slate-800 p-6 rounded-xl border border-slate-200 dark:border-slate-700 mb-8 animate-in fade-in slide-in-from-top-4">
                        <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                            <Upload className="w-4 h-4" /> Add New Mapping
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Keyword</label>
                                <input 
                                    type="text" 
                                    value={newKeyword}
                                    onChange={(e) => setNewKeyword(e.target.value)}
                                    placeholder="e.g. golf, money"
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Icon URL</label>
                                <input 
                                    type="text" 
                                    value={newIconUrl}
                                    onChange={(e) => setNewIconUrl(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Category</label>
                                <select 
                                    value={newCategory}
                                    onChange={(e) => setNewCategory(e.target.value as any)}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                >
                                    <option value="general">General</option>
                                    <option value="event">Event Type</option>
                                    <option value="metric">Metric</option>
                                </select>
                            </div>
                        </div>
                        
                        {/* Preview */}
                        {newIconUrl && (
                            <div className="mb-4 p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-4">
                                <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center overflow-hidden">
                                    <img src={newIconUrl} alt="Preview" className="w-full h-full object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
                                </div>
                                <div className="text-sm text-slate-500">Preview</div>
                            </div>
                        )}

                        <div className="flex justify-end gap-2">
                            <button 
                                onClick={() => setIsAdding(false)}
                                className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleSave}
                                disabled={!newKeyword || !newIconUrl}
                                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Save className="w-4 h-4" /> Save Mapping
                            </button>
                        </div>
                    </div>
                )}

                {/* Search */}
                <div className="relative mb-6">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                    <input 
                        type="text" 
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        placeholder="Search keywords..."
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none shadow-sm"
                    />
                </div>

                {/* Table */}
                <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700">
                                <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider w-16">Icon</th>
                                <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Keyword</th>
                                <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Category</th>
                                <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                            {filteredMappings.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="p-8 text-center text-slate-500">
                                        No mappings found. Add one to get started.
                                    </td>
                                </tr>
                            ) : (
                                filteredMappings.map(mapping => (
                                    <tr key={mapping.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors group">
                                        <td className="p-4">
                                            <div className="w-10 h-10 bg-slate-100 dark:bg-slate-900 rounded-lg flex items-center justify-center overflow-hidden border border-slate-200 dark:border-slate-700">
                                                <img src={mapping.iconUrl} alt={mapping.keyword} className="w-full h-full object-contain" />
                                            </div>
                                        </td>
                                        <td className="p-4 font-medium text-slate-900 dark:text-white">
                                            {mapping.keyword}
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase tracking-wider
                                                ${mapping.category === 'event' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' : 
                                                  mapping.category === 'metric' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 
                                                  'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400'}`}>
                                                {mapping.category}
                                            </span>
                                        </td>
                                        <td className="p-4 text-right">
                                            <button 
                                                onClick={() => handleDelete(mapping.id)}
                                                className="text-slate-400 hover:text-red-500 transition-colors p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20"
                                                title="Delete"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
