import { useState, useEffect, useMemo } from 'react';
import { Project, QuestionDef, SurveyResponse } from '../types';
import { parseSchemaCsv, parseResponsesCsv, normalizeData, detectGeoColumns } from '../services/parser';

export const SURVEY_DAY_ID = 'SURVEY_DAY_VIRTUAL';
export const TIME_OF_DAY_ID = 'TIME_OF_DAY_VIRTUAL';

export const loadProjectDataAsync = async (project: Project) => {
    if (!project.schemaUrl || !project.responsesUrl) {
        return { questions: [], rawResponses: [], normalizedResponses: [] };
    }

    const [schemaRes, responsesRes] = await Promise.all([
        fetch(project.schemaUrl),
        fetch(project.responsesUrl)
    ]);

    const [schemaText, responsesText] = await Promise.all([
        schemaRes.text(),
        responsesRes.text()
    ]);

    const parsedQuestions = await parseSchemaCsv(schemaText);
    const parsedResponses = await parseResponsesCsv(responsesText);

    const metadataCandidates = ['TournamentName', 'DayAttended'];
    const metadataQuestions: QuestionDef[] = [];
    
    if (parsedResponses.length > 0) {
        const headers = Object.keys(parsedResponses[0]);
        metadataCandidates.forEach(field => {
            const match = headers.find(h => h.toLowerCase() === field.toLowerCase());
            if (match) {
                if (!parsedQuestions.some(q => q.id === match)) {
                    metadataQuestions.push({
                        id: match,
                        originalId: match,
                        text: field === 'TournamentName' ? 'Tournament Name' : (field === 'DayAttended' ? 'Day Attended' : field),
                        type: 'Single',
                        choices: [],
                        block: 'METADATA_RAW'
                    });
                }
            }
        });
    }

    const { questions: geoQuestions } = detectGeoColumns(parsedResponses, parsedQuestions);
    if (geoQuestions.length > 0 && project.metrics?.geoClusters) {
        geoQuestions[0].stats = {
            ...geoQuestions[0].stats,
            geoData: project.metrics.geoClusters
        } as any;
    }

    const combinedQuestions = [...parsedQuestions, ...metadataQuestions, ...geoQuestions];
    const normalized = normalizeData(parsedResponses, combinedQuestions);

    return { questions: combinedQuestions, rawResponses: parsedResponses, normalizedResponses: normalized };
};

export const enrichProjectData = (project: Project, normalizedResponses: SurveyResponse[]) => {
    if (normalizedResponses.length === 0) return { enrichedResponses: [], surveyDayQuestion: null, timeOfDayQuestion: null };

    const firstRow = normalizedResponses[0];
    
    const dayAttendedKey = Object.keys(firstRow).find(k => k.toLowerCase() === 'dayattended');
    
    const timeKey = Object.keys(firstRow).find(k => {
        const kl = k.toLowerCase();
        return kl === 'startdate' || kl === 'recordeddate' || kl === 'taketime' || 
               kl === 'enddate' || kl === 'finished' || kl === 'timestamp' || 
               kl === 'date' || kl === 'time';
    });

    const sourceKey = dayAttendedKey || timeKey;
    const isDayAttended = !!dayAttendedKey;
    
    if (!sourceKey) return { enrichedResponses: normalizedResponses, surveyDayQuestion: null, timeOfDayQuestion: null };

    const formatDate = (val: string) => {
        const d = new Date(val);
        if (isNaN(d.getTime())) return val; 
        
        const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
        const month = d.toLocaleDateString('en-US', { month: 'short' });
        const day = d.getDate();
        const monthClean = month === 'Sep' ? 'Sept' : month;
        
        return `${weekday}, ${monthClean} ${day}`;
    };

    const dateToValueMap = new Map<string, { label: string, sort: number, earliestDate: Date | null }>();
    
    // 1. Strict chronological ordering for plain text days
    const dayOrder: Record<string, number> = {
        'monday': 1, 'tuesday': 2, 'wednesday': 3, 'thursday': 4, 
        'friday': 5, 'saturday': 6, 'sunday': 7
    };

    normalizedResponses.forEach(row => {
        const rawVal = row[sourceKey];
        if (!rawVal) return;
        
        const label = formatDate(rawVal);
        
        // Capture the exact timestamp they submitted the survey to help guess the date later
        let rowDate: Date | null = null;
        if (timeKey && row[timeKey]) {
            const d = new Date(row[timeKey]);
            if (!isNaN(d.getTime())) {
                rowDate = d;
            }
        }

        if (!dateToValueMap.has(label)) {
            let sortKey = 0;
            const d = new Date(rawVal);
            if (!isNaN(d.getTime())) {
                sortKey = d.getTime();
            } else {
                const lowerVal = String(rawVal).toLowerCase().trim();
                if (dayOrder[lowerVal]) {
                    sortKey = dayOrder[lowerVal];
                } else {
                    sortKey = label.charCodeAt(0);
                }
            }
            dateToValueMap.set(label, { label, sort: sortKey, earliestDate: rowDate });
        } else {
            // Keep track of the earliest submission for this specific day
            const existing = dateToValueMap.get(label)!;
            if (rowDate && (!existing.earliestDate || rowDate < existing.earliestDate)) {
                existing.earliestDate = rowDate;
            }
        }
    });

    const sortedDateEntries = Array.from(dateToValueMap.values()).sort((a, b) => a.sort - b.sort);
    
    const labelToDayMap = new Map<string, string>();
    sortedDateEntries.forEach((entry, index) => {
        let displayLabel = entry.label;
        
        // 2. Intelligent Date Recovery: Attach the calendar date to the plain text day
        if (isDayAttended && entry.earliestDate && !displayLabel.includes(',')) {
            let targetDate = new Date(entry.earliestDate.getTime());
            const targetDayName = entry.label.toLowerCase().trim();
            
            if (dayOrder[targetDayName]) {
                // Step backwards until the calendar day matches the attended day
                for (let i = 0; i < 7; i++) {
                    const checkDay = targetDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
                    if (checkDay === targetDayName) {
                        break; 
                    }
                    targetDate.setDate(targetDate.getDate() - 1);
                }
                const month = targetDate.toLocaleDateString('en-US', { month: 'short' });
                const day = targetDate.getDate();
                const monthClean = month === 'Sep' ? 'Sept' : month;
                displayLabel = `${entry.label}, ${monthClean} ${day}`;
            } 
            // NEW LOGIC: Catch raw "Day 1", "Day 2" inputs and force the Arnold Palmer layout
            else if (targetDayName.startsWith('day ')) {
                const weekday = targetDate.toLocaleDateString('en-US', { weekday: 'long' });
                const month = targetDate.toLocaleDateString('en-US', { month: 'short' });
                const day = targetDate.getDate();
                const monthClean = month === 'Sep' ? 'Sept' : month;
                // Formats raw "Day 1" into "Day 1 (Sunday, Mar 15)"
                displayLabel = `${entry.label} (${weekday}, ${monthClean} ${day})`;
            }
        }

        if (displayLabel.toLowerCase().startsWith('day ')) {
            labelToDayMap.set(entry.label, displayLabel);
        } else {
            labelToDayMap.set(entry.label, `Day ${index + 1} (${displayLabel})`);
        }
    });
    
    let hasTimeOfDay = false;
    let middayHours = 13;
    let middayMinutes = 0;
    if (project.middayTime && timeKey) {
        const parts = project.middayTime.split(':');
        if (parts.length >= 2) {
            middayHours = parseInt(parts[0], 10);
            middayMinutes = parseInt(parts[1], 10);
            if (!isNaN(middayHours) && !isNaN(middayMinutes)) {
                hasTimeOfDay = true;
            }
        }
    }

    const enriched = normalizedResponses.map(row => {
        const rawVal = row[sourceKey];
        const enrichedRow = { ...row };
        
        if (!rawVal) {
            enrichedRow[SURVEY_DAY_ID] = 'Unknown';
        } else {
            const label = formatDate(rawVal);
            enrichedRow[SURVEY_DAY_ID] = labelToDayMap.get(label) || label;
        }

        if (hasTimeOfDay && timeKey) {
            const timeVal = row[timeKey];
            if (timeVal) {
                const d = new Date(timeVal);
                if (!isNaN(d.getTime())) {
                    const hours = d.getHours();
                    const minutes = d.getMinutes();
                    const isMidday = hours < middayHours || (hours === middayHours && minutes < middayMinutes);
                    enrichedRow[TIME_OF_DAY_ID] = isMidday ? 'Midday' : 'End of Day';
                } else {
                    enrichedRow[TIME_OF_DAY_ID] = 'Unknown';
                }
            } else {
                enrichedRow[TIME_OF_DAY_ID] = 'Unknown';
            }
        }

        return enrichedRow;
    });

    const sortedLabels = sortedDateEntries.map(v => labelToDayMap.get(v.label) || v.label);

    const question: QuestionDef = {
        id: SURVEY_DAY_ID,
        originalId: SURVEY_DAY_ID,
        text: 'Survey Day', // <--- FIX: Hardcoded clean card name
        type: 'Single',
        choices: sortedLabels,
        block: 'DIMENSIONS'
    };

    let timeOfDayQuestionDef: QuestionDef | null = null;
    if (hasTimeOfDay) {
        timeOfDayQuestionDef = {
            id: TIME_OF_DAY_ID,
            originalId: TIME_OF_DAY_ID,
            text: 'Time of Day', // <--- FIX: Hardcoded clean card name
            type: 'Single',
            choices: ['Midday', 'End of Day'],
            block: 'DIMENSIONS'
        };
    }

    return { enrichedResponses: enriched, surveyDayQuestion: question, timeOfDayQuestion: timeOfDayQuestionDef };
};

export const useProjectData = (project: Project) => {
    const [loading, setLoading] = useState(true);
    const [questions, setQuestions] = useState<QuestionDef[]>([]);
    const [rawResponses, setRawResponses] = useState<any[]>([]);
    const [normalizedResponses, setNormalizedResponses] = useState<SurveyResponse[]>([]);

    useEffect(() => {
        const loadProjectData = async () => {
            try {
                setLoading(true);
                const data = await loadProjectDataAsync(project);
                setQuestions(data.questions);
                setRawResponses(data.rawResponses);
                setNormalizedResponses(data.normalizedResponses);
            } catch (error) {
                console.error("Failed to load project data:", error);
            } finally {
                setLoading(false);
            }
        };

        loadProjectData();
    }, [project.id, project.schemaUrl, project.responsesUrl]);

    const { enrichedResponses, surveyDayQuestion, timeOfDayQuestion } = useMemo(() => {
        return enrichProjectData(project, normalizedResponses);
    }, [normalizedResponses, project.middayTime]);

    return {
        loading,
        questions,
        rawResponses,
        normalizedResponses,
        enrichedResponses,
        surveyDayQuestion,
        timeOfDayQuestion
    };
};
