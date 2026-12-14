import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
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
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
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

const TIER_OPTIONS: Array<{ id: DatasetTier; label: string; shortLabel: string }> = [
  { id: 'empirical_baseline', label: 'Verified Baseline (n=80)', shortLabel: 'Baseline (n=80)' },
  { id: 'live_feed', label: 'Source-Retrieved Live Feed', shortLabel: 'Live Feed' },
  { id: 'combined', label: 'Combined Corpus', shortLabel: 'Combined' },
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

const ROUTES_WITHOUT_JOB_FILTERS = new Set(['/macro', '/agent', '/monitoring']);

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const location = useLocation();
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

  const showJobFilters = !ROUTES_WITHOUT_JOB_FILTERS.has(location.pathname);
  const activeFilterCount = [
    filters.careerCategory,
    filters.seniorityLevel,
    filters.workMode,
    filters.search,
  ].filter(Boolean).length;

  const tierLabel =
    datasetTier === 'empirical_baseline'
      ? 'Verified baseline corpus'
      : datasetTier === 'live_feed'
        ? 'Live portal feed'
        : 'Combined dual-track';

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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-auto min-h-11 min-w-11 text-white hover:bg-white/10"
              onClick={() => setMobileOpen(false)}
              aria-label="Close Navigation"
            >
              <X size={18} strokeWidth={1.5} />
            </Button>
          )}
        </div>

        <div className="gov-badge">
          <span className="pulse-dot" />
          <div>
            <span className="gov-title">{tierLabel}</span>
            <span className="gov-subtitle">FastAPI + React dual-track</span>
          </div>
        </div>

        <nav className="nav-menu" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={18} strokeWidth={1.5} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <Separator className="my-3 bg-white/10" />
        <div className="px-1 text-xs leading-relaxed text-white/60">
          <div>Version 2.0 (React + FastAPI)</div>
          <div>Sources: TopJobs LK, ITPro LK, DCS, CBSL</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-bar">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11 text-white hover:bg-white/10"
            onClick={() => setMobileOpen(true)}
            aria-label="Open Navigation"
          >
            <Menu size={20} strokeWidth={1.5} />
          </Button>
          <strong className="font-semibold">TechScape</strong>
          <Badge variant="secondary" className="bg-accent text-accent-foreground">
            {datasetTier === 'empirical_baseline' ? 'Baseline' : datasetTier === 'live_feed' ? 'Live' : 'Combined'}
          </Badge>
        </header>

        <div className="top-header">
          <div className="flex w-full flex-wrap items-center justify-between gap-2.5 lg:w-auto">
            <div className="dataset-switcher" role="group" aria-label="Data layer">
              <span className="switcher-label hidden sm:inline">Data layer</span>
              {TIER_OPTIONS.map((opt) => (
                <Button
                  key={opt.id}
                  type="button"
                  variant={datasetTier === opt.id ? 'default' : 'outline'}
                  size="sm"
                  className="rounded-full px-3"
                  onClick={() => setDatasetTier(opt.id)}
                >
                  <span className="hidden sm:inline">{opt.label}</span>
                  <span className="sm:hidden">{opt.shortLabel}</span>
                </Button>
              ))}
              {datasetTier === 'live_feed' && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isRefreshingLive}
                    onClick={() => void triggerLiveRefresh(true)}
                    title="Force refresh live postings now"
                    className="gap-1.5"
                  >
                    <RefreshCw size={14} strokeWidth={1.5} className={isRefreshingLive ? 'animate-spin' : ''} />
                    <span>{isRefreshingLive ? 'Refreshing...' : 'Refresh now'}</span>
                  </Button>
                  {liveRefreshMessage && (
                    <Badge variant="secondary" className="text-xs">
                      {liveRefreshMessage}
                    </Badge>
                  )}
                </>
              )}
            </div>

            {showJobFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 md:hidden"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-expanded={mobileFiltersOpen}
              >
                <SlidersHorizontal size={14} strokeWidth={1.5} />
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </Button>
            )}
          </div>

          {showJobFilters && (
            <div className={`filter-bar ${mobileFiltersOpen ? 'flex w-full pt-1' : 'hidden md:flex'}`}>
              <select
                className="filter-select"
                value={filters.careerCategory}
                onChange={(e) => setFilter('careerCategory', e.target.value)}
                aria-label="Filter by career track"
              >
                <option value="">All career tracks</option>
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
                <option value="">All seniority</option>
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
                <option value="">All work modes</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>

              {activeFilterCount > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              )}
            </div>
          )}
        </div>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
