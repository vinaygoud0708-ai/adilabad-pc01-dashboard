import { Download, Landmark, ShieldCheck } from 'lucide-react'
import { data } from '../lib/data'
import { fmt } from '../lib/format'

export function Header({ onExport, issueCount, onAudit }: { onExport: () => void; issueCount: number; onAudit: () => void }) {
  return (
    <header className="relative overflow-hidden bg-ink-950 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_-40%,rgba(214,169,59,0.35),transparent_45%),radial-gradient(circle_at_90%_120%,rgba(20,184,166,0.18),transparent_40%)]" />
      <div className="relative mx-auto flex max-w-[1760px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3.5">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-500/15 ring-1 ring-gold-500/40">
            <Landmark className="h-5 w-5 text-gold-300" />
          </div>
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-gold-300">Telangana · 2026 Delimitation Analysis</p>
            <h1 className="font-display text-[19px] font-extrabold leading-tight tracking-tight sm:text-[22px]">Undivided Adilabad Region — 4 Districts, 10 Assembly Constituencies</h1>
            <p className="mt-0.5 hidden text-[12px] text-ink-300 sm:block">
              Census 2011 baseline · {fmt(data.region.population)} people · {data.region.mandalCount} mandals · {fmt(data.villages.length)} villages &amp; towns · ECI 2023 · SSR-2025
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onAudit} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-[12px] font-semibold text-ink-100 ring-1 ring-white/15 transition hover:bg-white/10">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            Verified data · {issueCount} source errors fixed
          </button>
          <button onClick={onExport} className="flex items-center gap-2 rounded-xl bg-gold-500 px-3 py-2 text-[12px] font-bold text-ink-950 shadow-lift transition hover:bg-gold-400">
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>
    </header>
  )
}
