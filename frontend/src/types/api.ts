export type DatasetTier = 'empirical_baseline' | 'live_feed' | 'combined';

export interface JobItem {
  job_id: string;
  source: string;
  source_url: string | null;
  date_posted: string | null;
  job_title: string;
  career_category: string;
  seniority_level: string;
  company: string;
  location: string | null;
  work_mode: string;
  employment_type: string;
  experience_min: number | null;
  experience_max: number | null;
  salary_min: number | null;
  salary_max: number | null;
  currency: string | null;
  dataset_tier: string;
  current_version: number;
  listing_status: string;
}

export interface JobSkillDetail {
  skill_name: string;
  skill_category: string;
  skill_raw: string;
  is_required: boolean;
}

export interface JobDetail extends JobItem {
  skills: JobSkillDetail[];
}

export interface JobVersion {
  version_number: number;
  captured_at: string;
  content_hash: string;
  change_summary: string | null;
}

export interface AIExtractionItem {
  extraction_id: string;
  field_name: string;
  extracted_value: string;
  confidence_score: number;
  extraction_method: string;
  review_status: string;
  created_at: string;
}

export interface JobsResponse {
  total: number;
  dataset_tier: string;
  items: JobItem[];
}

export interface TopSkillItem {
  skill_name: string;
  skill_category: string;
  job_count: number;
}

export interface TopSkillsResponse {
  dataset_tier: string;
  items: TopSkillItem[];
}

export interface MacroIndicatorItem {
  indicator_id: string;
  indicator_name: string;
  year: number;
  quarter: string | null;
  population_group: string | null;
  value: number;
  unit: string;
  source: string;
}

export interface MacroResponse {
  items: MacroIndicatorItem[];
}

export interface MacroSyncResponse {
  status: string;
  csv_inserted: number;
  csv_updated: number;
  world_bank_inserted: number;
  total_indicators: number;
}

export interface MacroCreateRequest {
  indicator_name: string;
  year: number;
  quarter: string;
  population_group?: string | null;
  value: number;
  unit: string;
  source: string;
  indicator_id?: string | null;
}

export interface CooccurrencePair {
  skill_a: string;
  skill_b: string;
  pair_count: number;
  support_pct: number;
  jaccard_similarity: number;
}

export interface CooccurrenceResponse {
  dataset_tier: string;
  total_jobs: number;
  pairs: CooccurrencePair[];
}

export interface EmergingSkillItem {
  skill_name: string;
  baseline_count: number;
  baseline_pct: number;
  comparison_count: number;
  comparison_pct: number;
  delta_pct: number;
  status: 'emerging' | 'declining' | 'stable';
}

export interface EmergingResponse {
  baseline_tier: string;
  baseline_total_jobs: number;
  comparison_tier: string;
  comparison_total_jobs: number;
  sample_size_warning: string | null;
  items: EmergingSkillItem[];
}

export interface RoleTrendItem {
  career_category: string;
  total_postings: number;
  avg_experience_min: number | null;
  median_experience_min: number | null;
  median_lkr_salary: number | null;
  seniority_breakdown: Record<string, number>;
  work_mode_breakdown: Record<string, number>;
}

export interface RoleTrendsResponse {
  dataset_tier: string;
  total_jobs: number;
  roles: RoleTrendItem[];
}

export interface TimeTrendPeriod {
  period: string;
  total_postings: number;
  versions_captured: number;
  career_breakdown: Record<string, number>;
}

export interface TimeTrendsResponse {
  dataset_tier: string;
  granularity: string;
  periods: TimeTrendPeriod[];
}

export interface AgentQueryResponse {
  answer_markdown: string;
  mode: string;
  tools_called: string[];
  citations: Array<{ dataset_tier: string; sample_size: number }>;
  latency_ms?: number;
}

export interface MonitoringMetricsResponse {
  corpus: {
    total_jobs: number;
    jobs_by_tier: Record<string, number>;
  };
  ai_extractions: {
    total: number;
    avg_confidence: number | null;
    by_method: Record<string, number>;
    by_review_status: Record<string, number>;
  };
  pipeline_health: {
    total_runs: number;
    total_records_accepted: number;
    total_quarantined_records: number;
    pending_quarantined_records?: number;
    resolved_quarantined_records?: number;
  };
  agent_telemetry: {
    total_queries: number;
    avg_latency_ms: number | null;
    by_mode: Record<string, number>;
  };
}

export interface PipelineRunItem {
  run_id: string;
  source_name: string;
  dataset_tier: string;
  status: string;
  records_read: number;
  records_accepted: number;
  records_quarantined: number;
  records_deduplicated: number;
  duration_seconds: number;
  created_at: string | null;
}

export interface QuarantineItem {
  quarantine_id: string;
  run_id: string;
  source_name: string;
  record_index: number;
  status: string;
  retry_count: number;
  errors_json: string;
  raw_payload_json?: string | null;
  created_at: string | null;
}

export interface QuarantineReplayResponse {
  status: 'completed' | 'no_pending';
  replay_run_id?: string;
  checked: number;
  resolved: number;
  still_quarantined: number;
  db_inserted?: number;
  db_updated?: number;
  db_deduplicated?: number;
}

export interface LiveRefreshResponse {
  status: 'refreshed' | 'skipped' | 'in_progress';
  reason?: string;
  last_run_at?: string;
  cooldown_remaining_seconds?: number;
  retrieved_at?: string;
  total_retrieved?: number;
  db_inserted?: number;
  db_updated?: number;
  db_deduplicated?: number;
  db_quarantined?: number;
}
