import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import { positionLabel, formatDate } from '@/lib/utils'
import type { Metadata } from 'next'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const player = await prisma.player.findUnique({ where: { slug }, select: { firstName: true, lastName: true, position: true, nationality: true } })
  if (!player) return { title: 'Joueur introuvable' }
  const name = `${player.firstName} ${player.lastName}`
  return {
    title: name,
    description: `Fiche complète de ${name} — statistiques, carrière, clubs, sélections internationales.`,
    openGraph: { title: `${name} | MonXV`, description: `Stats et carrière de ${name}`, images: [`/api/og/joueur/${slug}`] },
  }
}

export default async function PlayerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [player, careerAgg] = await Promise.all([
    prisma.player.findUnique({
      where: { slug },
      include: {
        contracts: {
          select: { status: true, startDate: true, endDate: true, team: { select: { id: true, name: true, slug: true, primaryColor: true } } },
          orderBy: { startDate: 'desc' },
        },
        playerMatchStats: {
          take: 10,
          orderBy: { match: { kickoffAt: 'desc' } },
          include: { match: { include: { homeTeam: { select: { name: true, abbreviation: true } }, awayTeam: { select: { name: true, abbreviation: true } }, competition: { select: { name: true, shortName: true } } } } },
        },
      },
    }),
    prisma.playerMatchStat.aggregate({
      where: { player: { slug } },
      _count: { id: true },
      _sum: { tries: true, tackles: true, missedTackles: true, yellowCards: true, redCards: true, carries: true, lineBreaks: true, points: true, minutesPlayed: true },
      _avg: { fanRating: true },
    }),
  ])
  if (!player) notFound()

  const activeContract = player.contracts.find(c => c.status === 'active')
  const detailedMatches = careerAgg._count.id
  const totalTries = careerAgg._sum.tries ?? 0
  const totalTackles = careerAgg._sum.tackles ?? 0
  const totalCarries = careerAgg._sum.carries ?? 0
  const totalLineBreaks = careerAgg._sum.lineBreaks ?? 0
  const totalPoints = careerAgg._sum.points ?? 0
  const totalYellows = careerAgg._sum.yellowCards ?? 0
  const totalReds = careerAgg._sum.redCards ?? 0
  const avgRating = careerAgg._avg.fanRating ? Number(careerAgg._avg.fanRating) : 0

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: `${player.firstName} ${player.lastName}`,
    url: `https://monxv.fr/joueur/${player.slug}`,
    image: player.photoUrl,
    birthDate: player.dateOfBirth?.toISOString().split('T')[0],
    nationality: player.nationality,
    jobTitle: player.position ? positionLabel(player.position) : undefined,
    memberOf: activeContract ? { '@type': 'SportsTeam', name: activeContract.team.name } : undefined,
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '24px 20px' }} className="animate-fadein">

        {/* Header joueur */}
        <div style={{ background: 'linear-gradient(135deg, #001E6C20, #0D1530)', border: '1px solid #1A2A50', borderRadius: 16, padding: '24px', marginBottom: 20, display: 'flex', gap: 20, alignItems: 'center' }}>
          <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'linear-gradient(135deg, #001E6C, #EF3340)', border: '2px solid #C9A84C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-bebas)', fontSize: 28, color: '#C9A84C', flexShrink: 0 }}>
            {player.firstName[0]}{player.lastName[0]}
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 32, color: '#F8F9FF', letterSpacing: '0.04em', marginBottom: 4, lineHeight: 1 }}>
              {player.firstName} {player.lastName}
            </h1>
            <div style={{ fontSize: 12, color: '#3A4E7A', marginBottom: 8 }}>
              {player.position && positionLabel(player.position)}
              {activeContract && ` · ${activeContract.team.name}`}
              {player.nationality && ` · ${player.nationality}`}
            </div>
            {player.dateOfBirth && <div style={{ fontSize: 11, color: '#3A4E7A', fontFamily: 'var(--font-mono)' }}>Né le {formatDate(player.dateOfBirth)}</div>}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 8 }}>
          {[
            { label: 'Matchs', value: detailedMatches || '–' },
            { label: 'Essais', value: totalTries || '–' },
            { label: 'Points', value: totalPoints || '–' },
            { label: 'Note moy.', value: avgRating ? avgRating.toFixed(1) : '–' },
          ].map(s => (
            <div key={s.label} style={{ background: '#0D1530', border: '1px solid #1A2A50', borderRadius: 10, padding: '14px 10px', textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 24, color: '#C9A84C', fontWeight: 500 }}>{s.value}</div>
              <div style={{ fontSize: 10, color: '#3A4E7A', marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {detailedMatches > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginBottom: 20 }}>
            {[
              { label: 'Plaquages', value: totalTackles },
              { label: 'Courses', value: totalCarries },
              { label: 'Cassures', value: totalLineBreaks },
              { label: 'Jaunes', value: totalYellows, color: '#C9A84C' },
              { label: 'Rouges', value: totalReds, color: '#EF3340' },
            ].filter(s => s.value > 0).map(s => (
              <div key={s.label} style={{ background: '#0D153008', border: '1px solid #1A2A5060', borderRadius: 8, padding: '10px 8px', textAlign: 'center' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 16, color: s.color ?? '#B8C8E8', fontWeight: 600 }}>{s.value}</div>
                <div style={{ fontSize: 9, color: '#3A4E7A', marginTop: 3 }}>{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Derniers matchs */}
        {player.playerMatchStats.length > 0 && (
          <div style={{ background: '#0D1530', border: '1px solid #1A2A50', borderRadius: 12, overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #1A2A50' }}>
              <h2 style={{ fontFamily: 'var(--font-bebas)', fontSize: 18, color: '#F8F9FF', letterSpacing: '0.04em' }}>DERNIERS MATCHS</h2>
            </div>
            {player.playerMatchStats.map(s => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #1A2A5030' }}>
                <div>
                  <div style={{ fontSize: 12, color: '#F8F9FF', fontWeight: 600 }}>
                    {s.match.homeTeam.abbreviation ?? s.match.homeTeam.shortName} {s.match.homeScore ?? '–'} – {s.match.awayScore ?? '–'} {s.match.awayTeam.abbreviation ?? s.match.awayTeam.shortName}
                  </div>
                  <div style={{ fontSize: 10, color: '#3A4E7A', marginTop: 2 }}>{s.match.competition.shortName ?? s.match.competition.name}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, fontSize: 10, fontFamily: 'var(--font-mono)', color: '#3A4E7A' }}>
                  {s.tries > 0 && <span style={{ color: '#C9A84C' }}>{s.tries} essai{s.tries > 1 ? 's' : ''}</span>}
                  {s.tackles > 0 && <span>{s.tackles} plq.</span>}
                  {s.fanRating && <span style={{ color: '#EF3340' }}>{Number(s.fanRating).toFixed(1)}/10</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
