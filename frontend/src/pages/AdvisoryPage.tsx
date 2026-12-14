import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingState } from '../components/UiState';
import { useJobsData, useTopSkillsData } from '../hooks/useMarketData';

export function AdvisoryPage() {
  const jobsQuery = useJobsData();
  const skillsQuery = useTopSkillsData(10);

  if (jobsQuery.isLoading || skillsQuery.isLoading) return <LoadingState />;
  if (jobsQuery.isError) return <ErrorState message={jobsQuery.error.message} />;

  const jobs = jobsQuery.data?.items ?? [];
  const topSkills = skillsQuery.data?.items ?? [];

  const careerCounts = Object.entries(
    jobs.reduce<Record<string, number>>((acc, j) => {
      acc[j.career_category] = (acc[j.career_category] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  const entryCount = jobs.filter(
    (j) =>
      j.seniority_level === 'Intern' ||
      j.seniority_level === 'Junior' ||
      (j.experience_min !== null && j.experience_min <= 1)
  ).length;

  return (
    <div className="space-y-6">
      <div className="page-header mb-0">
        <h1>Student Insights Guide</h1>
        <p>Evidence-backed career preparation guidance derived from the active posting corpus.</p>
      </div>

      <div className="charts-grid mb-0">
        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              1. Core skills to prioritize
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Ranked by frequency across {jobs.length} postings
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <div className="flex flex-wrap gap-2">
              {topSkills.map((s) => (
                <Badge key={s.skill_name} variant="secondary" className="font-mono text-xs">
                  {s.skill_name} ({s.job_count})
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              2. Entry-level market readiness
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 px-5 pb-5 text-sm leading-relaxed text-foreground">
            <p>
              Out of <strong className="font-mono font-semibold">{jobs.length}</strong> active postings,{' '}
              <strong className="font-mono font-semibold">{entryCount}</strong> (
              <span className="font-mono tabular-nums">
                {jobs.length ? Math.round((entryCount / jobs.length) * 100) : 0}%
              </span>
              ) explicitly target Intern/Junior candidates or require &le; 1 year of experience.
            </p>
            {careerCounts[0] && (
              <p>
                The highest-volume career track is <strong>{careerCounts[0][0]}</strong> with{' '}
                <strong className="font-mono font-semibold">{careerCounts[0][1]}</strong> postings.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
