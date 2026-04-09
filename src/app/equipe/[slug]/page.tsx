import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import { formatDate } from '@/lib/utils'
import type { Metadata } from 'next'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const team = await prisma.team.findUnique({ where: { slug }, select: { name: true, shortName: true } })
  if (!team) return { title: 'Équipe introuvable' }
  const label = team.shortName ?? team.name
  return {
    title: label,
    description: `Matchs, effectif et résultats de ${team.name} sur MonXV.`,
  }
}

export default async function EquipePage({ params }: Props) {
  const { slug } = await params
  const team = await prisma.team.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      shortName: true,
      abbreviation: true,
      country: true,
      city: true,
      primaryColor: true,
      secondaryColor: true,
    },
  })
  if (!team) notFound()

  const accent = team.primaryColor && /^#[0-9A-Fa-f]{6}$/.test(team.primaryColor) ? team.primaryColor : '#C9A84C'

  const [recentMatches, grouped] = await Promise.all([
    prisma.match.findMany({
      where: { OR: [{ homeTeamId: team.id }, { awayTeamId: team.id }] },
      orderBy: { kickoffAt: 'desc' },
      take: 20,
      include: {
        homeTeam: { select: { slug: true, name: true, abbreviation: true } },
        awayTeam: { select: { slug: true, name: true, abbreviation: true } },
        competition: { select: { slug: true, name: true } },
      },
    }),
    prisma.playerMatchStat.groupBy({
      by: ['playerId'],
      where: { teamId: team.id },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 24,
    }),
  ])

  const playerIds = grouped.map(g => g.playerId)
  const players = playerIds.length
    ? await prisma.player.findMany({
        where: { id: { in: playerIds } },
        select: { id: true, slug: true, firstName: true, lastName: true, position: true },
      })
    : []
  const playerById = new Map(players.map(p => [p.id, p]))

  return (
    <div className="eq-page animate-fadein">
      <header
        className="eq-hero"
        style={{
          borderColor: `${accent}40`,
          background: `linear-gradient(135deg, ${accent}12 0%, var(--surface) 100%)`,
        }}
      >
        <div className="eq-hero-accent" style={{ background: accent }} aria-hidden />
        <div>
          <p className="jx-eyebrow">{team.country}{team.city ? ` · ${team.city}` : ''}</p>
          <h1 className="jx-title">{team.shortName ?? team.name}</h1>
          {team.shortName && <p className="eq-fullname">{team.name}</p>}
        </div>
      </header>

      <div className="eq-two-col">
        <section className="eq-section">
          <h2 className="eq-h2">Derniers matchs</h2>
          {recentMatches.length === 0 ? (
            <p className="eq-muted">Aucun match en base pour cette équipe.</p>
          ) : (
            <ul className="eq-match-list">
              {recentMatches.map(m => {
                const home = m.homeTeamId === team.id
                const opp = home ? m.awayTeam : m.homeTeam
                const sHome = m.homeScore ?? '–'
                const sAway = m.awayScore ?? '–'
                const scorePair = home ? `${sHome} – ${sAway}` : `${sAway} – ${sHome}`
                const won = m.status === 'completed' && m.homeScore != null && m.awayScore != null
                  ? (home ? m.homeScore > m.awayScore : m.awayScore > m.homeScore)
                  : null
                return (
                  <li key={m.id}>
                    <Link href={`/match/${m.id}`} className="eq-match-row">
                      <span className="eq-match-comp">{m.competition.name}</span>
                      <span className="eq-match-vs">vs {opp.abbreviation ?? opp.name}</span>
                      <span className="eq-match-score" data-result={won === true ? 'w' : won === false ? 'l' : 'n'}>{scorePair}</span>
                      <time className="eq-match-date" dateTime={m.kickoffAt.toISOString()}>{formatDate(m.kickoffAt)}</time>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="eq-section">
          <h2 className="eq-h2">Joueurs les plus capés (données import)</h2>
          {grouped.length === 0 ? (
            <p className="eq-muted">Pas encore de feuilles de match liées.</p>
          ) : (
            <ul className="eq-squad">
              {grouped.map(g => {
                const p = playerById.get(g.playerId)
                if (!p) return null
                const name = `${p.firstName} ${p.lastName}`.trim()
                return (
                  <li key={g.playerId}>
                    <Link href={`/joueur/${p.slug}`} className="eq-squad-link">
                      <span>{name}</span>
                      <span className="eq-squad-caps">{g._count.id} matchs</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
