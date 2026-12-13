import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import { ErrorState, LoadingState, StatCard } from '../components/UiState';
import type { QuarantineItem } from '../types/api';

interface ParsedError {
  field?: string;
  error_type?: string;
  message?: string;
}

function parseErrors(errorsJson: string): ParsedError[] {
  try {
    const parsed = JSON.parse(errorsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parsePayloadPreview(rawJson?: string | null): Record<string, unknown> | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 19);
}

const FRIENDLY_FIELD_NAMES: Record<string, string> = {
  experience_min: 'experience',
  experience_max: 'experience',
  salary_min: 'salary',
  salary_max: 'salary',
  currency: 'currency',
  company: 'company name',
  source_url: 'job link',
  date_posted: 'posting date',
  job_title: 'job title',
  career_category: 'career category',
  work_mode: 'work mode',
};

function summarizeErrors(errs: ParsedError[], fallback: string): string {
  if (errs.length === 0) return fallback;

  const numericIssues = new Set<string>();
  const otherReasons: string[] = [];

  for (const e of errs) {
    const rawField = e.field || '';
    const label = FRIENDLY_FIELD_NAMES[rawField] || rawField.replace(/_/g, ' ');
    const msg = (e.message || e.error_type || '').toLowerCase();

    if (e.error_type === 'float_parsing' || e.error_type === 'int_parsing') {
      numericIssues.add(label || 'numeric field');
    } else if (rawField === 'currency' && msg.includes('unsupported currency')) {
      otherReasons.push('currency was blank or unsupported');
    } else if (msg.includes('placeholder')) {
      otherReasons.push(`${label || 'a required field'} was hidden or generic`);
    } else if (rawField === 'source_url') {
      otherReasons.push('job link was missing or invalid');
    } else if (rawField === 'date_posted') {
      otherReasons.push('posting date was invalid');
    } else {
      const cleanMsg = (e.message || e.error_type || 'invalid value')
        .replace(/^Value error,\s*/i, '')
        .replace(/\s*Supported:.*$/i, '')
        .trim();
      otherReasons.push(label ? `${label} ${cleanMsg}` : cleanMsg);
    }
  }

  const parts: string[] = [];
  if (numericIssues.size > 0) {
    const list = Array.from(numericIssues);
    const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0];
    parts.push(`Missing or unreadable ${joined} numbers`);
  }
  for (const r of otherReasons) {
    if (!parts.includes(r)) parts.push(r.charAt(0).toUpperCase() + r.slice(1));
  }

  return `${parts.slice(0, 2).join('. ')}.`;
}

export function MonitoringPage() {
  const queryClient = useQueryClient();
  const [selectedQuarantine, setSelectedQuarantine] = useState<QuarantineItem | null>(null);
  const [replayBanner, setReplayBanner] = useState<string | null>(null);
  const [runsVisible, setRunsVisible] = useState(6);
  const [quarantineVisible, setQuarantineVisible] = useState(6);

  const metricsQuery = useQuery({
    queryKey: ['monitoringMetrics'],
    queryFn: () => api.monitoringMetrics(),
  });

  const runsQuery = useQuery({
    queryKey: ['pipelineRuns'],
    queryFn: () => api.pipelineRuns(100),
  });

  const quarantineQuery = useQuery({
    queryKey: ['pipelineQuarantine'],
    queryFn: () => api.pipelineQuarantine(200),
  });

  const replayMutation = useMutation({
    mutationFn: () => api.replayQuarantine({ use_ai_repair: true }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pipelineQuarantine'] }),
        queryClient.invalidateQueries({ queryKey: ['pipelineRuns'] }),
        queryClient.invalidateQueries({ queryKey: ['monitoringMetrics'] }),
        queryClient.invalidateQueries({ queryKey: ['jobs'] }),
      ]);
      if (res.status === 'no_pending') {
        setReplayBanner('No pending quarantined records to replay.');
      } else {
        setReplayBanner(
          `Replayed ${res.checked} records: ${res.resolved} resolved, ${res.still_quarantined} still quarantined.`
        );
      }
    },
  });

  if (metricsQuery.isLoading) return <LoadingState />;
  if (metricsQuery.isError) return <ErrorState message={metricsQuery.error.message} />;

  const m = metricsQuery.data!;
  const selectedErrors = selectedQuarantine ? parseErrors(selectedQuarantine.errors_json) : [];
  const selectedPayload = selectedQuarantine
    ? parsePayloadPreview(selectedQuarantine.raw_payload_json)
    : null;

  return (
    <div>
      <div className="page-header">
        <h1>System &amp; AI Monitoring</h1>
        <p>Corpus health, AI extraction telemetry, pipeline runs, and quarantined records.</p>
      </div>

      <div className="kpi-grid">
        <StatCard label="Total Corpus Jobs" value={m.corpus.total_jobs} sub={JSON.stringify(m.corpus.jobs_by_tier)} />
        <StatCard
          label="AI Extractions"
          value={m.ai_extractions.total}
          sub={`Avg confidence: ${m.ai_extractions.avg_confidence ?? 'N/A'}`}
        />
        <StatCard
          label="Pipeline Runs"
          value={m.pipeline_health.total_runs}
          sub={`Latest Accepted: ${m.pipeline_health.total_records_accepted} | Pending: ${m.pipeline_health.pending_quarantined_records ?? m.pipeline_health.total_quarantined_records} | Resolved: ${m.pipeline_health.resolved_quarantined_records ?? 0}`}
        />
        <StatCard
          label="Agent Queries"
          value={m.agent_telemetry.total_queries}
          sub={`Avg latency: ${m.agent_telemetry.avg_latency_ms ?? 'N/A'} ms`}
        />
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Recent Pipeline Runs</div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Source / Tier</th>
                  <th>Status</th>
                  <th>Read</th>
                  <th>Accepted</th>
                  <th>Quarantined</th>
                  <th>Time (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {(runsQuery.data?.items ?? []).slice(0, runsVisible).map((r) => (
                  <tr key={r.run_id}>
                    <td>
                      <strong>{r.source_name}</strong>
                      <div style={{ fontSize: '11px', opacity: 0.7 }} className="font-mono">
                        {r.dataset_tier} · {r.run_id}
                      </div>
                    </td>
                    <td><span className="badge">{r.status}</span></td>
                    <td className="font-mono">{r.records_read}</td>
                    <td className="font-mono">{r.records_accepted}</td>
                    <td className="font-mono">{r.records_quarantined}</td>
                    <td className="font-mono" style={{ fontSize: '12px' }}>
                      {formatTimestamp(r.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(runsQuery.data?.items?.length ?? 0) > runsVisible && (
            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', opacity: 0.7 }}>
                Showing {runsVisible} of {runsQuery.data?.items.length}
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRunsVisible((v) => v + 10)}
              >
                Show More
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <div
            className="card-title"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}
          >
            <span>Quarantined Records (Click row for full details)</span>
            <button
              type="button"
              className="btn-secondary"
              disabled={replayMutation.isPending}
              onClick={() => replayMutation.mutate()}
            >
              {replayMutation.isPending ? 'Replaying...' : 'Replay Pending Records'}
            </button>
          </div>
          {replayBanner && (
            <div style={{ fontSize: '12px', marginBottom: '10px', opacity: 0.85 }}>{replayBanner}</div>
          )}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '28%' }}>Source / Record</th>
                  <th style={{ width: '56%' }}>Validation Errors</th>
                  <th style={{ width: '16%' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {(quarantineQuery.data?.items ?? []).slice(0, quarantineVisible).map((q) => {
                  const errs = parseErrors(q.errors_json);
                  const payload = parsePayloadPreview(q.raw_payload_json);
                  const title = payload?.job_title ? String(payload.job_title) : q.quarantine_id;
                  const summary = summarizeErrors(errs, q.errors_json);
                  const isSelected = selectedQuarantine?.quarantine_id === q.quarantine_id;

                  return (
                    <tr
                      key={q.quarantine_id}
                      onClick={() => setSelectedQuarantine(isSelected ? null : q)}
                      style={{
                        cursor: 'pointer',
                        backgroundColor: isSelected ? 'rgba(59, 130, 246, 0.08)' : undefined,
                      }}
                    >
                      <td style={{ maxWidth: '170px' }}>
                        <strong style={{ display: 'block', wordBreak: 'break-word' }}>{title}</strong>
                        <div style={{ fontSize: '11px', opacity: 0.7 }} className="font-mono">
                          {q.source_name}
                        </div>
                      </td>
                      <td style={{ fontSize: '12px', minWidth: '260px' }}>
                        <div
                          style={{
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {summary}
                        </div>
                      </td>
                      <td><span className="badge badge-warning">{q.status}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(quarantineQuery.data?.items?.length ?? 0) > quarantineVisible && (
            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', opacity: 0.7 }}>
                Showing {quarantineVisible} of {quarantineQuery.data?.items.length}
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setQuarantineVisible((v) => v + 10)}
              >
                Show More
              </button>
            </div>
          )}
        </div>
      </div>

      {selectedQuarantine && (
        <div
          onClick={() => setSelectedQuarantine(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 1000,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '760px',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
            }}
          >
            <div
              className="card-title"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}
            >
              <span>
                {selectedPayload?.job_title ? String(selectedPayload.job_title) : 'Quarantined Record Detail'}
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedQuarantine(null)}
              >
                Close
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'rgba(15, 23, 42, 0.04)',
                fontSize: '12px',
                marginBottom: '14px',
              }}
            >
              <div>
                <div style={{ opacity: 0.65 }}>Quarantine ID</div>
                <strong className="font-mono">{selectedQuarantine.quarantine_id}</strong>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>Source / Status</div>
                <strong>{selectedQuarantine.source_name}</strong> ·{' '}
                <span className="badge badge-warning">{selectedQuarantine.status}</span>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>Company</div>
                <strong>{selectedPayload?.company ? String(selectedPayload.company) : 'N/A'}</strong>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>Captured (UTC)</div>
                <strong className="font-mono">{formatTimestamp(selectedQuarantine.created_at)}</strong>
              </div>
            </div>

            <h4 style={{ marginBottom: '6px' }}>Summary</h4>
            <p style={{ fontSize: '13px', marginBottom: '14px' }}>
              {summarizeErrors(selectedErrors, selectedQuarantine.errors_json)}
            </p>

            <h4 style={{ marginBottom: '6px' }}>Validation Errors ({selectedErrors.length})</h4>
            <ul style={{ marginBottom: '14px', paddingLeft: '20px', fontSize: '13px' }}>
              {selectedErrors.map((err, i) => (
                <li key={i}>
                  <strong className="font-mono">{err.field || '__root__'}</strong> ({err.error_type}):{' '}
                  {err.message}
                </li>
              ))}
            </ul>

            <h4 style={{ marginBottom: '6px' }}>Raw Payload</h4>
            <pre
              className="font-mono"
              style={{
                fontSize: '12px',
                padding: '12px',
                borderRadius: '8px',
                background: '#0f172a',
                color: '#e2e8f0',
                overflowX: 'auto',
                maxHeight: '280px',
              }}
            >
              {selectedPayload
                ? JSON.stringify(selectedPayload, null, 2)
                : selectedQuarantine.raw_payload_json || 'No raw payload stored.'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
