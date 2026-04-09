import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Stats — MonXV',
  description: 'Statistiques rugby : top joueurs, cartons, saisons — base MonXV.',
}

async function getStats() {
  const [
    topByApps,
    topYellows,
    topReds,
    seasonBreakdown,
    matchCount,
    statCount,
  ] = await Promise.all([
    // Top 15 joueurs par nb matchs
    prisma.player.findMany({
      include: { _count: { select: { playerMatchStats: true } } },
      orderBy: { playerMatchStats: { _count: 'desc' } },
      take: 15,
    }),
    // Top cartons jaunes
    prisma.playerMatchStat.groupBy({
      by: ['playerId'],
      _sum: { yellowCards: true },
      orderBy: { _sum: { yellowCards: 'desc' } },
      having: { yellowCards: { _sum: { gt: 0 } } },
      take: 10,
    }),
    // Top cartons rouges
    prisma.playerMatchStat.groupBy({
      by: ['playerId'],
      _sum: { redCards: true },
      orderBy: { _sum: { redCards: 'desc' } },
      having: { redCards: { _sum: { gt: 0 } } },
      take: 10,
    }),
    // Matchs par saison/comp
    prisma.season.findMany({
      where: { matches: { some: {} } },
      include: {
        competition: { select: { name: true, slug: true } },
        _count: { select: { matches: true } },
      },
      orderBy: { startDate: 'desc' },
      take: 20,
    }),
    prisma.match.count(),
    prisma.playerMatchStat.count(),
  ])

  // Résoudre les noms pour les cartons
  const yellowPlayerIds = topYellows.map(r => r.playerId)
  const redPlayerIds = topReds.map(r => r.playerId)
  const allIds = [...new Set([...yellowPlayerIds, ...redPlayerIds])]
  const playerNames = await prisma.player.findMany({
    where: { id: { in: allIds } },
    select: { id: true, fullName: true, firstName: true, lastName: true, slug: true },
  })
  const nameMap = Object.fromEntries(playerNames.map(p => ({
    id: p.id, name: p.fullName ?? `${p.firstName} ${p.lastName}`, slug: p.slug,
  })).map(p => [p.id, p]))

  return { topByApps, topYellows, topReds, nameMap, seasonBreakdown, matchCount, statCount }
}

export default async function StatsPage() {
  const { topByApps, topYellows, topReds, nameMap, seasonBreakdown, matchCount, statCount } = await getStats()

  return (
    <div className="jx-page animate-fadein">
      <header className="jx-hero">
        <p className="jx-eyebrow">Analyse</p>
        <h1 className="jx-title">Statistiques</h1>
        <p className="jx-subtitle">
          {matchCount.toLocaleString('fr-FR')} matchs · {statCount.toLocaleString('fr-FR')} stats individuelles
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 24 }}>

        {/* Top joueurs par nb de matchs */}
        <div className="home-aside-card" style={{ gridColumn: 'span 2' }}>
          <h2 className="home-aside-title">TOP 15 — PRÉSENCES</h2>
          <p style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginBottom: 14 }}>Joueurs avec le plus d'apparitions en base</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
            {topByApps.map((p, i) => (
              <Link key={p.id} href={`/joueur/${p.slug}`} className="home-standings-link">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 20, color: i < 3 ? 'var(--gold)' : 'var(--muted)', minWidth: 22, textAlign: 'center' }}>
                    {i + 1}
                  </span>
                  <div>
                    <div style={{ fontSize: 13, color: 'var(--white)', fontWeight: 500 }}>
                      {p.fullName ?? `${p.firstName} ${p.lastName}`}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                      {p._count.playerMatchStats} matchs
                    </div>
                  </div>
                </div>
                <svg width="12" height="12" viewBox="0 0 20 20" fill="var(--muted)" aria-hidden>
                  <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                </svg>
              </Link>
            ))}
          </div>
        </div>

        {/* Cartons jaunes */}
        <div className="home-aside-card">
          <h2 className="home-aside-title" style={{ color: '#f5c518' }}>🟨 CARTONS JAUNES</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 12 }}>
            {topYellows.map((r, i) => {
              const p = nameMap[r.playerId]
              if (!p) return null
              return (
                <Link key={r.playerId} href={`/joueur/${p.slug}`} className="home-standings-link">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 18, color: 'var(--muted)', minWidth: 18, textAlign: 'center' }}>{i + 1}</span>
                    <span style={{ fontSize: 13, color: 'var(--white)' }}>{p.name}</span>
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: '#f5c518', fontWeight: 700 }}>
                    {r._sum.yellowCards}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>

        {/* Cartons rouges */}
        <div className="home-aside-card">
          <h2 className="home-aside-title" style={{ color: 'var(--red)' }}>🟥 CARTONS ROUGES</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 12 }}>
            {topReds.map((r, i) => {
              const p = nameMap[r.playerId]
              if (!p) return null
              return (
                <Link key={r.playerId} href={`/joueur/${p.slug}`} className="home-standings-link">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 18, color: 'var(--muted)', minWidth: 18, textAlign: 'center' }}>{i + 1}</span>
                    <span style={{ fontSize: 13, color: 'var(--white)' }}>{p.name}</span>
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--red)', fontWeight: 700 }}>
                    {r._sum.redCards}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>

        {/* Saisons en base */}
        <div className="home-aside-card" style={{ gridColumn: 'span 2' }}>
          <h2 className="home-aside-title">SAISONS EN BASE</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8, marginTop: 12 }}>
            {seasonBreakdown.map(s => (
              <Link key={s.id} href={`/competition/${s.competition.slug}`} className="stats-season-card">
                <div>
                  <div style={{ fontSize: 12, color: 'var(--white)', fontWeight: 600 }}>{s.competition.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{s.name}</div>
                </div>
                <span style={{ fontSize: 12, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  {s._count.matches}
                </span>
              </Link>
            ))}
          </div>
        </div>

      </div>
    </div>
  )
}
