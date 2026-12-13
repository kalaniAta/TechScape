import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ErrorState, LoadingState } from '../components/UiState';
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
  const { data, isLoading, isError, error } = useJobsData();

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message={error.message} />;

  const jobs = data?.items ?? [];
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
    <div>
      <div className="page-header">
        <h1>Career Tracks &amp; Volume</h1>
        <p>Posting distribution, experience benchmarks, and median LKR compensation by track.</p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Postings by Career Track</div>
        <div style={{ width: '100%', height: 320 }}>
          <ResponsiveContainer>
            <BarChart data={roles}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="career_category" tick={{ fontSize: 11 }} />
              <YAxis />
              <Tooltip />
              <Bar dataKey="total_postings" fill="#8db4a2" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Career Track Breakdown</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Career Category</th>
                <th>Postings</th>
                <th>Avg Min Exp (yrs)</th>
                <th>Median Min Exp</th>
                <th>Median LKR Salary</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.career_category}>
                  <td><strong>{r.career_category}</strong></td>
                  <td className="font-mono">{r.total_postings}</td>
                  <td className="font-mono">{r.avg_experience_min ?? 'N/A'}</td>
                  <td className="font-mono">{r.median_experience_min ?? 'N/A'}</td>
                  <td className="font-mono">
                    {r.median_lkr_salary ? `LKR ${r.median_lkr_salary.toLocaleString()}` : 'Undisclosed'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
