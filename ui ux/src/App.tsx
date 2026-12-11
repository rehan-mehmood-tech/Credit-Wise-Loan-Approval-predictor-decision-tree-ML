import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  CircleHelp,
  Columns2,
  Database,
  GitBranch,
  Info,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UserRoundSearch,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import LoanForm, {
  isComplete,
  requestFieldErrors,
  validateApplication,
  type ValidationErrors,
} from "./components/LoanForm";
import { DEFAULT_FILTERS, EMPTY_APPLICATION, FEATURE_LABELS, featureLabel } from "./data";
import { creditWiseApi, watchBackend } from "./services/api";
import { useResource, useSubmission } from "./services/useResource";
import type {
  AnalyticsFilters, ApprovalAnalytics, ApplicantComparisonResponse, BackendStatus,
  LoanApplication, LoanScenarioResponse, ModelMetadata, PredictionResult, RateCounts,
  StatusCounts, TreeNode,
} from "./types";

type Page =
  | "dashboard"
  | "predictor"
  | "simulator"
  | "analytics"
  | "comparison"
  | "intelligence";

type NavItem = {
  id: Page;
  label: string;
  short: string;
  icon: typeof LayoutDashboard;
};

const navItems: NavItem[] = [
  { id: "dashboard", label: "Dashboard", short: "Overview", icon: LayoutDashboard },
  {
    id: "predictor",
    label: "Loan Approval Predictor",
    short: "Predictor",
    icon: ShieldCheck,
  },
  {
    id: "simulator",
    label: "Loan Scenario Simulator",
    short: "Simulator",
    icon: SlidersHorizontal,
  },
  {
    id: "analytics",
    label: "Approval Analytics",
    short: "Analytics",
    icon: BarChart3,
  },
  {
    id: "comparison",
    label: "Applicant Comparison",
    short: "Compare",
    icon: Columns2,
  },
  {
    id: "intelligence",
    label: "Model Intelligence",
    short: "Model",
    icon: BrainCircuit,
  },
];

const pageMeta: Record<Page, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Portfolio and model overview",
  },
  predictor: {
    title: "Loan Approval Predictor",
    subtitle: "Evaluate a complete application profile",
  },
  simulator: {
    title: "Loan Scenario Simulator",
    subtitle: "Compare hypothetical model scenarios",
  },
  analytics: {
    title: "Approval Analytics",
    subtitle: "Explore historical application patterns",
  },
  comparison: {
    title: "Applicant Comparison",
    subtitle: "Compare two complete model profiles",
  },
  intelligence: {
    title: "Model Intelligence",
    subtitle: "Performance, structure, and limitations",
  },
};

function BrandMark({ size = 32 }: { size?: number }) {
  return <img width={size} height={size} src={`${import.meta.env.BASE_URL}creditwise-mark.svg`} alt="" />;
}

function StatusDot({ status }: { status: BackendStatus }) {
  return (
    <span className={`backend-status ${status.state}`} role="status">
      <span className="status-dot" />
      {status.message}
    </span>
  );
}

function Sidebar({
  page,
  navigate,
  status,
  total,
  mobile,
  close,
}: {
  page: Page;
  navigate: (page: Page) => void;
  status: BackendStatus;
  total?: number;
  mobile?: boolean;
  close?: () => void;
}) {
  return (
    <aside className={`sidebar ${mobile ? "sidebar-mobile" : ""}`}>
      <div className="brand">
        <BrandMark size={36} />
        <div>
          <strong>CreditWise</strong>
          <span>Loan Approval Intelligence</span>
        </div>
        {mobile && (
          <button className="icon-button drawer-close" onClick={close} aria-label="Close navigation">
            <PanelLeftClose size={20} />
          </button>
        )}
      </div>
      <div className="nav-label">Workspace</div>
      <nav aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? "active" : ""}`}
              onClick={() => navigate(item.id)}
              aria-current={page === item.id ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <button className="dataset-entry" onClick={() => navigate("intelligence")}>
          <span className="dataset-icon">
            <Database size={17} />
          </span>
          <span>
            <strong>Dataset information</strong>
            <small>{total === undefined ? "Historical applications" : `${total.toLocaleString()} verified records`}</small>
          </span>
          <ChevronRight size={15} />
        </button>
        <div className="model-state">
          <div className="model-ready-icon">
            <GitBranch size={16} />
          </div>
          <div>
            <strong>Model service</strong>
            <StatusDot status={status} />
          </div>
        </div>
        <div className="version">CreditWise v1.0 · Portfolio project</div>
      </div>
    </aside>
  );
}

function Topbar({
  page,
  openMenu,
  menuRef,
  status,
  reconnect,
}: {
  page: Page;
  openMenu: () => void;
  menuRef: React.RefObject<HTMLButtonElement | null>;
  status: BackendStatus;
  reconnect: () => void;
}) {
  const [help, setHelp] = useState(false);
  return (
    <header className="topbar">
      <div className="topbar-title">
        <button ref={menuRef} className="icon-button menu-button" onClick={openMenu} aria-label="Open navigation">
          <Menu size={21} />
        </button>
        <div>
          <strong>{pageMeta[page].title}</strong>
          <span>{pageMeta[page].subtitle}</span>
        </div>
      </div>
      <div className="topbar-actions">
        <span className="model-badge">
          <GitBranch size={14} /> Decision Tree Classifier
        </span>
        <StatusDot status={status} />
        <div className="help-wrap">
          <button
            className="icon-button"
            onClick={() => setHelp((current) => !current)}
            aria-expanded={help}
            aria-label="About backend status"
          >
            <CircleHelp size={19} />
          </button>
          {help && (
            <div className="help-popover section-enter">
              <strong>{status.message}</strong>
              <p>The FastAPI service provides predictions and historical analytics.</p>
              <button className="text-button" onClick={reconnect} disabled={status.state === "checking"}>
                <RefreshCw size={14} /> Check connection
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  children,
  className = "",
  badge,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  badge?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || badge) && (
        <div className="panel-header">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {badge && <span className="fixture-badge">{badge}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone = "emerald",
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
  tone?: "emerald" | "blue" | "red" | "amber";
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <Icon size={18} />
      </div>
      <div className="metric-label">{label}</div>
      <strong>{value}</strong>
      <span>{note}</span>
    </article>
  );
}

function Notice({
  children,
  tone = "info",
  dismiss,
}: {
  children: ReactNode;
  tone?: "info" | "error" | "warning";
  dismiss?: () => void;
}) {
  return (
    <div className={`notice ${tone}`} role={tone === "error" ? "alert" : "status"}>
      {tone === "error" ? <AlertCircle size={18} /> : <Info size={18} />}
      <div>{children}</div>
      {dismiss && (
        <button onClick={dismiss} aria-label="Dismiss message">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

const chartTooltipStyle = {
  border: "1px solid #dfe6e9",
  borderRadius: 8,
  boxShadow: "0 8px 24px rgba(23,43,54,.08)",
  fontSize: 12,
};

function ScoreChart({ data, compact = false }: { data: ApprovalAnalytics["credit_score_bands"]; compact?: boolean }) {
  return (
    <div className={`chart ${compact ? "chart-compact" : ""}`} role="img" aria-label="Approval and rejection rates by CIBIL score band">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={4}>
          <CartesianGrid stroke="#edf1f2" vertical={false} />
          <XAxis dataKey="band" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis width={40} domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} unit="%" />
          <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: "#f5f7f8" }} content={<RateTooltip dimension="band" />} />
          <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="approved_rate" name="Approved" fill="#059669" radius={[4, 4, 0, 0]} animationDuration={550} />
          <Bar dataKey="rejected_rate" name="Rejected" fill="#ef6a6a" radius={[4, 4, 0, 0]} animationDuration={550} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatusDonut({ summary }: { summary: StatusCounts }) {
  const data = [
    { name: "Approved", value: summary.approved, fill: "#059669" },
    { name: "Rejected", value: summary.rejected, fill: "#dc5b5b" },
  ];
  return (
    <div className="donut-layout">
      <div className="donut-chart" role="img" aria-label="Loan status distribution">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="66%"
              outerRadius="88%"
              paddingAngle={2}
              animationDuration={550}
            >
              {data.map((entry) => <Cell key={entry.name} fill={entry.fill} />)}
            </Pie>
            <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => Number(value).toLocaleString()} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <strong>{summary.total_records.toLocaleString()}</strong>
          <span>applications</span>
        </div>
      </div>
      <div className="donut-legend">
        {data.map((entry) => (
          <div key={entry.name}>
            <span className="legend-dot" style={{ background: entry.fill }} />
            <span>{entry.name}</span>
            <strong>{percentage(entry.value / summary.total_records, 1)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

const percentage = (ratio: number, decimals = 2) => `${(ratio * 100).toFixed(decimals)}%`;
const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const categoryTick = (category: string) => ({
  "Not Graduate": "Non-grad.",
  "Self employed": "Self: Yes",
  "Not self employed": "Self: No",
})[category] ?? category;

function RateTooltip({ active, payload, dimension }: {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
  dimension: "band" | "category";
}) {
  const row = payload?.[0]?.payload as (RateCounts & Record<typeof dimension, string>) | undefined;
  if (!active || !row) return null;
  return (
    <div className="rate-tooltip" style={chartTooltipStyle}>
      <strong>{row[dimension]}</strong>
      <span>{row.total_records.toLocaleString()} applications</span>
      <span>Approved {row.approved.toLocaleString()} ({percentage((row.approved_rate ?? 0) / 100, 1)})</span>
      <span>Rejected {row.rejected.toLocaleString()} ({percentage((row.rejected_rate ?? 0) / 100, 1)})</span>
    </div>
  );
}

function EmptyState({ title, description, retry }: {
  title: string;
  description: string;
  retry?: () => void;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><GitBranch size={22} /></div>
      <strong>{title}</strong>
      <p>{description}</p>
      {retry && <button className="button secondary" onClick={retry}><RefreshCw size={15} /> Retry</button>}
    </div>
  );
}

function LoadingState({ label }: { label: string }) {
  return <div className="result-skeleton" role="status" aria-label={label}>
    <div className="skeleton line wide" />
    <div className="skeleton line" />
    <div className="skeleton block" />
  </div>;
}

function ResourceState({ loading, error, retry, label }: {
  loading: boolean; error?: string; retry: () => void; label: string;
}) {
  return loading ? <LoadingState label={`Loading ${label}`} />
    : <EmptyState title={`Unable to load ${label}`} description={error ?? "Try again."} retry={retry} />;
}

function Dashboard({
  draft,
  setDraft,
  goPredictor,
  metadata,
  analytics,
  status,
}: {
  draft: LoanApplication;
  setDraft: (value: LoanApplication) => void;
  goPredictor: () => void;
  metadata: ReturnType<typeof useResource<ModelMetadata>>;
  analytics: ReturnType<typeof useResource<ApprovalAnalytics>>;
  status: BackendStatus;
}) {
  const results = analytics.data;
  const summary = results?.summary;
  const accuracy = metadata.data?.metrics.accuracy;

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Loan Approval Dashboard"
        description="Explore historical loan applications, approval patterns, and Decision Tree predictions."
      />
      <div className="metric-grid">
        <MetricCard label="Total Applications" value={summary?.total_records.toLocaleString() ?? "—"} note="Historical dataset records" icon={Database} />
        <MetricCard label="Approved" value={summary ? percentage(summary.approved / summary.total_records, 1) : "—"}
          note={summary ? `${summary.approved.toLocaleString()} applications` : "Historical outcomes"} icon={Check} />
        <MetricCard label="Rejected" value={summary ? percentage(summary.rejected / summary.total_records, 1) : "—"}
          note={summary ? `${summary.rejected.toLocaleString()} applications` : "Historical outcomes"} icon={XCircle} tone="red" />
        <MetricCard label="Model Accuracy" value={accuracy === undefined ? "—" : percentage(accuracy)}
          note="Verified holdout metric" icon={TrendingUp} tone="blue" />
      </div>
      {metadata.error && <Notice tone="error">{metadata.error} <button className="text-button" onClick={metadata.retry}>Retry model data</button></Notice>}
      <div className="dashboard-main-grid">
        <Panel title="Approval by Credit Score" subtitle="Approval and rejection rate by CIBIL band">
          {results ? <ScoreChart data={results.credit_score_bands} /> : <ResourceState {...analytics} label="historical analytics" />}
        </Panel>
        <Panel title="Quick Loan Prediction" subtitle="All 11 model inputs are required" className="quick-panel">
          <LoanForm value={draft} onChange={setDraft} compact idPrefix="quick" />
          <div className="quick-actions">
            <button className="button primary" onClick={goPredictor}>
              <ShieldCheck size={16} /> Continue to predictor
            </button>
          </div>
        </Panel>
      </div>
      {results && summary && <>
      <div className="dashboard-secondary-grid">
        <Panel title="Loan Amount Distribution" subtitle="Applications by amount band · dataset units">
          <div className="chart chart-small" role="img" aria-label="Loan amount distribution">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={results.amount_bands}>
                <defs>
                  <linearGradient id="areaEmerald" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#edf1f2" vertical={false} />
                <XAxis dataKey="band" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Area dataKey="applications" type="monotone" stroke="#047857" strokeWidth={2} fill="url(#areaEmerald)" animationDuration={550} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Loan Status Distribution" subtitle="Historical class balance">
          <StatusDonut summary={summary} />
        </Panel>
      </div>
      <div className="dashboard-bottom-grid">
        <Panel title="Approval by Applicant Type" subtitle="Education and employment comparison">
          <div className="chart chart-small">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={results.categories} layout="vertical">
                <CartesianGrid stroke="#edf1f2" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" width={104} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip content={<RateTooltip dimension="category" />} />
                <Bar dataKey="approved_rate" name="Approved" stackId="status" fill="#059669" animationDuration={500} />
                <Bar dataKey="rejected_rate" name="Rejected" stackId="status" fill="#f2a1a1" radius={[0, 4, 4, 0]} animationDuration={500} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Integration Readiness" subtitle="Current model and dataset status">
          <div className="readiness-list">
            {[
              ["Model schema", metadata.data ? `${metadata.data.features.length} fields` : "Loading", Boolean(metadata.data)],
              ["Holdout evaluation", metadata.data ? "Verified" : "Pending", Boolean(metadata.data)],
              ["FastAPI service", status.state === "connected" ? "Connected" : "Pending", status.state === "connected"],
              ["Historical records", `${results.summary.total_records.toLocaleString()} loaded`, true],
            ].map(([label, value, ready]) => (
              <div key={String(label)}>
                <span className={ready ? "check" : "pending"}>{ready ? <Check size={14} /> : <Info size={14} />}</span>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      </>}
    </>
  );
}

function PredictionWarnings({ result }: { result: PredictionResult }) {
  if (!result.warnings.length) return null;
  return (
    <Notice tone="warning">
      <strong>Outside the observed training range</strong>
      <ul>
        {result.warnings.map(({ feature, value, min, max }) => (
          <li key={feature}>{featureLabel(feature)}: {formatValue(value)} (observed {formatValue(min)}–{formatValue(max)})</li>
        ))}
      </ul>
    </Notice>
  );
}

function PredictionCard({ result }: { result: PredictionResult }) {
  return (
    <div className={`prediction-result ${result.status.toLowerCase()} section-enter`} aria-live="polite">
      <div className="result-icon">{result.status === "Approved" ? <Check size={24} /> : <X size={24} />}</div>
      <span className="result-eyebrow">Model Prediction:</span>
      <h3>{result.status}</h3>
      <div className="probabilities">
        <div><span>Approved estimate</span><strong>{percentage(result.probabilities.Approved, 1)}</strong></div>
        <div><span>Rejected estimate</span><strong>{percentage(result.probabilities.Rejected, 1)}</strong></div>
      </div>
      <p>{result.disclaimer}</p>
      <PredictionWarnings result={result} />
    </div>
  );
}

function Predictor({ draft, setDraft, status }: {
  draft: LoanApplication;
  setDraft: (value: LoanApplication) => void;
  status: BackendStatus;
}) {
  const [errors, setErrors] = useState<ValidationErrors>({});
  const { result, error, loading, run, clear } = useSubmission<PredictionResult>();

  const submit = () => {
    setErrors(validateApplication(draft));
    if (!isComplete(draft)) return;
    void run(() => creditWiseApi.predict({ application: draft }), (failure) =>
      setErrors(requestFieldErrors(failure, "application")));
  };

  const change = (value: LoanApplication) => {
    setDraft(value);
    setErrors({});
    clear();
  };

  return (
    <>
      <PageHeader
        eyebrow="Prediction workspace"
        title="Loan Approval Predictor"
        description="Submit an application to the fitted Decision Tree."
        action={<StatusDot status={status} />}
      />
      <div className="predictor-grid">
        <Panel title="Application details" subtitle="Complete all fields in dataset units" className="form-panel">
          <form noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
            <LoanForm value={draft} onChange={change} errors={errors} idPrefix="predictor" disabled={loading} />
            <div className="form-actions">
              <button type="submit" className="button primary" disabled={loading}>
                {loading ? <RefreshCw size={16} className="spin" /> : <ShieldCheck size={16} />}
                {loading ? "Running model…" : "Predict loan status"}
              </button>
              <button type="button" className="button secondary" onClick={() => change({ ...EMPTY_APPLICATION })} disabled={loading}>
                <RotateCcw size={16} /> Reset form
              </button>
            </div>
          </form>
        </Panel>
        <div className="result-column">
          <Panel title="Prediction result" subtitle="Experimental model output">
            {loading ? <LoadingState label="Loading prediction" /> : error ? (
              <div className="result-error section-enter" role="alert">
                <div className="result-icon error"><AlertCircle size={24} /></div>
                <h3>Unable to run inference</h3>
                <p>{error}</p>
                <button className="button secondary" onClick={submit}><RefreshCw size={15} /> Retry request</button>
              </div>
            ) : result ? <PredictionCard result={result} /> : (
              <div className="result-placeholder">
                <div className="result-orbit"><ShieldCheck size={26} /></div>
                <h3>No prediction yet</h3>
                <p>Complete all 11 inputs and submit the application.</p>
              </div>
            )}
          </Panel>
          <Panel title="Application snapshot" subtitle={result ? "Submitted details" : "Updates as details are entered"}>
            <div className="snapshot-list">
              {(Object.keys(FEATURE_LABELS) as Array<keyof LoanApplication>).map((key) => (
                <div key={key}><span>{featureLabel(key)}</span><strong>{formatValue((result?.application ?? draft)[key])}</strong></div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

function formatValue(value: number | string) {
  return value === "" ? "Not set" : typeof value === "number" ? value.toLocaleString("en-US") : value;
}

function ProbabilityComparison({ profiles }: { profiles: Array<[string, PredictionResult]> }) {
  const estimates = profiles.map(([name, prediction]) => ({
    name, Approved: prediction.probabilities.Approved * 100, Rejected: prediction.probabilities.Rejected * 100,
  }));
  return (
    <div className="section-enter">
      <div className="outcome-grid">
        {profiles.map(([name, prediction]) => (
          <div className="outcome" key={name}>
            <span>{name}</span>
            <strong className={prediction.status.toLowerCase()}>{prediction.status}</strong>
            <small>Approved estimate {percentage(prediction.probabilities.Approved, 1)}</small>
            <PredictionWarnings result={prediction} />
          </div>
        ))}
      </div>
      <div className="chart chart-small" aria-label="Model class estimates by profile" role="img">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={estimates}>
            <CartesianGrid stroke="#edf1f2" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis width={42} domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => percentage(Number(value) / 100, 1)} />
            <Legend iconType="circle" iconSize={7} />
            <Bar dataKey="Approved" stackId="estimate" fill="#059669" />
            <Bar dataKey="Rejected" stackId="estimate" fill="#ef6a6a" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="limitation-note"><Info size={15} /><span>{profiles[0][1].disclaimer}</span></div>
    </div>
  );
}

function SubmissionResult<T>({ submission, retry, title, description, children }: {
  submission: ReturnType<typeof useSubmission<T>>;
  retry: () => void;
  title: string;
  description: string;
  children: (result: T) => ReactNode;
}) {
  if (submission.loading) return <LoadingState label="Running model" />;
  if (submission.error) {
    return <EmptyState title="Unable to run inference" description={submission.error} retry={retry} />;
  }
  if (submission.result) return children(submission.result);
  return <EmptyState title={title} description={description} />;
}

function Simulator() {
  type Profile = "baseline" | "scenario_a" | "scenario_b";
  const [profiles, setProfiles] = useState<Record<Profile, LoanApplication>>({
    baseline: { ...EMPTY_APPLICATION }, scenario_a: { ...EMPTY_APPLICATION }, scenario_b: { ...EMPTY_APPLICATION },
  });
  const [active, setActive] = useState<Profile>("baseline");
  const [errors, setErrors] = useState<Partial<Record<Profile, ValidationErrors>>>({});
  const submission = useSubmission<LoanScenarioResponse>();
  const { baseline, scenario_a: scenarioA, scenario_b: scenarioB } = profiles;
  const tabs: Array<[Profile, string]> = [
    ["baseline", "Baseline"], ["scenario_a", "Scenario A"], ["scenario_b", "Scenario B"],
  ];

  const edit = (profile: Profile, value: LoanApplication) => {
    setProfiles((current) => ({ ...current, [profile]: value }));
    setErrors((current) => ({ ...current, [profile]: undefined }));
    submission.clear();
  };
  const cloneBaseline = () => {
    setProfiles({ baseline, scenario_a: { ...baseline }, scenario_b: { ...baseline } });
    setErrors({});
    setActive("scenario_a");
    submission.clear();
  };
  const run = () => {
    const invalid = tabs.find(([profile]) => !isComplete(profiles[profile]));
    if (invalid) {
      setErrors(Object.fromEntries(tabs.map(([profile]) => [profile, validateApplication(profiles[profile])])));
      setActive(invalid[0]);
      return;
    }
    if (!isComplete(baseline) || !isComplete(scenarioA) || !isComplete(scenarioB)) return;
    void submission.run(() => creditWiseApi.runScenarios({ baseline, scenario_a: scenarioA, scenario_b: scenarioB }), (failure) => {
      const fields = tabs.map(([profile]) => [profile, requestFieldErrors(failure, profile)] as const);
      setErrors(Object.fromEntries(fields));
      const first = fields.find(([, values]) => Object.keys(values).length);
      if (first) setActive(first[0]);
    });
  };
  const reset = () => {
    setProfiles({ baseline: { ...EMPTY_APPLICATION }, scenario_a: { ...EMPTY_APPLICATION }, scenario_b: { ...EMPTY_APPLICATION } });
    setErrors({});
    submission.clear();
    setActive("baseline");
  };

  return (
    <>
      <PageHeader
        eyebrow="Scenario workspace"
        title="Loan Scenario Simulator"
        description="Compare model predictions for a baseline application and two hypothetical profiles."
      />
      <Notice tone="info">
        <strong>Scenario results are hypothetical.</strong>
        <span>Changes in model output describe the fitted tree's response to an edited profile.</span>
      </Notice>
      <div className="simulator-layout">
        <Panel title="Scenario inputs" subtitle="Define a full baseline, then adjust Scenario A and B" className="simulator-inputs">
          <div className="segmented-control" role="tablist" aria-label="Scenario editor">
            {tabs.map(([id, label], index) => (
              <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={active === id}
                aria-controls="scenario-editor" tabIndex={active === id ? 0 : -1}
                className={active === id ? "active" : ""} onClick={() => setActive(id)}
                onKeyDown={(event) => {
                  const offsets = { ArrowLeft: -1, ArrowRight: 1 };
                  const offset = offsets[event.key as keyof typeof offsets];
                  if (!offset) return;
                  event.preventDefault();
                  const [next] = tabs[(index + offset + tabs.length) % tabs.length];
                  setActive(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }}>
                {label}
              </button>
            ))}
          </div>
          {active !== "baseline" && (
            <div className="scenario-hint">
              <Sparkles size={15} />
              Adjust income, amount, term, or CIBIL while other fields remain editable.
            </div>
          )}
          <div id="scenario-editor" role="tabpanel" aria-labelledby={`tab-${active}`}>
            <LoanForm value={profiles[active]} onChange={(value) => edit(active, value)} errors={errors[active]}
              disabled={submission.loading} idPrefix={`scenario-${active}`} />
          </div>
          <div className="form-actions">
            {active === "baseline" && (
              <button className="button secondary" onClick={cloneBaseline} disabled={submission.loading}>
                Copy baseline to scenarios <ArrowRight size={15} />
              </button>
            )}
            <button className="button primary" onClick={run} disabled={submission.loading}>
              {submission.loading ? <RefreshCw size={16} className="spin" /> : <SlidersHorizontal size={16} />}
              {submission.loading ? "Running scenarios…" : "Run all scenarios"}
            </button>
            <button className="button ghost" onClick={reset} disabled={submission.loading}><RotateCcw size={15} /> Reset</button>
          </div>
        </Panel>
        <div className="scenario-results">
          <Panel title="Comparison results" subtitle="Status and probability differences">
            <SubmissionResult submission={submission} retry={run} title="No scenario results yet"
              description="Complete the baseline and both scenarios, then run all three profiles.">
              {(result) => <ProbabilityComparison profiles={tabs.map(([id, label]) => [label, result[id]])} />}
            </SubmissionResult>
          </Panel>
          <Panel title="Input differences" subtitle="Selected scenario variables">
            <div className="comparison-table" tabIndex={0} role="region" aria-label="Scenario input differences">
              <div className="comparison-row header"><span>Feature</span><span>Baseline</span><span>A</span><span>B</span></div>
              {[
                ["Income", "income_annum"],
                ["Loan amount", "loan_amount"],
                ["Loan term", "loan_term"],
                ["CIBIL", "cibil_score"],
              ].map(([label, key]) => (
                <div className="comparison-row" key={key}>
                  <span>{label}</span>
                  <strong>{formatValue(baseline[key as keyof LoanApplication] as number | "")}</strong>
                  <strong>{formatValue(scenarioA[key as keyof LoanApplication] as number | "")}</strong>
                  <strong>{formatValue(scenarioB[key as keyof LoanApplication] as number | "")}</strong>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="filter-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </div>
  );
}

function Analytics() {
  const [filters, setFilters] = useState<AnalyticsFilters>(DEFAULT_FILTERS);
  const load = useCallback(() => creditWiseApi.getAnalytics(filters), [filters]);
  const resource = useResource(load, 140);
  const results = resource.data;
  const change = <K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const reset = () => setFilters(DEFAULT_FILTERS);

  return (
    <>
      <PageHeader
        eyebrow="Historical analysis"
        title="Approval Analytics"
        description="Filter the historical applications and explore how the selected records are distributed."
      />
      <Panel className="filter-panel">
        <div className="filter-heading">
          <div><SlidersHorizontal size={17} /><strong>Filters</strong><span>Historical records</span></div>
          <button className="text-button" onClick={reset}><RotateCcw size={14} /> Reset filters</button>
        </div>
        <div className="filters">
          <FilterSelect label="Loan status" value={filters.loan_status} options={["All", "Approved", "Rejected"]} onChange={(v) => change("loan_status", v as AnalyticsFilters["loan_status"])} />
          <FilterSelect label="Education" value={filters.education} options={["All", "Graduate", "Not Graduate"]} onChange={(v) => change("education", v as AnalyticsFilters["education"])} />
          <FilterSelect label="Self employed" value={filters.self_employed} options={["All", "Yes", "No"]} onChange={(v) => change("self_employed", v as AnalyticsFilters["self_employed"])} />
          <FilterSelect label="CIBIL band" value={filters.cibil_band} options={["All", "300–449", "450–549", "550–649", "650–749", "750–900"]} onChange={(v) => change("cibil_band", v)} />
          <FilterSelect label="Loan amount" value={filters.loan_amount_range} options={["All", "0–2M", "2–5M", "5–10M", "10M+"]} onChange={(v) => change("loan_amount_range", v)} />
          <FilterSelect label="Income" value={filters.income_range} options={["All", "0–2M", "2–5M", "5–10M", "10M+"]} onChange={(v) => change("income_range", v)} />
        </div>
      </Panel>
      {!results ? <Panel><ResourceState {...resource} label="analytics" /></Panel>
        : results.summary.total_records === 0 ? (
        <Panel>
          <div className="empty-state analytics-empty">
            <div className="empty-icon"><UserRoundSearch size={23} /></div>
            <strong>No matching applications</strong>
            <p>Adjust or reset the filters to broaden the selection.</p>
            <button className="button secondary" onClick={reset}><RotateCcw size={15} /> Reset filters</button>
          </div>
        </Panel>
      ) : (
        <>
        <Notice>
          <strong>{results.summary.total_records.toLocaleString()} matching applications</strong>
          <span>{results.summary.approved.toLocaleString()} approved · {results.summary.rejected.toLocaleString()} rejected. Rates for small groups can change substantially with a single record.</span>
        </Notice>
        <div className="analytics-grid section-enter" key={JSON.stringify(filters)}>
          <Panel title="Approval rate by CIBIL band" subtitle="Percent within each selected score band">
            <ScoreChart data={results.credit_score_bands} compact />
          </Panel>
          <Panel title="Status distribution" subtitle="Class balance in the filtered records">
            <StatusDonut summary={results.summary} />
          </Panel>
          <Panel title="Loan amount vs annual income" subtitle={`Dataset units · ${results.scatter.length.toLocaleString()} plotted records`}>
            <div className="chart chart-medium" role="img" aria-label="Scatterplot of loan amount and annual income">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid stroke="#edf1f2" />
                  <XAxis type="number" dataKey="income" name="Income" tick={{ fontSize: 10 }} tickFormatter={(value) => compactNumber.format(value)} />
                  <YAxis type="number" dataKey="loan" name="Loan amount" width={42} tick={{ fontSize: 10 }} tickFormatter={(value) => compactNumber.format(value)} />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={chartTooltipStyle} formatter={(value) => formatValue(Number(value))} />
                  <Scatter data={results.scatter.filter((d) => d.status === "Approved")} name="Approved" fill="#059669" />
                  <Scatter data={results.scatter.filter((d) => d.status === "Rejected")} name="Rejected" fill="#dc5b5b" />
                  <Legend iconType="circle" iconSize={7} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Loan term overview" subtitle="Application volume by term in dataset units">
            <div className="chart chart-medium">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={results.loan_terms}>
                  <CartesianGrid stroke="#edf1f2" vertical={false} />
                  <XAxis dataKey="term" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Line dataKey="applications" type="monotone" stroke="#047857" strokeWidth={2.5} dot={{ fill: "#fff", stroke: "#047857", strokeWidth: 2 }} animationDuration={500} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Approval by profile" subtitle="Approval rates within the selected education and employment groups">
            <div className="chart chart-medium">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={results.categories}>
                  <CartesianGrid stroke="#edf1f2" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} interval={0} tickFormatter={categoryTick} />
                  <YAxis width={40} domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                  <Tooltip content={<RateTooltip dimension="category" />} />
                  <Bar dataKey="approved_rate" name="Approved" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Financial asset comparison" subtitle="Mean declared values · dataset units">
            <div className="chart chart-medium">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={results.assets} layout="vertical">
                  <CartesianGrid stroke="#edf1f2" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(value) => compactNumber.format(value)} />
                  <YAxis type="category" dataKey="asset" width={82} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Bar dataKey="value" fill="#2b7a78" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
        </>
      )}
    </>
  );
}

function Comparison() {
  const [a, setA] = useState<LoanApplication>({ ...EMPTY_APPLICATION });
  const [b, setB] = useState<LoanApplication>({ ...EMPTY_APPLICATION });
  const [errorsA, setErrorsA] = useState<ValidationErrors>({});
  const [errorsB, setErrorsB] = useState<ValidationErrors>({});
  const submission = useSubmission<ApplicantComparisonResponse>();
  const compare = () => {
    setErrorsA(validateApplication(a));
    setErrorsB(validateApplication(b));
    if (!isComplete(a) || !isComplete(b)) return;
    void submission.run(() => creditWiseApi.compareApplicants({ applicant_a: a, applicant_b: b }), (failure) => {
      setErrorsA(requestFieldErrors(failure, "applicant_a"));
      setErrorsB(requestFieldErrors(failure, "applicant_b"));
    });
  };
  const reset = () => {
    setA({ ...EMPTY_APPLICATION });
    setB({ ...EMPTY_APPLICATION });
    setErrorsA({});
    setErrorsB({});
    submission.clear();
  };
  return (
    <>
      <PageHeader
        eyebrow="Side-by-side analysis"
        title="Applicant Comparison"
        description="Compare two complete application profiles through the same experimental model."
      />
      <div className="applicant-grid">
        <Panel title="Applicant A" subtitle="Complete model profile" className="applicant-panel a">
          <LoanForm value={a} onChange={(value) => { setA(value); setErrorsA({}); submission.clear(); }}
            errors={errorsA} disabled={submission.loading} idPrefix="applicant-a" compact />
        </Panel>
        <Panel title="Applicant B" subtitle="Complete model profile" className="applicant-panel b">
          <LoanForm value={b} onChange={(value) => { setB(value); setErrorsB({}); submission.clear(); }}
            errors={errorsB} disabled={submission.loading} idPrefix="applicant-b" compact />
        </Panel>
      </div>
      <div className="comparison-actions">
        <button className="button primary" onClick={compare} disabled={submission.loading}>
          {submission.loading ? <RefreshCw size={16} className="spin" /> : <Scale size={16} />}
          {submission.loading ? "Comparing…" : "Compare applicants"}
        </button>
        <button className="button secondary" onClick={reset} disabled={submission.loading}><RotateCcw size={16} /> Reset both</button>
      </div>
      <Panel title="Model comparison" subtitle="Predicted status and class estimates">
        <SubmissionResult submission={submission} retry={compare} title="No applicant comparison yet"
          description="Complete all 11 fields for each applicant to compare their model results.">
          {({ applicant_a, applicant_b }) => (
            <>
              <ProbabilityComparison profiles={[["Applicant A", applicant_a], ["Applicant B", applicant_b]]} />
              <div className="comparison-table" tabIndex={0} role="region" aria-label="Submitted financial differences">
                <div className="comparison-row header"><span>Feature</span><span>A</span><span>B</span><span>B minus A</span></div>
                {(["income_annum", "loan_amount", "loan_term", "cibil_score", "residential_assets_value",
                   "commercial_assets_value", "luxury_assets_value", "bank_asset_value"] as const).map((key) => (
                  <div className="comparison-row" key={key}>
                    <span>{featureLabel(key)}</span>
                    <strong>{formatValue(applicant_a.application[key])}</strong>
                    <strong>{formatValue(applicant_b.application[key])}</strong>
                    <strong>{formatValue(applicant_b.application[key] - applicant_a.application[key])}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </SubmissionResult>
      </Panel>
    </>
  );
}

function treeTest(node: TreeNode) {
  return node.feature ? `${featureLabel(node.feature)}${node.category ? ` = ${node.category}` : ""}` : "Leaf";
}

function SplitNode({ node }: { node: TreeNode }) {
  return (
    <li>
      <strong>{treeTest(node)}{node.threshold === null ? "" : ` ≤ ${node.threshold}`}</strong>
      <small>{node.samples.toLocaleString()} training samples · {percentage(node.probabilities.Approved, 1)} Approved</small>
      {node.truncated && <small>Further splits are outside this view.</small>}
      {node.children.length > 0 && <ul>
        {node.children.map((child, index) => (
          <li key={child.id}>
            <details open={node.id === 0}>
              <summary>{index === 0 ? "Condition met" : "Condition exceeded"}</summary>
              <ul><SplitNode node={child} /></ul>
            </details>
          </li>
        ))}
      </ul>}
    </li>
  );
}

function Intelligence({ metadata }: { metadata: ReturnType<typeof useResource<ModelMetadata>> }) {
  const matrix = useResource(creditWiseApi.getMatrix);
  const importance = useResource(creditWiseApi.getImportance);
  const tree = useResource(creditWiseApi.getTree);
  const info = metadata.data;
  const metrics = info ? [
    ["Accuracy", info.metrics.accuracy, "Correct classifications"],
    ["Precision", info.metrics.precision, "Approved positive class"],
    ["Recall", info.metrics.recall, "Approved positive class"],
    ["F1-score", info.metrics.f1_score, "Precision/recall balance"],
    ["ROC-AUC", info.metrics.roc_auc, "Ranking performance"],
  ] as const : [];
  return (
    <>
      <PageHeader
        eyebrow="Model documentation"
        title="Model Intelligence"
        description="Understand the verified Decision Tree metadata, evaluation performance, and responsible-use limitations."
      />
      {info ? <div className="model-overview-grid">
        {([
          [GitBranch, "Algorithm", info.algorithm, `scikit-learn ${info.sklearn_version}`],
          [Database, "Dataset", info.dataset.total_records.toLocaleString(), "loan applications"],
          [SlidersHorizontal, "Inputs", info.features.length, "model features"],
          [Columns2, "Classes", Object.keys(info.target_mapping).length, "Approved / Rejected"],
          [BookOpen, "Training", info.dataset.training_records.toLocaleString(), "records"],
          [UserRoundSearch, "Testing", info.dataset.testing_records.toLocaleString(), "holdout records"],
        ] as const).map(([Icon, label, value, note]) => (
          <article className="overview-card" key={label}>
            <Icon size={18} />
            <span>{label}</span>
            {label === "Algorithm"
              ? <strong className="algorithm-name">{String(value).replace(/Classifier$/, "")}<wbr />Classifier</strong>
              : <strong>{value}</strong>}
            <small>{note}</small>
          </article>
        ))}
      </div> : <Panel><ResourceState {...metadata} label="model metadata" /></Panel>}
      {info && <Panel title="Model performance" subtitle="Verified holdout metrics · Approved is the positive class">
        <div className="metrics-performance">
          {metrics.map(([label, value, note], index) => (
            <div key={label} className="performance-item">
              <div className="performance-heading"><span>{label}</span><strong>{index === 4 ? value.toFixed(4) : percentage(value)}</strong></div>
              <div className="metric-track"><span style={{ width: percentage(value) }} /></div>
              <small>{note}</small>
            </div>
          ))}
        </div>
        <Notice tone="warning">
          Results use the notebook’s stratified 80/20 split (seed 42). Five-fold stratified grid search on the training set optimized F1.
          Performance in other populations remains unverified.
        </Notice>
      </Panel>}
      <div className="model-data-grid">
        <Panel title="Confusion matrix" subtitle="Rows show actual classes. Columns show predicted classes.">
          {matrix.data ? <table className="matrix">
            <thead><tr><th scope="col">Actual</th><th scope="col">Rejected</th><th scope="col">Approved</th></tr></thead>
            <tbody>
              <tr><th scope="row">Rejected</th><td>{matrix.data.true_rejected}</td><td>{matrix.data.false_approved}</td></tr>
              <tr><th scope="row">Approved</th><td>{matrix.data.false_rejected}</td><td>{matrix.data.true_approved}</td></tr>
            </tbody>
          </table> : <ResourceState {...matrix} label="confusion matrix" />}
        </Panel>
        <Panel title="Feature importance" subtitle="Impurity reduction · one-hot categories summed by input">
          {importance.data ? <div className="importance-list">
            {importance.data.map(({ feature, importance: value }) => (
              <div key={feature}>
                <span>{featureLabel(feature)}</span>
                <div className="metric-track" aria-hidden="true"><span style={{ width: percentage(value) }} /></div>
                <strong>{percentage(value, 1)}</strong>
              </div>
            ))}
          </div> : <ResourceState {...importance} label="feature importance" />}
        </Panel>
      </div>
      <Panel title="How a Decision Tree classifies" subtitle={tree.data
        ? `Fitted split rules · depth ${tree.data.displayed_depth} of ${tree.data.depth} · ${tree.data.node_count} total nodes`
        : "Fitted split rules and leaf class proportions"}>
        <div className="tree-explanation">
          {tree.data ? <div className="tree-visual">
            <div className="tree-node root"><GitBranch size={18} /><span>Root split</span></div>
            <ul className="tree-rules"><SplitNode node={tree.data.root} /></ul>
            <small>For category flags, 1 indicates the category is present and 0 indicates it is absent.</small>
          </div> : <ResourceState {...tree} label="decision tree" />}
          <ol className="steps-list">
            <li><span>01</span><div><strong>Evaluate a learned split</strong><p>The model tests a feature against a threshold learned during training.</p></div></li>
            <li><span>02</span><div><strong>Follow the matching branch</strong><p>Each outcome directs the application deeper into the tree.</p></div></li>
            <li><span>03</span><div><strong>Reach a leaf node</strong><p>The leaf contains a learned class distribution used for classification.</p></div></li>
          </ol>
        </div>
      </Panel>
      <Panel title="Model limitations" subtitle="Use these results responsibly">
        <div className="limitations-grid">
          {[
            ["Historical dataset", "Patterns reflect the supplied historical records and may not represent new populations."],
            ["Generalization", "High holdout accuracy does not establish performance in real lending contexts."],
            ["Data quality", info
              ? `${info.dataset.negative_residential_assets} negative residential asset observations were preserved. ${info.dataset.excluded_records} rows were excluded.`
              : "Negative residential asset observations can affect learned behavior."],
            ["Overfitting", "Decision Trees can fit training-specific patterns unless carefully controlled and monitored."],
            ["Fairness and bias", "Model performance must be assessed across relevant groups before any consequential use."],
            ["Educational use", "Leaf class proportions are uncalibrated for real lending decisions."],
          ].map(([title, text]) => (
            <div key={title}><AlertCircle size={17} /><div><strong>{title}</strong><p>{text}</p></div></div>
          ))}
        </div>
      </Panel>
    </>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("dashboard");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [status, setStatus] = useState<BackendStatus>({ state: "checking", message: "Connecting to backend" });
  const [draft, setDraft] = useState<LoanApplication>({ ...EMPTY_APPLICATION });
  const menuRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const metadata = useResource(creditWiseApi.getModelMetadata);
  const loadDashboard = useCallback(() => creditWiseApi.getAnalytics(DEFAULT_FILTERS), []);
  const dashboard = useResource(loadDashboard);
  const health = useResource(creditWiseApi.getStatus);
  const total = metadata.data?.dataset.total_records;

  useEffect(() => watchBackend(setStatus), []);

  useEffect(() => {
    if (!drawerOpen) return;
    const close = () => {
      setDrawerOpen(false);
      requestAnimationFrame(() => menuRef.current?.focus());
    };
    const breakpoint = window.matchMedia("(min-width: 981px)");
    const onResize = () => { if (breakpoint.matches) close(); };
    drawerRef.current?.querySelector<HTMLButtonElement>(".drawer-close")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key !== "Tab") return;
      const buttons = drawerRef.current?.querySelectorAll<HTMLButtonElement>(".sidebar button");
      if (!buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("drawer-open");
    breakpoint.addEventListener("change", onResize);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("drawer-open");
      breakpoint.removeEventListener("change", onResize);
    };
  }, [drawerOpen]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    requestAnimationFrame(() => menuRef.current?.focus());
  };
  const navigate = (next: Page) => {
    setPage(next);
    setDrawerOpen(false);
    shellRef.current?.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }));
  };

  let content: ReactNode;
  if (page === "dashboard") {
    content = <Dashboard draft={draft} setDraft={setDraft} goPredictor={() => navigate("predictor")}
      metadata={metadata} analytics={dashboard} status={status} />;
  } else if (page === "predictor") {
    content = <Predictor draft={draft} setDraft={setDraft} status={status} />;
  } else if (page === "simulator") {
    content = <Simulator />;
  } else if (page === "analytics") {
    content = <Analytics />;
  } else if (page === "comparison") {
    content = <Comparison />;
  } else {
    content = <Intelligence metadata={metadata} />;
  }

  return (
    <div ref={shellRef} className="app-shell">
      <Sidebar page={page} navigate={navigate} status={status} total={total} />
      <div className="app-column" inert={drawerOpen}>
        <Topbar page={page} openMenu={() => setDrawerOpen(true)} menuRef={menuRef}
          status={status} reconnect={health.retry} />
        <main ref={mainRef} tabIndex={-1} className="main-content">
          <div className="page-transition" key={page}>{content}</div>
        </main>
      </div>
      {drawerOpen && (
        <div ref={drawerRef} className="drawer-layer" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button className="drawer-backdrop" onClick={closeDrawer} tabIndex={-1} aria-label="Close navigation" />
          <Sidebar page={page} navigate={navigate} status={status} total={total} mobile close={closeDrawer} />
        </div>
      )}
    </div>
  );
}
