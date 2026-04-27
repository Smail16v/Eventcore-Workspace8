export interface OptionStat {
  label: string;
  count: number;
  percentage: number;
}

export function computeOptionStats(
  counts: Record<string, number>,
  populationSize: number
): OptionStat[] {
  return Object.entries(counts).map(([label, count]) => ({
    label,
    count,
    percentage:
      populationSize > 0
        ? (count / populationSize) * 100
        : 0
  }));
}
