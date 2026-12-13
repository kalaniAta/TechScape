import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import { ErrorState, LoadingState } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';
import { useJobsData } from '../hooks/useMarketData';

export function ExplorerPage() {
  const { filters, setFilter } = useDataset();
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const jobsQuery = useJobsData(500);

  const detailQuery = useQuery({
    queryKey: ['jobDetail', selectedJobId],
    queryFn: () => api.getJobDetail(selectedJobId!),
    enabled: Boolean(selectedJobId),
  });

  const extractionsQuery = useQuery({
    queryKey: ['jobExtractions', selectedJobId],
    queryFn: () => api.getJobExtractions(selectedJobId!),
    enabled: Boolean(selectedJobId),
  });

  const versionsQuery = useQuery({
    queryKey: ['jobVersions', selectedJobId],
    queryFn: () => api.getJobVersions(selectedJobId!),
    enabled: Boolean(selectedJobId),
  });

  if (jobsQuery.isLoading) return <LoadingState />;
  if (jobsQuery.isError) return <ErrorState message={jobsQuery.error.message} />;

  const jobs = jobsQuery.data?.items ?? [];

  return (
    <div>
      <div className="page-header">
        <h1>Raw Postings &amp; Provenance</h1>
        <p>Inspect normalized job records, version history, and AI extraction provenance.</p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">
          <span>Postings ({jobs.length})</span>
          <input
            type="search"
            className="filter-input"
            placeholder="Search title or company..."
            value={filters.search}
            onChange={(e) => setFilter('search', e.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Job Title</th>
                <th>Company</th>
                <th>Track</th>
                <th>Seniority</th>
                <th>Work Mode</th>
                <th>Source</th>
                <th>Posted</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr
                  key={job.job_id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedJobId(job.job_id)}
                >
                  <td><strong>{job.job_title}</strong></td>
                  <td>{job.company}</td>
                  <td><span className="badge">{job.career_category}</span></td>
                  <td>{job.seniority_level}</td>
                  <td>{job.work_mode}</td>
                  <td>{job.source}</td>
                  <td className="font-mono">{job.date_posted ?? 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedJobId && (
        <div className="card">
          <div className="card-title">
            <span>Provenance Inspector: {selectedJobId}</span>
            <button type="button" className="btn-secondary" onClick={() => setSelectedJobId(null)}>
              Close
            </button>
          </div>

          {detailQuery.isLoading ? (
            <p>Loading job details...</p>
          ) : detailQuery.data ? (
            <div style={{ display: 'grid', gap: 14 }}>
              <div>
                <strong>{detailQuery.data.job_title}</strong> at {detailQuery.data.company} (
                {detailQuery.data.location || 'Sri Lanka'})
                {detailQuery.data.source_url && (
                  <>
                    {' '}
                    —{' '}
                    <a href={detailQuery.data.source_url} target="_blank" rel="noreferrer">
                      Source Listing
                    </a>
                  </>
                )}
              </div>

              <div>
                <strong>Extracted Skills:</strong>{' '}
                {detailQuery.data.skills.map((s) => (
                  <span key={s.skill_name} className="badge" style={{ marginRight: 6 }}>
                    {s.skill_name}
                  </span>
                ))}
              </div>

              <div>
                <strong>Version History ({versionsQuery.data?.versions.length ?? 0}):</strong>
                <ul style={{ marginLeft: 18, marginTop: 6 }}>
                  {(versionsQuery.data?.versions ?? []).map((v) => (
                    <li key={v.version_number} className="font-mono" style={{ fontSize: '0.8rem' }}>
                      v{v.version_number} — {v.captured_at} ({v.content_hash.slice(0, 12)})
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <strong>AI Extractions ({extractionsQuery.data?.extractions.length ?? 0}):</strong>
                <ul style={{ marginLeft: 18, marginTop: 6 }}>
                  {(extractionsQuery.data?.extractions ?? []).map((ex) => (
                    <li key={ex.extraction_id} style={{ fontSize: '0.84rem' }}>
                      <strong>{ex.field_name}</strong>: {ex.extracted_value} (conf:{' '}
                      {ex.confidence_score}, {ex.extraction_method}, {ex.review_status})
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
