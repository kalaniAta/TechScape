import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
    <div className="space-y-5">
      <div className="page-header mb-0">
        <h1>Skills Demand</h1>
        <p>Most frequently requested technical and domain skills across active postings.</p>
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Top 15 skills
          </CardTitle>
          <select
            className="filter-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter skills by category"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <div style={{ width: '100%', height: 360 }}>
            <ResponsiveContainer>
              <BarChart data={filtered.slice(0, 15)} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 39, 76, 0.08)" />
                <XAxis type="number" tick={{ fontSize: 12, fill: '#4a6072' }} />
                <YAxis type="category" dataKey="skill_name" width={140} tick={{ fontSize: 12, fill: '#1a2332' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid rgba(6, 39, 76, 0.14)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="job_count" name="Postings" fill="#06274c" radius={[0, 6, 6, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Skill ranking table
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <Table>
            <TableHeader className="bg-background">
              <TableRow>
                <TableHead className="w-12 text-xs font-semibold text-muted-foreground">#</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">Skill</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">Category</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Job postings</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s, idx) => (
                <TableRow key={s.skill_name}>
                  <TableCell className="font-mono tabular-nums text-muted-foreground">{idx + 1}</TableCell>
                  <TableCell className="font-medium text-foreground">{s.skill_name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{s.skill_category}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{s.job_count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
