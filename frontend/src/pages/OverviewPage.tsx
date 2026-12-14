import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState, StatCard } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';
import { useJobsData, useTopSkillsData } from '../hooks/useMarketData';

const COLORS = ['#06274c', '#8db4a2', '#3a8bc2', '#d4943a', '#4f7c69', '#b3c7af'];

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid rgba(6, 39, 76, 0.14)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#1a2332',
};

export function OverviewPage() {
  const { datasetTier, resetFilters } = useDataset();
  const jobsQuery = useJobsData();
  const skillsQuery = useTopSkillsData(10);

  if (jobsQuery.isLoading) return <LoadingState />;
  if (jobsQuery.isError) return <ErrorState message={jobsQuery.error.message} />;

  const jobs = jobsQuery.data?.items ?? [];
  const total = jobsQuery.data?.total ?? jobs.length;

  if (jobs.length === 0) {
    return (
      <div className="space-y-6">
        <div className="page-header mb-0">
          <h1>Executive Overview</h1>
          <p>
            Active data layer: <strong className="font-mono font-medium">{datasetTier}</strong> (0 postings)
          </p>
        </div>
        <EmptyState
          title="No postings match the active filters"
          description="Clear one or more filters in the header to restore overview metrics and charts."
          onReset={resetFilters}
        />
      </div>
    );
  }

  const companies = new Set(jobs.map((j) => j.company).filter(Boolean)).size;
  const flexibleCount = jobs.filter(
    (j) => j.work_mode === 'Remote' || j.work_mode === 'Hybrid'
  ).length;
  const flexiblePct = jobs.length ? Math.round((flexibleCount / jobs.length) * 100) : 0;

  const careerCounts = Object.entries(
    jobs.reduce<Record<string, number>>((acc, j) => {
      acc[j.career_category] = (acc[j.career_category] || 0) + 1;
      return acc;
    }, {})
  )
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const workModeCounts = Object.entries(
    jobs.reduce<Record<string, number>>((acc, j) => {
      const wm = j.work_mode || 'Unspecified';
      acc[wm] = (acc[wm] || 0) + 1;
      return acc;
    }, {})
  )
    .map(([name, value]) => ({
      name,
      value,
      pct: jobs.length ? Math.round((value / jobs.length) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const topSkill = skillsQuery.data?.items?.[0]?.skill_name ?? 'N/A';

  return (
    <div className="space-y-6">
      <div className="page-header mb-0">
        <h1>Executive Overview</h1>
        <p>
          Active data layer: <strong className="font-mono font-medium">{datasetTier}</strong> ({total} postings)
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total postings" value={total} sub="Filtered corpus size" />
        <StatCard label="Unique employers" value={companies} sub="Active hiring organizations" />
        <StatCard label="Top career track" value={careerCounts[0]?.name ?? 'N/A'} sub={`${careerCounts[0]?.count ?? 0} postings`} />
        <StatCard label="Top skill demand" value={topSkill} sub="Most requested skill" />
        <StatCard label="Remote / Hybrid" value={`${flexiblePct}%`} sub={`${flexibleCount} flexible roles`} />
      </div>

      <div className="charts-grid mb-0">
        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Top career tracks by volume
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={careerCounts} layout="vertical" margin={{ left: 4, right: 32, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 39, 76, 0.08)" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#4a6072' }}
                    label={{
                      value: 'Number of postings',
                      position: 'insideBottom',
                      offset: -10,
                      style: { fontSize: 12, fill: '#4a6072' },
                    }}
                  />
                  <YAxis type="category" dataKey="name" width={132} tick={{ fontSize: 11.5, fill: '#1a2332' }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Postings" fill="#06274c" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                    <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: '#1a2332' }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Work mode distribution
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
              <div className="h-[220px] w-full max-w-[240px] shrink-0">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={workModeCounts}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {workModeCounts.map((entry, idx) => (
                        <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="w-full flex-1 space-y-2.5 text-sm">
                {workModeCounts.map((entry, idx) => (
                  <li
                    key={entry.name}
                    className="flex items-center justify-between border-b border-border pb-2 last:border-b-0 last:pb-0"
                  >
                    <span className="flex items-center gap-2 font-medium text-foreground">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      <strong className="text-sm font-semibold text-primary">{entry.value}</strong> ({entry.pct}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
