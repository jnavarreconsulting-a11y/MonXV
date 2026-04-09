import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: matchId } = await params

  let body: { statId: string; rating: number }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { statId, rating } = body

  if (!statId || typeof rating !== 'number' || rating < 1 || rating > 10) {
    return NextResponse.json({ error: 'statId requis, rating entre 1 et 10' }, { status: 400 })
  }

  const stat = await prisma.playerMatchStat.findUnique({
    where: { id: statId },
    select: { id: true, matchId: true, fanRating: true, ratingCount: true },
  })

  if (!stat || stat.matchId !== matchId) {
    return NextResponse.json({ error: 'Stat introuvable' }, { status: 404 })
  }

  const prevRating = stat.fanRating ? Number(stat.fanRating) : null
  const prevCount = stat.ratingCount

  // Moyenne glissante
  const newCount = prevCount + 1
  const newRating = prevRating !== null
    ? (prevRating * prevCount + rating) / newCount
    : rating

  const updated = await prisma.playerMatchStat.update({
    where: { id: statId },
    data: {
      fanRating: Math.round(newRating * 10) / 10,
      ratingCount: newCount,
    },
    select: { fanRating: true, ratingCount: true },
  })

  return NextResponse.json({
    fanRating: Number(updated.fanRating),
    ratingCount: updated.ratingCount,
  })
}
