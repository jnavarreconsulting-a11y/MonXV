'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { RoundPlayer, RoundInfo } from '@/app/api/players/round/route'

// ── Types ────────────────────────────────────────────────────────────────────

interface PlayerHit {
  slug: string
  fullName: string | null
  firstName: string
  lastName: string
  position: string | null
  nationality: string | null
  teamColor?: string | null
  teamName?: string | null
  jerseyNumber?: number | null
}

type Slot = {
  num: number
  label: string
  posAbbr: string
  x: number  // % horizontal
  y: number  // % vertical
}

// ── Formation ────────────────────────────────────────────────────────────────

const SLOTS: Slot[] = [
  // Front row
  { num: 1,  label: 'Pilier gauche',    posAbbr: 'PLG', x: 22, y: 88 },
  { num: 2,  label: 'Talonneur',        posAbbr: 'TLN', x: 50, y: 88 },
  { num: 3,  label: 'Pilier droit',     posAbbr: 'PLD', x: 78, y: 88 },
  // Locks
  { num: 4,  label: '2ème ligne',       posAbbr: '2L',  x: 35, y: 76 },
  { num: 5,  label: '2ème ligne',       posAbbr: '2L',  x: 65, y: 76 },
  // Back row
  { num: 6,  label: 'Flanker fermé',    posAbbr: 'FLF', x: 22, y: 64 },
  { num: 7,  label: 'Flanker ouvert',   posAbbr: 'FLO', x: 78, y: 64 },
  { num: 8,  label: 'Numéro 8',         posAbbr: 'N°8', x: 50, y: 64 },
  // Half-backs
  { num: 9,  label: 'Demi de mêlée',   posAbbr: 'DM',  x: 35, y: 50 },
  { num: 10, label: 'Demi d\'ouv.',    posAbbr: 'DO',  x: 65, y: 50 },
  // Backs
  { num: 11, label: 'Ailier gauche',    posAbbr: 'AG',  x: 10, y: 35 },
  { num: 12, label: 'Centre intérieur', posAbbr: 'CI',  x: 35, y: 35 },
  { num: 13, label: 'Centre ext.',      posAbbr: 'CE',  x: 65, y: 35 },
  { num: 14, label: 'Ailier droit',     posAbbr: 'AD',  x: 90, y: 35 },
  // Fullback
  { num: 15, label: 'Arrière',          posAbbr: 'ARR', x: 50, y: 18 },
]

// ── URL encoding ─────────────────────────────────────────────────────────────

function encodeXV(xv: Record<number, PlayerHit>): string {
  return Object.entries(xv)
    .map(([num, p]) => `${num}:${p.slug}:${encodeURIComponent(p.fullName ?? `${p.firstName} ${p.lastName}`)}`)
    .join(',')
}

function decodeXV(str: string): Record<number, { slug: string; name: string }> {
  const out: Record<number, { slug: string; name: string }> = {}
  for (const chunk of str.split(',')) {
    const [numStr, slug, encodedName] = chunk.split(':')
    const num = parseInt(numStr)
    if (num >= 1 && num <= 15 && slug) {
      out[num] = { slug, name: decodeURIComponent(encodedName ?? slug) }
    }
  }
  return out
}

function buildRoundUrl(base: string, comp: string | null, round: string | null, season: string | null, xvStr: string): string {
  const params = new URLSearchParams()
  if (comp) params.set('comp', comp)
  if (round) params.set('round', round)
  if (season) params.set('season', season)
  if (xvStr) params.set('xv', xvStr)
  const qs = params.toString()
  return qs ? `${base}?${qs}` : base
}

// ── Group round players by match ─────────────────────────────────────────────

interface MatchGroup {
  matchId: string
  homeTeam: string
  awayTeam: string
  homeScore: number | null
  awayScore: number | null
  players: RoundPlayer[]
}

function groupByMatch(players: RoundPlayer[]): MatchGroup[] {
  const map = new Map<string, MatchGroup>()
  for (const p of players) {
    if (!map.has(p.matchId)) {
      map.set(p.matchId, {
        matchId: p.matchId,
        homeTeam: p.homeTeam,
        awayTeam: p.awayTeam,
        homeScore: p.homeScore,
        awayScore: p.awayScore,
        players: [],
      })
    }
    map.get(p.matchId)!.players.push(p)
  }
  return Array.from(map.values())
}

// ── Round search modal ───────────────────────────────────────────────────────

function RoundSearchModal({ slot, roundInfo, onSelect, onClose }: {
  slot: Slot
  roundInfo: RoundInfo
  onSelect: (p: PlayerHit) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const matches = groupByMatch(roundInfo.players)

  const filtered = query.trim().length >= 2
    ? roundInfo.players.filter(p =>
        `${p.fullName} ${p.firstName} ${p.lastName}`.toLowerCase().includes(query.toLowerCase()) ||
        p.teamName.toLowerCase().includes(query.toLowerCase())
      )
    : null

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: '#00000080', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 520, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '85vh' }}>
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 18, color: 'var(--white)', letterSpacing: '0.04em' }}>
              {slot.num} — {slot.label}
            </span>
            <span style={{ marginLeft: 8, fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{slot.posAbbr}</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 18, lineHeight: 1, padding: 4 }}>✕</button>
        </div>

        {/* Context pill */}
        <div style={{ padding: '8px 20px', borderBottom: '1px solid var(--border)', background: '#C9A84C10', flexShrink: 0 }}>
          <span style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.15em' }}>
            J{roundInfo.round} — {roundInfo.competitionName} {roundInfo.seasonName} · {roundInfo.players.length} joueurs éligibles
          </span>
        </div>

        {/* Search */}
        <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Filtrer par nom ou équipe…"
            style={{
              width: '100%', padding: '10px 14px', borderRadius: 10,
              border: '1px solid var(--border)', background: 'var(--dark)',
              color: 'var(--white)', fontSize: 13, outline: 'none',
              fontFamily: 'var(--font-inter)',
            }}
          />
        </div>

        {/* Players list */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {filtered ? (
            // Filtered results — flat list
            filtered.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                Aucun joueur trouvé
              </div>
            ) : (
              filtered.map(p => (
                <RoundPlayerRow key={p.statId} player={p} onSelect={onSelect} />
              ))
            )
          ) : (
            // Grouped by match
            matches.map(m => (
              <div key={m.matchId}>
                {/* Match header */}
                <div style={{ padding: '8px 20px 6px', background: 'var(--dark)', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 1 }}>
                  <span style={{ fontSize: 12, color: 'var(--white)', fontWeight: 700 }}>
                    {m.homeTeam} {m.homeScore ?? '?'} – {m.awayScore ?? '?'} {m.awayTeam}
                  </span>
                </div>
                {m.players.map(p => (
                  <RoundPlayerRow key={p.statId} player={p} onSelect={onSelect} />
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function RoundPlayerRow({ player: p, onSelect }: { player: RoundPlayer; onSelect: (p: PlayerHit) => void }) {
  const hit: PlayerHit = {
    slug: p.slug,
    fullName: p.fullName,
    firstName: p.firstName,
    lastName: p.lastName,
    position: p.position,
    nationality: p.nationality,
    teamColor: p.teamColor,
    teamName: p.teamName,
    jerseyNumber: p.jerseyNumber,
  }
  return (
    <button
      onClick={() => onSelect(hit)}
      style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px',
        background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
        borderBottom: '1px solid #1A2A5025', transition: 'background 0.12s',
      }}
      onMouseEnter={e => (e.currentTarget.style.background = '#1A2A5040')}
      onMouseLeave={e => (e.currentTarget.style.background = 'none')}
    >
      {/* Jersey number */}
      <div style={{
        width: 26, height: 26, borderRadius: 6, flexShrink: 0,
        background: p.teamColor ?? '#1A2A50',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: 'var(--font-bebas)', fontSize: 13, color: 'var(--white)',
      }}>
        {p.jerseyNumber ?? '—'}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: 'var(--white)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {p.fullName}
        </div>
        <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
          {p.teamShortName ?? p.teamName}{p.position ? ` · ${p.position}` : ''}
        </div>
      </div>
    </button>
  )
}

// ── Free search modal ────────────────────────────────────────────────────────

function SearchModal({ slot, onSelect, onClose }: {
  slot: Slot
  onSelect: (p: PlayerHit) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlayerHit[]>([])
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  useEffect(() => {
    if (query.length < 2) { setResults([]); return }
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/players?q=${encodeURIComponent(query)}&limit=12`)
        const data = await res.json()
        setResults(data.data ?? [])
      } finally {
        setLoading(false)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: '#00000080', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 480, overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 18, color: 'var(--white)', letterSpacing: '0.04em' }}>
              {slot.num} — {slot.label}
            </span>
            <span style={{ marginLeft: 8, fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{slot.posAbbr}</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 18, lineHeight: 1, padding: 4 }}>✕</button>
        </div>

        {/* Search */}
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher un joueur…"
            style={{
              width: '100%', padding: '12px 14px', borderRadius: 10,
              border: '1px solid var(--border)', background: 'var(--dark)',
              color: 'var(--white)', fontSize: 14, outline: 'none',
              fontFamily: 'var(--font-inter)',
            }}
          />
        </div>

        {/* Results */}
        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          {loading && (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              Recherche…
            </div>
          )}
          {!loading && query.length >= 2 && results.length === 0 && (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              Aucun résultat pour « {query} »
            </div>
          )}
          {!loading && query.length < 2 && (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              Tape au moins 2 lettres
            </div>
          )}
          {results.map(p => (
            <button
              key={p.slug}
              onClick={() => onSelect(p)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px',
                background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                borderBottom: '1px solid #1A2A5030', transition: 'background 0.12s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = '#1A2A5040')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #001E6C, #EF3340)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-bebas)', fontSize: 13, color: 'var(--gold)', flexShrink: 0 }}>
                {p.firstName[0]}{p.lastName[0]}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, color: 'var(--white)', fontWeight: 600 }}>
                  {p.fullName ?? `${p.firstName} ${p.lastName}`}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                  {p.position ?? '—'}{p.nationality ? ` · ${p.nationality}` : ''}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Main builder ─────────────────────────────────────────────────────────────

export default function MonXVBuilder() {
  const searchParams = useSearchParams()
  const router = useRouter()

  // Round mode params
  const compParam  = searchParams.get('comp')
  const roundParam = searchParams.get('round')
  const seasonParam = searchParams.get('season')
  const isRoundMode = !!(compParam && roundParam)

  const [xv, setXv] = useState<Record<number, PlayerHit>>({})
  const [activeSlot, setActiveSlot] = useState<Slot | null>(null)
  const [copied, setCopied] = useState(false)
  const [teamName, setTeamName] = useState('Mon XV')
  const [roundInfo, setRoundInfo] = useState<RoundInfo | null>(null)
  const [roundLoading, setRoundLoading] = useState(false)

  // Fetch round players
  useEffect(() => {
    if (!isRoundMode) return
    setRoundLoading(true)
    const url = `/api/players/round?comp=${encodeURIComponent(compParam!)}` +
      `&round=${encodeURIComponent(roundParam!)}` +
      (seasonParam ? `&season=${encodeURIComponent(seasonParam)}` : '')
    fetch(url)
      .then(r => r.json())
      .then((data: RoundInfo) => { setRoundInfo(data) })
      .finally(() => setRoundLoading(false))
  }, [compParam, roundParam, seasonParam]) // eslint-disable-line react-hooks/exhaustive-deps

  // Init from URL xv param
  useEffect(() => {
    const raw = searchParams.get('xv')
    if (!raw) return
    const decoded = decodeXV(raw)
    const partial: Record<number, PlayerHit> = {}
    for (const [num, { slug, name }] of Object.entries(decoded)) {
      const parts = name.split(' ')
      partial[Number(num)] = {
        slug,
        fullName: name,
        firstName: parts[0] ?? '',
        lastName: parts.slice(1).join(' ') ?? '',
        position: null,
        nationality: null,
      }
    }
    setXv(partial)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const filled = Object.keys(xv).length

  const pushUrl = (nextXv: Record<number, PlayerHit>) => {
    const xvStr = encodeXV(nextXv)
    const url = buildRoundUrl('/mon-xv', compParam, roundParam, seasonParam, xvStr)
    router.replace(url, { scroll: false })
  }

  const handleSelect = (player: PlayerHit) => {
    if (!activeSlot) return
    const next = { ...xv, [activeSlot.num]: player }
    setXv(next)
    setActiveSlot(null)
    pushUrl(next)
  }

  const handleRemove = (num: number) => {
    const next = { ...xv }
    delete next[num]
    setXv(next)
    pushUrl(next)
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleReset = () => {
    setXv({})
    if (isRoundMode) {
      router.replace(buildRoundUrl('/mon-xv', compParam, roundParam, seasonParam, ''), { scroll: false })
    } else {
      router.replace('/mon-xv', { scroll: false })
    }
  }

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '24px 20px 56px' }} className="animate-fadein">
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        {isRoundMode ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <p style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.2em' }}>BUILDER · JOURNÉE {roundParam}</p>
              {isRoundMode && compParam && roundParam && (
                <Link
                  href={`/classement/${compParam}${seasonParam ? `?season=${seasonParam}&round=${roundParam}` : `?round=${roundParam}`}`}
                  style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)', textDecoration: 'none' }}
                >
                  ← Retour classement
                </Link>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
              <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 'clamp(28px, 6vw, 44px)', color: 'var(--white)', letterSpacing: '0.04em', lineHeight: 1 }}>
                {roundInfo ? `MON XV DE LA J${roundInfo.round} — ${roundInfo.competitionName.toUpperCase()}` : `MON XV DE LA J${roundParam}`}
              </h1>
              {roundInfo && (
                <span style={{ fontSize: 12, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginBottom: 4 }}>
                  {roundInfo.seasonName} · {roundLoading ? '…' : `${roundInfo.matchCount} matchs`}
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="jx-eyebrow">BUILDER</p>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
              <input
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                style={{
                  fontFamily: 'var(--font-bebas)', fontSize: 'clamp(28px, 6vw, 44px)',
                  color: 'var(--white)', background: 'none', border: 'none', outline: 'none',
                  letterSpacing: '0.04em', lineHeight: 1, width: 'auto', minWidth: 120,
                  borderBottom: '2px solid var(--border)', paddingBottom: 2,
                }}
              />
              <span style={{ fontSize: 13, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginBottom: 4 }}>
                {filled}/15 joueurs
              </span>
            </div>
          </>
        )}
      </div>

      {/* Round loading state */}
      {isRoundMode && roundLoading && (
        <div style={{ padding: '16px 0', fontSize: 12, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
          Chargement des joueurs de la journée…
        </div>
      )}

      {/* Pitch + actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 260px', gap: 24, alignItems: 'start' }}>

        {/* Terrain */}
        <div style={{ position: 'relative', width: '100%', paddingBottom: '130%', background: 'linear-gradient(180deg, #0a2a0a 0%, #0d3a0d 50%, #0a2a0a 100%)', border: '2px solid #1a4a1a', borderRadius: 12, overflow: 'hidden' }}>
          {/* Lignes du terrain */}
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} viewBox="0 0 100 130" preserveAspectRatio="none">
            <line x1="5" y1="65" x2="95" y2="65" stroke="#ffffff12" strokeWidth="0.4" />
            <line x1="5" y1="27" x2="95" y2="27" stroke="#ffffff10" strokeWidth="0.3" />
            <line x1="5" y1="103" x2="95" y2="103" stroke="#ffffff10" strokeWidth="0.3" />
            <line x1="5" y1="8" x2="95" y2="8" stroke="#ffffff15" strokeWidth="0.5" />
            <line x1="5" y1="122" x2="95" y2="122" stroke="#ffffff15" strokeWidth="0.5" />
            <rect x="5" y="8" width="90" height="114" fill="none" stroke="#ffffff10" strokeWidth="0.4" />
          </svg>

          {/* Slots */}
          {SLOTS.map(slot => {
            const player = xv[slot.num]
            const name = player ? (player.fullName ?? `${player.firstName} ${player.lastName}`) : null
            const shortName = name ? (name.split(' ').pop() ?? name).slice(0, 12) : null

            return (
              <div
                key={slot.num}
                style={{
                  position: 'absolute',
                  left: `${slot.x}%`,
                  top: `${slot.y}%`,
                  transform: 'translate(-50%, -50%)',
                  zIndex: 10,
                  textAlign: 'center',
                  cursor: 'pointer',
                  width: 64,
                }}
                onClick={() => player ? undefined : setActiveSlot(slot)}
              >
                {player ? (
                  <div style={{ position: 'relative' }}>
                    <div
                      onClick={() => setActiveSlot(slot)}
                      style={{
                        width: 44, height: 44, borderRadius: '50%', margin: '0 auto',
                        background: player.teamColor
                          ? `linear-gradient(135deg, ${player.teamColor}cc, ${player.teamColor}66)`
                          : 'linear-gradient(135deg, #001E6C, #EF3340)',
                        border: '2px solid var(--gold)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontFamily: 'var(--font-bebas)', fontSize: 15, color: 'var(--gold)',
                        cursor: 'pointer', transition: 'transform 0.15s',
                        boxShadow: '0 2px 8px #00000060',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.1)')}
                      onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
                    >
                      {player.firstName[0]}{player.lastName[0]}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--white)', fontWeight: 600, marginTop: 3, lineHeight: 1.2, textShadow: '0 1px 3px #000' }}>
                      {shortName}
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); handleRemove(slot.num) }}
                      style={{
                        position: 'absolute', top: -4, right: -2,
                        width: 14, height: 14, borderRadius: '50%',
                        background: '#EF3340', border: 'none', cursor: 'pointer',
                        color: 'white', fontSize: 8, lineHeight: '14px', padding: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                    >✕</button>
                  </div>
                ) : (
                  <div
                    onClick={() => setActiveSlot(slot)}
                    style={{
                      width: 44, height: 44, borderRadius: '50%', margin: '0 auto',
                      border: '2px dashed #ffffff30',
                      background: '#00000030',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      cursor: 'pointer', transition: 'border-color 0.15s, background 0.15s',
                      boxShadow: '0 2px 8px #00000040',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--gold)'; e.currentTarget.style.background = '#C9A84C15' }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = '#ffffff30'; e.currentTarget.style.background = '#00000030' }}
                  >
                    <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 14, color: '#ffffff40', lineHeight: 1 }}>{slot.num}</span>
                  </div>
                )}
                {!player && (
                  <div style={{ fontSize: 8, color: '#ffffff40', marginTop: 3, textShadow: '0 1px 2px #000', lineHeight: 1.2 }}>
                    {slot.posAbbr}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Panneau latéral */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Résumé */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 16, color: 'var(--white)', letterSpacing: '0.06em' }}>ÉQUIPE</span>
              <span style={{ fontSize: 12, fontFamily: 'var(--font-bebas)', color: filled === 15 ? '#5ecf8a' : 'var(--muted)' }}>
                {filled}/15
              </span>
            </div>

            {/* Barre de progression */}
            <div style={{ height: 3, background: 'var(--border)', borderRadius: 2, marginBottom: 14, overflow: 'hidden' }}>
              <div style={{ width: `${(filled / 15) * 100}%`, height: '100%', background: filled === 15 ? '#5ecf8a' : 'var(--gold)', borderRadius: 2, transition: 'width 0.3s ease' }} />
            </div>

            {/* Liste joueurs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {SLOTS.map(slot => {
                const p = xv[slot.num]
                return (
                  <div key={slot.num} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', cursor: 'pointer' }}
                    onClick={() => setActiveSlot(slot)}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--muted)', width: 16, textAlign: 'right', flexShrink: 0 }}>{slot.num}</span>
                    {p ? (
                      <>
                        {p.teamColor && (
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.teamColor, flexShrink: 0 }} />
                        )}
                        <span style={{ fontSize: 12, color: 'var(--white)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.fullName ?? `${p.firstName} ${p.lastName}`}
                        </span>
                        <button onClick={e => { e.stopPropagation(); handleRemove(slot.num) }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 10, padding: '0 2px', lineHeight: 1 }}>✕</button>
                      </>
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', flex: 1 }}>
                        {slot.posAbbr} — vide
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Actions */}
          <button
            onClick={handleCopy}
            disabled={filled === 0}
            style={{
              width: '100%', padding: '12px', borderRadius: 10,
              background: copied ? '#5ecf8a' : 'var(--gold)',
              border: 'none', cursor: filled === 0 ? 'not-allowed' : 'pointer',
              fontFamily: 'var(--font-bebas)', fontSize: 16, letterSpacing: '0.06em',
              color: '#080C1A', opacity: filled === 0 ? 0.4 : 1,
              transition: 'background 0.2s',
            }}
          >
            {copied ? '✓ LIEN COPIÉ !' : 'PARTAGER MON XV'}
          </button>

          <button
            onClick={handleReset}
            disabled={filled === 0}
            style={{
              width: '100%', padding: '10px', borderRadius: 10,
              background: 'none', border: '1px solid var(--border)',
              cursor: filled === 0 ? 'not-allowed' : 'pointer',
              fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--muted)',
              opacity: filled === 0 ? 0.4 : 1,
            }}
          >
            Réinitialiser
          </button>

          {isRoundMode ? (
            <span style={{ textAlign: 'center', fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
              Joueurs limités à la J{roundParam}
            </span>
          ) : (
            <Link href="/joueurs" style={{ textAlign: 'center', fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-mono)', textDecoration: 'none' }}>
              Parcourir tous les joueurs →
            </Link>
          )}
        </div>
      </div>

      {/* Modal recherche */}
      {activeSlot && isRoundMode && roundInfo && (
        <RoundSearchModal
          slot={activeSlot}
          roundInfo={roundInfo}
          onSelect={handleSelect}
          onClose={() => setActiveSlot(null)}
        />
      )}
      {activeSlot && isRoundMode && !roundInfo && (
        <div style={{ position: 'fixed', inset: 0, background: '#00000080', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setActiveSlot(null)}>
          <div style={{ background: 'var(--surface)', padding: 32, borderRadius: 16, color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
            Chargement des joueurs…
          </div>
        </div>
      )}
      {activeSlot && !isRoundMode && (
        <SearchModal
          slot={activeSlot}
          onSelect={handleSelect}
          onClose={() => setActiveSlot(null)}
        />
      )}
    </div>
  )
}
