/**
 * Vérifie DATABASE_URL et affiche des compteurs (usage ponctuel).
 * pnpm exec tsx scripts/db-ping.ts
 */
import 'dotenv/config'
import { PrismaClient } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL manquant')
    process.exit(1)
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  })
  const [m, p, t] = await Promise.all([
    prisma.match.count(),
    prisma.player.count(),
    prisma.team.count(),
  ])
  console.log('Connexion OK — matchs:', m, '| joueurs:', p, '| équipes:', t)
  await prisma.$disconnect()
}

main().catch(e => {
  console.error(e)
  process.exit(1)
})
