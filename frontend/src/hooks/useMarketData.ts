import { useQuery } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import { useDataset } from '../context/DatasetContext';

export function useJobsData(limit = 500) {
  const { datasetTier, filters } = useDataset();
  return useQuery({
    queryKey: ['jobs', datasetTier, filters.careerCategory, filters.seniorityLevel, filters.workMode, filters.search, limit],
    queryFn: () =>
      api.listJobs({
        dataset_tier: datasetTier,
        career_category: filters.careerCategory || undefined,
        seniority_level: filters.seniorityLevel || undefined,
        work_mode: filters.workMode || undefined,
        search: filters.search || undefined,
        limit,
      }),
  });
}

export function useTopSkillsData(limit = 25) {
  const { datasetTier, filters } = useDataset();
  return useQuery({
    queryKey: ['topSkills', datasetTier, filters.careerCategory, limit],
    queryFn: () =>
      api.topSkills({
        dataset_tier: datasetTier,
        career_category: filters.careerCategory || undefined,
        limit,
      }),
  });
}

export function useMacroData() {
  return useQuery({
    queryKey: ['macro'],
    queryFn: () => api.macroIndicators(),
  });
}
