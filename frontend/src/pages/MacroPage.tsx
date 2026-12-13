import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/endpoints';
import { ErrorState, LoadingState } from '../components/UiState';
import { useMacroData } from '../hooks/useMarketData';
import type { MacroIndicatorItem } from '../types/api';

const PREDEFINED_INDICATORS = [
  'National Unemployment Rate',
  'Youth Unemployment Rate (20-29)',
  'Youth Unemployment Rate (15-24)',
  'Female Labour Force Participation Rate',
  'Telecommunications Computer & Info Export Earnings',
];

function suggestSourcePrefix(items: MacroIndicatorItem[], indicatorName: string): string {
  const match = items.find((m) => m.indicator_name === indicatorName);
  const src = match?.source ?? '';
  if (src.startsWith('DCS_LFS')) return 'DCS_LFS';
  if (src.startsWith('CBSL')) return 'CBSL_Annual_Report';
  return 'Official_Source';
}

export function MacroPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useMacroData();
  const [selectedIndicator, setSelectedIndicator] = useState('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [formIndicator, setFormIndicator] = useState(PREDEFINED_INDICATORS[0]);
  const [formYear, setFormYear] = useState('2026');
  const [formQuarter, setFormQuarter] = useState('Annual');
  const [formPopGroup, setFormPopGroup] = useState('');
  const [formUnit, setFormUnit] = useState('Percentage (%)');
  const [formValue, setFormValue] = useState('');
  const [formSource, setFormSource] = useState('');

  const items = data?.items ?? [];
  const indicators = Array.from(new Set(items.map((m) => m.indicator_name))).sort();

  function applyAutoFill(indName: string, yr: string, qtr: string) {
    setFormIndicator(indName);
    const sample = items.find((m) => m.indicator_name === indName);
    setFormUnit(sample?.unit || 'Percentage (%)');
    setFormPopGroup(sample?.population_group || '');
    const prefix = suggestSourcePrefix(items, indName);
    setFormSource(qtr === 'Annual' ? `${prefix}_${yr}` : `${prefix}_${qtr}_${yr}`);
  }

  function openAddForm() {
    const initialInd = PREDEFINED_INDICATORS.includes(selectedIndicator)
      ? selectedIndicator
      : PREDEFINED_INDICATORS[0];
    applyAutoFill(initialInd, formYear, formQuarter);
    setFormValue('');
    setShowAddForm(true);
  }

  const syncMutation = useMutation({
    mutationFn: () => api.syncMacro(true),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['macro'] });
      setSyncMessage(
        `Synced: ${res.csv_inserted} CSV added, ${res.csv_updated} CSV updated, ${res.world_bank_inserted} World Bank added (total: ${res.total_indicators}).`
      );
    },
    onError: (err: Error) => {
      setSyncMessage(`Sync failed: ${err.message}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: api.createMacro,
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['macro'] });
      setSelectedIndicator(saved.indicator_name);
      setShowAddForm(false);
      setSyncMessage(`Saved ${saved.indicator_name} (${saved.quarter} ${saved.year}: ${saved.value}) to DB & CSV.`);
    },
    onError: (err: Error) => {
      setSyncMessage(`Save failed: ${err.message}`);
    },
  });

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message={error.message} />;

  const activeIndicator = selectedIndicator || indicators[0] || '';
  const series = items
    .filter((m) => m.indicator_name === activeIndicator)
    .sort((a, b) => a.year - b.year);

  function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    const resolvedName = formIndicator.trim();
    const numVal = Number(formValue);
    const numYear = Number(formYear);
    if (!resolvedName || Number.isNaN(numVal) || Number.isNaN(numYear)) return;

    createMutation.mutate({
      indicator_name: resolvedName,
      year: numYear,
      quarter: formQuarter,
      population_group: formPopGroup.trim() || null,
      value: numVal,
      unit: formUnit.trim() || 'Percentage (%)',
      source: formSource.trim() || `Manual_${numYear}`,
    });
  }

  return (
    <div>
      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}
      >
        <div>
          <h1>Macro Labour (DCS / CBSL)</h1>
          <p>
            Longitudinal macroeconomic and ICT workforce indicators from official Sri Lankan sources:{' '}
            <a href="https://www.statistics.gov.lk/" target="_blank" rel="noreferrer">
              DCS Portal
            </a>
            {' · '}
            <a href="https://www.cbsl.gov.lk/statistics/economic-and-social-statistics" target="_blank" rel="noreferrer">
              CBSL Statistics
            </a>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => (showAddForm ? setShowAddForm(false) : openAddForm())}
          >
            {showAddForm ? 'Close Form' : '+ Add Macro Figure'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
          >
            {syncMutation.isPending ? 'Syncing Macro Data...' : 'Sync Macro Data'}
          </button>
        </div>
      </div>
      {syncMessage && (
        <div className="card" style={{ marginBottom: 16, padding: '10px 14px', fontSize: 13 }}>
          {syncMessage}
        </div>
      )}

      {showAddForm && (
        <form className="card" onSubmit={handleAddSubmit} style={{ marginBottom: 20 }}>
          <div className="card-title">Add Official Macro Figure (Saves to DB &amp; CSV)</div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 12,
              marginBottom: 12,
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Indicator Name</span>
              <select
                className="filter-select"
                value={formIndicator}
                onChange={(e) => applyAutoFill(e.target.value, formYear, formQuarter)}
              >
                {PREDEFINED_INDICATORS.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Year</span>
              <input
                className="filter-select"
                type="number"
                min={2000}
                max={2100}
                required
                value={formYear}
                onChange={(e) => {
                  setFormYear(e.target.value);
                  applyAutoFill(formIndicator, e.target.value, formQuarter);
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Quarter</span>
              <select
                className="filter-select"
                value={formQuarter}
                onChange={(e) => {
                  setFormQuarter(e.target.value);
                  applyAutoFill(formIndicator, formYear, e.target.value);
                }}
              >
                <option value="Annual">Annual</option>
                <option value="Q1">Q1</option>
                <option value="Q2">Q2</option>
                <option value="Q3">Q3</option>
                <option value="Q4">Q4</option>
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Value ({formUnit})</span>
              <input
                className="filter-select"
                type="number"
                step="any"
                required
                placeholder="e.g. 4.0"
                value={formValue}
                onChange={(e) => setFormValue(e.target.value)}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Unit (Auto-filled)</span>
              <input
                className="filter-select"
                required
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value)}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Population Group (Auto-filled)</span>
              <input
                className="filter-select"
                value={formPopGroup}
                onChange={(e) => setFormPopGroup(e.target.value)}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Source Citation (Auto-suggested)</span>
              <input
                className="filter-select"
                required
                value={formSource}
                onChange={(e) => setFormSource(e.target.value)}
              />
            </label>
          </div>

          <button type="submit" className="tier-btn active" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Saving...' : 'Save Macro Figure'}
          </button>
        </form>
      )}

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">
          <span>Indicator Trend: {activeIndicator || 'N/A'}</span>
          <select
            className="filter-select"
            value={activeIndicator}
            onChange={(e) => setSelectedIndicator(e.target.value)}
          >
            {indicators.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>
        </div>
        <div style={{ width: '100%', height: 320 }}>
          <ResponsiveContainer>
            <LineChart data={series}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="year" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="value" stroke="#06274c" strokeWidth={2.5} dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Indicator Observations</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Year</th>
                <th>Value</th>
                <th>Unit</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {series.map((m) => (
                <tr key={m.indicator_id}>
                  <td><strong>{m.indicator_name}</strong></td>
                  <td className="font-mono">{m.year}</td>
                  <td className="font-mono">{m.value.toLocaleString()}</td>
                  <td>{m.unit}</td>
                  <td><span className="badge">{m.source}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
