/**
 * Reset complet de la base de données — supprime toutes les données (pas le schéma)
 */
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'
import pg from 'pg'
import * as dotenv from 'dotenv'

dotenv.config({ path: '.env' })

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter } as never)

async function main() {
  console.log('🗑️  Suppression de toutes les données…')

  // Ordre respectant les FK
  const r1 = await prisma.matchEvent.deleteMany({})
  console.log(`  matchEvent: ${r1.count} supprimés`)

  const r2 = await prisma.playerMatchStat.deleteMany({})
  console.log(`  playerMatchStat: ${r2.count} supprimés`)

  const r3 = await prisma.teamMatchStat.deleteMany({})
  console.log(`  teamMatchStat: ${r3.count} supprimés`)

  const r4 = await prisma.standing.deleteMany({})
  console.log(`  standing: ${r4.count} supprimés`)

  const r5 = await prisma.seasonTeam.deleteMany({})
  console.log(`  seasonTeam: ${r5.count} supprimés`)

  const r6 = await prisma.match.deleteMany({})
  console.log(`  match: ${r6.count} supprimés`)

  const r7 = await prisma.playerContract.deleteMany({})
  console.log(`  playerContract: ${r7.count} supprimés`)

  const r8 = await prisma.season.deleteMany({})
  console.log(`  season: ${r8.count} supprimés`)

  const r9 = await prisma.competition.deleteMany({})
  console.log(`  competition: ${r9.count} supprimés`)

  const r10 = await prisma.team.deleteMany({})
  console.log(`  team: ${r10.count} supprimés`)

  const r11 = await prisma.player.deleteMany({})
  console.log(`  player: ${r11.count} supprimés`)

  const r12 = await prisma.venue.deleteMany({})
  console.log(`  venue: ${r12.count} supprimés`)

  const r13 = await prisma.referee.deleteMany({})
  console.log(`  referee: ${r13.count} supprimés`)

  console.log('✅ Base vidée.')
}

main()
  .catch(e => { console.error('❌', e); process.exit(1) })
  .finally(() => pool.end())
