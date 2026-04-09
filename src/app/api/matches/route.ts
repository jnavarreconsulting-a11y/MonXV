import { prisma } from '@/lib/prisma'
import { NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  const competitionSlug = searchParams.get('competition')
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '20'), 100)
  const page = Math.max(parseInt(searchParams.get('page') ?? '1'), 1)

  const where: Record<string, unknown> = {}
  if (status) where.status = status
  if (competitionSlug) where.competition = { slug: competitionSlug }

  const [matches, total] = await Promise.all([
    prisma.match.findMany({
      where,
      orderBy: { kickoffAt: 'desc' },
      take: limit,
      skip: (page - 1) * limit,
      include: {
        homeTeam: { select: { id: true, slug: true, name: true, shortName: true, abbreviation: true, logoUrl: true, primaryColor: true } },
        awayTeam: { select: { id: true, slug: true, name: true, shortName: true, abbreviation: true, logoUrl: true, primaryColor: true } },
        competition: { select: { id: true, slug: true, name: true, shortName: true } },
        season: { select: { id: true, name: true } },
      },
    }),
    prisma.match.count({ where }),
  ])

  return Response.json({ data: matches, meta: { total, page, limit, pages: Math.ceil(total / limit) } })
}
