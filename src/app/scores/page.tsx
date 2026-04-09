import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { formatDate } from '@/lib/utils'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Scores & résultats',
  description: 'Résultats et matchs à venir — URC, Challenge Cup, Currie Cup sur MonXV.',
}

type Props = { searchParams: Promise<{ comp?: string; page?: string }> }

const NO_TBC = { homeTeam: { name: { not: 'TBC' } }, awayTeam: { name: { not: 'TBC' } } }
const PAGE_SIZE = 40

export default async function ScoresPage({ searchParams }: Props) {
  const { comp: compSlug, page: pageStr } = await searchParams
  const page = Math.max(1, parseInt(pageStr ?? '1') || 1)
  const skip = (page - 1) * PAGE_SIZE

  const compFilter = compSlug ? { competition: { slug: compSlug } } : {}

  const [compsWithData, recent, totalRecent] = await Promise.all([
    prisma.competition.findMany({
      where: { matches: { some: {} } },
      include: { _count: { select: { matches: true } } },
      orderBy: { matches: { _count: 'desc' } },
    }),
    prisma.match.findMany({
      where: { status: 'completed', homeScore: { not: null }, ...NO_TBC, ...compFilter },
      orderBy: { kickoffAt: 'desc' },
      skip,
      take: PAGE_SIZE,
      include: {
        homeTeam: { select: { slug: true, name: true, abbreviation: true } },
        awayTeam: { select: { slug: true, name: true, abbreviation: true } },
        competition: { select: { slug: true, name: true } },
        season: { select: { name: true } },
      },
    }),
    prisma.match.count({ where: { status: 'completed', homeScore: { not: null }, ...NO_TBC, ...compFilter } }),
  ])
  const totalPages = Math.ceil(totalRecent / PAGE_SIZE)

  const buildUrl = (p: number, c?: string) => {
    const sp = new URLSearchParams()
    if (c) sp.set('comp', c)
    if (p > 1) sp.set('page', String(p))
    const s = sp.toString()
    return '/scores' + (s ? '?' + s : '')
  }

  // Grouper par date
  const grouped = new Map<string, typeof recent>()
  for (const m of recent) {
    const key = new Date(m.kickoffAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(m)
  }

  const [upcoming] = await Promise.all([
    prisma.match.findMany({
      where: { kickoffAt: { gte: new Date() }, status: { in: ['scheduled', 'live', 'half_time'] }, ...NO_TBC, ...compFilter },
      orderBy: { kickoffAt: 'asc' },
      take: 15,
      include: {
        homeTeam: { select: { slug: true, name: true, abbreviation: true } },
        awayTeam: { select: { slug: true, name: true, abbreviation: true } },
        competition: { select: { slug: true, name: true } },
      },
    }),
  ])

  return (
    <div className="sc-page animate-fadein">
      <header className="jx-hero">
        <p className="jx-eyebrow">Résultats &amp; calendrier</p>
        <h1 className="jx-title">Scores</h1>
        <p className="jx-subtitle">
          {totalRecent.toLocaleString('fr-FR')} résultats en base · {compsWithData.length} compétitions
        </p>
      </header>

      {/* Filtres */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 28 }}>
        <Link href="/scores" style={{
          padding: '6px 14px', borderRadius: 20, fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 700,
          textDecoration: 'none', background: !compSlug ? 'var(--white)' : 'transparent',
          color: !compSlug ? 'var(--dark)' : 'var(--muted)', border: !compSlug ? 'none' : '1px solid var(--border)',
        }}>Toutes</Link>
        {compsWithData.map(c => (
          <Link key={c.slug} href={buildUrl(1, c.slug)} style={{
            padding: '6px 14px', borderRadius: 20, fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 700,
            textDecoration: 'none', background: compSlug === c.slug ? 'var(--white)' : 'transparent',
            color: compSlug === c.slug ? 'var(--dark)' : 'var(--muted)', border: compSlug === c.slug ? 'none' : '1px solid var(--border)',
          }}>
            {c.name} <span style={{ opacity: 0.55 }}>{c._count.matches.toLocaleString('fr-FR')}</span>
          </Link>
        ))}
      </div>

      <div className="sc-split">
        {/* Matchs à venir */}
        {upcoming.length > 0 && (
          <section className="eq-section" aria-labelledby="sc-up">
            <h2 id="sc-up" className="eq-h2">À venir</h2>
            <ul className="sc-list">
              {upcoming.map(m => (
                <li key={m.id}>
                  <Link href={`/match/${m.id}`} className="sc-row">
                    <span className="sc-comp">{m.competition.name}</span>
                    <span className="sc-teams">
                      {m.homeTeam.name.trim()} — {m.awayTeam.name.trim()}
                    </span>
                    <time className="sc-time">{formatDate(m.kickoffAt)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Résultats groupés par date */}
        <section className="eq-section" aria-labelledby="sc-recent" style={{ gridColumn: upcoming.length === 0 ? '1 / -1' : undefined }}>
          <h2 id="sc-recent" className="eq-h2">Résultats</h2>
          {grouped.size === 0 ? (
            <p className="eq-muted">Aucun résultat pour cette sélection.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {Array.from(grouped.entries()).map(([date, ms]) => (
                <div key={date}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <span style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, textTransform: 'capitalize', whiteSpace: 'nowrap' }}>{date}</span>
                    <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                  </div>
                  <ul className="sc-list">
                    {ms.map(m => {
                      const hw = (m.homeScore ?? 0) > (m.awayScore ?? 0)
                      const aw = (m.awayScore ?? 0) > (m.homeScore ?? 0)
                      return (
                        <li key={m.id}>
                          <Link href={`/match/${m.id}`} className="sc-row sc-row--done">
                            <span className="sc-comp">{m.competition.name} · {m.season.name}</span>
                            <span className="sc-teams" style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8 }}>
                              <span style={{ textAlign: 'right', fontWeight: hw ? 600 : 400, color: hw ? 'var(--white)' : 'var(--text)' }}>
                                {m.homeTeam.name.trim()}
                              </span>
                              <strong className="sc-score">
                                {m.homeScore} – {m.awayScore}
                              </strong>
                              <span style={{ fontWeight: aw ? 600 : 400, color: aw ? 'var(--white)' : 'var(--text)' }}>
                                {m.awayTeam.name.trim()}
                              </span>
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <nav className="jx-pagination" aria-label="Pagination" style={{ marginTop: 40 }}>
          {page > 1 ? (
            <Link href={buildUrl(page - 1, compSlug)} className="jx-page-link">← Précédent</Link>
          ) : (
            <span className="jx-page-link jx-page-link--disabled">← Précédent</span>
          )}
          <span className="jx-page-info">{page} / {totalPages}</span>
          {page < totalPages ? (
            <Link href={buildUrl(page + 1, compSlug)} className="jx-page-link">Suivant →</Link>
          ) : (
            <span className="jx-page-link jx-page-link--disabled">Suivant →</span>
          )}
        </nav>
      )}
    </div>
  )
}
