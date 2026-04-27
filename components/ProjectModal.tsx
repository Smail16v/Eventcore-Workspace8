import React, { useState } from 'react';
import { X, Save, Trash2, Loader2 } from 'lucide-react';
import { Project } from '../types';
import { logActivity } from '../services/loggingService';
import { addHistoryLog } from '../services/historyService';
import { auth } from '../services/firebase';
import { MappingModal } from './MappingModal';

import { ProjectLogoUpload } from './project-modal/ProjectLogoUpload';
import { ProjectAIFill } from './project-modal/ProjectAIFill';
import { ProjectFormFields } from './project-modal/ProjectFormFields';
import { ProjectDatasets } from './project-modal/ProjectDatasets';
import { ProjectProcessingStatus } from './project-modal/ProjectProcessingStatus';
import { ProjectSyncSettings } from './project-modal/ProjectSyncSettings';
import { ProjectDispatcherSettings } from './project-modal/ProjectDispatcherSettings';
import { QualtricsImportSection } from './project-modal/QualtricsImportSection';

import { useProjectForm } from '../hooks/project-modal/useProjectForm';
import { useProjectFiles } from '../hooks/project-modal/useProjectFiles';
import { useProjectProcessing } from '../hooks/project-modal/useProjectProcessing';
import { useProjectSave } from '../hooks/project-modal/useProjectSave';

interface ProjectModalProps {
  project: Project | null;
  projects: Project[];
  onClose: () => void;
  onSave: (
    data: Partial<Project>, 
    schemaData?: any[], 
    responsesData?: any[], 
    schemaFile?: File | null, 
    responsesFile?: File | null,
    deleteSchema?: boolean,
    deleteResponses?: boolean,
    logoFile?: File | null,
    onProgress?: (stage: string, percent: number) => void
  ) => Promise<void>;
  onDelete: (projectId: string) => Promise<void>;
}

const ProjectModal: React.FC<ProjectModalProps> = ({ project, projects, onClose, onSave, onDelete }) => {
    const [isMappingOpen, setIsMappingOpen] = useState(false);

    const {
        formData,
        setFormData,
        autoFillTerm,
        setAutoFillTerm,
        analyzing,
        handleAutoFill,
        allProjects,
        detectedCsvKeywords,
        setDetectedCsvKeywords,
        isScanningCsv,
        setIsScanningCsv
    } = useProjectForm(project, projects);

    const {
        selectedFiles,
        logoFile,
        setLogoFile,
        filesToDelete,
        uploadedFiles,
        handleFileSelect,
        handleFileRemove
    } = useProjectFiles(project);

    const {
        isProcessingSchema,
        schemaProgress,
        isProcessingGeo,
        parsedQuestions,
        setParsedQuestions,
        geoStats,
        setGeoStats,
        geoClusters,
        generatedMeans,
        manualSource,
        setManualSource,
        importMode,
        setImportMode,
        clearGeoData,
        processSchema,
        handleManualAnalysis,
        handleGeoAnalysis
    } = useProjectProcessing(project, selectedFiles, uploadedFiles);

    const {
        saving,
        progress,
        handleSaveInternal
    } = useProjectSave({
        project,
        formData,
        selectedFiles,
        uploadedFiles,
        filesToDelete,
        logoFile,
        manualSource,
        importMode,
        geoStats,
        setGeoStats,
        geoClusters,
        generatedMeans,
        setParsedQuestions,
        onSave
    });

    const onFileSelectWrapper = (type: 'schema' | 'responses', file: File) => {
        handleFileSelect(type, file, clearGeoData);
        if (type === 'schema') {
            processSchema(file);
        }
    };

    const handleQualtricsImportComplete = (schemaFile: File, responsesFile: File, metadata: Partial<Project>) => {
        onFileSelectWrapper('schema', schemaFile);
        handleFileSelect('responses', responsesFile, clearGeoData);
        // Auto-fill metadata fields returned by the import (name, dates, venue, qualtricsSurveyId, etc.)
        // and automatically enable Auto-Sync so Workspace 7 takes over future updates.
        setFormData(prev => ({
            ...prev,
            ...Object.fromEntries(
                Object.entries(metadata).filter(([_, v]) => v !== undefined && v !== '')
            ),
            syncSettings: {
                ...prev.syncSettings,
                autoSyncEnabled: true,
            }
        }));
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose}></div>
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[95vh] border border-transparent dark:border-slate-800">
             
             {/* Header */}
             <div className="p-8 pb-0 flex justify-between items-start shrink-0">
                 <div>
                     <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter">
                        Edit Hub
                     </h2>
                     <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">Configure metadata and protocol schemas.</p>
                 </div>
                 <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><X className="w-6 h-6 text-slate-400" /></button>
             </div>

             {/* Content Scroll */}
             <div className="p-8 overflow-y-auto custom-scrollbar">
                
                {/* Top Section: Logo & AI */}
                <div className="flex flex-col md:flex-row gap-8 mb-8 items-start">
                    <ProjectLogoUpload
                        logoFile={logoFile}
                        projectLogoUrl={project?.logoUrl}
                        onLogoChange={setLogoFile}
                    />
                    <ProjectAIFill
                        autoFillTerm={autoFillTerm}
                        onAutoFillTermChange={setAutoFillTerm}
                        onAutoFill={handleAutoFill}
                        analyzing={analyzing}
                    />
                </div>

                {/* Form Fields */}
                <ProjectFormFields
                    formData={formData}
                    onChange={(updates) => setFormData((prev) => ({ ...prev, ...updates }))}
                />

                {!formData.syncSettings?.isSubProject && (
                    <>
                        <ProjectDispatcherSettings
                            formData={formData}
                            onChange={(updates) => setFormData((prev) => ({ ...prev, ...updates }))}
                            allProjects={allProjects}
                            detectedKeywords={detectedCsvKeywords}
                            setDetectedKeywords={setDetectedCsvKeywords}
                            isScanning={isScanningCsv}
                            setIsScanning={setIsScanningCsv}
                            responsesUrl={project?.responsesUrl}
                        />

                        {/* Smart Sync & Dispatcher */}
                        <ProjectSyncSettings
                            syncSettings={formData.syncSettings}
                            onChange={(syncSettings) => setFormData((prev) => ({ ...prev, syncSettings }))}
                            projects={projects}
                        />
                    </>
                )}

                {/* Dataset Import Mode Toggle */}
                <div className="mt-8 mb-1 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
                    <button
                        onClick={() => setImportMode('manual')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            importMode === 'manual'
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                        }`}
                    >
                        Manual Upload
                    </button>
                    <button
                        onClick={() => setImportMode('qualtrics')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            importMode === 'qualtrics'
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                        }`}
                    >
                        Qualtrics Import
                    </button>
                </div>

                {/* Qualtrics Initial Import — only in qualtrics mode */}
                <QualtricsImportSection
                    isActive={importMode === 'qualtrics'}
                    onImportComplete={handleQualtricsImportComplete}
                />

                {/* Datasets */}
                <ProjectDatasets
                    selectedFiles={selectedFiles}
                    uploadedFiles={uploadedFiles}
                    projectName={project?.name}
                    schemaUrl={project?.schemaUrl}
                    responsesUrl={project?.responsesUrl}
                    onFileSelect={onFileSelectWrapper}
                    onFileRemove={(type) => handleFileRemove(type, clearGeoData)}
                />

                {/* Protocol Status & Data Source */}
                <ProjectProcessingStatus
                    isProcessingSchema={isProcessingSchema}
                    schemaProgress={schemaProgress}
                    generatedMeans={generatedMeans}
                    uploadedFiles={uploadedFiles}
                    selectedFiles={selectedFiles}
                    onManualAnalysis={handleManualAnalysis}
                    isProcessingGeo={isProcessingGeo}
                    geoStats={geoStats}
                    onGeoAnalysis={handleGeoAnalysis}
                    manualSource={manualSource}
                    onManualSourceChange={setManualSource}
                    isSubProject={formData.syncSettings?.isSubProject}
                />
             </div>

             {/* Footer */}
             <div className="p-8 pt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                 {project ? (
                     <button onClick={() => { 
                         if(window.confirm('Delete this project?')) {
                             if (auth.currentUser) {
                                 logActivity(auth.currentUser.uid, auth.currentUser.email || 'unknown', 'PROJECT_DELETE', `Deleted project: ${project.name}`, project.id, project.name);
                                 addHistoryLog(auth.currentUser.uid, auth.currentUser.email || 'Admin', 'PROJECT', `Deleted project '${project.name}'`, project.id);
                             }
                             onDelete(project.id!); 
                         }
                     }} className="flex items-center gap-2 text-red-500 hover:text-red-600 font-bold text-sm transition-colors hover:bg-red-50 dark:hover:bg-red-900/20 px-3 py-2 rounded-xl">
                        <Trash2 className="w-4 h-4" /> Delete
                     </button>
                 ) : (
                     <div></div>
                 )}
                 <div className="flex items-center gap-4">
                     <button onClick={onClose} className="font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 text-sm transition-colors">Discard</button>
                     <button 
                        onClick={handleSaveInternal} 
                        disabled={saving || isProcessingSchema || isProcessingGeo}
                        className="bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-8 py-3 rounded-xl font-bold text-sm flex items-center gap-2 hover:scale-105 transition-transform disabled:opacity-70 disabled:scale-100 shadow-lg"
                     >
                        {saving ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" /> {progress ? `${Math.round(progress.percent)}%` : 'Saving...'}
                            </>
                        ) : (
                            <>
                                <Save className="w-4 h-4" /> Save Changes
                            </>
                        )}
                     </button>
                 </div>
             </div>
          </div>
          
          {/* Nested Mapping Modal */}
          {isMappingOpen && project && (
            <MappingModal 
                project={project} 
                questions={parsedQuestions} 
                onClose={() => setIsMappingOpen(false)}
                onSave={() => {
                    // Refresh project data if needed, but ProjectModal usually relies on parent updating props.
                    // For local state consistency, we update formData mapping if possible, but 
                    // canonicalMapping is on the project object, not formData.
                    // The MappingModal handles the save to Firestore.
                }}
            />
          )}
        </div>
    );
};

export default ProjectModal;
