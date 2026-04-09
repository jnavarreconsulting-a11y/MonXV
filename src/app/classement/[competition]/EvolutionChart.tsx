'use client'

import { useState } from 'react'

export interface TeamEvolution {
  id: string
  name: string
  shortName: string | null
  primaryColor: string | null
  positions: (number | null)[] // index = journée-1, valeur = position (1-based) ou null si pas encore joué
}

interface Props {
  data: TeamEvolution[]
  rounds: number
  highlightTop: number  // nb équipes qualifiées directement (ex: 4)
}

const FALLBACK_COLORS = [
  '#C9A84C', '#5ecf8a', '#e85d5d', '#60a5fa', '#a78bfa',
  '#f97316', '#34d399', '#f472b6', '#94a3b8', '#fbbf24',
  '#2dd4bf', '#c084fc', '#fb7185', '#4ade80', '#38bdf8',
]

export default function EvolutionChart({ data, rounds, highlightTop }: Props) {
  const [hoveredTeam, setHoveredTeam] = useState<string | null>(null)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null)

  const W = 720
  const H = 340
  const PAD = { top: 16, right: 100, bottom: 32, left: 36 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const nTeams = data.length
  if (nTeams === 0 || rounds < 2) return null

  const xScale = (round: number) => PAD.left + ((round - 1) / (rounds - 1)) * chartW
  const yScale = (pos: number) => PAD.top + ((pos - 1) / (nTeams - 1)) * chartH

  // Couleur par équipe
  const colorOf = (t: TeamEvolution, i: number) => t.primaryColor ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length]

  // Génère le path SVG d'une équipe (segments entre journées consécutives où pos non-null)
  const pathOf = (t: TeamEvolution) => {
    const segments: string[] = []
    let penUp = true
    for (let r = 1; r <= rounds; r++) {
      const pos = t.positions[r - 1]
      if (pos == null) { penUp = true; continue }
      const x = xScale(r)
      const y = yScale(pos)
      segments.push(penUp ? `M${x},${y}` : `L${x},${y}`)
      penUp = false
    }
    return segments.join(' ')
  }

  return (
    <div style={{ position: 'relative', width: '100%', overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', minWidth: 480, display: 'block' }}
        onMouseLeave={() => { setHoveredTeam(null); setTooltip(null) }}
      >
        {/* Lignes horizontales de position */}
        {Array.from({ length: nTeams }, (_, i) => {
          const y = yScale(i + 1)
          const isQualif = i < highlightTop
          const isBarrage = i >= highlightTop && i < highlightTop + 4
          return (
            <g key={i}>
              <line
                x1={PAD.left} y1={y} x2={PAD.left + chartW} y2={y}
                stroke={isQualif ? '#C9A84C20' : isBarrage ? '#1A2A5060' : '#1A2A5030'}
                strokeWidth={isQualif ? 1.5 : 1}
                strokeDasharray={isQualif ? '0' : '3,4'}
              />
              <text x={PAD.left - 6} y={y + 4} fontSize={9} fill={isQualif ? '#C9A84C' : '#3A4E7A'} textAnchor="end" fontFamily="monospace">
                {i + 1}
              </text>
            </g>
          )
        })}

        {/* Labels journées en bas */}
        {Array.from({ length: rounds }, (_, i) => {
          const r = i + 1
          if (rounds > 20 && r % 5 !== 0 && r !== 1) return null
          if (rounds <= 20 && rounds > 10 && r % 2 !== 0 && r !== 1) return null
          return (
            <text key={r} x={xScale(r)} y={H - 6} fontSize={9} fill="#3A4E7A" textAnchor="middle" fontFamily="monospace">
              J{r}
            </text>
          )
        })}

        {/* Zone Top qualif */}
        <rect
          x={PAD.left} y={PAD.top}
          width={chartW}
          height={yScale(highlightTop) - PAD.top + (chartH / (nTeams - 1)) / 2}
          fill="#C9A84C06"
        />

        {/* Lignes des équipes — fond (non-hovered) */}
        {data.map((t, i) => {
          const isHovered = hoveredTeam === t.id
          const isOther = hoveredTeam !== null && !isHovered
          return (
            <path
              key={t.id}
              d={pathOf(t)}
              fill="none"
              stroke={colorOf(t, i)}
              strokeWidth={isHovered ? 2.5 : isOther ? 0.6 : 1.5}
              strokeOpacity={isOther ? 0.2 : isHovered ? 1 : 0.7}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transition: 'stroke-width 0.15s, stroke-opacity 0.15s', cursor: 'pointer' }}
              onMouseEnter={() => setHoveredTeam(t.id)}
            />
          )
        })}

        {/* Points interactifs sur la ligne hovered */}
        {hoveredTeam && (() => {
          const t = data.find(x => x.id === hoveredTeam)
          if (!t) return null
          const i = data.indexOf(t)
          return t.positions.map((pos, ri) => {
            if (pos == null) return null
            const x = xScale(ri + 1)
            const y = yScale(pos)
            return (
              <circle
                key={ri}
                cx={x} cy={y} r={4}
                fill={colorOf(t, i)}
                stroke="var(--dark)"
                strokeWidth={1.5}
                style={{ cursor: 'pointer' }}
                onMouseEnter={(e) => {
                  const svgEl = e.currentTarget.closest('svg')!
                  const rect = svgEl.getBoundingClientRect()
                  const svgX = (x / W) * rect.width
                  const svgY = (y / H) * rect.height
                  setTooltip({
                    x: svgX,
                    y: svgY,
                    text: `J${ri + 1} — ${t.shortName ?? t.name} : ${pos}e`,
                  })
                }}
                onMouseLeave={() => setTooltip(null)}
              />
            )
          })
        })()}

        {/* Labels équipes à droite */}
        {data.map((t, i) => {
          const lastPos = [...t.positions].reverse().find(p => p != null)
          if (lastPos == null) return null
          const isHovered = hoveredTeam === t.id
          const isOther = hoveredTeam !== null && !isHovered
          return (
            <text
              key={t.id}
              x={PAD.left + chartW + 8}
              y={yScale(lastPos) + 4}
              fontSize={10}
              fill={colorOf(t, i)}
              opacity={isOther ? 0.25 : 1}
              fontFamily="monospace"
              fontWeight={isHovered ? 700 : 400}
              style={{ cursor: 'pointer', transition: 'opacity 0.15s' }}
              onMouseEnter={() => setHoveredTeam(t.id)}
              onMouseLeave={() => setHoveredTeam(null)}
            >
              {t.shortName ?? t.name.slice(0, 10)}
            </text>
          )
        })}
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <div style={{
          position: 'absolute',
          left: tooltip.x + 12,
          top: tooltip.y - 20,
          background: '#0D1530',
          border: '1px solid #1A2A50',
          borderRadius: 6,
          padding: '4px 10px',
          fontSize: 11,
          fontFamily: 'monospace',
          color: '#F8F9FF',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          zIndex: 10,
        }}>
          {tooltip.text}
        </div>
      )}
    </div>
  )
}
