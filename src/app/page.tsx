import Link from 'next/link'
import { prisma } from '@/lib/prisma'

async function getData() {
  const [matchCount, teamCount, playerCount, compsWithData, recentMatches] = await Promise.all([
    prisma.match.count(),
    prisma.team.count(),
    prisma.player.count(),
    prisma.competition.findMany({
      where: { matches: { some: {} } },
      include: { _count: { select: { matches: true } } },
      orderBy: { matches: { _count: 'desc' } },
    }),
    prisma.match.findMany({
      where: {
        status: 'completed',
        homeScore: { not: null },
        homeTeam: { name: { not: 'TBC' } },
        awayTeam: { name: { not: 'TBC' } },
      },
      orderBy: { kickoffAt: 'desc' },
      take: 8,
      include: {
        homeTeam: { select: { name: true, abbreviation: true, primaryColor: true } },
        awayTeam: { select: { name: true, abbreviation: true, primaryColor: true } },
        competition: { select: { name: true, slug: true, shortName: true } },
      },
    }),
  ])
  return { matchCount, teamCount, playerCount, compsWithData, recentMatches }
}

async function getTop14Standings() {
  const comp = await prisma.competition.findUnique({ where: { slug: 'top-14' } })
  if (!comp) return []

  const season = await prisma.season.findFirst({
    where: { competitionId: comp.id, matches: { some: { status: 'completed', homeScore: { not: null } } } },
    orderBy: { startDate: 'desc' },
  })
  if (!season) return []

  const matches = await prisma.match.findMany({
    where: { seasonId: season.id, status: 'completed', homeScore: { not: null }, awayScore: { not: null } },
    select: {
      homeScore: true, awayScore: true,
      homeTeamId: true, awayTeamId: true,
      homeTeam: { select: { id: true, name: true, shortName: true, slug: true, primaryColor: true } },
      awayTeam: { select: { id: true, name: true, shortName: true, slug: true, primaryColor: true } },
      teamMatchStats: { select: { teamId: true, tries: true } },
    },
  })

  const map = new Map<string, { id: string; name: string; shortName: string | null; slug: string; primaryColor: string | null; played: number; pts: number; won: number; diff: number }>()

  const getOrAdd = (t: { id: string; name: string; shortName: string | null; slug: string; primaryColor: string | null }) => {
    if (!map.has(t.id)) map.set(t.id, { ...t, played: 0, pts: 0, won: 0, diff: 0 })
    return map.get(t.id)!
  }

  for (const m of matches) {
    if (m.homeScore == null || m.awayScore == null) continue
    const hs = m.homeScore, as = m.awayScore
    const home = getOrAdd(m.homeTeam), away = getOrAdd(m.awayTeam)
    home.played++; away.played++
    home.diff += hs - as; away.diff += as - hs
    const homeTries = m.teamMatchStats.find(s => s.teamId === m.homeTeamId)?.tries ?? null
    const awayTries = m.teamMatchStats.find(s => s.teamId === m.awayTeamId)?.tries ?? null
    if (hs > as) {
      home.won++; home.pts += 4; away.pts += hs - as <= 7 ? 1 : 0
    } else if (as > hs) {
      away.won++; away.pts += 4; home.pts += as - hs <= 7 ? 1 : 0
    } else {
      home.pts += 2; away.pts += 2
    }
    if (homeTries !== null && homeTries >= 4) home.pts += 1
    if (awayTries !== null && awayTries >= 4) away.pts += 1
  }

  return Array.from(map.values())
    .sort((a, b) => b.pts !== a.pts ? b.pts - a.pts : b.diff - a.diff)
    .slice(0, 6)
    .map((t, i) => ({ ...t, rank: i + 1, seasonName: season.name }))
}

const ALL_COMPS = [
  { slug: 'top-14',        name: 'Top 14',        sub: 'France',                accent: '#EF3340' },
  { slug: 'six-nations',   name: 'Six Nations',   sub: 'International',         accent: '#3A8EF0' },
  { slug: 'urc',           name: 'URC',           sub: 'United Rugby Champ.',   accent: '#C9A84C' },
  { slug: 'champions-cup', name: 'Champions Cup', sub: 'Europe · EPCR',         accent: '#C9A84C' },
  { slug: 'super-rugby',   name: 'Super Rugby',   sub: 'Hémisphère Sud',        accent: '#00A651' },
  { slug: 'premiership',   name: 'Premiership',   sub: 'Angleterre',            accent: '#6A0DAD' },
  { slug: 'challenge-cup', name: 'Challenge Cup', sub: 'Europe · EPCR',         accent: '#3A4E7A' },
  { slug: 'currie-cup',    name: 'Currie Cup',    sub: 'Afrique du Sud',        accent: '#EF3340' },
  { slug: 'world-cup',     name: 'Coupe du monde',sub: '1987→2023',             accent: '#C9A84C' },
]

export default async function HomePage() {
  const [{ matchCount, teamCount, playerCount, compsWithData, recentMatches }, standing] = await Promise.all([
    getData(),
    getTop14Standings(),
  ])
  const compCounts = Object.fromEntries(compsWithData.map(c => [c.slug, c._count.matches]))

  return (
    <div>
      {/* ── Hero ────────────────────────────────────────────────────── */}
      <section className="home-hero-section">
        <div className="home-hero-glow" aria-hidden />
        <div className="home-hero-inner">
          <div className="home-hero-grid">
            <div>
              <p className="jx-eyebrow" style={{ marginBottom: 16 }}>■ La référence du rugby français</p>
              <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 'clamp(42px, 9vw, 80px)', color: 'var(--white)', lineHeight: 0.95, letterSpacing: '0.02em', marginBottom: 16 }}>
                Ton rugby.<br /><span style={{ color: 'var(--gold)' }}>Ton XV.</span>
              </h1>
              <p style={{ fontSize: 14, color: 'var(--muted)', lineHeight: 1.7, marginBottom: 28, maxWidth: 420 }}>
                Stats, scores et fiches joueurs — Top 14, Six Nations, Champions Cup, URC et plus.
              </p>
              <div className="home-cta-row">
                <Link href="/scores" className="home-btn home-btn--primary">SCORES &amp; RÉSULTATS</Link>
                <Link href="/classement/top-14" className="home-btn home-btn--gold">CLASSEMENT</Link>
                <Link href="/joueurs" className="home-btn home-btn--muted">JOUEURS</Link>
              </div>
            </div>

            {/* KPIs */}
            <div className="hero-kpis" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 130 }}>
              {[
                { val: matchCount.toLocaleString('fr-FR'), label: 'matchs' },
                { val: playerCount.toLocaleString('fr-FR'), label: 'joueurs' },
                { val: teamCount.toLocaleString('fr-FR'), label: 'équipes' },
                { val: compsWithData.length.toString(), label: 'compétitions' },
              ].map(kpi => (
                <div key={kpi.label} className="home-kpi">
                  <div className="home-kpi-val">{kpi.val}</div>
                  <div className="home-kpi-lbl">{kpi.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Body ────────────────────────────────────────────────────── */}
      <div className="home-shell">
        <div className="home-layout">

          {/* ── Colonne principale ──────────────────────────────────── */}
          <div>
            {/* Derniers résultats */}
            {recentMatches.length > 0 && (
              <section style={{ marginBottom: 40 }}>
                <div className="home-section-head">
                  <h2 className="home-section-title">DERNIERS RÉSULTATS</h2>
                  <Link href="/scores" className="home-section-link">voir tout →</Link>
                </div>
                <div className="home-match-grid">
                  {recentMatches.map(m => {
                    const homeWon = m.homeScore != null && m.awayScore != null && m.homeScore > m.awayScore
                    const awayWon = m.homeScore != null && m.awayScore != null && m.awayScore > m.homeScore
                    return (
                      <Link key={m.id} href={`/match/${m.id}`} className="home-match-card">
                        <p className="home-match-card-meta">
                          {m.competition.shortName ?? m.competition.name} · {new Date(m.kickoffAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                        </p>
                        <div className="home-match-card-row">
                          <div className="home-match-card-team home-match-card-team--home" style={{ opacity: awayWon ? 0.5 : 1 }}>
                            <span>{m.homeTeam.abbreviation ?? m.homeTeam.name.slice(0, 10)}</span>
                          </div>
                          <div className="home-match-card-scorebox">
                            <span className="home-match-card-score" style={{ color: homeWon ? 'var(--white)' : 'var(--muted)' }}>{m.homeScore ?? '–'}</span>
                            <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>–</span>
                            <span className="home-match-card-score" style={{ color: awayWon ? 'var(--white)' : 'var(--muted)' }}>{m.awayScore ?? '–'}</span>
                          </div>
                          <div className="home-match-card-team" style={{ opacity: homeWon ? 0.5 : 1 }}>
                            <span>{m.awayTeam.abbreviation ?? m.awayTeam.name.slice(0, 10)}</span>
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Compétitions */}
            <section>
              <div className="home-section-head">
                <h2 className="home-section-title">COMPÉTITIONS</h2>
              </div>
              <div className="home-comp-grid">
                {ALL_COMPS.map(c => {
                  const count = compCounts[c.slug] ?? 0
                  const hasData = count > 0
                  return (
                    <Link
                      key={c.slug}
                      href={hasData ? `/competition/${c.slug}` : '#'}
                      className="home-comp-card"
                      style={{
                        ['--comp-accent' as string]: hasData ? c.accent : 'var(--muted)',
                        ['--comp-border' as string]: hasData ? c.accent + '30' : 'var(--border)',
                        opacity: hasData ? 1 : 0.4,
                        pointerEvents: hasData ? 'auto' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                        <div className="home-comp-dot" />
                        {hasData && (
                          <span style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: c.accent, fontWeight: 700 }}>
                            {count.toLocaleString('fr-FR')}
                          </span>
                        )}
                      </div>
                      <div className="home-comp-name">{c.name}</div>
                      <div className="home-comp-sub">{c.sub}</div>
                    </Link>
                  )
                })}
              </div>
            </section>
          </div>

          {/* ── Aside ───────────────────────────────────────────────── */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Mini classement Top 14 */}
            {standing.length > 0 && (
              <div className="home-aside-card">
                <div className="home-section-head" style={{ marginBottom: 14 }}>
                  <h3 className="home-aside-title" style={{ margin: 0 }}>
                    <span style={{ color: 'var(--red)' }}>▍</span> TOP 14
                  </h3>
                  <Link href="/classement/top-14" className="home-section-link">
                    classement complet →
                  </Link>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {standing.map((t) => {
                    const isQualif = t.rank <= 4
                    const isBarrage = t.rank > 4 && t.rank <= 8
                    return (
                      <Link key={t.id} href={`/equipe/${t.slug}`} className="home-standings-link" style={{
                        borderLeft: `2px solid ${isQualif ? 'var(--gold)' : isBarrage ? '#1A2A5080' : 'transparent'}`,
                        paddingLeft: 10,
                        borderRadius: 0,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 16, color: isQualif ? 'var(--gold)' : 'var(--muted)', minWidth: 14, textAlign: 'center' }}>
                            {t.rank}
                          </span>
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: t.primaryColor ?? 'var(--muted)', flexShrink: 0 }} />
                          <span style={{ fontSize: 13, color: 'var(--white)', fontWeight: 500 }}>
                            {t.shortName ?? t.name}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{t.played}J</span>
                          <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 17, color: 'var(--gold)', minWidth: 22, textAlign: 'right' }}>{t.pts}</span>
                        </div>
                      </Link>
                    )
                  })}
                </div>
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                  Saison {standing[0]?.seasonName} · bonus offensif inclus
                </div>
              </div>
            )}

            {/* Top joueurs */}
            <div className="home-aside-card">
              <div className="home-section-head" style={{ marginBottom: 14 }}>
                <h3 className="home-aside-title" style={{ margin: 0 }}>TOP JOUEURS</h3>
                <Link href="/joueurs" className="home-section-link">tous →</Link>
              </div>
              <TopPlayersServer />
            </div>

          </aside>
        </div>
      </div>
    </div>
  )
}

async function TopPlayersServer() {
  const players = await prisma.player.findMany({
    include: { _count: { select: { playerMatchStats: true } } },
    orderBy: { playerMatchStats: { _count: 'desc' } },
    take: 6,
  })
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {players.map((p, i) => (
        <Link key={p.id} href={`/joueur/${p.slug}`} className="home-standings-link">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 16, color: i < 3 ? 'var(--gold)' : 'var(--muted)', minWidth: 18, textAlign: 'center' }}>
              {i + 1}
            </span>
            <div>
              <div style={{ fontSize: 13, color: 'var(--white)', fontWeight: 500 }}>{p.fullName ?? `${p.firstName} ${p.lastName}`}</div>
              <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                {p._count.playerMatchStats} matchs
              </div>
            </div>
          </div>
          <svg width="10" height="10" viewBox="0 0 20 20" fill="var(--muted)" aria-hidden>
            <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
          </svg>
        </Link>
      ))}
    </div>
  )
}
