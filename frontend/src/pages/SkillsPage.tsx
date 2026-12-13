import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ErrorState, LoadingState } from '../components/UiState';
import { useTopSkillsData } from '../hooks/useMarketData';

export function SkillsPage() {
  const [categoryFilter, setCategoryFilter] = useState('');
  const { data, isLoading, isError, error } = useTopSkillsData(50);

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message={error.message} />;

  const allSkills = data?.items ?? [];
  const categories = Array.from(new Set(allSkills.map((s) => s.skill_category))).sort();
  const filtered = categoryFilter
    ? allSkills.filter((s) => s.skill_category === categoryFilter)
    : allSkills;

  return (
    <div>
      <div className="page-header">
        <h1>Skills Demand</h1>
        <p>Most frequently requested technical and domain skills across active postings.</p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">
          <span>Top 15 Skills</span>
          <select
            className="filter-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        <div style={{ width: '100%', height: 360 }}>
          <ResponsiveContainer>
            <BarChart data={filtered.slice(0, 15)} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="skill_name" width={140} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="job_count" fill="#06274c" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Skill Ranking Table</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Skill</th>
                <th>Category</th>
                <th>Job Postings</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s, idx) => (
                <tr key={s.skill_name}>
                  <td className="font-mono">{idx + 1}</td>
                  <td><strong>{s.skill_name}</strong></td>
                  <td><span className="badge">{s.skill_category}</span></td>
                  <td className="font-mono">{s.job_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
