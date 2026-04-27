import React, { useState, useRef } from 'react';
import { X, Upload, Globe, AlertTriangle, Check, ArrowRight, Save, Database, ShieldAlert, Zap, ShieldCheck } from 'lucide-react';
import Papa from 'papaparse';
import { GeoRecord, saveToFirebaseZipCollection } from '../services/geoService';
import { mapExternalHeaders, parseIncomingGeoData, generateGeoDiff, GeoConflict } from '../services/geoManagementService';
import Loader from './Loader';

interface GeoManagementModalProps {
  onClose: () => void;
}

export const GeoManagementModal: React.FC<GeoManagementModalProps> = ({ onClose }) => {
  const [step, setStep] = useState<'upload' | 'decision' | 'diffing' | 'review' | 'saving'>('upload');
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  
  // Staging Data
  const [parsedMap, setParsedMap] = useState<Map<string, Partial<GeoRecord>>>(new Map());

  // Analysis Results
  const [missingRecords, setMissingRecords] = useState<GeoRecord[]>([]);
  const [conflicts, setConflicts] = useState<GeoConflict[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, 'existing' | 'incoming'>>({});
  const [saveStats, setSaveStats] = useState<{ processed: number, total: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setFile(f);
      analyzeFileStructure(f);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const f = e.dataTransfer.files?.[0];
    if (f && f.name.toLowerCase().endsWith('.csv')) {
        setFile(f);
        analyzeFileStructure(f);
    } else if (f) {
        alert("Please upload a valid CSV file.");
    }
  };

  // Step 1: Parse CSV and Map Headers (Fast)
  const analyzeFileStructure = async (f: File) => {
    setLoading(true);
    try {
      const text = await f.text();
      const results = await new Promise<any[]>((resolve) => {
        Papa.parse(text, { 
            header: true, 
            skipEmptyLines: true, 
            complete: (r: any) => resolve(r.data as any[]) 
        });
      });

      if (results.length === 0) {
          alert("CSV is empty.");
          setLoading(false);
          return;
      }

      // 1. Map Headers
      const sample = results.slice(0, 3);
      const mapping = await mapExternalHeaders(sample);
      
      const idColumn = Object.entries(mapping).find(([_, schemaKey]) => schemaKey === 'id')?.[0];
      
      if (!idColumn) {
          alert("Could not automatically detect a Zip/Postal Code column. Please ensure your CSV has a clear header.");
          setLoading(false);
          setFile(null);
          return;
      }

      // 2. Parse Rows into Memory (No DB check yet)
      const incoming = parseIncomingGeoData(results, mapping);
      setParsedMap(incoming);
      
      setStep('decision');
    } catch (e) {
        console.error(e);
        alert("Analysis failed.");
    } finally {
        setLoading(false);
    }
  };

  // Option A: Deep Verify (Slow, checks DB)
  const handleVerifyAndDiff = async () => {
      setStep('diffing');
      try {
          const { missing, conflicts: detectedConflicts } = await generateGeoDiff(parsedMap);
          
          setMissingRecords(missing);
          setConflicts(detectedConflicts);
          
          const initialResolutions: Record<string, 'existing' | 'incoming'> = {};
          detectedConflicts.forEach(c => initialResolutions[c.id] = 'existing');
          setResolutions(initialResolutions);

          setStep('review');
      } catch (e) {
          alert("Diff analysis failed.");
          setStep('decision');
      }
  };

  // Option B: Fast Import (Blind overwrite/add)
  const handleFastImport = async () => {
      if (!window.confirm(`This will immediately process ${parsedMap.size} records. Existing database entries with the same ZIP code will be overwritten by this file. Continue?`)) {
          return;
      }
      
      setStep('saving');
      // Small delay to ensure UI updates before heavy processing/network
      await new Promise(r => setTimeout(r, 50));
      
      const recordsToSave: GeoRecord[] = [];
      parsedMap.forEach((val, key) => {
          recordsToSave.push({
              id: key, 
              city: val.city || '',
              province: val.province || '',
              region: val.region || '',
              country: val.country || '',
              lat: val.lat || 0,
              lng: val.lng || 0,
              source: 'maps', // Treat bulk import as authoritative
              lastUpdated: new Date().toISOString()
          });
      });

      try {
          const count = await saveToFirebaseZipCollection(recordsToSave);
          setSaveStats({ processed: count, total: recordsToSave.length });
          setTimeout(() => onClose(), 1500);
      } catch (e) {
          console.error("Fast import error:", e);
          alert("Fast import failed. Check console for details.");
          setStep('decision');
      }
  };

  const handleResolutionChange = (id: string, action: 'existing' | 'incoming') => {
      setResolutions(prev => ({ ...prev, [id]: action }));
  };

  const applyBulkResolution = (action: 'existing' | 'incoming') => {
      const next = { ...resolutions };
      conflicts.forEach(c => next[c.id] = action);
      setResolutions(next);
  };

  const handleSyncResolutions = async () => {
      setStep('saving');
      // Small delay to ensure UI updates
      await new Promise(r => setTimeout(r, 50));
      
      const recordsToSave: GeoRecord[] = [...missingRecords];
      
      conflicts.forEach(c => {
          if (resolutions[c.id] === 'incoming') {
              const merged: GeoRecord = {
                  ...c.existing,
                  // Safely overwrite with incoming values, ensuring no undefined
                  city: c.incoming.city || c.existing.city || '',
                  province: c.incoming.province || c.existing.province || '',
                  region: c.incoming.region || c.existing.region || '',
                  country: c.incoming.country || c.existing.country || '',
                  lat: c.incoming.lat !== undefined ? c.incoming.lat : c.existing.lat,
                  lng: c.incoming.lng !== undefined ? c.incoming.lng : c.existing.lng,
                  lastUpdated: new Date().toISOString()
              };
              recordsToSave.push(merged);
          }
      });

      if (recordsToSave.length === 0) {
          alert("No changes to apply.");
          onClose();
          return;
      }

      try {
          const count = await saveToFirebaseZipCollection(recordsToSave);
          setSaveStats({ processed: count, total: recordsToSave.length });
          setTimeout(() => onClose(), 1500);
      } catch (e) {
          console.error("Sync error:", e);
          alert("Failed to sync data.");
          setStep('review');
      }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose}></div>
      
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-5xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh] border border-transparent dark:border-slate-800">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
             <div>
                 <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
                    <Globe className="w-6 h-6 text-brand-600 dark:text-brand-400" /> Geographic Intelligence Center
                 </h2>
                 <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Enhance the global knowledge base with authoritative external data.</p>
             </div>
             <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400 dark:text-slate-500" /></button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-8 bg-white dark:bg-slate-900">
            
            {/* Step 1: Upload */}
            {step === 'upload' && (
                <div className="h-full flex flex-col items-center justify-center py-12">
                    <div 
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full max-w-lg p-12 border-3 border-dashed border-slate-200 dark:border-slate-700 rounded-[32px] flex flex-col items-center gap-6 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:border-brand-400 dark:hover:border-brand-500 transition-all group"
                    >
                        <div className="w-20 h-20 bg-brand-50 dark:bg-brand-900/20 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                            {loading ? <Loader minimal className="w-8 h-8" /> : <Upload className="w-8 h-8 text-brand-600 dark:text-brand-400" />}
                        </div>
                        <div className="text-center">
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Upload Source CSV</h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">Drag and drop or click to select a file containing ZIP/Postal codes and location data.</p>
                        </div>
                        <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".csv" className="hidden" />
                    </div>
                    {loading && <p className="mt-6 text-sm font-bold text-brand-600 dark:text-brand-400 animate-pulse">Analyzing Structure...</p>}
                </div>
            )}

            {/* Step 2: Decision */}
            {step === 'decision' && (
                <div className="flex flex-col items-center justify-center h-full animate-in fade-in slide-in-from-bottom-4">
                    <div className="text-center mb-8">
                        <h3 className="text-2xl font-black text-slate-900 dark:text-white">Import Strategy</h3>
                        <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">We found <span className="text-brand-600 dark:text-brand-400 font-bold">{parsedMap.size.toLocaleString()}</span> valid location records.</p>
                        <p className="text-sm text-slate-400 dark:text-slate-500 mt-1">Choose how you want to handle potential duplicates in the database.</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl w-full">
                        <div 
                            onClick={handleVerifyAndDiff}
                            className="p-8 border-2 border-slate-100 dark:border-slate-800 hover:border-brand-500 dark:hover:border-brand-500 bg-white dark:bg-slate-900 rounded-[32px] cursor-pointer transition-all group hover:shadow-xl hover:-translate-y-1 relative overflow-hidden"
                        >
                            <div className="w-16 h-16 bg-brand-50 dark:bg-brand-900/20 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 mb-6 group-hover:scale-110 transition-transform">
                                <ShieldCheck className="w-8 h-8" />
                            </div>
                            <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Verify & Diff</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                                Compares every record against the existing database. You can review conflicts one-by-one.
                            </p>
                            <span className="inline-block px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold uppercase tracking-widest rounded-lg">Recommended for Updates</span>
                        </div>

                        <div 
                            onClick={handleFastImport}
                            className="p-8 border-2 border-amber-50 dark:border-amber-900/20 hover:border-amber-500 dark:hover:border-amber-500 bg-amber-50/10 dark:bg-amber-900/5 rounded-[32px] cursor-pointer transition-all group hover:shadow-xl hover:-translate-y-1 relative overflow-hidden"
                        >
                            <div className="w-16 h-16 bg-amber-100 dark:bg-amber-900/30 rounded-2xl flex items-center justify-center text-amber-600 dark:text-amber-400 mb-6 group-hover:scale-110 transition-transform">
                                <Zap className="w-8 h-8" />
                            </div>
                            <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Fast Import</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                                Skips the database check and adds all records immediately. Existing entries will be overwritten.
                            </p>
                            <span className="inline-block px-3 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest rounded-lg">High Performance</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Step: Diffing Loading */}
            {step === 'diffing' && (
                <div className="h-full flex flex-col items-center justify-center">
                    <Loader label="Comparing Records" />
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-6">Comparing Data...</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">Checking against ZipCodeData collection</p>
                </div>
            )}

            {/* Step 3: Review Conflicts */}
            {step === 'review' && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
                    {/* Stats */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="p-6 bg-green-50 dark:bg-green-900/10 rounded-2xl border border-green-100 dark:border-green-900/30 flex items-center justify-between">
                            <div>
                                <p className="text-3xl font-black text-green-600 dark:text-green-400">+{missingRecords.length}</p>
                                <p className="text-xs font-bold uppercase tracking-widest text-green-700 dark:text-green-500 mt-1">New Records Found</p>
                            </div>
                            <div className="w-12 h-12 bg-green-100 dark:bg-green-900/40 rounded-xl flex items-center justify-center text-green-600 dark:text-green-400">
                                <Database className="w-6 h-6" />
                            </div>
                        </div>
                        <div className={`p-6 rounded-2xl border flex items-center justify-between ${conflicts.length > 0 ? 'bg-amber-50 dark:bg-amber-900/10 border-amber-100 dark:border-amber-900/30' : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700'}`}>
                            <div>
                                <p className={`text-3xl font-black ${conflicts.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>{conflicts.length}</p>
                                <p className={`text-xs font-bold uppercase tracking-widest mt-1 ${conflicts.length > 0 ? 'text-amber-700 dark:text-amber-500' : 'text-slate-400'}`}>Conflicts Detected</p>
                            </div>
                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${conflicts.length > 0 ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'}`}>
                                <ShieldAlert className="w-6 h-6" />
                            </div>
                        </div>
                    </div>

                    {/* Conflict Resolution Table */}
                    {conflicts.length > 0 && (
                        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                                <h4 className="font-bold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-500" /> Conflict Resolution</h4>
                                <div className="flex gap-2">
                                    <button onClick={() => applyBulkResolution('existing')} className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors dark:text-slate-300">Keep All Existing</button>
                                    <button onClick={() => applyBulkResolution('incoming')} className="px-3 py-1.5 rounded-lg bg-brand-50 dark:bg-brand-900/20 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-[10px] font-bold uppercase tracking-wider hover:bg-brand-100 dark:hover:bg-brand-900/40 transition-colors">Apply All Incoming</button>
                                </div>
                            </div>
                            <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                                        <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                            <th className="p-4 w-24">Zip Code</th>
                                            <th className="p-4 w-1/3">Existing (Cache)</th>
                                            <th className="p-4 text-center w-32">Action</th>
                                            <th className="p-4 w-1/3">Incoming (File)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {conflicts.map(c => {
                                            const isResolvedIncoming = resolutions[c.id] === 'incoming';
                                            return (
                                                <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                                    <td className="p-4 font-mono font-bold text-brand-600 dark:text-brand-400 align-top">{c.id}</td>
                                                    
                                                    {/* Existing Side */}
                                                    <td className={`p-4 transition-opacity ${isResolvedIncoming ? 'opacity-40' : 'opacity-100'}`}>
                                                        <div className="space-y-1">
                                                            <p className="font-bold text-slate-700 dark:text-slate-200">{c.existing.city}, {c.existing.province || c.existing.region}</p>
                                                            <p className="text-xs text-slate-400">{c.existing.country}</p>
                                                            {c.existing.lat && <p className="text-[10px] font-mono text-slate-400">{c.existing.lat.toFixed(4)}, {c.existing.lng?.toFixed(4)}</p>}
                                                        </div>
                                                    </td>

                                                    {/* Action Toggle */}
                                                    <td className="p-4 text-center align-middle">
                                                        <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-1 mx-auto w-fit border border-slate-200 dark:border-slate-700">
                                                            <button 
                                                                onClick={() => handleResolutionChange(c.id, 'existing')}
                                                                className={`p-1.5 rounded transition-all ${!isResolvedIncoming ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400 hover:text-slate-600'}`}
                                                                title="Keep Existing"
                                                            >
                                                                <Database className="w-4 h-4" />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleResolutionChange(c.id, 'incoming')}
                                                                className={`p-1.5 rounded transition-all ${isResolvedIncoming ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-400 hover:text-brand-500'}`}
                                                                title="Overwrite with Incoming"
                                                            >
                                                                <ArrowRight className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </td>

                                                    {/* Incoming Side */}
                                                    <td className={`p-4 transition-opacity ${!isResolvedIncoming ? 'opacity-40' : 'opacity-100'}`}>
                                                        <div className="space-y-1">
                                                            <p className={`font-bold ${c.diffFields.includes('city') || c.diffFields.includes('province') ? 'text-brand-600 dark:text-brand-400' : 'text-slate-700 dark:text-slate-200'}`}>
                                                                {c.incoming.city || c.existing.city}, {c.incoming.province || c.incoming.region || c.existing.province}
                                                            </p>
                                                            <p className="text-xs text-slate-400">{c.incoming.country || c.existing.country}</p>
                                                            {(c.incoming.lat !== undefined) && <p className="text-[10px] font-mono text-slate-400">{c.incoming.lat.toFixed(4)}, {c.incoming.lng?.toFixed(4)}</p>}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {step === 'saving' && (
                <div className="h-full flex flex-col items-center justify-center text-center">
                    {saveStats ? (
                        <div className="animate-in zoom-in-95 duration-500">
                            <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6 text-green-600 dark:text-green-400">
                                <Check className="w-10 h-10" />
                            </div>
                            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2">Sync Complete</h3>
                            <p className="text-slate-500 dark:text-slate-400">Successfully updated global knowledge base.</p>
                            <div className="mt-6 inline-block bg-slate-100 dark:bg-slate-800 px-6 py-2 rounded-xl font-mono font-bold text-slate-600 dark:text-slate-300">
                                {saveStats.processed} / {saveStats.total} Records Saved
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-4">
                            <Loader label="Writing to database" />
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-6">Syncing Global Data...</h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Writing to ZipCodeData collection</p>
                        </div>
                    )}
                </div>
            )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-4 shrink-0">
            {step !== 'saving' && (
                <button onClick={() => { setStep('upload'); setFile(null); setMissingRecords([]); setConflicts([]); setParsedMap(new Map()); }} className="px-6 py-3 text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors">Restart</button>
            )}
            
            {step === 'review' && (
                <button 
                    onClick={handleSyncResolutions}
                    className="flex items-center gap-2 px-8 py-3 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-2xl font-bold text-sm hover:opacity-90 transition-all shadow-lg"
                >
                    <Save className="w-4 h-4" /> Apply Changes
                </button>
            )}
        </div>
      </div>
    </div>
  );
};