import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import EvolutionChart, { type TeamEvolution } from './EvolutionChart'

export async function generateMetadata({ params }: { params: Promise<{ competition: string }> }): Promise<Metadata> {
  const { competition } = await params
  const comp = await prisma.competition.findUnique({ where: { slug: competition } })
  if (!comp) return { title: 'Classement introuvable' }
  return {
    title: `Classement ${comp.name} — MonXV`,
    description: `Classement ${comp.name} calculé depuis les résultats de matchs.`,
  }
}

interface TeamRow {
  id: string
  name: string
  shortName: string | null
  slug: string
  primaryColor: string | null
  played: number
  won: number
  drawn: number
  lost: number
  pf: number
  pa: number
  pts: number
}

type MatchWithTeams = {
  homeScore: number | null
  awayScore: number | null
  round: number | null
  homeTeamId: string
  awayTeamId: string
  homeTeam: { id: string; name: string; shortName: string | null; slug: string; primaryColor: string | null }
  awayTeam: { id: string; name: string; shortName: string | null; slug: string; primaryColor: string | null }
  teamMatchStats: { teamId: string; tries: number }[]
}

function buildStandings(matches: MatchWithTeams[]): TeamRow[] {
  const map = new Map<string, TeamRow>()

  const getOrAdd = (team: MatchWithTeams['homeTeam']): TeamRow => {
    if (!map.has(team.id)) {
      map.set(team.id, { id: team.id, name: team.name, shortName: team.shortName, slug: team.slug, primaryColor: team.primaryColor, played: 0, won: 0, drawn: 0, lost: 0, pf: 0, pa: 0, pts: 0 })
    }
    return map.get(team.id)!
  }

  for (const m of matches) {
    if (m.homeScore == null || m.awayScore == null) continue
    const hs = m.homeScore
    const as = m.awayScore
    const home = getOrAdd(m.homeTeam)
    const away = getOrAdd(m.awayTeam)

    home.played++; away.played++
    home.pf += hs; home.pa += as
    away.pf += as; away.pa += hs

    const homeTries = m.teamMatchStats.find(s => s.teamId === m.homeTeamId)?.tries ?? null
    const awayTries = m.teamMatchStats.find(s => s.teamId === m.awayTeamId)?.tries ?? null

    if (hs > as) {
      home.won++; home.pts += 4
      away.lost++
      if (hs - as <= 7) away.pts += 1
    } else if (as > hs) {
      away.won++; away.pts += 4
      home.lost++
      if (as - hs <= 7) home.pts += 1
    } else {
      home.drawn++; home.pts += 2
      away.drawn++; away.pts += 2
    }

    // Bonus offensif : 4 essais ou plus
    if (homeTries !== null && homeTries >= 4) home.pts += 1
    if (awayTries !== null && awayTries >= 4) away.pts += 1
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts
    const diff = (b.pf - b.pa) - (a.pf - a.pa)
    if (diff !== 0) return diff
    return b.pf - a.pf
  })
}

async function getSeasonData(seasonId: string, maxRound: number | null) {
  const whereRound = maxRound != null ? { round: { lte: maxRound } } : {}

  const matches = await prisma.match.findMany({
    where: {
      seasonId,
      status: 'completed',
      homeScore: { not: null },
      awayScore: { not: null },
      ...whereRound,
    },
    select: {
      homeScore: true,
      awayScore: true,
      round: true,
      homeTeamId: true,
      awayTeamId: true,
      homeTeam: { select: { id: true, name: true, shortName: true, slug: true, primaryColor: true } },
      awayTeam: { select: { id: true, name: true, shortName: true, slug: true, primaryColor: true } },
      teamMatchStats: { select: { teamId: true, tries: true } },
    },
    orderBy: [{ round: 'asc' }, { kickoffAt: 'asc' }],
  })

  // Toutes les journées disponibles (uniquement phase de championnat)
  const allRounds = [...new Set(matches.map(m => m.round!))].sort((a, b) => a - b)
  const maxAvailableRound = allRounds.at(-1) ?? 0

  // Classement à la journée demandée
  const rows = buildStandings(matches)

  // Évolution : classement à chaque journée
  const evolution: TeamEvolution[] = []
  if (allRounds.length >= 2) {
    // Collecte tous les teams
    const teamMeta = new Map<string, { name: string; shortName: string | null; primaryColor: string | null }>()
    for (const m of matches) {
      teamMeta.set(m.homeTeam.id, m.homeTeam)
      teamMeta.set(m.awayTeam.id, m.awayTeam)
    }

    // Pour chaque journée, on calcule le classement et on note la position
    const positions = new Map<string, (number | null)[]>() // teamId → [pos_j1, pos_j2, ...]
    for (const [id] of teamMeta) positions.set(id, [])

    for (const r of allRounds) {
      const matchesUpto = matches.filter(m => m.round! <= r)
      const standing = buildStandings(matchesUpto)
      const standingMap = new Map(standing.map((t, i) => [t.id, i + 1]))

      for (const [id, arr] of positions) {
        arr.push(standingMap.get(id) ?? null)
      }
    }

    for (const [id, posArr] of positions) {
      const meta = teamMeta.get(id)!
      evolution.push({ id, name: meta.name, shortName: meta.shortName, primaryColor: meta.primaryColor, positions: posArr })
    }

    // Tri stable : ordre du classement final
    const finalRanking = new Map(rows.map((t, i) => [t.id, i]))
    evolution.sort((a, b) => (finalRanking.get(a.id) ?? 99) - (finalRanking.get(b.id) ?? 99))
  }

  return { rows, allRounds, maxAvailableRound, evolution }
}

type Props = {
  params: Promise<{ competition: string }>
  searchParams: Promise<{ season?: string; round?: string }>
}

export default async function StandingsPage({ params, searchParams }: Props) {
  const [{ competition: slug }, { season: seasonParam, round: roundParam }] = await Promise.all([params, searchParams])

  const comp = await prisma.competition.findUnique({ where: { slug } })
  if (!comp) notFound()

  const seasons = await prisma.season.findMany({
    where: { competitionId: comp.id, matches: { some: { status: 'completed', homeScore: { not: null } } } },
    orderBy: { startDate: 'desc' },
  })

  if (seasons.length === 0) {
    return (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 20px', textAlign: 'center' }}>
        <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 32, color: 'var(--white)', marginBottom: 12 }}>
          CLASSEMENT {comp.name.toUpperCase()}
        </h1>
        <p style={{ color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
          Aucun résultat disponible pour cette compétition.
        </p>
        <Link href="/scores" style={{ color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 16, display: 'inline-block' }}>
          ← Voir les résultats
        </Link>
      </div>
    )
  }

  const activeSeason = seasons.find(s => s.name === seasonParam) ?? seasons[0]

  // Trouver le max round dispo sans filtre pour le slider
  const allMatchesRounds = await prisma.match.findMany({
    where: { seasonId: activeSeason.id, status: 'completed', homeScore: { not: null }, round: { not: null, gt: 0 } },
    select: { round: true },
    distinct: ['round'],
    orderBy: { round: 'asc' },
  })
  const availableRounds = allMatchesRounds.map(m => m.round!).sort((a, b) => a - b)
  const maxAvailableRound = availableRounds.at(-1) ?? 0

  const selectedRound = roundParam ? Math.min(parseInt(roundParam) || maxAvailableRound, maxAvailableRound) : maxAvailableRound

  const { rows, evolution } = await getSeasonData(activeSeason.id, selectedRound)

  // Top 4 pour Top 14 / Top 8 pour leagues plus grandes
  const highlightTop = rows.length <= 14 ? 4 : 6

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Table',
    name: `Classement ${comp.name} ${activeSeason.name}`,
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: '24px 20px 56px' }} className="animate-fadein">

        {/* En-tête */}
        <div style={{ marginBottom: 20 }}>
          <p style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.2em', marginBottom: 6 }}>CLASSEMENT</p>
          <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 36, color: 'var(--white)', letterSpacing: '0.04em', lineHeight: 1 }}>
            {comp.name.toUpperCase()}
          </h1>
          <p style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 4 }}>
            {rows.reduce((s, r) => s + r.played, 0) / 2 | 0} matchs · {rows.length} équipes
            {selectedRound < maxAvailableRound && (
              <span style={{ color: 'var(--gold)', marginLeft: 8 }}>· après J{selectedRound}</span>
            )}
          </p>
        </div>

        {/* Sélecteur de saison */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          {seasons.map(s => (
            <Link key={s.id} href={`/classement/${slug}?season=${s.name}`} style={{
              padding: '5px 14px', borderRadius: 20, fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 700,
              textDecoration: 'none', transition: 'all 0.15s',
              background: s.id === activeSeason.id ? 'var(--white)' : 'transparent',
              color: s.id === activeSeason.id ? 'var(--dark)' : 'var(--muted)',
              border: s.id === activeSeason.id ? 'none' : '1px solid var(--border)',
            }}>
              {s.name}
            </Link>
          ))}
        </div>

        {/* Sélecteur de journée */}
        {availableRounds.length > 1 && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em' }}>
                JOURNÉE
              </span>
              <span style={{ fontSize: 13, color: 'var(--gold)', fontFamily: 'var(--font-bebas)', letterSpacing: '0.06em' }}>
                {selectedRound === maxAvailableRound ? `J${selectedRound} (actuelle)` : `J${selectedRound} / J${maxAvailableRound}`}
              </span>
              <Link
                href={`/mon-xv?comp=${slug}&round=${selectedRound}&season=${activeSeason.name}`}
                style={{
                  marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6,
                  padding: '5px 12px', borderRadius: 20, textDecoration: 'none',
                  background: '#C9A84C20', border: '1px solid #C9A84C50',
                  fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700,
                  transition: 'background 0.15s',
                }}
              >
                Faire mon XV de la J{selectedRound} →
              </Link>
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {availableRounds.map(r => (
                <Link
                  key={r}
                  href={`/classement/${slug}?season=${activeSeason.name}&round=${r}`}
                  style={{
                    width: 32, height: 32, borderRadius: 6, fontSize: 11,
                    fontFamily: 'var(--font-mono)', fontWeight: 600,
                    textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all 0.12s',
                    background: r === selectedRound ? 'var(--gold)' : 'transparent',
                    color: r === selectedRound ? 'var(--dark)' : r < selectedRound ? 'var(--text)' : 'var(--muted)',
                    border: r === selectedRound ? 'none' : '1px solid var(--border)',
                  }}
                >
                  {r}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Table classement */}
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 32 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '36px 1fr 44px 44px 44px 44px 48px 60px', padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
            {['#', 'Équipe', 'J', 'V', 'D', 'N', 'Diff', 'Pts'].map(h => (
              <div key={h} style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)', fontWeight: 700, textAlign: h === 'Équipe' ? 'left' : 'center', letterSpacing: '0.08em' }}>{h}</div>
            ))}
          </div>

          {rows.map((r, i) => {
            const diff = r.pf - r.pa
            const isTop = i < highlightTop
            const isMid = i >= highlightTop && i < highlightTop + 4
            return (
              <div key={r.id} style={{
                display: 'grid', gridTemplateColumns: '36px 1fr 44px 44px 44px 44px 48px 60px',
                padding: '11px 16px', borderBottom: '1px solid #1A2A5030', alignItems: 'center',
                background: isTop ? '#C9A84C06' : 'transparent',
                borderLeft: isTop ? '3px solid var(--gold)' : isMid ? '3px solid #001E6C80' : '3px solid transparent',
              }}>
                <div style={{ fontSize: 11, color: isTop ? 'var(--gold)' : 'var(--muted)', fontFamily: 'var(--font-bebas)', textAlign: 'center', letterSpacing: '0.04em' }}>
                  {i + 1}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: r.primaryColor ?? 'var(--muted)', flexShrink: 0 }} />
                  <Link href={`/equipe/${r.slug}`} style={{ fontSize: 13, color: 'var(--white)', fontWeight: 600, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.shortName ?? r.name}
                  </Link>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text)', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>{r.played}</div>
                <div style={{ fontSize: 12, color: '#5ecf8a', fontFamily: 'var(--font-mono)', textAlign: 'center', fontWeight: r.won > 0 ? 600 : 400 }}>{r.won}</div>
                <div style={{ fontSize: 12, color: '#e85d5d', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>{r.lost}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>{r.drawn}</div>
                <div style={{ fontSize: 12, color: diff >= 0 ? '#5ecf8a' : '#e85d5d', fontFamily: 'var(--font-mono)', textAlign: 'center', fontWeight: 600 }}>
                  {diff > 0 ? '+' : ''}{diff}
                </div>
                <div style={{ fontSize: 16, color: 'var(--gold)', fontFamily: 'var(--font-bebas)', textAlign: 'center', letterSpacing: '0.04em' }}>
                  {r.pts}
                </div>
              </div>
            )
          })}
        </div>

        {/* Graphique d'évolution */}
        {evolution.length > 0 && availableRounds.length >= 2 && (
          <div style={{ marginBottom: 32 }}>
            <div style={{ marginBottom: 14 }}>
              <p style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.2em', marginBottom: 4 }}>
                ÉVOLUTION DU CLASSEMENT
              </p>
              <p style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                Survole une ligne pour isoler une équipe
              </p>
            </div>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '20px 16px' }}>
              <EvolutionChart
                data={evolution}
                rounds={availableRounds.length}
                highlightTop={highlightTop}
              />
            </div>
          </div>
        )}

        {/* Légende */}
        <div style={{ display: 'flex', gap: 20, marginTop: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 12, height: 3, borderRadius: 2, background: 'var(--gold)' }} />
            <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>Top {highlightTop} — qualification directe</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 12, height: 3, borderRadius: 2, background: '#001E6C80' }} />
            <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{highlightTop + 1}e–{highlightTop + 4}e — barrages</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>Pts : 4V / 2N / 0D (+1 bonus défaite ≤7pts)</span>
          </div>
        </div>

        <div style={{ marginTop: 24 }}>
          <Link href={`/competition/${slug}`} style={{ fontSize: 12, color: 'var(--gold)', fontFamily: 'var(--font-mono)', textDecoration: 'none' }}>
            Voir tous les matchs {comp.name} →
          </Link>
        </div>
      </div>
    </>
  )
}
