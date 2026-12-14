import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
  return iso.replace('T', ' ').slice(0, 16);
}

function formatLatency(ms?: number | null): string {
  if (ms === null || ms === undefined) return 'N/A';
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.round(ms)} ms`;
}

function formatTierSummary(jobsByTier?: Record<string, number>): string {
  if (!jobsByTier) return 'All tiers';
  const parts: string[] = [];
  if (jobsByTier.empirical_baseline !== undefined) parts.push(`${jobsByTier.empirical_baseline} baseline`);
  if (jobsByTier.live_feed !== undefined) parts.push(`${jobsByTier.live_feed} live`);
  return parts.length > 0 ? parts.join(' · ') : 'All tiers';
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
    <div className="space-y-6">
      <div className="page-header mb-0">
        <h1>System &amp; AI Monitoring</h1>
        <p>Corpus health, AI extraction telemetry, pipeline runs, and quarantined records.</p>
      </div>

      <div className="kpi-grid mb-0">
        <StatCard
          label="Total corpus jobs"
          value={m.corpus.total_jobs}
          sub={formatTierSummary(m.corpus.jobs_by_tier)}
        />
        <StatCard
          label="AI extractions"
          value={m.ai_extractions.total}
          sub={`Avg confidence: ${m.ai_extractions.avg_confidence ?? 'N/A'}`}
        />
        <StatCard
          label="Pipeline runs"
          value={m.pipeline_health.total_runs}
          sub={`${m.pipeline_health.total_records_accepted} accepted · ${m.pipeline_health.pending_quarantined_records ?? m.pipeline_health.total_quarantined_records} pending`}
        />
        <StatCard
          label="Agent queries"
          value={m.agent_telemetry.total_queries}
          sub={`Avg latency: ${formatLatency(m.agent_telemetry.avg_latency_ms)}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-5">
        <Card className="min-w-0 rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Recent pipeline runs
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="text-xs font-semibold text-muted-foreground">Source / Tier</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">Status</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Read</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Accepted</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Quarantined</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Time (UTC)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(runsQuery.data?.items ?? []).slice(0, runsVisible).map((r) => (
                  <TableRow key={r.run_id}>
                    <TableCell>
                      <strong className="font-medium">{r.source_name}</strong>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {r.dataset_tier} · {r.run_id}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.records_read}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.records_accepted}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.records_quarantined}</TableCell>
                    <TableCell className="text-right font-mono text-xs whitespace-nowrap tabular-nums">
                      {formatTimestamp(r.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {(runsQuery.data?.items?.length ?? 0) > runsVisible && (
              <div className="mt-3 flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  Showing {runsVisible} of {runsQuery.data?.items.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRunsVisible((v) => v + 10)}
                >
                  Show more
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Quarantined records (click row for details)
            </CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={replayMutation.isPending}
              onClick={() => replayMutation.mutate()}
            >
              {replayMutation.isPending ? 'Replaying...' : 'Replay pending records'}
            </Button>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {replayBanner && (
              <Alert className="mb-3 rounded-xl border-border bg-background">
                <AlertDescription className="text-xs text-foreground">{replayBanner}</AlertDescription>
              </Alert>
            )}
            <Table className="md:table-fixed">
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="md:w-[30%] text-xs font-semibold text-muted-foreground">Source / Record</TableHead>
                  <TableHead className="md:w-[54%] text-xs font-semibold text-muted-foreground">Validation errors</TableHead>
                  <TableHead className="md:w-[16%] text-right text-xs font-semibold text-muted-foreground">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(quarantineQuery.data?.items ?? []).slice(0, quarantineVisible).map((q) => {
                  const errs = parseErrors(q.errors_json);
                  const payload = parsePayloadPreview(q.raw_payload_json);
                  const title = payload?.job_title ? String(payload.job_title) : q.quarantine_id;
                  const summary = summarizeErrors(errs, q.errors_json);
                  const isSelected = selectedQuarantine?.quarantine_id === q.quarantine_id;

                  return (
                    <TableRow
                      key={q.quarantine_id}
                      onClick={() => setSelectedQuarantine(isSelected ? null : q)}
                      className={isSelected ? 'cursor-pointer bg-accent/15' : 'cursor-pointer'}
                    >
                      <TableCell className="align-top whitespace-normal">
                        <strong className="block break-words font-medium text-foreground">{title}</strong>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {q.source_name}
                        </div>
                      </TableCell>
                      <TableCell className="align-top text-xs whitespace-normal">
                        <div className="line-clamp-3 break-words text-muted-foreground">{summary}</div>
                      </TableCell>
                      <TableCell className="text-right align-top">
                        <Badge variant="secondary" className="bg-[#d4943a]/15 text-[#9a6518]">
                          {q.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {(quarantineQuery.data?.items?.length ?? 0) > quarantineVisible && (
              <div className="mt-3 flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  Showing {quarantineVisible} of {quarantineQuery.data?.items.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuarantineVisible((v) => v + 10)}
                >
                  Show more
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(selectedQuarantine)} onOpenChange={(open) => !open && setSelectedQuarantine(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          {selectedQuarantine && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-semibold text-primary">
                  {selectedPayload?.job_title ? String(selectedPayload.job_title) : 'Quarantined record detail'}
                </DialogTitle>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-2.5 rounded-lg bg-background p-3 text-xs sm:grid-cols-2 md:grid-cols-4">
                <div>
                  <div className="text-muted-foreground">Quarantine ID</div>
                  <strong className="font-mono">{selectedQuarantine.quarantine_id}</strong>
                </div>
                <div>
                  <div className="text-muted-foreground">Source / Status</div>
                  <div className="flex items-center gap-1.5">
                    <strong>{selectedQuarantine.source_name}</strong>
                    <Badge variant="secondary" className="bg-[#d4943a]/15 text-[#9a6518]">
                      {selectedQuarantine.status}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Company</div>
                  <strong>{selectedPayload?.company ? String(selectedPayload.company) : 'N/A'}</strong>
                </div>
                <div>
                  <div className="text-muted-foreground">Captured (UTC)</div>
                  <strong className="font-mono">{formatTimestamp(selectedQuarantine.created_at)}</strong>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <h4 className="mb-1 font-semibold text-primary">Summary</h4>
                  <p className="text-[13px] text-foreground">
                    {summarizeErrors(selectedErrors, selectedQuarantine.errors_json)}
                  </p>
                </div>

                <div>
                  <h4 className="mb-1 font-semibold text-primary">
                    Validation errors ({selectedErrors.length})
                  </h4>
                  <ul className="list-disc space-y-1 pl-5 text-[13px]">
                    {selectedErrors.map((err, i) => (
                      <li key={i}>
                        <strong className="font-mono">{err.field || '__root__'}</strong> ({err.error_type}):{' '}
                        {err.message}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="mb-1 font-semibold text-primary">Raw payload</h4>
                  <pre className="max-h-72 overflow-x-auto rounded-lg bg-[#06274c] p-3 font-mono text-xs text-[#f0eff2]">
                    {selectedPayload
                      ? JSON.stringify(selectedPayload, null, 2)
                      : selectedQuarantine.raw_payload_json || 'No raw payload stored.'}
                  </pre>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
