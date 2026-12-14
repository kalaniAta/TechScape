# DESIGN.md — TechScape Analytics Dashboard (shadcn/ui)

> **Scope:** Governs the TechScape React + Vite + TypeScript analytics dashboard (`frontend/`), covering all 11 research and intelligence views (`Overview`, `Careers`, `Skills`, `Salary`, `Experience`, `Macro`, `Advisory`, `Explorer`, `Intelligence`, `Agent`, `Monitoring`).
> **Component Architecture:** [shadcn/ui](https://ui.shadcn.com) composable primitives (`@/components/ui/*` built on Radix UI + Tailwind CSS + `cn()`), with Recharts wrapped in shadcn `ChartContainer`.
> **Version:** 2.1 (shadcn/ui Alignment)
> **Format:** Structured to the 9-section [`VoltAgent/awesome-design-md`](https://github.com/VoltAgent/awesome-design-md) specification.

---

## 1. Visual Theme & Atmosphere

TechScape is an empirical labour-market research workbench for Sri Lanka's IT industry—designed for students, educators, and researchers inspecting verified job postings (`n=80` baseline, live portal feed, and combined corpus) alongside official DCS/CBSL macroeconomic indicators.

- **Character:** Calm, exact, institutional, and quietly authoritative.
- **World:** Academic monograph meets modern research terminal—warm archival paper (`#f7f3f5`) paired with deep maritime navy (`#06274c`) and muted botanical sage (`#8db4a2`).
- **Density:** Balanced research-workbench density on a strict `4px` / `8px` grid. High enough to compare KPIs, distribution charts, and provenance tables without excessive scrolling, yet breathable enough for extended analytical reading.
- **Philosophy:** Keep the chrome quiet so empirical data, statistical distributions, and 300 DPI-parity Recharts visualizations carry all visual richness. Never invent metrics, never decorate with hype badges or glows, and surface dataset provenance (`Verified Baseline`, `Live Feed`, `Combined`) at all times.

---

## 2. Color Palette & Roles (shadcn/ui Semantic Tokens)

Light-first analytical canvas anchored by a dark Navy `Sidebar` rail. All colors are defined as CSS custom properties in `:root` and consumed via Tailwind semantic utilities (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, etc.)—no raw hex values inside components.

### Core shadcn/ui Surface & Action Tokens

| shadcn Token | Hex / Value | Functional Role |
|---|---|---|
| `--background` | `#f7f3f5` | Warm archival canvas behind cards (`--cream-warm`) |
| `--foreground` | `#1a2332` | Primary body copy, table cell values, KPI numbers |
| `--card` | `#ffffff` | Elevated `Card`, `Table`, and top header bar surface |
| `--card-foreground` | `#1a2332` | Primary text inside cards and panels |
| `--popover` | `#ffffff` | `Select` menus, `ChartTooltip`, `Dialog`, `Sheet` surfaces |
| `--popover-foreground` | `#1a2332` | Text inside popovers and tooltips |
| `--primary` | `#06274c` | Primary brand anchor (`--navy`), primary `Button`, active `ToggleGroup` item, H1 headings |
| `--primary-foreground` | `#ffffff` | Text on `--primary` surfaces |
| `--secondary` | `#f0e9ed` | Subtle pill/chip fill, secondary `Button`, `TableHeader` tint (`--cream`) |
| `--secondary-foreground` | `#1a2332` | Text on `--secondary` surfaces |
| `--muted` | `#f0e9ed` | Inactive `TabsList` track, skeleton/subtle fills |
| `--muted-foreground` | `#4a6072` | Secondary labels, chart subtitles, axis ticks, helper text |
| `--accent` | `#8db4a2` | Botanical sage (`--sage`) for active focus/highlights and light-on-dark accents |
| `--accent-foreground` | `#06274c` | High-contrast dark navy text when placed on `--accent` (`#8db4a2`) fills |
| `--accent-ink` | `#4f7c69` | Accessible sage-green text/links on `#ffffff` / `#f7f3f5` surfaces (≥ 4.5:1 contrast) |
| `--destructive` | `#c04b4b` | Pipeline failures, validation errors, destructive `Button` / `Badge` |
| `--destructive-foreground` | `#ffffff` | Text on `--destructive` fills |
| `--border` | `rgba(6, 39, 76, 0.10)` | Quiet 1px hairlines for `Card`, `Table`, `Separator`, and dividers |
| `--input` | `rgba(6, 39, 76, 0.14)` | Borders on `Input`, `SelectTrigger`, and `Textarea` |
| `--ring` | `#06274c` | `:focus-visible` focus ring on light surfaces (`#8db4a2` inside sidebar) |
| `--radius` | `0.5rem` (`8px`) | Base shadcn radius token (`--radius-sm: 8px`, `--radius-md: 14px`) |

### shadcn/ui Sidebar Tokens (`SidebarProvider`)

| Token | Hex / Value | Functional Role |
|---|---|---|
| `--sidebar-background` | `#06274c` | Solid Navy (`--navy`) navigation rail—no vertical gradients |
| `--sidebar-foreground` | `#f0eff2` | Default nav text and `lucide-react` icons |
| `--sidebar-primary` | `#8db4a2` | Active nav left indicator and corpus status dot |
| `--sidebar-primary-foreground` | `#06274c` | Text on `--sidebar-primary` (`TS` brand monogram) |
| `--sidebar-accent` | `rgba(141, 180, 162, 0.18)` | Active/hover `SidebarMenuButton` background |
| `--sidebar-accent-foreground` | `#ffffff` | Active/hover `SidebarMenuButton` text and icon |
| `--sidebar-border` | `rgba(255, 255, 255, 0.10)` | `SidebarHeader` / `SidebarFooter` 1px hairlines |
| `--sidebar-ring` | `#8db4a2` | `:focus-visible` ring inside the dark sidebar |

### Data Visualization & Semantic Status Tokens (`ChartContainer`)

| Token | Hex / Value | Functional Role |
|---|---|---|
| `--chart-1` | `#06274c` | Primary series (Verified Baseline / Navy) |
| `--chart-2` | `#8db4a2` | Secondary series (Live Feed / Sage) |
| `--chart-3` | `#3a8bc2` | Tertiary series / informational callouts |
| `--chart-4` | `#d4943a` | Fourth series / quarantined or cautionary thresholds |
| `--chart-5` | `#4f7c69` | Fifth series / accessible sage ink |
| `--success` | `#2e9e6e` | Positive YoY growth, verified provenance pass, healthy pipeline status |

**Contrast Rules:**
- Light-surface text (`--foreground`, `--muted-foreground`, `--accent-ink`) must maintain ≥ 4.5:1 contrast against `#ffffff` and `#f7f3f5`.
- Never place `--accent` (`#8db4a2`) as body text on white; use `--accent-ink` (`#4f7c69`) for light-surface text and `--accent` with `--accent-foreground` (`#06274c`) when used as a `Badge` fill.

---

## 3. Typography Rules

Two-family system: **Inter** for interface clarity and **JetBrains Mono** for empirical precision.

- **Primary Sans (`--font-sans`):** `'Inter', -apple-system, BlinkMacSystemFont, sans-serif`
- **Monospace (`--font-mono`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`

### Type Scale & Hierarchy

| Role | Family | Size / Tailwind | Weight | Line Height | Tracking | Usage |
|---|---|---|---|---|---|---|
| Page Title (`h1`) | Inter | `24px` (`text-2xl`) | `600` (`font-semibold`) | `1.25` | `-0.015em` | Page header title (`text-primary`) |
| `CardTitle` (`h2`) | Inter | `16px` (`text-base`) | `600` (`font-semibold`) | `1.35` | `-0.01em` | Chart card headers, panel titles |
| KPI Figure | JetBrains Mono | `28px` (`text-[28px]`) | `600` (`font-semibold`) | `1.15` | `-0.02em` | Headline stat cards (`tabular-nums`) |
| Body | Inter | `14px` (`text-sm`) | `400` (`font-normal`) | `1.5` | `0` | Descriptions, advisory prose, `TableCell` |
| Nav / Controls | Inter | `13px` (`text-[13px]`) | `500` (`font-medium`) | `1.4` | `0` | `SidebarMenuButton`, `Select`, `Button` |
| `CardDescription` / Axis | Inter | `12px` (`text-xs`) | `400` (`font-normal`) | `1.4` | `0` | Chart axis labels, `TableHead`, provenance notes |
| Data / Code / IDs | JetBrains Mono | `12px` (`text-xs`) | `400` (`font-normal`) | `1.4` | `0` | Job IDs, currency amounts, `n=80` counts |

**Typography Guardrails:**
- **Sentence case everywhere:** Use `Data layer`, `Verified baseline corpus`, and `Skills demand`—never tracked uppercase eyebrows (`uppercase tracking-wider`).
- **Weight discipline:** Stick to `400`, `500`, and `600`. Avoid `700`–`900` heavy display weights; achieve hierarchy through size, spacing, and color.
- **Tabular figures:** Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to all KPIs, `TableCell` numeric columns, percentages, and `ChartTooltipContent`.
- **No punctuation on UI labels:** Headlines, labels, buttons, and captions end without periods. Only multi-sentence paragraphs keep periods.

---

## 4. Component Stylings (shadcn/ui Primitives)

All UI components live in `src/components/ui/` following shadcn/ui conventions, composed via `cn()` (`clsx` + `tailwind-merge`).

### `Sidebar` (`src/components/ui/sidebar.tsx`)
- **Structure:** `SidebarProvider` > `Sidebar` (`270px` fixed on desktop, collapses to `Sheet` on `< 1024px`) > `SidebarHeader`, `SidebarContent`, `SidebarFooter`.
- **`SidebarHeader`:** `38×38px` rounded-lg (`10px`) monogram mark (`TS`) in `bg-sidebar-primary text-sidebar-primary-foreground`, paired with `TechScape` (`text-[17px] font-semibold`) and `SL IT Labour Analytics` (`text-xs text-[#b3c7af]`). Below the brand sits a quiet corpus status `div` (`bg-white/[0.07] border border-[#8db4a2]/25 rounded-lg p-2.5`) with a static `8px` `--sidebar-primary` dot.
- **`SidebarMenuButton`:** `36px`–`40px` height, `px-3 py-2`, `rounded-lg`, `18px` `lucide-react` icon (`strokeWidth={1.5}`) + sentence-case label (`gap-2.5`).
  - *Active (`data-active="true"`):* `bg-sidebar-accent text-sidebar-accent-foreground border-l-[3px] border-sidebar-primary`.

### Top Header & Dataset Switcher
- **Container:** `bg-card border-b border-border px-7 py-4 flex flex-wrap items-center justify-between gap-3.5`.
- **Dataset Tier Switcher (`ToggleGroup` / `Tabs`):** `type="single"` with pill items (`rounded-full px-3 py-1.5 text-[13px] font-medium border border-border bg-background text-foreground`).
  - *Hover:* `border-accent`.
  - *Active (`data-state="on"`):* `bg-primary text-primary-foreground border-primary`.
- **Filter Controls (`Select`, `Input`):** `h-9 rounded-lg border-input bg-card text-[13px] focus-visible:ring-2 focus-visible:ring-ring`.

### `Button` (`src/components/ui/button.tsx`)
- `variant="default"`: `bg-primary text-primary-foreground hover:bg-[#0a3566] rounded-lg`
- `variant="secondary"` / `variant="outline"`: `bg-card border border-border text-foreground hover:bg-secondary rounded-lg`
- `variant="ghost"`: `text-muted-foreground hover:bg-secondary hover:text-foreground rounded-lg`
- `variant="destructive"`: `bg-destructive text-destructive-foreground rounded-lg`
- **Focus & Disabled:** `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2` and `disabled:opacity-55 disabled:pointer-events-none`.

### `Card` & `ChartContainer` (`src/components/ui/card.tsx`, `src/components/ui/chart.tsx`)
- **`Card`:** `bg-card text-card-foreground border border-border rounded-[14px] shadow-sm`.
- **`CardHeader`:** `p-5 pb-3` (`20px` padding) with `CardTitle` (`text-base font-semibold`) and optional `CardDescription` (`text-xs text-muted-foreground`).
- **`CardContent`:** `p-5 pt-0` (or `p-6` on standalone panels).
- **No nested cards:** Never place a `Card` inside another `Card`; use `Separator` (`bg-border`) or `bg-background` (`#f7f3f5`) subtle bands for internal grouping.
- **Charts:** Wrap Recharts in shadcn `ChartContainer` with a typed `ChartConfig` mapping `--chart-1`..`--chart-5`. Use `ChartTooltip` with `ChartTooltipContent` (`bg-popover border-border shadow-md`) and clean `12px` `--muted-foreground` axis ticks.

### `Table` & `Badge` (`src/components/ui/table.tsx`, `src/components/ui/badge.tsx`)
- **`TableHeader`:** `bg-background` (`#f7f3f5`) with `TableHead` in `text-xs font-semibold text-muted-foreground` (sentence case).
- **`TableRow`:** `border-b border-border hover:bg-primary/[0.025] transition-colors`.
- **`TableCell`:** `px-3 py-2.5 text-sm`; numeric columns right-aligned with `font-mono tabular-nums`.
- **`Badge`:** `rounded-full px-2.5 py-0.5 text-xs font-medium` (`default`, `secondary`, `outline`, `destructive`).

### `Sheet`, `Dialog`, `Skeleton`, `Alert`
- **`Sheet`:** Used by `Sidebar` on mobile/tablet (`< 1024px`) with backdrop overlay and `Escape` dismissal.
- **`Dialog`:** Used for raw job posting detail & extraction inspection (`ExplorerPage`).
- **`Skeleton`:** `bg-secondary/80 animate-pulse rounded-md` matching exact card/table dimensions to prevent layout shift (CLS < 0.1).
- **`Alert`:** Quiet `border-border bg-card` callouts for empty states, pipeline warnings (`--warning`), or API errors (`--destructive`).

---

## 5. Layout Principles

- **Base Unit:** Strict `4px` Tailwind spacing scale (`gap-1` = `4px`, `gap-2` = `8px`, `gap-3` = `12px`, `gap-4` = `16px`, `gap-5` = `20px`, `gap-6` = `24px`, `p-7` = `28px`, `pb-12` = `48px`). No arbitrary pixel values like `mt-[13px]` or `py-[11px]`.
- **App Shell:** `SidebarProvider` with `270px` left `Sidebar` + fluid `SidebarInset` / `<main className="flex-1 min-w-0">`, with `overflow-x: clip` on `html` and `body`.
- **Content Measure:** Page container capped at `max-w-[1440px] w-full mx-auto px-7 pt-6 pb-12`. On ultra-wide screens (`1920px+`), outer gutters expand while grid columns and reading measure stay capped.
- **Grid Rhythm:**
  - KPI row: `grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-4 mb-6`
  - Analytical chart pairs: `grid grid-cols-1 lg:grid-cols-2 gap-5` using `minmax(0, 1fr)` tracks so wide `Table` or SVG charts never blow out column widths.
- **Grouping:** Internal card spacing (`8px`–`12px`) is always smaller than inter-card spacing (`16px`–`20px`) and section spacing (`24px`–`32px`).

---

## 6. Depth & Elevation

Depth on TechScape is communicated through **surface contrast and 1px hairlines**, not heavy drop shadows.

| Level | Surface | Border / Shadow | Usage |
|---|---|---|---|
| **0 — Canvas** | `bg-background` (`#f7f3f5`) | None | Page background |
| **1 — Card / Header** | `bg-card` (`#ffffff`) | `border border-border` + `shadow-sm` (`0 1px 3px rgba(6, 39, 76, 0.06)`) | `Card`, KPI tiles, top header |
| **2 — Popover / Hover** | `bg-popover` (`#ffffff`) | `border border-[#06274c]/18` + `shadow-md` (`0 4px 14px rgba(6, 39, 76, 0.08)`) | `SelectContent`, `ChartTooltipContent`, `Dialog`, hovered interactive cards |
| **3 — Navigation Rail** | `bg-sidebar` (`#06274c`) | `position: fixed`, `z-index: 100` | Persistent desktop `Sidebar` / mobile `Sheet` |

---

## 7. Do's and Don'ts

### Do
- **Do** compose UI from `@/components/ui/*` shadcn primitives and `cn()` rather than ad-hoc HTML elements.
- **Do** route every color, font, radius, and shadow through `:root` CSS variables and Tailwind semantic tokens (`bg-card`, `text-muted-foreground`, `border-border`).
- **Do** use `lucide-react` at a consistent `16px` or `18px` size with `strokeWidth={1.5}`, inheriting its parent text color.
- **Do** use `font-mono tabular-nums` for all counts, salaries (LKR/USD), percentages, and provenance IDs.
- **Do** specify comparison context on deltas (e.g., `+12% vs baseline` or `n=80 verified`).
- **Do** include `@media (prefers-reduced-motion: reduce)` and animate only `transform` and `opacity`.

### Don't
- **Don't** use `transition-all` (`transition: all`) or animate layout properties (`width`, `height`, `top`, `left`).
- **Don't** use emojis as UI icons, decorative status dots, or `New ✨` / `AI-powered` hype badges.
- **Don't** use purple-to-blue gradients, colored glows, gradient text, or `linear-gradient` backgrounds on chrome.
- **Don't** use `uppercase tracking-wider` on eyebrows, `TableHead` labels, or `CardTitle`.
- **Don't** nest a `Card` inside another `Card`, or invent placeholder metrics—surface real `Alert` empty/error states when data is unavailable.

---

## 8. Responsive Behavior

| Breakpoint | Layout Adaptation |
|---|---|
| **`≥ 1024px` (`lg`, Desktop)** | Persistent `270px` left `Sidebar`; multi-column KPI and 2-column chart grids; full inline filter bar in `.top-header`. |
| **`768px – 1023px` (`md`, Tablet)** | `Sidebar` collapses into a `Sheet` drawer triggered by `SidebarTrigger` in a sticky mobile header (`bg-sidebar text-sidebar-foreground`); 2-column KPI grid; single-column stacked charts where needed. |
| **`< 768px` (Mobile)** | Sticky top bar with `44×44px` minimum `SidebarTrigger`; page padding tightens to `px-4 py-4`; filter bar stacks cleanly; `Table` wrapped in `overflow-x-auto` while keeping `html, body { overflow-x: clip }`. |

**Touch & Accessibility:**
- Minimum interactive target size: `44×44px` on touch/mobile controls, with at least `8px` (`gap-2`) between adjacent `Button` / `ToggleGroup` items.
- Radix `Sheet` and `Dialog` handle focus trapping, `Escape` dismissal, and focus restoration automatically.

---

## 9. Agent Prompt Guide

### Quick Color & shadcn Token Reference
```css
:root {
  --background: #f7f3f5;
  --foreground: #1a2332;
  --card: #ffffff;
  --card-foreground: #1a2332;
  --primary: #06274c;
  --primary-foreground: #ffffff;
  --secondary: #f0e9ed;
  --secondary-foreground: #1a2332;
  --muted: #f0e9ed;
  --muted-foreground: #4a6072;
  --accent: #8db4a2;
  --accent-foreground: #06274c;
  --destructive: #c04b4b;
  --destructive-foreground: #ffffff;
  --border: rgba(6, 39, 76, 0.10);
  --input: rgba(6, 39, 76, 0.14);
  --ring: #06274c;
  --radius: 0.5rem;
  --chart-1: #06274c;
  --chart-2: #8db4a2;
  --chart-3: #3a8bc2;
  --chart-4: #d4943a;
  --chart-5: #4f7c69;
}
```

### Ready-to-Use Prompts
- **New Dashboard Page:**
  > "Build a new TechScape page following `DESIGN.md` using shadcn/ui primitives (`Card`, `CardHeader`, `CardTitle`, `CardContent`, `Table`, `Badge`, `ChartContainer`). Use `bg-background` (`#f7f3f5`), `bg-card` (`#ffffff`) with `rounded-[14px] border-border`, `Inter` sentence-case headings (`font-semibold text-primary`), and `font-mono tabular-nums` for all figures. Keep chrome quiet so Recharts visualizations carry the color."
- **UI Polish / Audit Pass:**
  > "Audit this component against `DESIGN.md`: replace raw HTML controls with `@/components/ui/*` shadcn primitives, replace raw hex values with semantic Tailwind/CSS tokens, convert uppercase tracked labels to sentence case, replace `transition-all` with `transform`/`opacity`, verify `4.5:1` contrast using `--accent-ink` (`#4f7c69`) on light surfaces, and enforce the `4px` spacing grid."
