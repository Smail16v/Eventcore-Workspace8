import { useState, useMemo } from 'react';
import { SurveyResponse, FilterState, QuestionDef } from '../types';
import { buildPopulation } from '../services/populationService';

export const usePopulationFilters = (enrichedResponses: SurveyResponse[]) => {
    const [filters, setFilters] = useState<FilterState>({});

    const handleToggleFilter = (questionId: string, value: string) => {
        setFilters(prev => {
            const current = prev[questionId] || [];
            if (current.includes(value)) {
                const next = current.filter(v => v !== value);
                if (next.length === 0) {
                    const { [questionId]: _, ...rest } = prev;
                    return rest;
                }
                return { ...prev, [questionId]: next };
            }
            return { ...prev, [questionId]: [...current, value] };
        });
    };

    const handleClearFilters = () => {
        setFilters({});
    };

    // 2. Authoritative Population Logic (Refactored for Cross-Filtering)
    const filterDefinitions = useMemo(() => {
        const sampleRow = enrichedResponses.length > 0 ? Object.keys(enrichedResponses[0]) : [];
        const columnMap: Record<string, string[]> = {};
        
        Object.keys(filters).forEach(qId => {
            columnMap[qId] = sampleRow.filter(k => k === qId || k.startsWith(qId + '_'));
        });

        return (Object.entries(filters) as [string, string[]][]).map(([qId, selectedValues]) => {
            const func = (row: SurveyResponse) => {
                if (selectedValues.length === 0) return true;
                const relevantKeys = columnMap[qId] || [qId];
                return relevantKeys.some(key => {
                    const val = row[key];
                    if (!val) return false;
                    const parts = val.split(';').map((p: string) => p.trim());
                    return selectedValues.some(sv => parts.includes(sv));
                });
            };
            return { id: qId, func };
        });
    }, [filters, enrichedResponses]);

    // Global Population (All filters applied) - For Topline Summary
    const globalPopulation = useMemo(() => 
        buildPopulation(enrichedResponses, filterDefinitions.map(f => f.func)), 
        [enrichedResponses, filterDefinitions]
    );

    const getPopulationForQuestion = (questionId: string) => {
        if (!filters[questionId] || filters[questionId].length === 0) {
            return globalPopulation;
        }
        const funcs = filterDefinitions.filter(f => f.id !== questionId).map(f => f.func);
        return buildPopulation(enrichedResponses, funcs);
    };

    return {
        filters,
        handleToggleFilter,
        handleClearFilters,
        globalPopulation,
        getPopulationForQuestion
    };
};
