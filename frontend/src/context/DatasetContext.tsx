import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import type { DatasetTier } from '../types/api';

interface FilterState {
  careerCategory: string;
  seniorityLevel: string;
  workMode: string;
  search: string;
}

interface DatasetContextValue {
  datasetTier: DatasetTier;
  setDatasetTier: (tier: DatasetTier) => void;
  filters: FilterState;
  setFilter: <K extends keyof FilterState>(key: K, value: FilterState[K]) => void;
  resetFilters: () => void;
  isRefreshingLive: boolean;
  liveRefreshMessage: string | null;
  triggerLiveRefresh: (force?: boolean) => Promise<void>;
}

const DEFAULT_FILTERS: FilterState = {
  careerCategory: '',
  seniorityLevel: '',
  workMode: '',
  search: '',
};

const DatasetContext = createContext<DatasetContextValue | null>(null);

export function DatasetProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [datasetTier, setDatasetTierState] = useState<DatasetTier>('empirical_baseline');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [liveRefreshMessage, setLiveRefreshMessage] = useState<string | null>(null);
  const refreshingRef = useRef(false);

  const triggerLiveRefresh = useCallback(
    async (force = false) => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      setIsRefreshingLive(true);
      setLiveRefreshMessage('Checking for fresh live postings...');

      try {
        const res = await api.refreshLiveFeed({ force });
        if (res.status === 'refreshed') {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['jobs'] }),
            queryClient.invalidateQueries({ queryKey: ['topSkills'] }),
            queryClient.invalidateQueries({ queryKey: ['cooccurrence'] }),
            queryClient.invalidateQueries({ queryKey: ['timeTrends'] }),
            queryClient.invalidateQueries({ queryKey: ['emergingTech'] }),
            queryClient.invalidateQueries({ queryKey: ['roleTrends'] }),
            queryClient.invalidateQueries({ queryKey: ['monitoring'] }),
            queryClient.invalidateQueries({ queryKey: ['pipelineRuns'] }),
          ]);
          setLiveRefreshMessage(
            `Updated (${res.total_retrieved ?? 0} retrieved${res.retrieved_at ? ` at ${res.retrieved_at}` : ''})`
          );
        } else if (res.status === 'skipped') {
          setLiveRefreshMessage('Up to date (cached)');
        } else {
          setLiveRefreshMessage('Refresh already in progress');
        }
      } catch {
        setLiveRefreshMessage('Using cached live data');
      } finally {
        refreshingRef.current = false;
        setIsRefreshingLive(false);
      }
    },
    [queryClient]
  );

  function setDatasetTier(tier: DatasetTier) {
    setDatasetTierState(tier);
    if (tier === 'live_feed') {
      void triggerLiveRefresh(false);
    }
  }

  function setFilter<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  return (
    <DatasetContext.Provider
      value={{
        datasetTier,
        setDatasetTier,
        filters,
        setFilter,
        resetFilters,
        isRefreshingLive,
        liveRefreshMessage,
        triggerLiveRefresh,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
}

export function useDataset(): DatasetContextValue {
  const ctx = useContext(DatasetContext);
  if (!ctx) {
    throw new Error('useDataset must be used inside DatasetProvider');
  }
  return ctx;
}
