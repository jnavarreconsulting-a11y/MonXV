import { prisma } from '@/lib/prisma'
import { NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')
  const nationality = searchParams.get('nationality')
  const position = searchParams.get('position')
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '20'), 100)
  const page = Math.max(parseInt(searchParams.get('page') ?? '1'), 1)

  const where: Record<string, unknown> = {}
  if (nationality) where.nationality = nationality
  if (position) where.position = position
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
    ]
  }

  const [players, total] = await Promise.all([
    prisma.player.findMany({
      where,
      orderBy: { lastName: 'asc' },
      take: limit,
      skip: (page - 1) * limit,
      include: {
        contracts: {
          where: { status: 'active' },
          include: { team: { select: { id: true, slug: true, name: true, logoUrl: true } } },
          take: 1,
        },
      },
    }),
    prisma.player.count({ where }),
  ])

  return Response.json({ data: players, meta: { total, page, limit, pages: Math.ceil(total / limit) } })
}
