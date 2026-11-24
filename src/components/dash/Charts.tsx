'use client'

/** Compact hand-rolled SVG charts tuned to the GLM palette. */

export function AreaChart({ data, title }: { data: { label: string; count: number }[]; title: string }) {
  const w = 560
  const h = 140
  const pad = 6
  const max = Math.max(1, ...data.map((d) => d.count))
  const total = data.reduce((a, d) => a + d.count, 0)
  const step = data.length > 1 ? (w - pad * 2) / (data.length - 1) : 0
  const pts = data.map((d, i) => [pad + i * step, h - pad - (d.count / max) * (h - pad * 3)] as const)
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = `${line} L${w - pad},${h - pad} L${pad},${h - pad} Z`

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between">
        <span className="text-sm text-[#9C9C9C]">{title}</span>
        <span className="font-display text-xl font-semibold text-[#F5F5F5] tabular-nums">{total}</span>
      </figcaption>
      {total === 0 ? (
        <p className="mt-3 text-xs text-[#6f6f6f]">Belum ada data tercatat. Grafik ini mengisi sendiri begitu ada kunjungan.</p>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 w-full" role="img" aria-label={title}>
          <defs>
            <linearGradient id="goldfill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C9A96E" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#C9A96E" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#goldfill)" />
          <path d={line} fill="none" stroke="#C9A96E" strokeWidth="1.8" strokeLinejoin="round" />
          {pts.length > 0 && (
            <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill="#C9A96E" />
          )}
        </svg>
      )}
    </figure>
  )
}

export function BarChart({ data, title }: { data: { label: string; count: number }[]; title: string }) {
  const max = Math.max(1, ...data.map((d) => d.count))
  const total = data.reduce((a, d) => a + d.count, 0)

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between">
        <span className="text-sm text-[#9C9C9C]">{title}</span>
        <span className="font-display text-xl font-semibold text-[#F5F5F5] tabular-nums">{total}</span>
      </figcaption>
      {total === 0 ? (
        <p className="mt-3 text-xs text-[#6f6f6f]">Belum ada login tercatat. Setiap masuk akun akan masuk ke sini.</p>
      ) : (
        <div className="mt-3 flex items-end gap-1.5 h-[120px]" role="img" aria-label={title}>
          {data.map((d) => (
            <div key={d.label} className="flex-1 flex flex-col items-center gap-1.5 group">
              <div className="w-full flex items-end justify-center h-full">
                <div
                  className="w-full max-w-[18px] rounded-t-md bg-gradient-to-t from-[#C9A96E]/30 to-[#C9A96E] transition-opacity group-hover:opacity-80"
                  style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 4 : 2, opacity: d.count ? 1 : 0.25 }}
                  title={`${d.label}: ${d.count}`}
                />
              </div>
              <span className="text-[9px] text-[#6f6f6f] whitespace-nowrap">{d.label}</span>
            </div>
          ))}
        </div>
      )}
    </figure>
  )
}
