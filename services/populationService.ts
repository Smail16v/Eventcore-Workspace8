import { SurveyResponse } from '../types';

export interface PopulationResult<T> {
  activeResponses: T[];
  populationSize: number;
  totalSize: number;
}

export function buildPopulation<T>(
  responses: T[],
  filterFuncs: ((r: T) => boolean)[]
): PopulationResult<T> {
  const activeResponses =
    filterFuncs.length === 0
      ? responses
      : responses.filter(r => filterFuncs.every(f => f(r)));

  return {
    activeResponses,
    populationSize: activeResponses.length,
    totalSize: responses.length
  };
}
