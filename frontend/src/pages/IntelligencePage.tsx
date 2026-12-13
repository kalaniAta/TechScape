import { useQuery } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import { ErrorState, LoadingState } from '../components/UiState';
import { useDataset } from '../context/DatasetContext';

export function IntelligencePage() {
  const { datasetTier } = useDataset();

  const coQuery = useQuery({
    queryKey: ['cooccurrence', datasetTier],
    queryFn: () => api.cooccurrence({ dataset_tier: datasetTier, limit: 15 }),
  });

  const emergingQuery = useQuery({
    queryKey: ['emerging'],
    queryFn: () => api.emergingTech({ limit: 15 }),
  });

  const trendsQuery = useQuery({
    queryKey: ['timeTrends', datasetTier],
    queryFn: () => api.timeTrends({ dataset_tier: datasetTier, granularity: 'month' }),
  });

  if (coQuery.isLoading || emergingQuery.isLoading || trendsQuery.isLoading) {
    return <LoadingState />;
  }
  if (coQuery.isError) return <ErrorState message={coQuery.error.message} />;

  return (
    <div>
      <div className="page-header">
        <h1>Market Intelligence</h1>
        <p>Skill co-occurrence networks, emerging technology shifts, and temporal posting velocity.</p>
      </div>

      {emergingQuery.data?.sample_size_warning && (
        <div className="alert-banner">{emergingQuery.data.sample_size_warning}</div>
      )}

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Top Co-occurring Skill Pairs</div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Skill Pair</th>
                  <th>Jobs</th>
                  <th>Support</th>
                  <th>Jaccard</th>
                </tr>
              </thead>
              <tbody>
                {(coQuery.data?.pairs ?? []).map((p) => (
                  <tr key={`${p.skill_a}-${p.skill_b}`}>
                    <td><strong>{p.skill_a}</strong> + {p.skill_b}</td>
                    <td className="font-mono">{p.pair_count}</td>
                    <td className="font-mono">{p.support_pct}%</td>
                    <td className="font-mono">{p.jaccard_similarity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-title">Emerging vs. Baseline Penetration</div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Status</th>
                  <th>Baseline %</th>
                  <th>Live %</th>
                  <th>Delta</th>
                </tr>
              </thead>
              <tbody>
                {(emergingQuery.data?.items ?? []).map((e) => (
                  <tr key={e.skill_name}>
                    <td><strong>{e.skill_name}</strong></td>
                    <td>
                      <span
                        className={`badge ${
                          e.status === 'emerging'
                            ? 'badge-success'
                            : e.status === 'declining'
                              ? 'badge-danger'
                              : ''
                        }`}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td className="font-mono">{e.baseline_pct}%</td>
                    <td className="font-mono">{e.comparison_pct}%</td>
                    <td className="font-mono">
                      {e.delta_pct >= 0 ? '+' : ''}
                      {e.delta_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Monthly Posting &amp; Version Velocity</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Period</th>
                <th>Postings</th>
                <th>Versions Captured</th>
              </tr>
            </thead>
            <tbody>
              {(trendsQuery.data?.periods ?? []).map((p) => (
                <tr key={p.period}>
                  <td className="font-mono">{p.period}</td>
                  <td className="font-mono">{p.total_postings}</td>
                  <td className="font-mono">{p.versions_captured}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
