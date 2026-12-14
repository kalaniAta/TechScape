import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingState, StatCard } from '../components/UiState';
import { useJobsData } from '../hooks/useMarketData';

export function ExperiencePage() {
  const { data, isLoading, isError, error } = useJobsData();

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message={error.message} />;

  const jobs = data?.items ?? [];
  const entryFriendly = jobs.filter(
    (j) =>
      j.seniority_level === 'Intern' ||
      j.seniority_level === 'Junior' ||
      (j.experience_min !== null && j.experience_min <= 1)
  );
  const entryPct = jobs.length ? Math.round((entryFriendly.length / jobs.length) * 100) : 0;

  const seniorityDist = Object.entries(
    jobs.reduce<Record<string, number>>((acc, j) => {
      acc[j.seniority_level] = (acc[j.seniority_level] || 0) + 1;
      return acc;
    }, {})
  ).map(([seniority, count]) => ({ seniority, count }));

  return (
    <div className="space-y-6">
      <div className="page-header mb-0">
        <h1>Experience &amp; Accessibility</h1>
        <p>Seniority distribution and entry-level accessibility for graduates and interns.</p>
      </div>

      <div className="kpi-grid mb-0">
        <StatCard label="Entry-level accessible" value={`${entryPct}%`} sub={`${entryFriendly.length} Intern/Junior or ≤1 yr roles`} />
        <StatCard label="Total evaluated" value={jobs.length} sub="Filtered postings" />
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Seniority distribution
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer>
              <BarChart data={seniorityDist}>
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
                <Bar dataKey="count" name="Postings" fill="#06274c" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
