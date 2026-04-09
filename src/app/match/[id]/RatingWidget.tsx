'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

export interface RatableStat {
  id: string
  playerSlug: string
  playerName: string
  teamId: string
  teamName: string
  jerseyNumber: number | null
  fanRating: number | null
  ratingCount: number
}

interface Props {
  matchId: string
  stats: RatableStat[]
}

const storageKey = (matchId: string) => `monxv_rated_${matchId}`

function getRated(matchId: string): Record<string, number> {
  if (typeof window === 'undefined') return {}
  try { return JSON.parse(localStorage.getItem(storageKey(matchId)) ?? '{}') } catch { return {} }
}

function saveRated(matchId: string, statId: string, rating: number) {
  const r = getRated(matchId)
  r[statId] = rating
  localStorage.setItem(storageKey(matchId), JSON.stringify(r))
}

function RatingBar({ value }: { value: number }) {
  const color = value >= 8 ? '#5ecf8a' : value >= 6 ? '#C9A84C' : value >= 4 ? '#f97316' : '#e85d5d'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ flex: 1, height: 3, background: '#1A2A50', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ width: `${(value / 10) * 100}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 0.4s ease' }} />
      </div>
      <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 16, color, minWidth: 28, textAlign: 'right' }}>
        {value.toFixed(1)}
      </span>
    </div>
  )
}

function PlayerRow({ matchId, stat, myRating, onRate }: {
  matchId: string
  stat: RatableStat
  myRating: number | null
  onRate: (statId: string, rating: number) => void
}) {
  const [hover, setHover] = useState(0)
  const [loading, setLoading] = useState(false)
  const [localRating, setLocalRating] = useState<number | null>(stat.fanRating)
  const [localCount, setLocalCount] = useState(stat.ratingCount)
  const rated = myRating !== null

  const handleRate = async (r: number) => {
    if (rated || loading) return
    setLoading(true)
    try {
      const res = await fetch(`/api/matches/${matchId}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ statId: stat.id, rating: r }),
      })
      const data = await res.json()
      if (res.ok) {
        setLocalRating(data.fanRating)
        setLocalCount(data.ratingCount)
        onRate(stat.id, r)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '22px 1fr auto',
      gap: 10,
      alignItems: 'center',
      padding: '9px 16px',
      borderBottom: '1px solid #1A2A5028',
      opacity: loading ? 0.6 : 1,
      transition: 'opacity 0.2s',
    }}>
      <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)', textAlign: 'right' }}>
        {stat.jerseyNumber ?? '–'}
      </span>

      <div style={{ minWidth: 0 }}>
        <Link href={`/joueur/${stat.playerSlug}`} style={{ fontSize: 13, color: 'var(--white)', fontWeight: 500, textDecoration: 'none', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {stat.playerName}
        </Link>
        {localRating !== null && localCount > 0 && (
          <div style={{ marginTop: 3 }}><RatingBar value={localRating} /></div>
        )}
        {localCount > 0 && (
          <span style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
            {localCount} vote{localCount > 1 ? 's' : ''}{rated ? ` · ta note : ${myRating}/10` : ''}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
        {rated ? (
          <span style={{ fontSize: 11, color: '#5ecf8a', fontFamily: 'var(--font-mono)', fontWeight: 700, minWidth: 40 }}>✓ {myRating}</span>
        ) : (
          [1,2,3,4,5,6,7,8,9,10].map(r => {
            const active = r <= hover
            const col = r <= 3 ? '#e85d5d' : r <= 6 ? '#f97316' : r <= 8 ? '#C9A84C' : '#5ecf8a'
            return (
              <button key={r}
                onMouseEnter={() => setHover(r)}
                onMouseLeave={() => setHover(0)}
                onClick={() => handleRate(r)}
                title={`${r}/10`}
                style={{
                  width: 20, height: 20, borderRadius: 4, border: 'none', cursor: 'pointer',
                  fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700,
                  background: active ? col : '#1A2A50',
                  color: active ? '#080C1A' : 'var(--muted)',
                  transition: 'background 0.1s, color 0.1s',
                  padding: 0, lineHeight: '20px',
                }}
              >{r}</button>
            )
          })
        )}
      </div>
    </div>
  )
}

export default function RatingWidget({ matchId, stats }: Props) {
  const [rated, setRated] = useState<Record<string, number>>({})
  const [open, setOpen] = useState(false)

  useEffect(() => { setRated(getRated(matchId)) }, [matchId])

  const handleRate = (statId: string, rating: number) => {
    saveRated(matchId, statId, rating)
    setRated(prev => ({ ...prev, [statId]: rating }))
  }

  const totalVotes = stats.reduce((s, st) => s + st.ratingCount, 0)
  const ratedCount = Object.keys(rated).length
  const teamIds = [...new Set(stats.map(s => s.teamId))]
  const byTeam = stats.reduce<Record<string, RatableStat[]>>((acc, s) => {
    ;(acc[s.teamId] ??= []).push(s)
    return acc
  }, {})

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 20 }}>
      <button onClick={() => setOpen(o => !o)} style={{
        width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 16px', background: 'none', border: 'none',
        borderBottom: open ? '1px solid var(--border)' : 'none', cursor: 'pointer',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ fontFamily: 'var(--font-bebas)', fontSize: 17, color: 'var(--white)', letterSpacing: '0.04em', margin: 0 }}>
            NOTES DES FANS
          </h2>
          {totalVotes > 0 && (
            <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
              {totalVotes} vote{totalVotes > 1 ? 's' : ''}
            </span>
          )}
          {ratedCount > 0 && (
            <span style={{ fontSize: 10, color: '#5ecf8a', fontFamily: 'var(--font-mono)', background: '#5ecf8a15', border: '1px solid #5ecf8a30', borderRadius: 10, padding: '2px 8px' }}>
              {ratedCount} noté{ratedCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="var(--muted)"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <>
          <p style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', padding: '10px 16px 6px', margin: 0, borderBottom: '1px solid #1A2A5030' }}>
            Note chaque joueur de 1 à 10 · une seule note par joueur · anonyme
          </p>
          {teamIds.map(teamId => {
            const teamStats = (byTeam[teamId] ?? []).sort((a, b) => (a.jerseyNumber ?? 99) - (b.jerseyNumber ?? 99))
            return (
              <div key={teamId}>
                <div style={{ padding: '8px 16px', background: '#1A2A5020', borderBottom: '1px solid #1A2A5030', borderTop: '1px solid #1A2A5030' }}>
                  <span style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>
                    {(teamStats[0]?.teamName ?? '').toUpperCase()}
                  </span>
                </div>
                {teamStats.map(stat => (
                  <PlayerRow key={stat.id} matchId={matchId} stat={stat} myRating={rated[stat.id] ?? null} onRate={handleRate} />
                ))}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
