import type { ReactNode } from 'react'
import { cx } from '../lib/format'

export type Tone = 'slate' | 'gold' | 'green' | 'amber' | 'red' | 'blue' | 'teal' | 'violet' | 'outline'
const toneClasses: Record<Tone, string> = {
  slate: 'bg-ink-100 text-ink-600 ring-ink-200',
  gold: 'bg-gold-500/10 text-[#8a6415] ring-gold-500/30',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  outline: 'bg-transparent text-ink-500 ring-ink-200',
}

export function Badge({ tone = 'slate', className, children, title }: { tone?: Tone; className?: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ring-1 ring-inset', toneClasses[tone], className)}>
      {children}
    </span>
  )
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400', className)}>{children}</p>
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-2xl border border-ink-100 bg-white shadow-card', className)}>{children}</section>
}

export function Stat({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5', className)}>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-400">{label}</p>
      <p className="mt-1 font-display text-[17px] font-bold leading-6 text-ink-900 tabular-nums">{value}</p>
      {sub ? <p className="mt-0.5 text-[11px] leading-4 text-ink-400">{sub}</p> : null}
    </div>
  )
}

export function Bar({ value, color, height = 'h-2' }: { value: number | null | undefined; color: string; height?: string }) {
  const w = value === null || value === undefined ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-ink-100', height)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${w}%`, backgroundColor: color }} />
    </div>
  )
}

export function StackBar({ parts, height = 'h-2.5' }: { parts: Array<{ value: number; color: string; label: string }>; height?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  return (
    <div className={cx('flex w-full overflow-hidden rounded-full bg-ink-100', height)}>
      {parts.map((p) =>
        p.value > 0 ? (
          <div key={p.label} title={`${p.label}: ${((p.value / total) * 100).toFixed(1)}%`} style={{ width: `${(p.value / total) * 100}%`, backgroundColor: p.color }} className="h-full border-r border-white/70 last:border-r-0" />
        ) : null,
      )}
    </div>
  )
}

export function Note({ tone = 'blue', children }: { tone?: 'blue' | 'amber' | 'slate'; children: ReactNode }) {
  const c = tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-800' : tone === 'slate' ? 'border-ink-100 bg-ink-50 text-ink-600' : 'border-blue-100 bg-blue-50/70 text-blue-800'
  return <div className={cx('rounded-xl border px-3 py-2 text-[11.5px] leading-[17px]', c)}>{children}</div>
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: Array<{ value: T; label: ReactNode; title?: string }>; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="flex rounded-xl bg-ink-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-lg font-semibold transition',
            size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-[12px]',
            value === o.value ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Row({ label, value, sub, color }: { label: ReactNode; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[12.5px]">
      <span className="flex items-center gap-2 text-ink-600">
        {color ? <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} /> : null}
        {label}
      </span>
      <span className="text-right tabular-nums">
        <span className="font-semibold text-ink-900">{value}</span>
        {sub ? <span className="ml-1.5 text-[11px] text-ink-400">{sub}</span> : null}
      </span>
    </div>
  )
}
