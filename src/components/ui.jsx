export function cn(...values) {
  return values.filter(Boolean).join(' ')
}

const BADGE_TONES = {
  success: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
  warning: 'border-amber-400/25 bg-amber-400/10 text-amber-200',
  danger: 'border-rose-400/25 bg-rose-400/10 text-rose-300',
  info: 'border-cyan-400/25 bg-cyan-400/10 text-cyan-200',
  muted: 'border-white/10 bg-white/[0.05] text-slate-400',
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="page-header">
      <div>
        <h2 className="page-title">{title}</h2>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function LoadingState({ label = 'Loading...' }) {
  return (
    <div className="page-loading">
      <div className="flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
        <span className="spin" />
        <span>{label}</span>
      </div>
    </div>
  )
}

export function EmptyState({ icon = 'NA', text }) {
  return (
    <div className="page-empty">
      <div className="page-empty-icon">{icon}</div>
      <p>{text}</p>
    </div>
  )
}

export function StatusBadge({ tone = 'muted', children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold',
        BADGE_TONES[tone] || BADGE_TONES.muted
      )}
    >
      {children}
    </span>
  )
}

export function MetricCard({ label, value, subtext, tone = 'text-white' }) {
  return (
    <div className="surface-panel p-5">
      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
        {label}
      </div>
      <div className={cn('mt-3 text-4xl font-bold tracking-tight', tone)} style={{ fontFamily: 'var(--font-display)' }}>
        {value}
      </div>
      {subtext ? <div className="mt-2 text-sm text-slate-400">{subtext}</div> : null}
    </div>
  )
}
