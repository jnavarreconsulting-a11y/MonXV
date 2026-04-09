import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { formatDate, formatTime } from '@/lib/utils'
import type { Metadata } from 'next'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const comp = await prisma.competition.findUnique({ where: { slug } })
  if (!comp) return { title: 'Compétition introuvable' }
  return {
    title: comp.name,
    description: `Résultats, classement et stats ${comp.name} en direct sur MonXV.`,
  }
}

export default async function CompetitionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const comp = await prisma.competition.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true },
  })
  if (!comp) notFound()

  /** Saison la plus récente ayant au moins un match (évite page vide si tout est « completed ») */
  const anchor = await prisma.match.findFirst({
    where: { competitionId: comp.id },
    orderBy: { kickoffAt: 'desc' },
    select: { seasonId: true },
  })
  const season = anchor
    ? await prisma.season.findUnique({ where: { id: anchor.seasonId } })
    : await prisma.season.findFirst({
        where: { competitionId: comp.id },
        orderBy: { startDate: 'desc' },
      })

  const matches = season
    ? await prisma.match.findMany({
        where: { seasonId: season.id },
        orderBy: { kickoffAt: 'desc' },
        take: 24,
        include: {
          homeTeam: { select: { slug: true, name: true, shortName: true, abbreviation: true, primaryColor: true } },
          awayTeam: { select: { slug: true, name: true, shortName: true, abbreviation: true, primaryColor: true } },
        },
      })
    : []

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 20px' }} className="animate-fadein">
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 36, color: '#F8F9FF', letterSpacing: '0.04em', marginBottom: 4 }}>{comp.name.toUpperCase()}</h1>
          {season && <div style={{ fontSize: 11, color: '#3A4E7A', fontFamily: 'var(--font-mono)' }}>Saison {season.name}</div>}
        </div>
        <Link href={`/classement/${slug}`} style={{ padding: '8px 16px', background: '#001E6C', borderRadius: 8, color: '#F8F9FF', fontFamily: 'var(--font-bebas)', fontSize: 14, letterSpacing: '0.04em', textDecoration: 'none' }}>
          CLASSEMENT
        </Link>
      </div>

      {matches.length === 0 ? (
        <div className="cp-empty">Aucun match pour cette compétition. Lance <code className="cp-code">pnpm import:transientlunatic</code> avec <code className="cp-code">DATABASE_URL</code> configuré.</div>
      ) : (
        <div className="cp-match-stack">
          {matches.map(m => {
            const isLive = m.status === 'live' || m.status === 'half_time'
            return (
              <Link key={m.id} href={`/match/${m.id}`} className={`cp-match-link ${isLive ? 'cp-match-link--live' : ''}`}>
                <div className="cp-match-card">
                  <div className="cp-match-side cp-match-side--home">
                    <span className="cp-team-name">{m.homeTeam.shortName ?? m.homeTeam.name}</span>
                  </div>
                  <div className="cp-match-center">
                    {isLive && (
                      <div className="cp-live-badge">
                        <span className="live-dot cp-live-dot" />
                        <span>{m.minute}&apos;</span>
                      </div>
                    )}
                    <div className="cp-score">{m.homeScore ?? '–'} – {m.awayScore ?? '–'}</div>
                    <div className="cp-match-meta">
                      {m.status === 'scheduled' ? `${formatDate(m.kickoffAt)} ${formatTime(m.kickoffAt)}` : m.status === 'completed' ? 'Terminé' : ''}
                    </div>
                  </div>
                  <div className="cp-match-side">
                    <span className="cp-team-name">{m.awayTeam.shortName ?? m.awayTeam.name}</span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
