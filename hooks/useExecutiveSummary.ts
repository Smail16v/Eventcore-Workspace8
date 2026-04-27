import { useState, useEffect } from 'react';
import { Project, QuestionDef, SurveyResponse } from '../types';
import { generateToplineReportData } from '../services/exportService';
import { generateWithGemini, generateWithClaude, generateWithGPT } from '../services/aiProviders';
import { PROMPT_1, DEFAULT_PROMPT_2, DEFAULT_PROMPT_3 } from '../components/executive-summary/prompts';

export interface ReportVersion {
    id: string;
    timestamp: number;
    model: string;
    content: string;
    label?: string;
}

export const useExecutiveSummary = (
    project: Project, 
    questions?: QuestionDef[], 
    data?: SurveyResponse[], 
    meansTable?: any, 
    readOnly?: boolean
) => {
    // Report Data
    const [reportData, setReportData] = useState<string[][] | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaved, setIsSaved] = useState(false);

    // Text State
    const [reportHistory, setReportHistory] = useState<ReportVersion[]>(project.executiveSummaryHistory || []);
    const [currentVersionId, setCurrentVersionId] = useState<string | null>(
        project.executiveSummaryHistory && project.executiveSummaryHistory.length > 0 
            ? project.executiveSummaryHistory[0].id 
            : null
    );
    const [isEditing, setIsEditing] = useState(false);
    const [editedContent, setEditedContent] = useState('');
    const [isCopied, setIsCopied] = useState(false);

    // Infographic State
    const [viewMode, setViewMode] = useState<'text' | 'infographic'>(
        project.executiveSummaryConfig?.defaultMode || (readOnly ? 'infographic' : 'text')
    );
    const [selectedModel, setSelectedModel] = useState<string>(
        project.executiveSummaryConfig?.defaultTextModel || 'gemini-3.1-pro-preview'
    );
    const [selectedInfographicModel, setSelectedInfographicModel] = useState<string>(
        project.executiveSummaryConfig?.defaultInfographicModel || 'gemini-3.1-pro-preview'
    );
    const [infographicHistory, setInfographicHistory] = useState<ReportVersion[]>(project.executiveSummaryInfographicHistory || []);
    const [currentInfographicVersionId, setCurrentInfographicVersionId] = useState<string | null>(
        project.executiveSummaryInfographicHistory && project.executiveSummaryInfographicHistory.length > 0
            ? project.executiveSummaryInfographicHistory[0].id
            : null
    );
    const [isGeneratingInfographic, setIsGeneratingInfographic] = useState(false);
    const [generationStatus, setGenerationStatus] = useState<string>('');
    const [isEditingInfographic, setIsEditingInfographic] = useState(false);
    const [editedInfographicContent, setEditedInfographicContent] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(project.executiveSummaryConfig?.isFullscreen || false);

    // Prompt State
    const [prompt1, setPrompt1] = useState(project.executiveSummaryPrompts?.prompt1 || PROMPT_1);
    const [prompt2, setPrompt2] = useState(project.executiveSummaryPrompts?.prompt2 || DEFAULT_PROMPT_2);
    const [prompt3, setPrompt3] = useState(project.executiveSummaryPrompts?.prompt3 || DEFAULT_PROMPT_3);

    const currentVersion = reportHistory.find(v => v.id === currentVersionId);
    const currentInfographicVersion = infographicHistory.find(v => v.id === currentInfographicVersionId);

    // Auto-Reset Full Screen if no content exists
    useEffect(() => {
        if (isFullscreen) {
            if (viewMode === 'text' && reportHistory.length === 0) {
                setIsFullscreen(false);
            } else if (viewMode === 'infographic' && infographicHistory.length === 0) {
                setIsFullscreen(false);
            }
        }
    }, [isFullscreen, viewMode, reportHistory.length, infographicHistory.length]);

    // Auto-Save Effect (Prompts)
    useEffect(() => {
        if (readOnly || !project.id) return;
        const currentPrompts = project.executiveSummaryPrompts || {} as any;
        if (currentPrompts.prompt1 === prompt1 && currentPrompts.prompt2 === prompt2 && currentPrompts.prompt3 === prompt3) return;
        
        const timeoutId = setTimeout(async () => {
            try {
                const { updateProject } = await import('../services/firebase');
                await updateProject(project.id!, { 
                    executiveSummaryPrompts: { prompt1, prompt2, prompt3 } 
                });
            } catch (error) {
                console.error("Failed to auto-save prompts", error);
            }
        }, 1000); 
        return () => clearTimeout(timeoutId);
    }, [prompt1, prompt2, prompt3, project.id, readOnly, project.executiveSummaryPrompts]);

    // Auto-Save Effect (Config)
    useEffect(() => {
        if (readOnly || !project.id) return;
        const currentConfig = project.executiveSummaryConfig || {} as any;
        if (
            currentConfig.defaultMode === viewMode && 
            currentConfig.defaultTextModel === selectedModel && 
            currentConfig.defaultInfographicModel === selectedInfographicModel && 
            currentConfig.isFullscreen === isFullscreen
        ) return;

        const timeoutId = setTimeout(async () => {
            try {
                const { updateProject } = await import('../services/firebase');
                await updateProject(project.id!, {
                    executiveSummaryConfig: { 
                        ...currentConfig, 
                        defaultMode: viewMode, 
                        defaultTextModel: selectedModel, 
                        defaultInfographicModel: selectedInfographicModel, 
                        isFullscreen 
                    }
                });
            } catch (error) {
                console.error("Failed to auto-save config", error);
            }
        }, 1000);
        return () => clearTimeout(timeoutId);
    }, [selectedModel, selectedInfographicModel, viewMode, isFullscreen, project.id, readOnly, project.executiveSummaryConfig]);

    // API Handlers
    const fetchToplineData = async () => {
        if (!data || !questions) return null;
        try {
            const rows = await generateToplineReportData(project, questions, data, meansTable || {}, 'summary', false, true);
            setReportData(rows);
            return rows;
        } catch (error) {
            console.error("Error generating topline data:", error);
            return null;
        }
    };

    const handleGenerateTextReport = async () => {
        setIsLoading(true);
        try {
            const rows = await fetchToplineData();
            if (!rows) return;
            const metaBlock = `Event Name: ${project.name}`;
            const jsonPayload = JSON.stringify(rows);
            const finalPrompt = prompt1.replace('{{META_BLOCK}}', metaBlock).replace('{{JSON_PAYLOAD}}', jsonPayload);
            
            let aiOutput = '';
            if (selectedModel === 'gemini-3.1-pro-preview') aiOutput = await generateWithGemini(finalPrompt);
            else if (selectedModel.startsWith('claude')) aiOutput = await generateWithClaude(finalPrompt, selectedModel);
            else aiOutput = await generateWithGPT(finalPrompt);
            
            const newVersion: ReportVersion = { 
                id: Date.now().toString(), 
                timestamp: Date.now(), 
                model: selectedModel, 
                content: aiOutput,
                label: `Version ${reportHistory.length + 1}`
            };
            const updatedHistory = [newVersion, ...reportHistory];
            
            setReportHistory(updatedHistory);
            setCurrentVersionId(newVersion.id);
            setIsEditing(false);
            
            if (project.id) {
                const { saveExecutiveSummaryVersion } = await import('../services/firebase');
                await saveExecutiveSummaryVersion(project.id, newVersion, 'text');
            }
        } catch (error) {
            console.error("Failed to generate report text", error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGenerateInfographic = async () => {
        if (!currentVersion) { 
            setGenerationStatus('Error: Please generate a text report first.'); 
            return; 
        }
        setIsGeneratingInfographic(true);
        try {
            setGenerationStatus('Art Director is analyzing the report...');
            const artDirectorPrompt = `${prompt2}\n\nReport:\n${currentVersion.content}`;
            
            let blueprintJsonStr = '';
            if (selectedInfographicModel === 'gemini-3.1-pro-preview') blueprintJsonStr = await generateWithGemini(artDirectorPrompt);
            else if (selectedInfographicModel.startsWith('claude')) blueprintJsonStr = await generateWithClaude(artDirectorPrompt, selectedInfographicModel);
            else blueprintJsonStr = await generateWithGPT(artDirectorPrompt);
            blueprintJsonStr = blueprintJsonStr.replace(/```json/g, '').replace(/```/g, '').trim();
            
            setGenerationStatus('Lead Developer is building the infographic...');
            const developerPrompt = `${prompt3}\n\nBlueprint:\n${blueprintJsonStr}\n\nReport Data for context:\n${currentVersion.content}`;
            
            let htmlOutput = '';
            if (selectedInfographicModel === 'gemini-3.1-pro-preview') htmlOutput = await generateWithGemini(developerPrompt);
            else if (selectedInfographicModel.startsWith('claude')) htmlOutput = await generateWithClaude(developerPrompt, selectedInfographicModel);
            else htmlOutput = await generateWithGPT(developerPrompt);
            htmlOutput = htmlOutput.replace(/```html/g, '').replace(/```/g, '').trim();
            
            const newVersion: ReportVersion = { 
                id: Date.now().toString(), 
                timestamp: Date.now(), 
                model: selectedInfographicModel, 
                content: htmlOutput,
                label: `Version ${infographicHistory.length + 1}`
            };
            const updatedHistory = [newVersion, ...infographicHistory];
            
            setInfographicHistory(updatedHistory);
            setCurrentInfographicVersionId(newVersion.id);
            setIsEditingInfographic(false);
            setIsFullscreen(true);
            
            if (project.id) {
                const { saveExecutiveSummaryVersion } = await import('../services/firebase');
                await saveExecutiveSummaryVersion(project.id, newVersion, 'infographic');
            }
        } catch (error: any) {
            console.error("Infographic Generation Failed:", error);
        } finally {
            setIsGeneratingInfographic(false);
            setGenerationStatus('');
        }
    };

    const handleSavePrompts = async () => {
        if (project.id) {
            const { updateProjectExecutiveSummary } = await import('../services/firebase');
            await updateProjectExecutiveSummary(
                project.id, 
                reportHistory, 
                { prompt1, prompt2, prompt3 }, 
                currentInfographicVersion?.content || null, 
                infographicHistory
            );
            setIsSaved(true);
            setTimeout(() => setIsSaved(false), 2000);
        }
    };

    const handleDeleteVersion = async (type: 'text' | 'infographic') => {
        if (!project.id) return;
        const versionId = type === 'text' ? currentVersionId : currentInfographicVersionId;
        if (!versionId) return;

        try {
            const { deleteExecutiveSummaryVersion } = await import('../services/firebase');
            await deleteExecutiveSummaryVersion(project.id, versionId, type);
            
            if (type === 'text') {
                const newHistory = reportHistory.filter(v => v.id !== versionId);
                setReportHistory(newHistory);
                setCurrentVersionId(newHistory.length > 0 ? newHistory[0].id : null);
            } else {
                const newHistory = infographicHistory.filter(v => v.id !== versionId);
                setInfographicHistory(newHistory);
                setCurrentInfographicVersionId(newHistory.length > 0 ? newHistory[0].id : null);
            }
        } catch (error) {
            console.error("Failed to delete version", error);
        }
    };

    const handleSaveEdit = async (type: 'text' | 'infographic') => {
        if (!project.id) return;
        const versionId = type === 'text' ? currentVersionId : currentInfographicVersionId;
        const content = type === 'text' ? editedContent : editedInfographicContent;
        if (!content) return;

        if (!versionId) {
            const newVersion: ReportVersion = {
                id: Date.now().toString(),
                timestamp: Date.now(),
                model: 'manual-edit',
                content: content.trim(),
                label: type === 'text'
                    ? `Manual Report 1`
                    : `Manual Infographic 1`,
            };
            
            try {
                const { saveExecutiveSummaryVersion } = await import('../services/firebase');
                await saveExecutiveSummaryVersion(project.id, newVersion, type);
                
                if (type === 'text') {
                    setReportHistory(prev => [newVersion, ...prev]);
                    setCurrentVersionId(newVersion.id);
                    setIsEditing(false);
                } else {
                    setInfographicHistory(prev => [newVersion, ...prev]);
                    setCurrentInfographicVersionId(newVersion.id);
                    setIsEditingInfographic(false);
                }
            } catch (error) {
                console.error("Failed to save initial manual version", error);
            }
            return;
        }

        try {
            const { updateExecutiveSummaryVersion } = await import('../services/firebase');
            await updateExecutiveSummaryVersion(project.id, versionId, content, type);
            
            if (type === 'text') {
                setReportHistory(prev => prev.map(v => v.id === versionId ? { ...v, content } : v));
                setIsEditing(false);
            } else {
                setInfographicHistory(prev => prev.map(v => v.id === versionId ? { ...v, content } : v));
                setIsEditingInfographic(false);
            }
        } catch (error) {
            console.error("Failed to save edit", error);
        }
    };

    const handleImportVersion = async (type: 'text' | 'infographic', content: string) => {
        if (!content.trim()) return;
        const newVersion: ReportVersion = {
            id: Date.now().toString(),
            timestamp: Date.now(),
            model: 'imported',
            content: content.trim(),
            label: type === 'text'
                ? `Report ${reportHistory.length + 1}`
                : `Infographic ${infographicHistory.length + 1}`,
        };
        if (type === 'text') {
            setReportHistory(prev => [newVersion, ...prev]);
            setCurrentVersionId(newVersion.id);
        } else {
            setInfographicHistory(prev => [newVersion, ...prev]);
            setCurrentInfographicVersionId(newVersion.id);
            setIsFullscreen(true);
        }
        if (project.id) {
            const { saveExecutiveSummaryVersion } = await import('../services/firebase');
            await saveExecutiveSummaryVersion(project.id, newVersion, type);
        }
    };

    const handleUpdateVersionLabel = async (type: 'text' | 'infographic', versionId: string, newLabel: string) => {
        if (!project.id) return;
        try {
            const { updateExecutiveSummaryVersionLabel } = await import('../services/firebase');
            await updateExecutiveSummaryVersionLabel(project.id, versionId, newLabel, type);
            
            if (type === 'text') {
                setReportHistory(prev => prev.map(v => v.id === versionId ? { ...v, label: newLabel } : v));
            } else {
                setInfographicHistory(prev => prev.map(v => v.id === versionId ? { ...v, label: newLabel } : v));
            }
        } catch (error) {
            console.error("Failed to update version label", error);
        }
    };

    const handleDownloadMarkdown = () => {
        if (!currentVersion) return;
        const blob = new Blob([currentVersion.content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name || 'Project'}_Summary_Report.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleCopyText = async () => {
        if (!currentVersion) return;
        try {
            await navigator.clipboard.writeText(currentVersion.content);
            setIsCopied(true);
            setTimeout(() => setIsCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy text: ', err);
        }
    };

    return {
        // State
        reportData, isLoading, viewMode, setViewMode, selectedModel, setSelectedModel, selectedInfographicModel, setSelectedInfographicModel,
        reportHistory, currentVersion, currentVersionId, setCurrentVersionId,
        infographicHistory, currentInfographicVersion, currentInfographicVersionId, setCurrentInfographicVersionId,
        isFullscreen, setIsFullscreen, isSaved, isGeneratingInfographic, generationStatus,
        isEditing, setIsEditing, editedContent, setEditedContent, isCopied, setIsCopied,
        isEditingInfographic, setIsEditingInfographic, editedInfographicContent, setEditedInfographicContent,
        prompt1, setPrompt1, prompt2, setPrompt2, prompt3, setPrompt3, 
        
        // Handlers
        fetchToplineData, handleGenerateTextReport, handleGenerateInfographic, handleSavePrompts, handleDeleteVersion, handleSaveEdit, handleImportVersion, handleDownloadMarkdown, handleCopyText, handleUpdateVersionLabel
    };
};
