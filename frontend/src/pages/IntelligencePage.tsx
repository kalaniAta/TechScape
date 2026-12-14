import { useQuery } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '../api/endpoints';
import { ErrorState, LoadingState } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';

export function IntelligencePage() {
  const { datasetTier } = useDataset();

  const coQuery = useQuery({
    queryKey: ['cooccurrence', datasetTier],
    queryFn: () => api.cooccurrence({ dataset_tier: datasetTier, limit: 15 }),
  });

  const emergingQuery = useQuery({
    queryKey: ['emerging'],
    queryFn: () => api.emergingTech({ limit: 15 }),
  });

  const trendsQuery = useQuery({
    queryKey: ['timeTrends', datasetTier],
    queryFn: () => api.timeTrends({ dataset_tier: datasetTier, granularity: 'month' }),
  });

  if (coQuery.isLoading || emergingQuery.isLoading || trendsQuery.isLoading) {
    return <LoadingState />;
  }
  if (coQuery.isError) return <ErrorState message={coQuery.error.message} />;

  return (
    <div className="space-y-5">
      <div className="page-header mb-0">
        <h1>Market Intelligence</h1>
        <p>Skill co-occurrence networks, emerging technology shifts, and temporal posting velocity.</p>
      </div>

      {emergingQuery.data?.sample_size_warning && (
        <Alert className="rounded-xl border-accent/45 bg-accent/15 text-primary">
          <Info className="h-4 w-4" />
          <AlertDescription className="text-primary">
            {emergingQuery.data.sample_size_warning}
          </AlertDescription>
        </Alert>
      )}

      <div className="charts-grid mb-0">
        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Top co-occurring skill pairs
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="text-xs font-semibold text-muted-foreground">Skill pair</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Jobs</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Support</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Jaccard</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(coQuery.data?.pairs ?? []).map((p) => (
                  <TableRow key={`${p.skill_a}-${p.skill_b}`}>
                    <TableCell>
                      <strong className="font-medium">{p.skill_a}</strong> + {p.skill_b}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.pair_count}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.support_pct}%</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.jaccard_similarity}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Emerging vs. baseline penetration
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="text-xs font-semibold text-muted-foreground">Skill</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">Status</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Baseline %</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Live %</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground">Delta</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(emergingQuery.data?.items ?? []).map((e) => (
                  <TableRow key={e.skill_name}>
                    <TableCell className="font-medium">{e.skill_name}</TableCell>
                    <TableCell>
                      <Badge
                        variant={e.status === 'declining' ? 'destructive' : 'secondary'}
                        className={
                          e.status === 'emerging'
                            ? 'bg-[#2e9e6e]/15 text-[#2e9e6e]'
                            : undefined
                        }
                      >
                        {e.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{e.baseline_pct}%</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{e.comparison_pct}%</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {e.delta_pct >= 0 ? '+' : ''}
                      {e.delta_pct}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Monthly posting &amp; version velocity
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <Table>
            <TableHeader className="bg-background">
              <TableRow>
                <TableHead className="text-xs font-semibold text-muted-foreground">Period</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Postings</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Versions captured</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(trendsQuery.data?.periods ?? []).map((pt) => (
                <TableRow key={pt.period}>
                  <TableCell className="font-mono tabular-nums">{pt.period}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{pt.total_postings}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{pt.versions_captured}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
