import { useState, useMemo } from 'react';

export const getMeanBracket = (meanStr: string | null, rule: any) => {
  if (!meanStr || !rule || !rule.weights) return null;
  
  // Determine if we should apply sentiment coloring and show the denominator
  // Default to true if protocol is 'scale', unless explicitly overridden by the user
  const applyColoring = rule.isScale !== undefined ? rule.isScale : rule.protocol === 'scale';
  
  if (!applyColoring) return null;

  const mean = parseFloat(meanStr.replace(/[^0-9.-]+/g,""));
  if (isNaN(mean)) return null;
  
  const weights = Object.values(rule.weights).filter((w: any) => typeof w === 'number') as number[];
  if (weights.length === 0) return null;
  const maxScale = Math.max(...weights);
  if (maxScale <= 0) return null;
  
  const pct = (mean / maxScale) * 100;
  let colorClass = 'text-brand-600 dark:text-brand-400';
  let bracketName = '';
  
  if (pct < 60) {
    colorClass = 'text-red-600 dark:text-red-500 font-bold';
    bracketName = 'Red';
  } else if (pct < 80) {
    colorClass = 'text-orange-500 dark:text-orange-400';
    bracketName = 'Orange';
  } else {
    colorClass = 'text-emerald-500 dark:text-emerald-400';
    bracketName = 'Green';
  }
  
  return {
    colorClass,
    tooltip: `Score is ${mean}/${maxScale} (${pct.toFixed(1)}%) which is in the ${bracketName} bracket.\n\nBracket Logic:\n• Red: < 60%\n• Orange: 60% - 79%\n• Green: ≥ 80%`,
    pct,
    maxScale
  };
};

export const useQuestionCardLogic = (
  id: string,
  text: string,
  type: string,
  block: string | undefined,
  isText: boolean,
  safeStats: any,
  authoritativeRule: any,
  verbatimSearch: string
) => {
  const [copied, setCopied] = useState(false);

  const handleCopyTable = () => {
    let copyText = "";
    
    if (isText && safeStats.responses) {
        const cleanQText = text.replace(/[\t\n\r]+/g, ' ').trim();
        const label = block || type;
        let responsesToExport = safeStats.responses as string[];
        if (verbatimSearch) {
            const lowerQuery = verbatimSearch.toLowerCase();
            responsesToExport = responsesToExport.filter((r: string) => r.toLowerCase().includes(lowerQuery));
        }
        const header = `${id}\t${label}\t"${cleanQText}"`;
        const rows = responsesToExport.map((r: string, idx: number) => {
            const cleanResponse = r.replace(/[\t\n\r]+/g, ' ').trim();
            return `${idx + 1} - ${cleanResponse}`;
        });
        copyText = [header, ...rows].join('\n');
    }
    else if (safeStats.chartData) {
        const rowsTxt = (safeStats.chartData as any[]).map((r: any) => [r.name, r.value, r.pct + '%'].join('\t'));
        copyText = rowsTxt.join('\n');
    }

    if (copyText) {
        navigator.clipboard.writeText(copyText);
        setCopied(true); 
        setTimeout(() => setCopied(false), 2000);
    }
  };

  const detectedPII = useMemo(() => {
      const t = text.toLowerCase();
      const i = id.toLowerCase();
      
      const strictKeywords = ['email', 'phone', 'mobile', 'address'];
      if (strictKeywords.some(k => t.includes(k) || i.includes(k))) return true;

      if (t.includes('name') || i.includes('name')) {
          const nonPersonalContexts = ['organization', 'company', 'brand', 'product', 'sponsor', 'charity', 'booth', 'vendor', 'guest of', 'host of', 'tournament', 'event', 'venue', 'hotel', 'motel', 'resort', 'accommodation', 'store', 'shop', 'restaurant', 'cafe', 'business', 'the name'];
          const hasNonPersonalContext = nonPersonalContexts.some(ctx => t.includes(ctx));
          
          const explicitPersonal = t.includes('your name') || t.includes('full name') || t.includes('first name') || t.includes('last name');

          if (hasNonPersonalContext && !explicitPersonal) return false;
          return true;
      }

      return false;
  }, [text, id, isText]);

  const wordCloudData = useMemo(() => {
      if (!isText || !safeStats.responses || safeStats.responses.length === 0) return [];
      const STOP_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'about', 'as', 'if', 'when', 'than', 'this', 'that', 'it', 'its', 'they', 'them', 'their', 'he', 'him', 'his', 'she', 'her', 'hers', 'i', 'me', 'my', 'we', 'us', 'our', 'you', 'your', 'yours', 'not', 'no', 'so', 'very', 'too', 'just', 'from', 'up', 'down', 'out', 'over', 'under', 'again', 'then', 'there', 'here', 'all', 'any', 'some', 'one', 'like', 'good', 'bad', 'great', 'n/a', 'none', 'nil', 'null', 'nan', 'comment', 'comments', 'feedback', 'response', 'survey', 'question', 'answer', 'nothing', 'everything', 'would', 'should']);
      const textBlob = (safeStats.responses as string[]).join(' ').toLowerCase();
      const cleanText = textBlob.replace(/[^\w\s']/g, ' ').replace(/\s+/g, ' ');
      const words = cleanText.split(' ');
      const freq: Record<string, number> = {};
      
      words.forEach(w => {
          const word = w.trim();
          const isGibberish = word.length > 30 || /(.)\1{3,}/.test(word);
          
          if (word.length > 2 && !STOP_WORDS.has(word) && !isGibberish) {
              freq[word] = (freq[word] || 0) + 1;
          }
      });
      return Object.entries(freq).map(([name, weight]) => ({ name, weight })).sort((a, b) => b.weight - a.weight).slice(0, 80); 
  }, [isText, safeStats.responses]);

  return {
    copied,
    handleCopyTable,
    detectedPII,
    wordCloudData
  };
};
