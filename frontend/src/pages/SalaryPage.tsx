import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
    <div>
      <div className="page-header">
        <h1>Compensation &amp; Currency</h1>
        <p>Salary transparency, currency mix, and LKR compensation benchmarks.</p>
      </div>

      <div className="kpi-grid">
        <StatCard label="Salary Disclosed" value={`${disclosureRate}%`} sub={`${disclosed.length} of ${jobs.length} postings`} />
        <StatCard
          label="Median LKR Midpoint"
          value={medianLkr ? `LKR ${Math.round(medianLkr).toLocaleString()}` : 'N/A'}
          sub={`${lkrJobs.length} LKR-denominated postings`}
        />
        <StatCard
          label="Non-LKR / Foreign"
          value={disclosed.length - lkrJobs.length}
          sub="USD / GBP / EUR pegged roles"
        />
      </div>

      <div className="card">
        <div className="card-title">Average Disclosed LKR Salary by Seniority</div>
        {bySeniority.length === 0 ? (
          <p className="kpi-sub">No LKR salary disclosures in the current filtered slice.</p>
        ) : (
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer>
              <BarChart data={bySeniority}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="seniority" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="avgLkr" fill="#8db4a2" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
