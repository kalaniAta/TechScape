import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingState, StatCard } from '../components/UiState';
import { useJobsData } from '../hooks/useMarketData';

export function SalaryPage() {
  const { data, isLoading, isError, error } = useJobsData();

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message={error.message} />;

  const jobs = data?.items ?? [];
  const disclosed = jobs.filter((j) => j.salary_min !== null);
  const lkrJobs = disclosed.filter((j) => (j.currency || 'LKR').toUpperCase() === 'LKR');
  const disclosureRate = jobs.length ? Math.round((disclosed.length / jobs.length) * 100) : 0;

  const lkrMidpoints = lkrJobs
    .map((j) => ((j.salary_min ?? 0) + (j.salary_max ?? j.salary_min ?? 0)) / 2)
    .sort((a, b) => a - b);

  const medianLkr = lkrMidpoints.length
    ? lkrMidpoints[Math.floor(lkrMidpoints.length / 2)]
    : null;

  const bySeniority = Object.entries(
    lkrJobs.reduce<Record<string, number[]>>((acc, j) => {
      const mid = ((j.salary_min ?? 0) + (j.salary_max ?? j.salary_min ?? 0)) / 2;
      acc[j.seniority_level] = [...(acc[j.seniority_level] ?? []), mid];
      return acc;
    }, {})
  ).map(([seniority, vals]) => ({
    seniority,
    avgLkr: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
    count: vals.length,
  }));

  return (
    <div className="space-y-6">
      <div className="page-header mb-0">
        <h1>Compensation &amp; Currency</h1>
        <p>Salary transparency, currency mix, and LKR compensation benchmarks.</p>
      </div>

      <div className="kpi-grid mb-0">
        <StatCard label="Salary disclosed" value={`${disclosureRate}%`} sub={`${disclosed.length} of ${jobs.length} postings`} />
        <StatCard
          label="Median LKR midpoint"
          value={medianLkr ? `LKR ${Math.round(medianLkr).toLocaleString()}` : 'N/A'}
          sub={`${lkrJobs.length} LKR-denominated postings`}
        />
        <StatCard
          label="Non-LKR / Foreign"
          value={disclosed.length - lkrJobs.length}
          sub="USD / GBP / EUR pegged roles"
        />
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Average disclosed LKR salary by seniority
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {bySeniority.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No LKR salary disclosures in the current filtered slice.
            </p>
          ) : (
            <div style={{ width: '100%', height: 320 }}>
              <ResponsiveContainer>
                <BarChart data={bySeniority}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 39, 76, 0.08)" />
                  <XAxis dataKey="seniority" tick={{ fontSize: 12, fill: '#1a2332' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4a6072' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid rgba(6, 39, 76, 0.14)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="avgLkr" name="Avg LKR" fill="#8db4a2" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
