import { apiFetch } from './client';
import type {
  AgentQueryResponse,
  AIExtractionItem,
  CooccurrenceResponse,
  DatasetTier,
  EmergingResponse,
  JobDetail,
  JobsResponse,
  JobVersion,
  LiveRefreshResponse,
  MacroCreateRequest,
  MacroIndicatorItem,
  MacroResponse,
  MacroSyncResponse,
  MonitoringMetricsResponse,
  PipelineRunItem,
  QuarantineItem,
  QuarantineReplayResponse,
  RoleTrendsResponse,
  TimeTrendsResponse,
  TopSkillsResponse,
} from '../types/api';

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  health: () => apiFetch<{ status: string; journal_mode: string }>('/api/health'),

  listJobs: (params: {
    dataset_tier: DatasetTier;
    career_category?: string;
    seniority_level?: string;
    work_mode?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => apiFetch<JobsResponse>(`/api/jobs${buildQuery(params)}`),

  getJobDetail: (jobId: string) =>
    apiFetch<JobDetail>(`/api/jobs/${encodeURIComponent(jobId)}`),

  getJobVersions: (jobId: string) =>
    apiFetch<{ job_id: string; versions: JobVersion[] }>(
      `/api/jobs/${encodeURIComponent(jobId)}/versions`
    ),

  getJobExtractions: (jobId: string) =>
    apiFetch<{ job_id: string; extractions: AIExtractionItem[] }>(
      `/api/jobs/${encodeURIComponent(jobId)}/extractions`
    ),

  topSkills: (params: {
    dataset_tier: DatasetTier;
    career_category?: string;
    limit?: number;
  }) => apiFetch<TopSkillsResponse>(`/api/skills/top${buildQuery(params)}`),

  macroIndicators: (params?: {
    indicator_name?: string;
    year_from?: number;
    year_to?: number;
  }) => apiFetch<MacroResponse>(`/api/macro${buildQuery(params ?? {})}`),

  syncMacro: (includeWorldBank = true) =>
    apiFetch<MacroSyncResponse>(`/api/macro/sync?include_world_bank=${String(includeWorldBank)}`, {
      method: 'POST',
    }),

  createMacro: (payload: MacroCreateRequest) =>
    apiFetch<MacroIndicatorItem>('/api/macro', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cooccurrence: (params: {
    dataset_tier: DatasetTier;
    career_category?: string;
    min_pair_count?: number;
    limit?: number;
  }) => apiFetch<CooccurrenceResponse>(`/api/intelligence/cooccurrence${buildQuery(params)}`),

  timeTrends: (params: { dataset_tier: DatasetTier; granularity?: 'month' | 'day' }) =>
    apiFetch<TimeTrendsResponse>(`/api/intelligence/trends${buildQuery(params)}`),

  emergingTech: (params?: {
    baseline_tier?: string;
    comparison_tier?: string;
    min_mentions?: number;
    limit?: number;
  }) => apiFetch<EmergingResponse>(`/api/intelligence/emerging${buildQuery(params ?? {})}`),

  roleTrends: (dataset_tier: DatasetTier) =>
    apiFetch<RoleTrendsResponse>(`/api/intelligence/roles${buildQuery({ dataset_tier })}`),

  agentQuery: (payload: { query: string; dataset_tier: string; save_report?: boolean }) =>
    apiFetch<AgentQueryResponse>('/api/agent/query', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  monitoringMetrics: () => apiFetch<MonitoringMetricsResponse>('/api/monitoring/metrics'),

  monitoringBenchmark: () =>
    apiFetch<Record<string, unknown>>('/api/monitoring/benchmark'),

  pipelineRuns: (limit = 20) =>
    apiFetch<{ items: PipelineRunItem[] }>(`/api/pipeline/runs?limit=${limit}`),

  pipelineQuarantine: (limit = 50) =>
    apiFetch<{ items: QuarantineItem[] }>(`/api/pipeline/quarantine?limit=${limit}`),

  replayQuarantine: (params?: { run_id?: string; use_ai_repair?: boolean }) =>
    apiFetch<QuarantineReplayResponse>(
      `/api/pipeline/quarantine/replay${buildQuery({
        run_id: params?.run_id,
        use_ai_repair: params?.use_ai_repair !== undefined ? String(params.use_ai_repair) : undefined,
      })}`,
      { method: 'POST' }
    ),

  refreshLiveFeed: (params?: { force?: boolean; cooldown_seconds?: number }) =>
    apiFetch<LiveRefreshResponse>(
      `/api/live/refresh${buildQuery({
        force: params?.force ? 'true' : undefined,
        cooldown_seconds: params?.cooldown_seconds,
      })}`,
      { method: 'POST' }
    ),
};
