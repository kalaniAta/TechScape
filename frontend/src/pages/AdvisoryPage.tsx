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
    <div>
      <div className="page-header">
        <h1>Student Insights Guide</h1>
        <p>Evidence-backed career preparation guidance derived from the active posting corpus.</p>
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">1. Core Skills to Prioritize</div>
          <p className="kpi-sub" style={{ marginBottom: 12 }}>
            Ranked by frequency across {jobs.length} postings:
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {topSkills.map((s) => (
              <span key={s.skill_name} className="badge">
                {s.skill_name} ({s.job_count})
              </span>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-title">2. Entry-Level Market Readiness</div>
          <p style={{ fontSize: '0.92rem', lineHeight: 1.6 }}>
            Out of <strong>{jobs.length}</strong> active postings,{' '}
            <strong>{entryCount}</strong> ({jobs.length ? Math.round((entryCount / jobs.length) * 100) : 0}%)
            explicitly target Intern/Junior candidates or require &le; 1 year of experience.
          </p>
          {careerCounts[0] && (
            <p style={{ fontSize: '0.92rem', lineHeight: 1.6, marginTop: 10 }}>
              The highest-volume career track is <strong>{careerCounts[0][0]}</strong> with{' '}
              <strong>{careerCounts[0][1]}</strong> postings.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
