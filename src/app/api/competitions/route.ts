import { prisma } from '@/lib/prisma'

export async function GET() {
  const competitions = await prisma.competition.findMany({
    orderBy: { name: 'asc' },
    include: {
      seasons: { where: { status: 'in_progress' }, take: 1 },
    },
  })
  return Response.json({ data: competitions })
}
