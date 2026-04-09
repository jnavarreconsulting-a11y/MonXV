import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export interface RoundPlayer {
  id: string
  slug: string
  fullName: string
  firstName: string
  lastName: string
  position: string | null
  nationality: string | null
  jerseyNumber: number | null
  statId: string
  teamId: string
  teamName: string
  teamShortName: string | null
  teamColor: string | null
  matchId: string
  homeTeam: string
  awayTeam: string
  homeScore: number | null
  awayScore: number | null
}

export interface RoundInfo {
  competitionName: string
  competitionSlug: string
  seasonName: string
  round: number
  matchCount: number
  players: RoundPlayer[]
}

// GET /api/players/round?comp=top-14&round=12&season=2024-25
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const compSlug = searchParams.get('comp')
  const roundNum = parseInt(searchParams.get('round') ?? '')
  const seasonName = searchParams.get('season')

  if (!compSlug || isNaN(roundNum)) {
    return NextResponse.json({ error: 'comp et round requis' }, { status: 400 })
  }

  const comp = await prisma.competition.findUnique({
    where: { slug: compSlug },
    select: { id: true, name: true, slug: true },
  })
  if (!comp) return NextResponse.json({ error: 'Compétition introuvable' }, { status: 404 })

  // Trouver la saison (la plus récente si pas précisée)
  const season = seasonName
    ? await prisma.season.findFirst({ where: { competitionId: comp.id, name: seasonName } })
    : await prisma.season.findFirst({
        where: { competitionId: comp.id, matches: { some: { round: roundNum, status: 'completed' } } },
        orderBy: { startDate: 'desc' },
      })

  if (!season) return NextResponse.json({ error: 'Saison introuvable' }, { status: 404 })

  // Matchs de cette journée
  const matches = await prisma.match.findMany({
    where: {
      seasonId: season.id,
      competitionId: comp.id,
      round: roundNum,
      status: 'completed',
      homeScore: { not: null },
    },
    select: {
      id: true,
      homeScore: true,
      awayScore: true,
      homeTeam: { select: { id: true, name: true, shortName: true, primaryColor: true } },
      awayTeam: { select: { id: true, name: true, shortName: true, primaryColor: true } },
      playerMatchStats: {
        select: {
          id: true,
          teamId: true,
          jerseyNumber: true,
          player: {
            select: {
              id: true, slug: true, fullName: true,
              firstName: true, lastName: true,
              position: true, nationality: true,
            },
          },
        },
        orderBy: [{ teamId: 'asc' }, { jerseyNumber: 'asc' }],
      },
    },
  })

  const players: RoundPlayer[] = []

  for (const m of matches) {
    const homeTeamName = m.homeTeam.shortName ?? m.homeTeam.name
    const awayTeamName = m.awayTeam.shortName ?? m.awayTeam.name

    for (const stat of m.playerMatchStats) {
      const isHome = stat.teamId === m.homeTeam.id
      const team = isHome ? m.homeTeam : m.awayTeam

      players.push({
        id: stat.player.id,
        slug: stat.player.slug,
        fullName: stat.player.fullName ?? `${stat.player.firstName} ${stat.player.lastName}`,
        firstName: stat.player.firstName,
        lastName: stat.player.lastName,
        position: stat.player.position,
        nationality: stat.player.nationality,
        jerseyNumber: stat.jerseyNumber,
        statId: stat.id,
        teamId: stat.teamId,
        teamName: team.name,
        teamShortName: team.shortName,
        teamColor: team.primaryColor,
        matchId: m.id,
        homeTeam: homeTeamName,
        awayTeam: awayTeamName,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
      })
    }
  }

  const result: RoundInfo = {
    competitionName: comp.name,
    competitionSlug: comp.slug,
    seasonName: season.name,
    round: roundNum,
    matchCount: matches.length,
    players,
  }

  return NextResponse.json(result)
}
