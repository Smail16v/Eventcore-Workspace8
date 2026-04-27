
import { QuestionMeanDefinition } from '../types';

/**
 * Standardizes currency display to exactly 2 decimal places.
 */
export const formatCurrency = (val: number): string => {
  return new Intl.NumberFormat('en-US', { 
      style: 'currency', currency: 'USD', 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
  }).format(val);
};

/**
 * Deterministic Mean Calculation Engine.
 * Uses the stored 'MeansTable' rules instead of runtime guessing.
 * Implements authoritative aggregation protocols: Minus-1 Rule & Exclusion Rule.
 */
export const calculateMean = (
  counts: Record<string, number>, 
  config: QuestionMeanDefinition
): string | null => {
  if (!config || config.protocol === 'none' || !config.weights) return null;

  // EXCLUSION PATTERN: Define labels that should be excluded from math but kept in visual counts
  // Fixed: Added "not applicable" to ensure matrix questions are calculated correctly.
  const exclusionLabels = ["too early to tell", "too early to say", "n/a", "don't know", "not applicable", "prefer not to say"];

  // Filter to valid entries that match the weights schema (count > 0)
  // CRITICAL UPDATE: We check for != null to ensure we exclude both undefined AND null (manual exclusions)
  const entries = Object.entries(counts).filter(([label, count]) => 
    count > 0 && 
    config.weights[label] != null && 
    !exclusionLabels.includes(label.toLowerCase().trim())
  );

  if (entries.length === 0) return null;

  let totalCount = entries.reduce((acc, [_, count]) => acc + count, 0);
  let totalWeighted = entries.reduce((acc, [label, count]) => {
      const w = config.weights[label];
      // Safety check: w is guaranteed not null by the filter above
      return acc + ((w || 0) * count);
  }, 0);

  // --- PROTOCOL 1: MONETARY (Minus-1 Rule) ---
  // Rule: Subtract 1 unit of weight (Numerator) and 1 respondent (Denominator) 
  // for each active boundary bucket (Low/High).
  if (config.protocol === 'monetary') {
    // Filter out nulls/undefined from values before sorting
    const weightsArray = Object.values(config.weights)
        .filter((w): w is number => w != null)
        .sort((a, b) => a - b);
    
    if (weightsArray.length > 0) {
        const lowWeight = weightsArray[0];
        const highWeight = weightsArray[weightsArray.length - 1];

        // Check if the low and high boundary brackets have respondents in THIS specific dataset
        const hasLow = entries.some(([label]) => config.weights[label] === lowWeight);
        const hasHigh = entries.some(([label]) => config.weights[label] === highWeight);

        const x = hasLow ? 1 : 0;
        const y = hasHigh ? 1 : 0;

        // Numerator: (Total Sum) - (1 unit of Low Weight) - (1 unit of High Weight)
        const adjustedNumerator = totalWeighted - (x * lowWeight) - (y * highWeight);
        // Denominator: (Total n) - x - y
        const adjustedDenominator = totalCount - x - y;

        if (adjustedDenominator <= 0) return formatCurrency(0);
        return formatCurrency(adjustedNumerator / adjustedDenominator);
    }
  }

  // --- PROTOCOL 2: DEMOGRAPHIC (Exclusion Rule) ---
  // Rule: Exclude respondents with a weight of 0 from both numerator and denominator
  if (config.protocol === 'demographic') {
    const filteredEntries = entries.filter(([label]) => config.weights[label] !== 0);
    const netCount = filteredEntries.reduce((acc, [_, count]) => acc + count, 0);
    const netWeighted = filteredEntries.reduce((acc, [label, count]) => {
        const w = config.weights[label];
        return acc + ((w || 0) * count);
    }, 0);

    if (netCount === 0) return null;
    return (netWeighted / netCount).toFixed(2);
  }

  // --- STANDARD / SCALE / OTHER ---
  if (totalCount === 0) return null;
  return (totalWeighted / totalCount).toFixed(2);
};

/**
 * Aggregates raw response data into a counts map for a specific question.
 * Handles semi-colon separated multiple choice values.
 */
export const generateCountsForQuestion = (data: any[], qId: string): Record<string, number> => {
  const counts: Record<string, number> = {};
  data.forEach(row => {
    const val = row[qId];
    if (val !== undefined && val !== null && val !== '') {
      const strVal = String(val);
      strVal.split(';').forEach((part: string) => {
        const clean = part.trim();
        if (clean) counts[clean] = (counts[clean] || 0) + 1;
      });
    }
  });
  return counts;
};
