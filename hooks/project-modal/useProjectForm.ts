import { useState, useEffect } from 'react';
import { Project } from '../../types';
import { analyzeEventContext } from '../../services/geminiService';

export const useProjectForm = (project: Project | null, allProjects: Project[]) => {
    const [formData, setFormData] = useState<Partial<Project>>({
        name: '',
        venue: '',
        location: '',
        country: '',
        dates: '',
        year: new Date().getFullYear().toString(),
        promoter: '',
        prizeInfo: '',
        eventType: 'Other',
        syncSettings: {
            autoSyncEnabled: true,
            isMasterProject: false,
            subProjectMappings: []
        }
    });
    const [autoFillTerm, setAutoFillTerm] = useState('');
    const [analyzing, setAnalyzing] = useState(false);
    const [detectedCsvKeywords, setDetectedCsvKeywords] = useState<string[]>([]);
    const [isScanningCsv, setIsScanningCsv] = useState(false);

    useEffect(() => {
        if (project) {
            setFormData({
                name: project.name || '',
                venue: project.venue || '',
                location: project.location || '',
                country: project.country || '',
                dates: project.dates || '',
                year: project.year || '',
                promoter: project.promoter || '',
                prizeInfo: project.prizeInfo || '',
                eventType: project.eventType || 'Other',
                syncSettings: project.syncSettings || undefined
            });
        }
    }, [project]);

    const handleAutoFill = async () => {
        const term = autoFillTerm || `${formData.name} ${formData.venue} ${formData.year}`;
        if (!term.trim()) return;
        
        setAnalyzing(true);
        try {
            const result = await analyzeEventContext(term);
            setFormData(prev => ({ ...prev, ...result }));
        } catch (e) {
            console.error(e);
        } finally {
            setAnalyzing(false);
        }
    };

    return {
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
    };
};
