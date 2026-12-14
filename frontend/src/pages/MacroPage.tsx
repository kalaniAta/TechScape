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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
    <div className="space-y-5">
      <div className="page-header mb-0 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1>Macro Labour (DCS / CBSL)</h1>
          <p>
            Longitudinal macroeconomic and ICT workforce indicators from official Sri Lankan sources:{' '}
            <a href="https://www.statistics.gov.lk/" target="_blank" rel="noreferrer" className="text-[#4f7c69] underline underline-offset-2">
              DCS Portal
            </a>
            {' · '}
            <a href="https://www.cbsl.gov.lk/statistics/economic-and-social-statistics" target="_blank" rel="noreferrer" className="text-[#4f7c69] underline underline-offset-2">
              CBSL Statistics
            </a>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => (showAddForm ? setShowAddForm(false) : openAddForm())}
          >
            {showAddForm ? 'Close form' : '+ Add macro figure'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
          >
            {syncMutation.isPending ? 'Syncing macro data...' : 'Sync macro data'}
          </Button>
        </div>
      </div>

      {syncMessage && (
        <Alert className="rounded-xl border-border bg-card">
          <AlertDescription className="text-xs text-foreground">{syncMessage}</AlertDescription>
        </Alert>
      )}

      {showAddForm && (
        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base font-semibold text-primary">
              Add official macro figure (saves to DB &amp; CSV)
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  <span>Indicator name</span>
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

                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  <span>Year</span>
                  <Input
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

                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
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

                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  <span>Value ({formUnit})</span>
                  <Input
                    type="number"
                    step="any"
                    required
                    placeholder="e.g. 4.0"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  <span>Unit (auto-filled)</span>
                  <Input
                    required
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  <span>Population group (auto-filled)</span>
                  <Input
                    value={formPopGroup}
                    onChange={(e) => setFormPopGroup(e.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  <span>Source citation (auto-suggested)</span>
                  <Input
                    required
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value)}
                  />
                </label>
              </div>

              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving...' : 'Save macro figure'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Indicator trend: {activeIndicator || 'N/A'}
          </CardTitle>
          <select
            className="filter-select"
            value={activeIndicator}
            onChange={(e) => setSelectedIndicator(e.target.value)}
            aria-label="Select macro indicator"
          >
            {indicators.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer>
              <LineChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 39, 76, 0.08)" />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#4a6072' }} />
                <YAxis tick={{ fontSize: 12, fill: '#4a6072' }} />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="#06274c" strokeWidth={2.5} dot />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base font-semibold text-primary">
            Indicator observations
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <Table>
            <TableHeader className="bg-background">
              <TableRow>
                <TableHead className="text-xs font-semibold text-muted-foreground">Indicator</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Year</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Value</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">Unit</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {series.map((m) => (
                <TableRow key={m.indicator_id}>
                  <TableCell className="font-medium">{m.indicator_name}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{m.year}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{m.value.toLocaleString()}</TableCell>
                  <TableCell>{m.unit}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{m.source}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
