import { useState, useMemo, useCallback } from 'react';
import { fetchFromFirebaseZipCollection, normalizeCode, enrichGeoDataWithCache } from '../services/geoService';

export const useGeoMap = (questionStats: any, rawResponses: string[] | undefined) => {
  const [geoPoints, setGeoPoints] = useState<any[]>([]);
  const [isLoadingMap, setIsLoadingMap] = useState(false);
  const [mapViewType, setMapViewType] = useState<'density' | 'regional'>('density');

  const geoResolvedCount = useMemo(() => {
    return geoPoints.reduce((acc, p) => acc + (p.z || 1), 0);
  }, [geoPoints]);

  const handleLoadMap = useCallback(async (type: 'density' | 'regional') => {
    setMapViewType(type); 
    if (geoPoints.length === 0) {
      setIsLoadingMap(true);
      try {
        if (questionStats?.geoData) {
          // FIX: Actively enrich the raw coordinates with City/Province data
          const enrichedData = await enrichGeoDataWithCache(questionStats.geoData);
          
          const agg: Record<string, any> = {};
          
          enrichedData.forEach((p: any) => {
            // Now we can safely use the enriched city/province
            const city = p.city || "Unknown";
            const province = p.province || "Unknown";
            const country = p.country || "US";

            // Cluster by 1 decimal (~10km) to ensure visible bubbles
            const key = `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`;
            if (!agg[key]) {
              agg[key] = { 
                lat: p.lat, 
                lon: p.lon, 
                z: 0, 
                name: city !== 'Unknown' ? `${city}, ${province}` : 'Unknown', 
                province, 
                country, 
                city 
              };
            }
            agg[key].z++; 
          });
          setGeoPoints(Object.values(agg));
          setIsLoadingMap(false);
          return;
        }

        const rawCodes = rawResponses || [];
        const resolvedMap = await fetchFromFirebaseZipCollection(rawCodes);
        const agg: Record<string, any> = {};
        
        rawCodes.forEach(code => {
          const norm = normalizeCode(code);
          const rec = resolvedMap[norm];
          if (rec && rec.lat && rec.lng) {
            if (Math.abs(rec.lat) < 0.01 && Math.abs(rec.lng) < 0.01) return;
            const key = `${rec.lat.toFixed(1)},${rec.lng.toFixed(1)}`;
            if (!agg[key]) {
              agg[key] = { 
                lat: rec.lat, 
                lon: rec.lng, 
                count: 0, 
                name: rec.city ? `${rec.city}, ${rec.province}` : code, 
                province: rec.province, 
                country: rec.country 
              };
            }
            agg[key].count++;
          }
        });
        const seriesData = Object.values(agg).map((p: any) => ({ 
          lat: p.lat, 
          lon: p.lon, 
          z: p.count, 
          name: p.name, 
          province: p.province, 
          country: p.country 
        }));
        setGeoPoints(seriesData);
      } catch (e) { 
        console.error(e); 
      } finally { 
        setIsLoadingMap(false); 
      }
    }
  }, [geoPoints.length, questionStats?.geoData, rawResponses]);

  return {
    geoPoints,
    isLoadingMap,
    mapViewType,
    geoResolvedCount,
    handleLoadMap
  };
};
