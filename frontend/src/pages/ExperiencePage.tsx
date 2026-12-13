import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
    <div>
      <div className="page-header">
        <h1>Experience &amp; Accessibility</h1>
        <p>Seniority distribution and entry-level accessibility for graduates and interns.</p>
      </div>

      <div className="kpi-grid">
        <StatCard label="Entry-Level Accessible" value={`${entryPct}%`} sub={`${entryFriendly.length} Intern/Junior or ≤1 yr roles`} />
        <StatCard label="Total Evaluated" value={jobs.length} sub="Filtered postings" />
      </div>

      <div className="card">
        <div className="card-title">Seniority Distribution</div>
        <div style={{ width: '100%', height: 320 }}>
          <ResponsiveContainer>
            <BarChart data={seniorityDist}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="seniority" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="count" fill="#06274c" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
