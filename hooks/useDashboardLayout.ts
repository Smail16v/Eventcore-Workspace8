import { useState, useEffect } from 'react';
import { CardLayoutConfig } from '../types';
import { saveProjectLayout } from '../services/firebase';

export const useDashboardLayout = (
    projectId: string | undefined, 
    initialConfig: Record<string, CardLayoutConfig> | undefined,
    isComparisonMode: boolean = false,
    comparisonGroupId?: string,
    saveComparisonLayout?: (groupId: string, config: Record<string, CardLayoutConfig>) => Promise<void>
) => {
    const [isLayoutMode, setIsLayoutMode] = useState(false);
    const [layoutConfig, setLayoutConfig] = useState<Record<string, CardLayoutConfig>>({});
    const [isSavingLayout, setIsSavingLayout] = useState(false);

    // Strictly reset state when swapping between Topline and Comparison tabs
    useEffect(() => {
        if (initialConfig) {
            setLayoutConfig(initialConfig);
        } else {
            setLayoutConfig({}); // Blank slate for new/empty comparisons
        }
        setIsLayoutMode(false); // Force exit layout mode on tab swap to prevent state bleeding
    }, [initialConfig, isComparisonMode]);

    const updateCardConfig = (qId: string, changes: Partial<CardLayoutConfig>) => {
        setLayoutConfig(prev => ({
            ...prev,
            [qId]: { ...(prev[qId] || { hidden: false, defaultView: 'table' }), ...changes }
        }));
    };

    const bulkUpdateCardConfigs = (updates: Record<string, Partial<CardLayoutConfig>>) => {
        setLayoutConfig(prev => {
            const next = { ...prev };
            Object.entries(updates).forEach(([qId, changes]) => {
                next[qId] = { ...(next[qId] || { hidden: false, defaultView: 'table' }), ...changes };
            });
            return next;
        });
    };

    const handleSaveLayout = async () => {
        if (isComparisonMode) {
            if (!comparisonGroupId || !saveComparisonLayout) {
                alert("Please save this Comparison Group first before editing its layout.");
                setIsLayoutMode(false);
                return;
            }
            setIsSavingLayout(true);
            try {
                await saveComparisonLayout(comparisonGroupId, layoutConfig);
                setIsLayoutMode(false);
            } catch (e) {
                alert("Failed to save comparison layout.");
            } finally {
                setIsSavingLayout(false);
            }
        } else {
            if (!projectId) return;
            setIsSavingLayout(true);
            try {
                await saveProjectLayout(projectId, layoutConfig);
                setIsLayoutMode(false);
            } catch (e) {
                alert("Failed to save layout.");
            } finally {
                setIsSavingLayout(false);
            }
        }
    };

    return {
        isLayoutMode,
        setIsLayoutMode,
        layoutConfig,
        isSavingLayout,
        updateCardConfig,
        bulkUpdateCardConfigs,
        handleSaveLayout
    };
};
