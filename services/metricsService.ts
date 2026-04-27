export interface SurveyMetrics {
  respondentCount: number;
  respondentLabel: string;
}

export function buildSurveyMetrics(
  populationSize: number
): SurveyMetrics {
  return {
    respondentCount: populationSize,
    respondentLabel: `n=${populationSize.toLocaleString()}`
  };
}
