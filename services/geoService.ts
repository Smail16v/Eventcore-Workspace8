
import { 
  collection, 
  getDocs, 
  query, 
  where, 
  documentId, 
  writeBatch, 
  doc,
  limit,
  startAfter,
  orderBy
} from './firebase';
import { GoogleGenAI } from "@google/genai";
import { db } from './firebase';
import { safeStringify, withRetry } from './ai';

// Initialize AI client lazily
let ai: GoogleGenAI | null = null;

const getAiClient = () => {
  if (!ai) {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.VITE_API_KEY;
    if (!apiKey) {
      console.warn("Gemini API Key is missing!");
      throw new Error("Gemini API Key is not configured.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
};

export interface GeoRecord {
  id: string; // The normalized ZIP/Postal code (Document ID)
  city: string;
  region: string; // Renamed from state to match schema (Region/State/County)
  province: string; // Added to match schema
  country: string;
  lat: number;
  lng: number;
  source: 'cache' | 'gemini' | 'maps';
  lastUpdated: string; // ISO Date String
}

export interface GeoProcessResult {
  totalChecked: number;
  updated: number;
  cached: number;
  unknown: number;
  unknownList: string[];
  writeError?: boolean;
}

/**
 * Normalizes ZIP/Postal codes: removes spaces, uppercase.
 * Handles US Zip Code padding (3-4 digits -> 5 digits with leading zeros).
 */
export const normalizeCode = (code: string) => {
  let clean = code.trim().replace(/\s+/g, '').toUpperCase();
  // Standardize US Zip Codes (pad 3-4 digits to 5)
  if (/^\d{3,4}$/.test(clean)) {
      clean = clean.padStart(5, '0');
  }
  return clean;
};

// Helper for delays
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Fetches existing geo records from Firestore in batches.
 */
export const fetchFromFirebaseZipCollection = async (codes: string[]): Promise<Record<string, GeoRecord>> => {
  const results: Record<string, GeoRecord> = {};
  const uniqueCodes = Array.from(new Set(codes.map(normalizeCode)));
  
  // Firestore 'in' query limit is 30
  const CHUNK_SIZE = 30;
  
  for (let i = 0; i < uniqueCodes.length; i += CHUNK_SIZE) {
    const chunk = uniqueCodes.slice(i, i + CHUNK_SIZE);
    if (chunk.length === 0) continue;

    try {
      const q = query(collection(db, 'ZipCodeData'), where(documentId(), 'in', chunk));
      const snapshot = await getDocs(q);
      snapshot.forEach((doc: any) => {
        results[doc.id] = doc.data() as GeoRecord;
      });
    } catch (e) {
      console.warn("Error fetching ZipCodeData cache (Permissions?):", e);
      // Return empty if permission denied, treating everything as a cache miss
    }
  }
  
  return results;
};

export const fetchAllGeoRecords = async (limitCount = 200): Promise<GeoRecord[]> => {
  try {
    // If limit is small, just do one query
    if (limitCount <= 10000) {
        const q = query(collection(db, 'ZipCodeData'), limit(limitCount));
        const snapshot = await getDocs(q);
        return snapshot.docs.map((doc: any) => doc.data() as GeoRecord);
    }

    // Otherwise, fetch in batches
    let allRecords: GeoRecord[] = [];
    let lastDoc = null;
    const BATCH_SIZE = 5000; // Safe batch size
    
    while (allRecords.length < limitCount) {
        let q;
        const remaining = limitCount - allRecords.length;
        const currentLimit = Math.min(remaining, BATCH_SIZE);

        if (lastDoc) {
            // Using documentId() for ordering is efficient for full collection scans
            q = query(collection(db, 'ZipCodeData'), orderBy(documentId()), startAfter(lastDoc), limit(currentLimit));
        } else {
            q = query(collection(db, 'ZipCodeData'), orderBy(documentId()), limit(currentLimit));
        }

        const snapshot: any = await getDocs(q);
        if (snapshot.empty) break;

        const records = snapshot.docs.map((doc: any) => doc.data() as GeoRecord);
        allRecords = [...allRecords, ...records];
        lastDoc = snapshot.docs[snapshot.docs.length - 1];

        if (records.length < currentLimit) break; // End of collection
    }
    
    return allRecords;
  } catch (e) {
    console.error("Error fetching all geo records:", e);
    return [];
  }
};

/**
 * Tier 1: Resolves a single code using Google Maps Geocoding API
 */
const resolveWithGoogleMaps = async (code: string): Promise<Partial<GeoRecord> | null> => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) return null;

  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(code)}&key=${apiKey}`
    );
    const data = await response.json();

    if (data.status === 'OK' && data.results.length > 0) {
      const result = data.results[0];
      const components = result.address_components;

      const getComp = (type: string) => 
        components.find((c: any) => c.types.includes(type))?.short_name || "";

      // Map Maps components to GeoRecord fields
      const city = getComp('locality') || getComp('sublocality') || getComp('postal_town');
      const province = getComp('administrative_area_level_1'); // State/Province
      const region = getComp('administrative_area_level_2'); // County/Region
      const country = getComp('country');

      return {
        city,
        province,
        region,
        country,
        lat: result.geometry.location.lat,
        lng: result.geometry.location.lng,
        source: 'maps',
        lastUpdated: new Date().toISOString()
      };
    }
    return null;
  } catch (e) {
    console.error("Google Maps Geocoding failed", e);
    return null;
  }
};

/**
 * Uses Gemini to resolve a batch of ZIP codes to Lat/Lng/City.
 * This acts as our "Geocoding API" fallback (Secondary Resolution Pipeline).
 */
const resolveBatchWithGemini = async (codes: string[]): Promise<GeoRecord[]> => {
  if (codes.length === 0) return [];

  const prompt = `
    Task: Geocode the following ZIP/Postal codes.
    Output: A JSON array of objects.
    Each object must have:
    - id: The input code (String)
    - city: Full city name (String)
    - region: County or Region name (String)
    - province: State or Province code (String)
    - country: Country Code 2-letter (String, e.g. US, CA, UK)
    - lat: Latitude (Number)
    - lng: Longitude (Number)

    If a code is invalid, exclude it from the array.
    
    Input Codes:
    ${safeStringify(codes)}
  `;

  try {
    const response = await getAiClient().models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts: [{ text: prompt }] },
      config: { responseMimeType: 'application/json' }
    });

    const raw = JSON.parse(response.text || "[]");
    return raw.map((r: any) => ({
      id: normalizeCode(r.id),
      city: r.city,
      region: r.region || r.state, // Fallback
      province: r.province || r.state,
      country: r.country,
      lat: r.lat,
      lng: r.lng,
      source: 'gemini',
      lastUpdated: new Date().toISOString()
    }));
  } catch (e: any) {
    // Check for rate limit errors (429) and propagate them for the retry logic
    if (
        e.message?.includes('429') || 
        e.status === 429 || 
        String(e).includes('RESOURCE_EXHAUSTED')
    ) {
        throw e;
    }
    console.error("Gemini Geocoding failed", e);
    return [];
  }
};

/**
 * Persists new records to Firestore. Returns the count of successfully saved records.
 */
export const saveToFirebaseZipCollection = async (records: GeoRecord[]): Promise<number> => {
  if (records.length === 0) return 0;
  
  // Firestore batch limit is 500
  const BATCH_LIMIT = 400;
  let savedCount = 0;
  
  for (let i = 0; i < records.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    const chunk = records.slice(i, i + BATCH_LIMIT);
    
    chunk.forEach(rec => {
      const ref = doc(db, 'ZipCodeData', rec.id);
      batch.set(ref, rec);
    });
    
    try {
      await batch.commit();
      savedCount += chunk.length;
    } catch (e) {
      console.error("Failed to commit ZipCodeData batch", e);
      // If one batch fails due to permissions, subsequent ones will too. Stop here.
      break;
    }
  }
  return savedCount;
};

/**
 * Uses Gemini to reverse geocode Lat/Lng to City/Province/Country/Zip.
 */
export const reverseGeocodeWithGemini = async (lat: number, lng: number): Promise<Partial<GeoRecord> | null> => {
  const prompt = `
    Task: Reverse geocode the following coordinates.
    Input: Lat: ${lat}, Lng: ${lng}
    Output: A JSON object with:
    - id: Zip/Postal code (String, or "Unknown" if none)
    - city: Full city name (String)
    - region: County or Region name (String)
    - province: State or Province code (String)
    - country: Country Code 2-letter (String, e.g. US, CA, UK)
    - lat: Latitude (Number)
    - lng: Longitude (Number)
    
    If data is not found, return null.
  `;
  
  try {
    const response = await withRetry(() => getAiClient().models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts: [{ text: prompt }] },
      config: { responseMimeType: 'application/json' }
    }));

    const result = JSON.parse(response.text || "{}");
    if (!result || !result.city) return null;

    return {
      id: normalizeCode(result.id || "UNKNOWN"),
      city: result.city,
      region: result.region,
      province: result.province,
      country: result.country,
      lat: lat,
      lng: lng,
      source: 'gemini',
      lastUpdated: new Date().toISOString()
    };
  } catch (e) {
    console.error("Gemini Reverse Geocoding failed", e);
    return null;
  }
};

/**
 * Enriches raw Lat/Lon data with City/Province/Country using the ZipCodeData cache.
 * This should be called during the project save/enrichment phase, NOT during render.
 */
export const enrichGeoDataWithCache = async (geoData: {lat: number, lon: number}[]): Promise<any[]> => {
  if (!geoData || geoData.length === 0) return [];
  
  try {
    // Fetch the full cache (up to 50k records) ONCE during enrichment
    const dbRecords = await fetchAllGeoRecords(50000);
    
    const results = [];
    for (const p of geoData) {
      let city = "Unknown", province = "Unknown", country = "US";
      let zipCode = "Unknown";
      
      if (dbRecords.length > 0) {
          let minDist = Infinity, closest = null;
          for (const rec of dbRecords) {
              // Simple Euclidean distance for fast nearest-neighbor approximation
              const dist = Math.pow(p.lat - rec.lat, 2) + Math.pow(p.lon - rec.lng, 2);
              if (dist < minDist) { minDist = dist; closest = rec; }
          }
          // If within reasonable distance (~0.8 degrees squared)
          if (closest && minDist < 0.8) {
              city = closest.city || "Unknown";
              province = closest.province || "Unknown";
              country = closest.country || "US";
              zipCode = closest.id;
          }
      }
      
      // If still Unknown, use Gemini to find it
      if (city === "Unknown" || province === "Unknown") {
          const resolved = await reverseGeocodeWithGemini(p.lat, p.lon);
          if (resolved) {
              city = resolved.city || "Unknown";
              province = resolved.province || "Unknown";
              country = resolved.country || "US";
              zipCode = resolved.id || "Unknown";
              
              // Save new record to Firestore
              if (zipCode !== "Unknown") {
                  await saveToFirebaseZipCollection([{
                      ...resolved,
                      id: zipCode,
                      source: 'gemini',
                      lastUpdated: new Date().toISOString()
                  } as GeoRecord]);
              }
          }
          // Add a small delay to avoid rate limits
          await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      results.push({ ...p, city, province, country });
    }
    return results;
  } catch (e) {
    console.error("Failed to enrich geo data", e);
    return geoData; // Return original if it fails
  }
};

/**
 * Main Orchestrator
 */
export const processProjectZipCodes = async (uniqueCodes: string[]): Promise<GeoProcessResult> => {
  // 1. Normalize
  const normalizedMap = new Map<string, string>(); // Norm -> Original (for ref if needed, but we store Norm)
  uniqueCodes.forEach(c => {
      if (c && c.length >= 3 && c.length <= 10) normalizedMap.set(normalizeCode(c), c);
  });
  
  const targetCodes = Array.from(normalizedMap.keys());
  if (targetCodes.length === 0) {
      return { totalChecked: 0, updated: 0, cached: 0, unknown: 0, unknownList: [] };
  }

  // 2. Cache Lookup (Firebase Batch Check)
  const existing = await fetchFromFirebaseZipCollection(targetCodes);
  const existingIds = new Set(Object.keys(existing));
  
  const missing = targetCodes.filter(c => !existingIds.has(c));
  
  const newRecords: GeoRecord[] = [];
  const remainingForGemini: string[] = [];

  // 3. TIER 1: Try Google Maps for all missing items
  if (missing.length > 0) {
      const MAPS_BATCH_SIZE = 10;
      for (let i = 0; i < missing.length; i += MAPS_BATCH_SIZE) {
          const batch = missing.slice(i, i + MAPS_BATCH_SIZE);
          const results = await Promise.all(batch.map(async (code) => {
              const mapsData = await resolveWithGoogleMaps(code);
              return { code, mapsData };
          }));

          for (const { code, mapsData } of results) {
              if (mapsData) {
                  newRecords.push({
                      id: code,
                      ...mapsData as any,
                      updatedAt: Date.now()
                  } as GeoRecord);
              } else {
                  remainingForGemini.push(code);
              }
          }
          // Slight delay between batches to be polite to the API
          await delay(200); 
      }
  }

  // 4. TIER 2: Fallback to Gemini for items Maps couldn't find
  if (remainingForGemini.length > 0) {
      const API_CHUNK_SIZE = 10; 
      
      for (let i = 0; i < remainingForGemini.length; i += API_CHUNK_SIZE) {
          const chunk = remainingForGemini.slice(i, i + API_CHUNK_SIZE);
          
          let attempts = 0;
          let success = false;
          
          // Retry loop for rate limits
          while (attempts < 4 && !success) {
              try {
                  const resolved = await resolveBatchWithGemini(chunk);
                  newRecords.push(...resolved);
                  success = true;
              } catch (e: any) {
                  // Only retry on rate limit errors
                  if (
                      e.message?.includes('429') || 
                      e.status === 429 || 
                      String(e).includes('RESOURCE_EXHAUSTED')
                  ) {
                      attempts++;
                      // Exponential backoff: 2s, 4s, 8s, 16s
                      const waitTime = 2000 * Math.pow(2, attempts - 1);
                      console.warn(`Gemini Rate Limit Hit (429). Retrying batch in ${waitTime}ms...`);
                      await delay(waitTime);
                  } else {
                      console.error("Non-retriable error in geocoding batch", e);
                      break; 
                  }
              }
          }

          if (remainingForGemini.length > API_CHUNK_SIZE) await delay(1500);
      }
  }

  // 5. Update Firebase
  let savedCount = 0;
  let writeError = false;
  
  if (newRecords.length > 0) {
      savedCount = await saveToFirebaseZipCollection(newRecords);
      // If we had records to save but saved 0, it implies a write error (likely permissions)
      if (newRecords.length > 0 && savedCount === 0) {
          writeError = true;
      }
  }

  const successIds = new Set(newRecords.map(r => r.id));
  const unknownList = missing.filter(c => !successIds.has(c));

  return {
      totalChecked: targetCodes.length,
      cached: existingIds.size,
      updated: savedCount,
      unknown: unknownList.length + (newRecords.length - savedCount),
      unknownList,
      writeError
  };
};
