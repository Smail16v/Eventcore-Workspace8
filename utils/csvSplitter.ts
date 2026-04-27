import Papa from 'papaparse';

export const splitCsvForSubProjects = (
    masterCsvText: string,
    splitColumnName: string,
    subProjectMappings: { keyword: string; childProjectId: string }[]
): Record<string, File> => {
    const parsed = Papa.parse(masterCsvText, { header: false });
    const data = parsed.data as string[][];

    if (data.length < 4) return {}; // Needs headers + 2 Qualtrics metadata rows + data

    const headers = data[0];
    const colIndex = headers.findIndex(h => h && h.toLowerCase() === splitColumnName.toLowerCase());

    if (colIndex === -1) return {};

    // Initialize buckets with the header row
    const buckets: Record<string, string[][]> = {};
    subProjectMappings.forEach(mapping => {
        if (mapping.childProjectId) {
            buckets[mapping.childProjectId] = [headers];
        }
    });

    // Loop through data starting at row 3 (Index 3), skipping metadata (Index 1 & 2)
    for (let i = 3; i < data.length; i++) {
        const row = data[i];
        // Skip empty rows
        if (!row || (row.length === 1 && row[0] === "")) continue;

        const val = row[colIndex] ? String(row[colIndex]).toLowerCase() : "";

        // Route to the correct bucket based on keyword
        subProjectMappings.forEach(mapping => {
            if (mapping.keyword && mapping.childProjectId && val.includes(mapping.keyword.toLowerCase())) {
                buckets[mapping.childProjectId].push(row);
            }
        });
    }

    // Convert buckets back to CSV Files
    const files: Record<string, File> = {};
    for (const [projectId, rows] of Object.entries(buckets)) {
        if (rows.length > 1) { // Only if it contains data beyond the header
            const csvContent = Papa.unparse(rows);
            files[projectId] = new File([csvContent], `Responses_${projectId}.csv`, { type: 'text/csv' });
        }
    }

    return files;
};

export const extractCsvHeaders = (csvText: string): string[] => {
    const parsed = Papa.parse(csvText, { header: false, preview: 1 });
    const data = parsed.data as string[][];
    if (!data || data.length === 0) return [];
    return data[0].filter(h => h && h.trim() !== '');
};

export const extractUniqueValuesWithCounts = (csvText: string, columnName: string): { keyword: string, count: number }[] => {
    const parsed = Papa.parse(csvText, { header: false });
    const data = parsed.data as string[][];

    if (data.length < 4) return []; // Needs headers + metadata + data

    const headers = data[0];
    const colIndex = headers.findIndex(h => h && h.toLowerCase() === columnName.toLowerCase());

    if (colIndex === -1) return [];

    const counts = new Map<string, number>();

    // Start at index 3 to skip Qualtrics metadata
    for (let i = 3; i < data.length; i++) {
        const row = data[i];
        if (!row || row.length <= colIndex) continue;
        
        const val = row[colIndex];
        if (val && val.trim() !== '') {
            const cleanVal = val.trim();
            counts.set(cleanVal, (counts.get(cleanVal) || 0) + 1);
        }
    }

    return Array.from(counts.entries())
        .map(([keyword, count]) => ({ keyword, count }))
        .sort((a, b) => a.keyword.localeCompare(b.keyword));
};
