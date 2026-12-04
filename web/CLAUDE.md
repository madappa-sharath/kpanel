# kpanel web — Frontend Context

## Stack
- **Runtime/tooling:** Bun (package manager, dev server, bundler) — no Node, no npm
- **Framework:** React 19 + TypeScript (strict)
- **UI:** `@ui-sdk/react` + `@ui-sdk/core` headless primitives + Tailwind CSS v4 (zinc palette)
- **Routing:** TanStack Router v1 (code-based, no file codegen)
- **Data fetching:** TanStack Query v5
- **State:** Zustand v5 (persisted via localStorage)
- **Charts:** recharts

## Commands
```bash
sfw bun install      # install deps through Socket Firewall
bun dev.ts           # dev server on :3000 (/api proxy → :8080; HMR off, save then refresh)
bun build.ts         # production build → dist/
bun test             # unit and agent-accessibility tests (jsdom + Testing Library)
bun run typecheck    # tsc --noEmit
```

`make dev` from the repo root runs both Go server (:8080) and this dev server (:3000) in parallel.
Root `make setup` and build targets wrap Bun installs with `sfw`. Socket Firewall Free does not officially list Bun as a supported package manager, so this is defense-in-depth alongside `bunfig.toml`'s `minimumReleaseAge` and `ignoreScripts` protections.

## Bundler notes
- **No Vite, no PostCSS, no tailwind.config.ts** — Bun handles everything natively
- Dev: `Bun.serve()` with `bun-plugin-tailwind`, configured in `bunfig.toml`
- Prod: `Bun.build()` JS API in `build.ts` (CLI doesn't support plugins yet)
- Path aliases `#/*` and `@/*` → `src/*` defined in `tsconfig.json` / `package.json` — Bun reads these automatically, do NOT add `alias` to `Bun.build()`

## Tailwind v4
- `@layer ui-sdk;` declared at the top of `src/index.css` before `@import "tailwindcss"`
- Dark mode via `@custom-variant dark (&:is(.dark *))` — toggled by `.dark` class on `<html>`
- `@theme inline` block maps CSS vars to Tailwind color tokens (e.g. `--color-background: var(--background)`)
- Zinc light/dark tokens defined on `:root` and `.dark` in `src/index.css`

## Directory layout
```
src/
├── main.tsx              — createRoot, theme init, WebMCP agent registration
├── App.tsx               — empty, router handles everything
├── index.css             — @layer ui-sdk + Tailwind import + theme tokens
├── router.ts             — full TanStack Router route tree
├── types/                — cluster.ts, topic.ts, consumer.ts, broker.ts, acl.ts, metrics.ts
├── lib/
│   ├── agent.ts          — createAgent + registerTools (WebMCP)
│   ├── api.ts            — typed fetch wrappers for all API endpoints
│   ├── queryKeys.ts      — TanStack Query key factory
│   ├── acls.ts           — ACL labels, presets, binding descriptions, resource matching
│   └── utils.ts          — cn() (clsx + twMerge), formatNumber, formatBytes, pluralize, slugify
├── stores/
│   └── appStore.ts       — zustand: activeClusterId, theme, writeModeEnabled, list filters
├── hooks/                — useCluster, useTopics, useConsumerGroups, useBrokers, useAcls, useMetrics, useCopyToClipboard
├── components/
│   ├── sdk/              — shared @ui-sdk Tailwind class helpers (styles.ts) and Toaster
│   ├── ui/               — pure CSS/HTML presentational primitives (alert, badge, error-banner, pill,
│   │                       section-title, skeleton, table)
│   ├── shell/            — AppShell, Sidebar, Header, ClusterSwitcher, CommandPalette, UpdateBanner
│   ├── shared/           — reusable building blocks (see "Shared building blocks" below)
│   ├── dashboard/        — cluster home page sections; configRules.ts and clusterHealth.ts hold the logic
│   ├── brokers/          — BrokerTable, brokerList.ts (summary/filter/sort), useCopyBrokerAddress
│   ├── clusters/         — ClusterForm (add wizard), EditClusterForm, ClusterFormFields, clusterFormState.ts,
│   │                       SavedClusterRow, AWSContextCard, AWSAuthAlert
│   ├── topics/           — TopicTable, topicList.ts, TopicQuickDrawer, Create/IncreasePartitions/Delete/Produce
│   │                       modals, MessageBrowser, MessageSearch, MessageList, MessageInspector, StartPoint
│   ├── consumer-groups/  — GroupTable, groupList.ts, GroupQuickDrawer, ResetOffsetsModal, LiveLag, lagStats.ts, liveFacts.ts
│   ├── acls/             — AclTable, AclErrorState, CreateAclModal, IamAclNotice, AclsLink
│   └── metrics/          — MetricsChart, MetricsSection, MetricsErrorBanner, TimeRangePicker
└── routes/
    ├── welcome.tsx
    ├── settings/index.tsx
    └── clusters/$clusterId/
        ├── __layout.tsx           — injects AWSAuthAlert for AWS clusters
        ├── index.tsx              — Dashboard (KPI cards, partition health, broker fleet, config audit)
        ├── brokers/index.tsx, $brokerId.tsx
        ├── topics/index.tsx
        ├── topics/$topicName/__layout.tsx   — section nav (Overview/Partitions/Configuration/Messages/Search)
        ├── topics/$topicName/index.tsx, partitions.tsx, config.tsx, messages.tsx, search.tsx
        ├── consumer-groups/index.tsx
        ├── consumer-groups/$groupId/__layout.tsx  — section nav (Members/Offsets/Lag)
        ├── consumer-groups/$groupId/members.tsx, offsets.tsx, lag.tsx
        ├── metrics/index.tsx
        ├── schemas/index.tsx, $schemaId/__layout.tsx, $schemaId/index.tsx
        ├── acls/index.tsx
        └── settings/index.tsx
```

## TanStack Router conventions
- Code-based routing — route tree defined in `router.ts`, no file codegen
- Always use `to="/path/$param"` + `params={{ ... }}` — never template literals in `to`
- Pathless layout route `id: 'shell'` wraps all cluster routes (provides AppShell)
- **Reactive location:** use `useRouterState({ select: s => s.location.pathname })` to get the current pathname reactively. Do NOT use `useRouter().state.location.pathname` — `useRouter()` does not subscribe to navigation and will give stale values.

## useEffect guidelines

Effects are an escape hatch for synchronizing with **external systems** (timers, DOM APIs, network subscriptions). Most state/prop-driven logic does NOT need an effect. See [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect).

### When useEffect is correct
- Setting up intervals, timers, or subscriptions (with cleanup)
- Synchronizing with browser APIs (IntersectionObserver, ResizeObserver, etc.)
- Integrating with non-React libraries (D3, map widgets, etc.)

### Anti-patterns — do NOT use useEffect for these

**1. Adjusting state when props/state change → derive during render (or key the subtree)**
```tsx
// GOOD: derive during render
const effectiveSelectedId = items.some(i => i.id === selectedId) ? selectedId : null

// GOOD: reset state cleanly when route param changes by keying the inner component
<TopicLayoutInner key={`${clusterId}/${topicName}`} clusterId={clusterId} topicName={topicName} />
```

**2. Syncing state from async data → nullable override pattern**
```tsx
const [override, setOverride] = useState<string | null>(null)
const effectiveValue = override ?? data?.value ?? ''
```

**3. Reacting to user interactions → put logic in the event handler**

**4. Updating a ref with the latest closure → assign during render**
```tsx
callbackRef.current = () => doSomething()
```

**5. Chains of effects** — flatten logic into event handlers or derive values during render.

## UI conventions

### `@ui-sdk/react` primitives
- Import every interactive primitive from its per-component entry point (`@ui-sdk/react/button`, `@ui-sdk/react/dialog`, `@ui-sdk/react/alert-dialog`, `@ui-sdk/react/drawer`, `@ui-sdk/react/select`, `@ui-sdk/react/input`, `@ui-sdk/react/segmented-control`, `@ui-sdk/react/switch`, `@ui-sdk/react/radio`, `@ui-sdk/react/password-input`, `@ui-sdk/react/popover`, `@ui-sdk/react/menu`, `@ui-sdk/react/command`, `@ui-sdk/react/meter`, `@ui-sdk/react/resizable`, `@ui-sdk/react/toast`, etc.).
- Read `node_modules/@ui-sdk/react/docs/llms.txt` and `node_modules/@ui-sdk/react/docs/components/<name>.md` before introducing a primitive.
- Style primitives using the shared helpers in `src/components/sdk/styles.ts`.
- Give every interactive control a unique accessible name so keyboard navigation and `createAgent().snapshot()` work cleanly.
- Gate write-mode unlock controls and mutating/destructive Kafka actions with `data-agent-confirm`.
- Keep `src/components/ui/` strictly for zero-dependency presentational HTML/CSS primitives (`alert`, `badge`, `error-banner`, `pill`, `section-title`, `skeleton`, `table`). Do not re-introduce Radix UI or shadcn wrappers.

### Shared building blocks (`src/components/shared/`)
Reach for these before composing raw `@ui-sdk` parts for the same job:

| Component | Use for |
|---|---|
| `Page`, `PageHeader` (`PageHeader.tsx`) | Page container and the title / summary / actions header of list pages |
| `DetailHeader`, `FactsBar`, `Fact`, `CopyNameButton`, `EnableWritesButton`, `sectionTabClass` | Topic and consumer group detail layouts |
| `StatGrid`, `StatCard` | Four-up summary cards on list pages |
| `SearchField`, `FilterTabs`, `OptionSelect`, `SwitchField` | Toolbar controls |
| `TableSkeleton`, `ListPagination` (+ `paginate`) | Table loading state and paging |
| `RowActions` | Quick-inspect button and "…" menu at the end of a table row |
| `QuickDrawer`, `DrawerStat`, `DrawerSection`, `DrawerList` | Right-side preview drawers |
| `DialogHeader`, `NumberStepper` | Dialog title row and − / + number inputs |
| `RefreshButton`, `CopyStateIcon`, `CopyTextButton` | Refresh with pending spinner; copy feedback |

Keep sorting, filtering and summary logic in plain `.ts` modules next to the components that use them (`topicList.ts`, `groupList.ts`, `brokerList.ts`, `configRules.ts`) so it can be unit tested without rendering.

### Never use
- Inline `style={{ ... }}` with arbitrary values — use Tailwind classes
- Custom CSS variables like `--k-*` — these do not exist
- Raw `<button>` for interactive controls — use `@ui-sdk/react/button` (or TanStack Router `<Link>` for navigation)

### Color tokens
```tsx
bg-background / text-foreground      // page chrome
bg-card                              // panels, bordered sections
text-muted-foreground                // labels, secondary text
border-border                        // all borders
text-destructive                     // errors and explicit denies
text-amber-600 dark:text-amber-400   // warnings and MSK badges
text-emerald-600 dark:text-emerald-400 // ok / connected / allow
font-mono text-xs                    // code, IDs, Kafka keys only
```

### Section navigation (layout routes)
Routed sub-pages use semantic `<nav>` with TanStack Router `<Link>` elements and `aria-current="page"` so native link behaviors (middle-click, open in new tab, copy link) work properly:

```tsx
const pathname = useRouterState({ select: (s) => s.location.pathname })

<nav aria-label="Topic sections" className="flex items-center gap-1">
  {TABS.map(({ label, value, to }) => {
    const isActive = activeTab === value
    return (
      <Link
        key={value}
        to={to}
        params={{ clusterId, topicName }}
        aria-current={isActive ? 'page' : undefined}
      >
        {label}
      </Link>
    )
  })}
</nav>
<Outlet />
```

## Theme system
- `appStore.theme`: `'light' | 'dark' | 'system'` — persisted to localStorage
- `main.tsx` applies `.dark` to `document.documentElement` and subscribes to both store changes and `prefers-color-scheme` media query
- Header has a theme toggle button cycling light → dark → system, and Settings exposes a `SegmentedControl`
- Brand color: amber `k` logo square (`bg-amber-500`) — preserved across all themes
