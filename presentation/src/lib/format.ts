const nf = new Intl.NumberFormat('en-IN')
export const fmt = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '—' : nf.format(Math.round(n)))
export const pct = (n: number | null | undefined, digits = 1) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : `${n.toFixed(digits)}%`
export const pctOf = (part: number | null | undefined, whole: number | null | undefined) =>
  part === null || part === undefined || !whole ? null : (part / whole) * 100
export const compact = (n: number | null | undefined) => {
  if (n === null || n === undefined) return '—'
  if (Math.abs(n) >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`
  if (Math.abs(n) >= 1e5) return `${(n / 1e5).toFixed(2)} L`
  return nf.format(Math.round(n))
}
export const signed = (n: number, digits = 1) => `${n > 0 ? '+' : ''}${n.toFixed(digits)}%`
export const todayStamp = () => new Date().toISOString().slice(0, 10)
export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ')
