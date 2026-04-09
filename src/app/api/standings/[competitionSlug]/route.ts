import { prisma } from '@/lib/prisma'

export async function GET(_req: Request, { params }: { params: Promise<{ competitionSlug: string }> }) {
  const { competitionSlug } = await params

  const season = await prisma.season.findFirst({
    where: { competition: { slug: competitionSlug }, status: 'in_progress' },
    orderBy: { startDate: 'desc' },
  })
  if (!season) return Response.json({ error: 'Saison active non trouvée' }, { status: 404 })

  const standings = await prisma.standing.findMany({
    where: { seasonId: season.id },
    orderBy: { position: 'asc' },
    include: { team: { select: { id: true, slug: true, name: true, shortName: true, abbreviation: true, logoUrl: true, primaryColor: true } } },
  })

  return Response.json({ data: standings, season: { id: season.id, name: season.name } })
}
