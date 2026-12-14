import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';
import { useJobsData } from '../hooks/useMarketData';
import type { JobItem } from '../types/api';

function calcMedian(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(val * 100) / 100;
}

export function CareersPage() {
  const { resetFilters } = useDataset();
  const { data, isLoading, isError, error } = useJobsData();

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message={error.message} />;

  const jobs = data?.items ?? [];
  if (jobs.length === 0) {
    return (
      <div className="space-y-5">
        <div className="page-header mb-0">
          <h1>Career Tracks &amp; Volume</h1>
          <p>Posting distribution, experience benchmarks, and median LKR compensation by track.</p>
        </div>
        <EmptyState onReset={resetFilters} />
      </div>
    );
  }
  const grouped = jobs.reduce<Record<string, JobItem[]>>((acc, job) => {
    const cat = job.career_category || 'Uncategorized';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(job);
    return acc;
  }, {});

  const roles = Object.entries(grouped)
    .map(([career_category, items]) => {
      const exps = items
        .map((j) => j.experience_min)
        .filter((v): v is number => v !== null && v !== undefined);
      const lkrMids = items
        .filter((j) => j.currency === 'LKR' && j.salary_min !== null && j.salary_min !== undefined)
        .map((j) => ((j.salary_min as number) + (j.salary_max ?? (j.salary_min as number))) / 2);

      return {
        career_category,
        total_postings: items.length,
        avg_experience_min: exps.length
          ? Math.round((exps.reduce((s, v) => s + v, 0) / exps.length) * 100) / 100
          : null,
        median_experience_min: calcMedian(exps),
        median_lkr_salary: calcMedian(lkrMids),
      };
    })
    .sort((a, b) => b.total_postings - a.total_postings);

  return (
    <div className="space-y-5">
      <div className="page-header mb-0">
        <h1>Career Tracks &amp; Volume</h1>
        <p>Posting distribution, experience benchmarks, and median LKR compensation by track.</p>
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Postings by career track
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer>
              <BarChart data={roles}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 39, 76, 0.08)" />
                <XAxis dataKey="career_category" tick={{ fontSize: 11, fill: '#4a6072' }} />
                <YAxis tick={{ fontSize: 12, fill: '#4a6072' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid rgba(6, 39, 76, 0.14)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total_postings" name="Postings" fill="#8db4a2" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Career track breakdown
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <Table>
            <TableHeader className="bg-background">
              <TableRow>
                <TableHead className="text-xs font-semibold text-muted-foreground">Career category</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Postings</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Avg min exp (yrs)</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Median min exp</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Median LKR salary</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((r) => (
                <TableRow key={r.career_category}>
                  <TableCell className="font-medium text-foreground">{r.career_category}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{r.total_postings}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{r.avg_experience_min ?? 'N/A'}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{r.median_experience_min ?? 'N/A'}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {r.median_lkr_salary ? `LKR ${r.median_lkr_salary.toLocaleString()}` : 'Undisclosed'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
