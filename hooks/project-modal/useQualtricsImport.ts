import { useState, useEffect } from 'react';
import { listSurveys, importSurveyData, QualtricsSurvey } from '../../services/qualtricsService';
import { Project } from '../../types';

export const useQualtricsImport = (isActive: boolean) => {
    const [surveys, setSurveys] = useState<QualtricsSurvey[]>([]);
    const [loadingSurveys, setLoadingSurveys] = useState(false);
    const [importing, setImporting] = useState(false);

    useEffect(() => {
        if (isActive && surveys.length === 0) {
            loadSurveys();
        }
    }, [isActive]);

    const loadSurveys = async () => {
        setLoadingSurveys(true);
        try {
            const list = await listSurveys();
            setSurveys(list);
        } catch (error) {
            console.error("Failed to load Qualtrics surveys", error);
        } finally {
            setLoadingSurveys(false);
        }
    };

    const executeImport = async (surveyId: string): Promise<{ metadata: Partial<Project>; schemaFile: File; responsesFile: File } | null> => {
        if (!surveyId) return null;

        setImporting(true);
        try {
            const surveyName = surveys.find(s => s.id === surveyId)?.name || 'Survey';
            const result = await importSurveyData(surveyId, surveyName);
            return result;
        } catch (error) {
            console.error("Failed to import survey", error);
            throw error;
        } finally {
            setImporting(false);
        }
    };

    return {
        surveys,
        loadingSurveys,
        importing,
        executeImport,
        refreshSurveys: loadSurveys
    };
};
