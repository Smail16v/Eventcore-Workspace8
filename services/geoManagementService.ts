import Papa from 'papaparse';
import { GoogleGenAI } from "@google/genai";
import { GeoRecord, normalizeCode, fetchFromFirebaseZipCollection } from './geoService';
import { safeStringify } from './ai';

// Initialize AI client lazily
let ai: GoogleGenAI | null = null;

const getAiClient = () => {
  if (!ai) {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.warn("Gemini API Key is missing!");
      throw new Error("Gemini API Key is not configured.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
};

export interface GeoConflict {
    id: string;
    existing: GeoRecord;
    incoming: Partial<GeoRecord>;
    diffFields: string[];
}

/**
 * Uses Gemini to map unknown CSV headers to our GeoRecord schema
 */
export const mapExternalHeaders = async (sampleData: any[]): Promise<Record<string, string>> => {
    const prompt = `
        Analyze these CSV row samples and map the headers to our GeoRecord keys: 
        id (zip/postal code), city, province (State/Province), region (County/Region), country, lat, lng.
        
        Note: 'province' usually refers to the main state-level division (e.g., CA, NY, BC).
        
        Sample Data: ${safeStringify(sampleData)}
        
        Return ONLY a JSON object mapping CSV_HEADER -> SCHEMA_KEY.
        Example: { "PostCode": "id", "Town": "city", "State": "province" }
    `;
    try {
        const response = await getAiClient().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: { parts: [{ text: prompt }] },
            config: { responseMimeType: 'application/json' }
        });
        return JSON.parse(response.text || "{}");
    } catch (e) {
        console.error("Header mapping failed", e);
        return {};
    }
};

/**
 * Parses raw CSV rows into normalized GeoRecord objects (Memory Only - No Database Fetch)
 */
export const parseIncomingGeoData = (rawRows: any[], mapping: Record<string, string>): Map<string, Partial<GeoRecord>> => {
    const incomingRecords = new Map<string, Partial<GeoRecord>>();
    
    // Create lookup: Schema Key -> CSV Header
    const schemaToHeader: Record<string, string> = {};
    Object.entries(mapping).forEach(([header, key]) => {
        schemaToHeader[key] = header;
    });

    rawRows.forEach(row => {
        // Extract ID using mapped header
        const idHeader = schemaToHeader['id'];
        if (!idHeader) return;

        const id = normalizeCode(String(row[idHeader] || ''));
        if (id.length < 3) return;
        
        // Extract fields
        const getVal = (key: string) => {
            const h = schemaToHeader[key];
            return h ? row[h] : undefined;
        };

        const city = getVal('city') || '';
        const province = getVal('province') || getVal('state') || '';
        const region = getVal('region') || '';
        const country = getVal('country') || '';
        const latStr = getVal('lat');
        const lngStr = getVal('lng');

        const lat = latStr ? parseFloat(latStr) : 0;
        const lng = lngStr ? parseFloat(lngStr) : 0;

        // Ensure we have at least some data
        if (city || province || country || (lat !== 0 || lng !== 0)) {
            incomingRecords.set(id, {
                id,
                city,
                province,
                region,
                country,
                lat: isNaN(lat) ? 0 : lat,
                lng: isNaN(lng) ? 0 : lng
            });
        }
    });

    return incomingRecords;
};

/**
 * Diffs incoming data against the global cache.
 * Accepts the pre-parsed map from parseIncomingGeoData.
 */
export const generateGeoDiff = async (incomingRecords: Map<string, Partial<GeoRecord>>) => {
    const targetIds = Array.from(incomingRecords.keys());
    if (targetIds.length === 0) return { missing: [], conflicts: [] };

    // Fetch existing records from Firestore
    const existingMap = await fetchFromFirebaseZipCollection(targetIds);

    const missing: GeoRecord[] = [];
    const conflicts: GeoConflict[] = [];

    incomingRecords.forEach((incoming, id) => {
        const existing = existingMap[id];
        if (!existing) {
            // New Record (Safe to add)
            missing.push({
                id,
                city: incoming.city || '',
                province: incoming.province || '',
                region: incoming.region || '',
                country: incoming.country || '',
                lat: incoming.lat || 0,
                lng: incoming.lng || 0,
                source: 'maps', // Tagging as 'maps' implies authoritative external source
                lastUpdated: new Date().toISOString()
            } as GeoRecord);
        } else {
            // Check for Conflicts
            const diffs: string[] = [];
            
            // Helper to compare string fields loosely
            const isDiff = (a?: string, b?: string) => {
                const s1 = (a || '').trim().toLowerCase();
                const s2 = (b || '').trim().toLowerCase();
                return s1 !== s2 && s1 !== '' && s2 !== '';
            };

            if (isDiff(existing.city, incoming.city)) diffs.push('city');
            if (isDiff(existing.province, incoming.province)) diffs.push('province');
            if (isDiff(existing.country, incoming.country)) diffs.push('country');
            
            // Check coords if provided (non-zero)
            if (incoming.lat && incoming.lng) {
                const latDiff = Math.abs((existing.lat || 0) - incoming.lat);
                const lngDiff = Math.abs((existing.lng || 0) - incoming.lng);
                if (latDiff > 0.001 || lngDiff > 0.001) diffs.push('coordinates');
            }

            if (diffs.length > 0) {
                conflicts.push({ id, existing, incoming, diffFields: diffs });
            }
        }
    });

    return { missing, conflicts };
};