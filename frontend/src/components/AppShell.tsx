import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Briefcase,
  Clock,
  DollarSign,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Menu,
  MessageSquare,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useDataset } from '../context/DatasetContext';
import type { DatasetTier } from '../types/api';

const NAV_ITEMS = [
  { to: '/overview', label: 'Executive Overview', icon: LayoutDashboard },
  { to: '/careers', label: 'Career Tracks & Volume', icon: FolderKanban },
  { to: '/skills', label: 'Skills Demand', icon: Layers },
  { to: '/salary', label: 'Compensation & Currency', icon: DollarSign },
  { to: '/experience', label: 'Experience & Accessibility', icon: Clock },
  { to: '/macro', label: 'Macro Labour (DCS/CBSL)', icon: BarChart3 },
  { to: '/advisory', label: 'Student Insights Guide', icon: BookOpen },
  { to: '/explorer', label: 'Raw Postings & Provenance', icon: Search },
  { to: '/intelligence', label: 'Market Intelligence', icon: Briefcase },
  { to: '/agent', label: 'AI Research Agent', icon: MessageSquare },
  { to: '/monitoring', label: 'System & AI Monitoring', icon: Activity },
];

const TIER_OPTIONS: Array<{ id: DatasetTier; label: string }> = [
  { id: 'empirical_baseline', label: 'Verified Baseline (n=80)' },
  { id: 'live_feed', label: 'Source-Retrieved Live Feed' },
  { id: 'combined', label: 'Combined Corpus' },
];

const CAREER_CATEGORIES = [
  'Software Engineering',
  'Data & AI / ML',
  'Cloud & DevOps',
  'QA & Test Automation',
  'Cyber Security',
  'IT Systems & Infrastructure',
  'Management & Business Analysis',
  'UI/UX & Product Design',
];

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    datasetTier,
    setDatasetTier,
    filters,
    setFilter,
    resetFilters,
    isRefreshingLive,
    liveRefreshMessage,
    triggerLiveRefresh,
  } = useDataset();

  const tierLabel =
    datasetTier === 'empirical_baseline'
      ? 'VERIFIED BASELINE CORPUS'
      : datasetTier === 'live_feed'
        ? 'LIVE PORTAL FEED'
        : 'COMBINED DUAL-TRACK';

  return (
    <div className="app-layout">
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="logo-icon">TS</div>
          <div className="brand-text">
            <h2>TechScape</h2>
            <span>SL IT Labour Analytics</span>
          </div>
          {mobileOpen && (
            <button
              className="mobile-menu-btn"
              style={{ marginLeft: 'auto' }}
              onClick={() => setMobileOpen(false)}
              aria-label="Close Navigation"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <div className="gov-badge">
          <span className="pulse-dot" />
          <div>
            <span className="gov-title">{tierLabel}</span>
            <span className="gov-subtitle">FastAPI + React Dual-Track</span>
          </div>
        </div>

        <nav className="nav-menu">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div>Version 2.0 (React + FastAPI)</div>
          <div>Sources: TopJobs LK, ITPro LK, DCS, CBSL</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-bar">
          <button
            className="mobile-menu-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open Navigation"
          >
            <Menu size={20} />
          </button>
          <strong>TechScape</strong>
          <span className="badge">{datasetTier === 'empirical_baseline' ? 'Baseline' : datasetTier}</span>
        </header>

        <div className="top-header">
          <div className="dataset-switcher">
            <span className="switcher-label">Data Layer:</span>
            {TIER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`tier-btn ${datasetTier === opt.id ? 'active' : ''}`}
                onClick={() => setDatasetTier(opt.id)}
              >
                {opt.label}
              </button>
            ))}
            {datasetTier === 'live_feed' && (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isRefreshingLive}
                  onClick={() => void triggerLiveRefresh(true)}
                  title="Force refresh live postings now"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <RefreshCw size={14} />
                  <span>{isRefreshingLive ? 'Refreshing...' : 'Refresh Now'}</span>
                </button>
                {liveRefreshMessage && (
                  <span className="badge" style={{ fontSize: '12px' }}>
                    {liveRefreshMessage}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="filter-bar">
            <select
              className="filter-select"
              value={filters.careerCategory}
              onChange={(e) => setFilter('careerCategory', e.target.value)}
              aria-label="Filter by career track"
            >
              <option value="">All Career Tracks</option>
              {CAREER_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              value={filters.seniorityLevel}
              onChange={(e) => setFilter('seniorityLevel', e.target.value)}
              aria-label="Filter by seniority"
            >
              <option value="">All Seniority</option>
              <option value="Intern">Intern</option>
              <option value="Junior">Junior</option>
              <option value="Mid">Mid</option>
              <option value="Senior">Senior</option>
              <option value="Lead">Lead</option>
            </select>

            <select
              className="filter-select"
              value={filters.workMode}
              onChange={(e) => setFilter('workMode', e.target.value)}
              aria-label="Filter by work mode"
            >
              <option value="">All Work Modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>

            {(filters.careerCategory || filters.seniorityLevel || filters.workMode || filters.search) && (
              <button type="button" className="btn-secondary" onClick={resetFilters}>
                Reset Filters
              </button>
            )}
          </div>
        </div>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
