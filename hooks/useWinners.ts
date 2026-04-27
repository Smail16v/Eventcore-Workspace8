
import { useState } from 'react';
import { SurveyResponse, Project } from '../types';
import { resolveLocations } from '../services/ai';

export const useWinners = (
  data: SurveyResponse[],
  prizeMapping?: Project['prizeMapping'],
  id?: string
) => {
  const [winners, setWinners] = useState<SurveyResponse[]>([]);
  const [resolvedLocations, setResolvedLocations] = useState<Record<string, string>>({});
  const [isDrawing, setIsDrawing] = useState(false);

  const handleDrawWinners = async () => {
    setIsDrawing(true);
    const phoneId = prizeMapping?.phoneQuestionId || id || '';
    const nameId = prizeMapping?.nameQuestionId;
    
    const validEntries = data.filter(resp => { 
        const phoneVal = String(resp[phoneId] || '').replace(/\D/g, ''); 
        const hasValidPhone = phoneVal.length === 10; 
        const nameVal = nameId ? String(resp[nameId] || '').trim() : ''; 
        const hasName = nameId ? nameVal.length > 0 : true; 
        return hasValidPhone && hasName; 
    });

    if (validEntries.length > 0) { 
        const shuffled = [...validEntries].sort(() => 0.5 - Math.random()); 
        const selected = shuffled.slice(0, 3); 
        const locationId = prizeMapping?.locationQuestionId; 
        
        if (locationId) { 
            const uniqueCodes = Array.from(new Set(selected.map(w => w[locationId]).filter(Boolean))); 
            try { 
                const locations = await resolveLocations(uniqueCodes); 
                setResolvedLocations(locations); 
            } catch (e) { 
                console.error("Failed to resolve locations", e); 
            } 
        } 
        setWinners(selected); 
    } else { 
        alert("No valid entries found. Valid participants require a 10-digit telephone number."); 
    }
    setIsDrawing(false);
  };

  const handleResetWinners = () => { 
      setWinners([]); 
      setResolvedLocations({}); 
  };

  return {
      winners,
      resolvedLocations,
      isDrawing,
      handleDrawWinners,
      handleResetWinners
  };
};
