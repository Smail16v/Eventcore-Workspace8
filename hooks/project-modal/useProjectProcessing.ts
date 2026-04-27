import { useState, useEffect } from 'react';
import { Project, QuestionDef, MeansTable } from '../../types';
import { parseSchemaCsv, parseResponsesCsv, detectGeoColumns } from '../../services/parser';
import { processSchemaForMeans } from '../../services/schemaProcessorService';
import { processProjectZipCodes } from '../../services/geoService';

export const useProjectProcessing = (
    project: Project | null, 
    selectedFiles: { schema: File | null; responses: File | null },
    uploadedFiles: { schema: boolean; responses: boolean }
) => {
    const [isProcessingSchema, setIsProcessingSchema] = useState(false);
    const [schemaProgress, setSchemaProgress] = useState(0);
    const [isProcessingGeo, setIsProcessingGeo] = useState(false);
    const [parsedQuestions, setParsedQuestions] = useState<QuestionDef[]>([]);
    
    const [geoStats, setGeoStats] = useState<any>(null);
    const [geoClusters, setGeoClusters] = useState<any[] | null>(null);
    const [generatedMeans, setGeneratedMeans] = useState<MeansTable | null>(null);
    
    const [importMode, setImportMode] = useState<'manual' | 'qualtrics'>('manual');
    const [manualSource, setManualSource] = useState('Digivey Source');

    useEffect(() => {
        if (project) {
            if (project.metrics?.source) {
                setManualSource(project.metrics.source);
            }
            if (project.metrics?.geoStats) {
                setGeoStats(project.metrics.geoStats);
            }
            if (project.metrics?.geoClusters) {
                setGeoClusters(project.metrics.geoClusters);
            }
            if (project.meansTable) {
                setGeneratedMeans(project.meansTable);
            }
        }
    }, [project]);

    const clearGeoData = () => {
        setGeoStats(null);
        setGeoClusters(null);
    };

    const processSchema = async (file: File) => {
        setIsProcessingSchema(true);
        setSchemaProgress(0);
        try {
            const text = await file.text();
            const qDefs = await parseSchemaCsv(text);
            setParsedQuestions(qDefs);
            
            const means = await processSchemaForMeans(qDefs, (processed, total) => {
                const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
                setSchemaProgress(pct);
            });
            setGeneratedMeans(means);
        } catch (e) {
            console.error("Schema processing failed", e);
            alert("Failed to analyze schema protocols. Please check the file format.");
        } finally {
            setIsProcessingSchema(false);
        }
    };

    const handleManualAnalysis = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        
        let text = '';
        setIsProcessingSchema(true);
        setSchemaProgress(0);

        try {
            if (selectedFiles.schema) {
                text = await selectedFiles.schema.text();
            } else if (uploadedFiles.schema && project?.schemaUrl) {
                try {
                    const res = await fetch(project.schemaUrl);
                    if (res.ok) {
                        text = await res.text();
                    } else {
                        throw new Error("Failed to download existing schema");
                    }
                } catch (err) {
                    console.error(err);
                    alert("Could not download existing schema for analysis.");
                    setIsProcessingSchema(false);
                    return;
                }
            } else {
                setIsProcessingSchema(false);
                return;
            }

            const qDefs = await parseSchemaCsv(text);
            setParsedQuestions(qDefs);
            const means = await processSchemaForMeans(qDefs, (processed, total) => {
                const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
                setSchemaProgress(pct);
            });
            setGeneratedMeans(means);
        } catch (error) {
            console.error("Manual analysis failed", error);
            alert("Analysis failed.");
        } finally {
            setIsProcessingSchema(false);
        }
    };

    const handleGeoAnalysis = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsProcessingGeo(true);
        try {
            let data: any[] = [];
            let questions: any[] = [];
            
            if (selectedFiles.schema) {
                 const txt = await selectedFiles.schema.text();
                 questions = await parseSchemaCsv(txt);
            } else if (uploadedFiles.schema && project?.schemaUrl) {
                 try {
                     const res = await fetch(project.schemaUrl);
                     if (res.ok) {
                         const txt = await res.text();
                         questions = await parseSchemaCsv(txt);
                     }
                 } catch (err) {
                     console.warn("Failed to fetch existing schema", err);
                 }
            }

            if (selectedFiles.responses) {
                 const txt = await selectedFiles.responses.text();
                 data = await parseResponsesCsv(txt);
            } else if (uploadedFiles.responses && project?.responsesUrl) {
                 try {
                     const res = await fetch(project.responsesUrl);
                     if (res.ok) {
                         const txt = await res.text();
                         data = await parseResponsesCsv(txt);
                     }
                 } catch (err) {
                     console.warn("Failed to fetch existing responses", err);
                 }
            }

            if (data.length === 0) {
                alert("No response data available to analyze.");
                setIsProcessingGeo(false);
                return;
            }

            const { questions: geoQuestions } = detectGeoColumns(data, questions);
            if (geoQuestions.length === 0) {
                 alert("No Geographic columns (Lat/Lon or Zip/Postal) detected in the dataset.");
                 setIsProcessingGeo(false);
                 return;
            }

            const q = geoQuestions[0];
            if (q.stats?.geoData) {
                const { enrichGeoDataWithCache } = await import('../../services/geoService');
                const enriched = await enrichGeoDataWithCache(q.stats.geoData);
                setGeoClusters(enriched);
                setGeoStats({ cached: q.stats.total, total: q.stats.total, enriched: true });
            } else if (q.stats?.responses && q.stats.responses.length > 0) {
                const stats = await processProjectZipCodes(q.stats.responses);
                setGeoStats(stats);
            } else {
                 alert("Columns found but no valid codes extracted.");
                 setIsProcessingGeo(false);
                 return;
            }

        } catch (error) {
            console.error("Geo analysis failed", error);
            alert("Analysis failed.");
        } finally {
            setIsProcessingGeo(false);
        }
    };

    return {
        isProcessingSchema,
        schemaProgress,
        isProcessingGeo,
        parsedQuestions,
        setParsedQuestions,
        geoStats,
        setGeoStats,
        geoClusters,
        setGeoClusters,
        generatedMeans,
        importMode,
        setImportMode,
        manualSource,
        setManualSource,
        clearGeoData,
        processSchema,
        handleManualAnalysis,
        handleGeoAnalysis
    };
};
