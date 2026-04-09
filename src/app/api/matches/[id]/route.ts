import { prisma } from '@/lib/prisma'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      homeTeam: true,
      awayTeam: true,
      competition: true,
      season: true,
      events: { include: { player: { select: { id: true, slug: true, firstName: true, lastName: true } }, team: { select: { id: true, slug: true, name: true } } }, orderBy: { minute: 'asc' } },
      playerMatchStats: { include: { player: { select: { id: true, slug: true, firstName: true, lastName: true, photoUrl: true } } }, orderBy: { jerseyNumber: 'asc' } },
    },
  })
  if (!match) return Response.json({ error: 'Match non trouvé' }, { status: 404 })
  return Response.json({ data: match })
}
