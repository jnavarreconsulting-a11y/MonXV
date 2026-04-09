import { prisma } from '@/lib/prisma'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const player = await prisma.player.findUnique({
    where: { slug },
    include: {
      contracts: {
        include: { team: { select: { id: true, slug: true, name: true, shortName: true, logoUrl: true, primaryColor: true } } },
        orderBy: { startDate: 'desc' },
      },
      playerMatchStats: {
        take: 10,
        orderBy: { match: { kickoffAt: 'desc' } },
        include: { match: { include: { homeTeam: { select: { slug: true, name: true, abbreviation: true } }, awayTeam: { select: { slug: true, name: true, abbreviation: true } }, competition: { select: { slug: true, shortName: true } } } } },
      },
    },
  })
  if (!player) return Response.json({ error: 'Joueur non trouvé' }, { status: 404 })
  return Response.json({ data: player })
}
