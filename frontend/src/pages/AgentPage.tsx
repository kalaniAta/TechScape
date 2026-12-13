import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Download, Send } from 'lucide-react';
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
    <div>
      <div className="page-header">
        <h1>AI Research Agent</h1>
        <p>Ask analytical questions grounded in the SQLite labour market database.</p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {PRESET_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="btn-secondary"
              onClick={() => {
                setQuery(prompt);
                mutation.mutate({ query: prompt, dataset_tier: tier });
              }}
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            type="text"
            className="filter-input"
            style={{ flex: 1, minWidth: 240 }}
            placeholder="Ask a research question (min 3 characters)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="filter-select"
            value={tier}
            onChange={(e) => setTier(e.target.value)}
          >
            <option value="all">All Tiers</option>
            <option value="empirical_baseline">Empirical Baseline</option>
            <option value="live_feed">Live Feed</option>
          </select>
          <button
            type="submit"
            className="btn-primary"
            disabled={mutation.isPending || query.trim().length < 3}
          >
            <Send size={16} />
            <span>{mutation.isPending ? 'Running...' : 'Run Query'}</span>
          </button>
        </form>
      </div>

      {mutation.isError && (
        <div className="alert-banner alert-error">{mutation.error.message}</div>
      )}

      {result && (
        <div className="card">
          <div className="card-title">
            <span>Research Report</span>
            <button type="button" className="btn-secondary" onClick={downloadMarkdown}>
              <Download size={14} style={{ marginRight: 6 }} />
              Download .md
            </button>
          </div>

          <pre
            style={{
              whiteSpace: 'pre-wrap',
              fontFamily: 'var(--font-main)',
              fontSize: '0.9rem',
              lineHeight: 1.65,
              marginBottom: 16,
            }}
          >
            {result.answer_markdown}
          </pre>

          <div className="kpi-sub font-mono">
            Mode: {result.mode} | Latency: {result.latency_ms ?? '-'} ms | Tools:{' '}
            {result.tools_called.join(', ') || 'none'} | Citations:{' '}
            {result.citations.map((c) => `${c.dataset_tier} (n=${c.sample_size})`).join(' | ') ||
              'N/A'}
          </div>
        </div>
      )}
    </div>
  );
}
