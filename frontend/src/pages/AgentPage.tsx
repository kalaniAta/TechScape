import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Download, Send } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '../api/endpoints';
import type { AgentQueryResponse } from '../types/api';

const PRESET_PROMPTS = [
  'What are the top 5 most demanded skills in Software Engineering?',
  'Compare entry-level accessibility across career tracks.',
  'Summarize salary disclosure rates and median LKR pay.',
];

export function AgentPage() {
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState('all');
  const [result, setResult] = useState<AgentQueryResponse | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: { query: string; dataset_tier: string }) => api.agentQuery(payload),
    onSuccess: (data) => setResult(data),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 3) return;
    mutation.mutate({ query: query.trim(), dataset_tier: tier });
  }

  function downloadMarkdown() {
    if (!result?.answer_markdown) return;
    const blob = new Blob([result.answer_markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'techscape_research_report.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="page-header mb-0">
        <h1>AI Research Agent</h1>
        <p>Ask analytical questions grounded in the SQLite labour market database.</p>
      </div>

      <Card className="rounded-[14px] border-border bg-card shadow-sm">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2">
            {PRESET_PROMPTS.map((prompt) => (
              <Button
                key={prompt}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery(prompt);
                  mutation.mutate({ query: prompt, dataset_tier: tier });
                }}
              >
                {prompt}
              </Button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2.5">
            <Input
              type="text"
              className="min-w-[240px] flex-1"
              placeholder="Ask a research question (min 3 characters)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="filter-select"
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              aria-label="Select dataset tier for agent query"
            >
              <option value="all">All tiers</option>
              <option value="empirical_baseline">Empirical baseline</option>
              <option value="live_feed">Live feed</option>
            </select>
            <Button
              type="submit"
              disabled={mutation.isPending || query.trim().length < 3}
              className="gap-1.5"
            >
              <Send size={16} strokeWidth={1.5} />
              <span>{mutation.isPending ? 'Running...' : 'Run query'}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {mutation.isError && (
        <Alert variant="destructive" className="rounded-xl border-destructive/30 bg-card">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Query failed</AlertTitle>
          <AlertDescription>{mutation.error.message}</AlertDescription>
        </Alert>
      )}

      {result && (
        <Card className="rounded-[14px] border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 pt-5 pb-3">
            <CardTitle className="text-base font-semibold text-primary">
              Research report
            </CardTitle>
            <Button type="button" variant="outline" size="sm" onClick={downloadMarkdown} className="gap-1.5">
              <Download size={14} strokeWidth={1.5} />
              <span>Download .md</span>
            </Button>
          </CardHeader>

          <CardContent className="space-y-4 px-5 pb-5">
            <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {result.answer_markdown}
            </pre>

            <div className="font-mono text-xs text-muted-foreground tabular-nums">
              Mode: {result.mode} | Latency: {result.latency_ms ?? '-'} ms | Tools:{' '}
              {result.tools_called.join(', ') || 'none'} | Citations:{' '}
              {result.citations.map((c) => `${c.dataset_tier} (n=${c.sample_size})`).join(' | ') ||
                'N/A'}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
