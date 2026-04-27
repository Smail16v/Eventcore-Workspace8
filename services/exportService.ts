
import JSZip from 'jszip';
import { Project, QuestionDef, SurveyResponse, MeansTable } from '../types';
import { calculateMean } from './analytics';
import { escapeCSV, isPIISafe, aggregateResponses } from './exportHelpers';
import { processGeoData, processRankingData, processVerbatimData, processMatrixData, processStandardData } from './exportProcessors';

export const downloadAllSchemas = async (projects: Project[]): Promise<void> => {
    const zip = new JSZip();
    let hasFiles = false;

    for (const project of projects) {
        if (!project.schemaUrl) continue;

        try {
            const res = await fetch(project.schemaUrl);
            if (!res.ok) continue;

            const csvText = await res.text();
            
            // Format: [ProjectName]_[Year]_[EventType]_schema.csv
            const cleanName = (project.name || 'Unnamed').replace(/[^a-zA-Z0-9]/g, '_');
            const cleanYear = (project.year || 'Unknown').replace(/[^a-zA-Z0-9]/g, '_');
            const cleanEventType = project.eventType ? project.eventType.replace(/[^a-zA-Z0-9]/g, '_') : '';

            const parts = [cleanName, cleanYear];
            if (cleanEventType) {
                parts.push(cleanEventType);
            }
            
            const fileName = `${parts.join('_')}_schema.csv`;
            
            zip.file(fileName, csvText);
            hasFiles = true;
        } catch (error) {
            console.error(`Failed to fetch schema for project ${project.name}:`, error);
        }
    }

    if (!hasFiles) {
        alert("No schemas found to download.");
        return;
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `Eventcore_All_Schemas.zip`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

export const generateToplineReportData = async (
  project: Project,
  questions: QuestionDef[],
  data: SurveyResponse[],
  meansTable: MeansTable = {},
  verbatimMode: 'raw' | 'summary' = 'summary',
  isLight: boolean = false,
  isExecutive: boolean = false
): Promise<string[][]> => {
  const rows: string[][] = [];
  // 1. Header Information
  rows.push(['Report:', isExecutive ? 'Summary Report' : (isLight ? 'Survey Topline Report (Light)' : 'Survey Topline Report')]);
  rows.push(['Event:', project.name]);
  rows.push(['Year:', project.year]);
  rows.push(['Dates:', project.metrics?.dateRange || project.dates]);
  
  if (!isExecutive) {
      rows.push(['Total Respondents:', `n=${data.length.toLocaleString()}`]);
      if (!isLight) {
          rows.push(['Avg Duration:', project.metrics?.avgDuration || '-']);
          rows.push(['Engagement:', project.metrics?.engagement || '-']);
      }
  }
  rows.push([]);
  // 2. Question Processing Loop
  for (const q of questions) {
    if (q.type.toLowerCase() === 'info') continue;
    if (isExecutive && !q.id) continue;
    if (!isPIISafe(q)) continue;
    // Data Aggregation
    let { counts, validResponses, baseN } = aggregateResponses(q, data);
    const rule = meansTable?.[q.id];
    const meanVal = rule ? calculateMean(counts, rule) : null;
    if (isExecutive && baseN === 0) continue;
    // NPS Calculation Block (Same logic)
    let npsScore = null;
    if (rule?.protocol === 'nps' || (q.text.toLowerCase().includes('recommend') && q.choices?.some(c=>c.includes('10')))) {
        let promoter = 0, passive = 0, detractor = 0, totalNps = 0;
        Object.entries(counts).forEach(([label, count]) => {
            let val = (rule?.weights && typeof rule.weights[label] === 'number') ? rule.weights[label] : parseInt(label.match(/^(\d+)/)?.[1] || '');
            if (!isNaN(val as number)) {
                totalNps += count;
                if ((val as number) >= 9) promoter += count;
                else if ((val as number) >= 7) passive += count;
                else detractor += count;
            }
        });
        if (totalNps > 0) npsScore = Math.round((promoter / totalNps) * 100) - Math.round((detractor / totalNps) * 100);
    }
    // Question Header Formatting
    if (!isLight && !isExecutive) rows.push(['------------------------------------------------']);
    else rows.push([]);
    const questionLabel = rule?.questionLabel || '';
    if (isExecutive) {
        let text = questionLabel ? `${q.id} - ${questionLabel}` : q.id;
        if (meanVal) text += ` - Mean ${meanVal}`;
        else if (npsScore !== null) text += ` - NPS ${npsScore > 0 ? '+' : ''}${npsScore}`;
        rows.push([text]);
    } else {
        if (questionLabel) rows.push(['Question Label:', questionLabel]);
        rows.push([q.id, q.text]);
        if (!isLight) {
            const metaRow = [`Base: ${baseN}`];
            if (meanVal) metaRow.push(`Mean: ${meanVal}`);
            if (npsScore !== null) metaRow.push(`NPS Score: ${npsScore > 0 ? '+' : ''}${npsScore}`);
            rows.push(metaRow, []);
        }
    }
    // Process Specific Formats
    const lowerText = q.text.toLowerCase();
    const isGeo = lowerText.includes('zip') || lowerText.includes('postal') || lowerText.includes('post code');
    
    if (isGeo) counts = await processGeoData(counts);
    let specificRows: string[][] = [];
    if ((lowerText.includes('rank') || lowerText.includes('order of preference')) && !q.type.toLowerCase().includes('matrix')) {
        specificRows = processRankingData(q, validResponses, isExecutive, isLight);
    } 
    else if ((q.type.toLowerCase().includes('verbatim') || q.type.toLowerCase().includes('text') || q.id.includes('_TEXT')) && !isGeo) {
        specificRows = await processVerbatimData(q, project, validResponses, verbatimMode, isExecutive, isLight);
    } 
    else if (q.type.toLowerCase().includes('matrix')) {
        specificRows = processMatrixData(q, data, rule, isExecutive, isLight);
    } 
    else {
        specificRows = processStandardData(q, counts, baseN, meanVal, npsScore, isExecutive, isLight);
    }
    rows.push(...specificRows);
    if (!isLight) rows.push([]);
  }
  return rows;
};

export const generateToplineCSV = async (
  project: Project,
  questions: QuestionDef[],
  data: SurveyResponse[],
  meansTable: MeansTable = {},
  verbatimMode: 'raw' | 'summary' = 'summary',
  isLight: boolean = false
): Promise<void> => {
  const rows = await generateToplineReportData(project, questions, data, meansTable, verbatimMode, isLight);
  const csvContent = "\uFEFF" + rows.map(r => r.map(escapeCSV).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  
  const timestamp = new Date().toISOString().split('T')[0];
  const suffix = isLight ? 'Light' : (verbatimMode === 'raw' ? 'RawData' : 'Summary');
  link.setAttribute("href", url);
  link.setAttribute("download", `Topline_${project.name.replace(/[^a-z0-9]/gi, '_')}_${suffix}_${timestamp}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
