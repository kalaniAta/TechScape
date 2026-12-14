import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';
import { useJobsData } from '../hooks/useMarketData';

const PAGE_SIZE = 20;

export function ExplorerPage() {
  const { filters, setFilter, resetFilters } = useDataset();
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const jobsQuery = useJobsData(500);

  const detailQuery = useQuery({
    queryKey: ['jobDetail', selectedJobId],
    queryFn: () => api.getJobDetail(selectedJobId!),
    enabled: Boolean(selectedJobId),
  });

  const extractionsQuery = useQuery({
    queryKey: ['jobExtractions', selectedJobId],
    queryFn: () => api.getJobExtractions(selectedJobId!),
    enabled: Boolean(selectedJobId),
    retry: false,
  });

  const versionsQuery = useQuery({
    queryKey: ['jobVersions', selectedJobId],
    queryFn: () => api.getJobVersions(selectedJobId!),
    enabled: Boolean(selectedJobId),
    retry: false,
  });

  if (jobsQuery.isLoading) return <LoadingState />;
  if (jobsQuery.isError) return <ErrorState message={jobsQuery.error.message} />;

  const jobs = jobsQuery.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(jobs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const visibleJobs = jobs.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="page-header mb-0">
        <h1>Raw Postings &amp; Provenance</h1>
        <p>Inspect normalized job records, version history, and AI extraction provenance. Click any row to inspect.</p>
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
          <CardTitle className="text-base font-semibold text-primary">
            Postings ({jobs.length})
          </CardTitle>
          <Input
            type="search"
            className="w-full max-w-xs"
            placeholder="Search title or company..."
            value={filters.search}
            onChange={(e) => {
              setFilter('search', e.target.value);
              setPage(1);
            }}
          />
        </CardHeader>

        <CardContent className="px-5 pb-5">
          {jobs.length === 0 ? (
            <EmptyState
              title="No postings match your search or filters"
              description="Try clearing your search query or resetting the header filters."
              onReset={() => {
                resetFilters();
                setPage(1);
              }}
            />
          ) : (
            <>
              <Table className="lg:table-fixed">
                <TableHeader className="bg-background">
                  <TableRow>
                    <TableHead className="lg:w-[24%] text-xs font-semibold text-muted-foreground">Job title</TableHead>
                    <TableHead className="lg:w-[18%] text-xs font-semibold text-muted-foreground">Company</TableHead>
                    <TableHead className="lg:w-[18%] text-xs font-semibold text-muted-foreground">Track</TableHead>
                    <TableHead className="lg:w-[9%] text-xs font-semibold text-muted-foreground">Seniority</TableHead>
                    <TableHead className="lg:w-[10%] text-xs font-semibold text-muted-foreground">Work mode</TableHead>
                    <TableHead className="lg:w-[10%] text-xs font-semibold text-muted-foreground">Source</TableHead>
                    <TableHead className="lg:w-[11%] text-right text-xs font-semibold text-muted-foreground">Posted</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleJobs.map((job) => (
                    <TableRow
                      key={job.job_id}
                      className="cursor-pointer"
                      onClick={() => setSelectedJobId(job.job_id)}
                    >
                      <TableCell className="truncate font-medium text-foreground" title={job.job_title}>
                        {job.job_title}
                      </TableCell>
                      <TableCell className="truncate" title={job.company}>
                        {job.company}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="max-w-full justify-start">
                          <span className="truncate">{job.career_category}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{job.seniority_level}</TableCell>
                      <TableCell className="whitespace-nowrap">{job.work_mode}</TableCell>
                      <TableCell className="truncate" title={job.source}>
                        {job.source}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs whitespace-nowrap tabular-nums">
                        {job.date_posted ?? 'N/A'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {totalPages > 1 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, jobs.length)} of {jobs.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="gap-1"
                    >
                      <ChevronLeft size={14} strokeWidth={1.5} />
                      <span>Previous</span>
                    </Button>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      Page {safePage} / {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight size={14} strokeWidth={1.5} />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedJobId)} onOpenChange={(open) => !open && setSelectedJobId(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-semibold text-primary">
              Provenance inspector: {selectedJobId}
            </DialogTitle>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading job details...</p>
          ) : detailQuery.data ? (
            <div className="grid gap-4 text-sm">
              <div className="rounded-lg bg-background p-3">
                <strong className="text-primary">{detailQuery.data.job_title}</strong> at{' '}
                {detailQuery.data.company} ({detailQuery.data.location || 'Sri Lanka'})
                {detailQuery.data.source_url && (
                  <>
                    {' '}
                    —{' '}
                    <a
                      href={detailQuery.data.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#4f7c69] underline underline-offset-2"
                    >
                      Source listing
                    </a>
                  </>
                )}
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-primary">Extracted skills</div>
                <div className="flex flex-wrap gap-1.5">
                  {detailQuery.data.skills.map((s) => (
                    <Badge key={s.skill_name} variant="secondary">
                      {s.skill_name}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 font-semibold text-primary">
                  Version history ({versionsQuery.data?.versions.length ?? 0})
                </div>
                <ul className="list-disc space-y-1 pl-5">
                  {(versionsQuery.data?.versions ?? []).map((v) => (
                    <li key={v.version_number} className="font-mono text-xs text-muted-foreground">
                      v{v.version_number} — {v.captured_at} ({v.content_hash.slice(0, 12)})
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="mb-1 font-semibold text-primary">
                  AI extractions ({extractionsQuery.data?.extractions.length ?? 0})
                </div>
                <ul className="list-disc space-y-1 pl-5">
                  {(extractionsQuery.data?.extractions ?? []).map((ex) => (
                    <li key={ex.extraction_id} className="text-[13px]">
                      <strong>{ex.field_name}</strong>: {ex.extracted_value}{' '}
                      <span className="font-mono text-xs text-muted-foreground">
                        (conf: {ex.confidence_score}, {ex.extraction_method}, {ex.review_status})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
