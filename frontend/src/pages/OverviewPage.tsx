import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ErrorState, LoadingState, StatCard } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';
import { useJobsData, useTopSkillsData } from '../hooks/useMarketData';

const COLORS = ['#06274c', '#8db4a2', '#3a8bc2', '#d4943a', '#6d9a87', '#b3c7af'];

export function OverviewPage() {
  const { datasetTier } = useDataset();
  const jobsQuery = useJobsData();
  const skillsQuery = useTopSkillsData(10);

  if (jobsQuery.isLoading) return <LoadingState />;
  if (jobsQuery.isError) return <ErrorState message={jobsQuery.error.message} />;

  const jobs = jobsQuery.data?.items ?? [];
  const total = jobsQuery.data?.total ?? jobs.length;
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
  ).map(([name, value]) => ({ name, value }));

  const topSkill = skillsQuery.data?.items?.[0]?.skill_name ?? 'N/A';

  return (
    <div>
      <div className="page-header">
        <h1>Executive Overview</h1>
        <p>
          Active data layer: <strong className="font-mono">{datasetTier}</strong> ({total} postings)
        </p>
      </div>

      <div className="kpi-grid">
        <StatCard label="Total Postings" value={total} sub="Filtered corpus size" />
        <StatCard label="Unique Employers" value={companies} sub="Active hiring organizations" />
        <StatCard label="Top Career Track" value={careerCounts[0]?.name ?? 'N/A'} sub={`${careerCounts[0]?.count ?? 0} postings`} />
        <StatCard label="Top Skill Demand" value={topSkill} sub="Most requested skill" />
        <StatCard label="Remote / Hybrid" value={`${flexiblePct}%`} sub={`${flexibleCount} flexible roles`} />
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Top Career Tracks by Volume</div>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <BarChart data={careerCounts} layout="vertical" margin={{ left: 20, right: 36, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  label={{
                    value: 'Number of Postings',
                    position: 'insideBottom',
                    offset: -10,
                    style: { fontSize: 12, fill: '#475569' },
                  }}
                />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Postings" fill="#06274c" radius={[0, 6, 6, 0]}>
                  <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: '#0f172a' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-title">Work Mode Distribution</div>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={workModeCounts}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={85}
                  label={({ name, value, percent }) =>
                    `${name}: ${value} (${Math.round((percent ?? 0) * 100)}%)`
                  }
                >
                  {workModeCounts.map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={32} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
