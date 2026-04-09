/**
 * MonXV — Import data/transientlunatic → PostgreSQL (Supabase ou autre)
 *
 * Utilise DATABASE_URL (ex. chaîne Supabase « Transaction » ou « Session » avec pgBouncer).
 * Importe tous les JSON : Top 14, Pro D2, Premiership, URC, Coupes d'Europe,
 * Six Nations, Super Rugby, Currie, NPC, tests, Coupes du monde.
 *
 * Idempotent : les matchs déjà présents (même saison + équipes + date) sont ignorés.
 *
 * Usage :
 *   pnpm import:transientlunatic
 *   pnpm import:transientlunatic -- --only top14,pro-d2,six-nations,rugby-world-cup
 *   pnpm import:fr   (raccourci : Top 14 + Pro D2 + Six Nations + Coupe du monde)
 */

import 'dotenv/config'
import { readdir, readFile } from 'fs/promises'
import { join } from 'path'
import { PrismaClient } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

if (!process.env.DATABASE_URL) {
  console.error('❌ DATABASE_URL manquant (ex. projet Supabase → Settings → Database)')
  process.exit(1)
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

type CompCfg = {
  slug: string
  name: string
  type: 'league' | 'cup' | 'international' | 'friendly'
  country?: string
  region?: string
  governingBody: string
}

/** Préfixe dérivé du nom de fichier → config compétition (slug unique en base) */
const COMPETITION_MAP: Record<string, CompCfg> = {
  top14: { slug: 'top-14', name: 'Top 14', type: 'league', country: 'FR', governingBody: 'LNR' },
  'pro-d2': { slug: 'pro-d2', name: 'Pro D2', type: 'league', country: 'FR', governingBody: 'LNR' },
  premiership: { slug: 'premiership', name: 'Gallagher Premiership', type: 'league', country: 'GB', governingBody: 'PRL' },
  celtic: { slug: 'urc', name: 'United Rugby Championship', type: 'league', region: 'Europe', governingBody: 'URC' },
  'euro-champions': { slug: 'champions-cup', name: 'Champions Cup', type: 'cup', region: 'Europe', governingBody: 'EPCR' },
  'euro-challenge': { slug: 'challenge-cup', name: 'EPCR Challenge Cup', type: 'cup', region: 'Europe', governingBody: 'EPCR' },
  championship: { slug: 'challenge-cup', name: 'EPCR Challenge Cup', type: 'cup', region: 'Europe', governingBody: 'EPCR' },
  'six-nations': { slug: 'six-nations', name: 'Six Nations', type: 'international', region: 'Europe', governingBody: 'World Rugby' },
  'super-rugby': { slug: 'super-rugby', name: 'Super Rugby', type: 'league', region: 'Southern Hemisphere', governingBody: 'World Rugby' },
  'currie-cup': { slug: 'currie-cup', name: 'Currie Cup', type: 'league', country: 'ZA', governingBody: 'SA Rugby' },
  npc: { slug: 'npc', name: 'NPC New Zealand', type: 'league', country: 'NZ', governingBody: 'NZR' },
  'mid-year-internationals': { slug: 'mid-season', name: 'Tests de mi-saison', type: 'international', governingBody: 'World Rugby' },
  'end-of-year-internationals': { slug: 'end-of-season', name: "Tests d'automne", type: 'international', governingBody: 'World Rugby' },
  'rugby-world-cup': { slug: 'world-cup', name: 'Coupe du monde de rugby', type: 'international', region: 'World', governingBody: 'World Rugby' },
}

function jerseyToPosition(n: number): string | null {
  const map: Record<number, string> = {
    1: 'loosehead_prop', 2: 'hooker', 3: 'tighthead_prop',
    4: 'lock', 5: 'lock',
    6: 'blindside_flanker', 7: 'openside_flanker', 8: 'number_eight',
    9: 'scrum_half', 10: 'fly_half',
    11: 'left_wing', 12: 'inside_centre', 13: 'outside_centre',
    14: 'right_wing', 15: 'fullback',
  }
  return map[n] ?? null
}

function slugify(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

const teamCache = new Map<string, string>()
const playerCache = new Map<string, string>()
const competitionCache = new Map<string, string>()
const seasonCache = new Map<string, string>()
const venueCache = new Map<string, string>()

async function getOrCreateTeam(name: string): Promise<string> {
  const key = name.toLowerCase().trim()
  if (teamCache.has(key)) return teamCache.get(key)!

  const slug = slugify(name)
  const team = await prisma.team.upsert({
    where: { slug },
    update: {},
    create: { slug, name, country: 'XX' },
  })
  teamCache.set(key, team.id)
  return team.id
}

async function getOrCreatePlayer(fullName: string, teamId: string): Promise<string> {
  const key = `${fullName.toLowerCase().trim()}__${teamId}`
  if (playerCache.has(key)) return playerCache.get(key)!

  const parts = fullName.trim().split(' ')
  const firstName = parts[0] ?? ''
  const lastName = parts.slice(1).join(' ') || firstName
  const slug = `${slugify(fullName)}-${teamId.slice(0, 8)}`

  let player = await prisma.player.findFirst({
    where: { fullName: fullName.trim() },
  })

  if (!player) {
    player = await prisma.player.create({
      data: { slug, firstName, lastName, fullName: fullName.trim() },
    })
  }

  playerCache.set(key, player.id)
  return player.id
}

async function getOrCreateVenue(name: string): Promise<string> {
  if (venueCache.has(name)) return venueCache.get(name)!
  const slug = slugify(name)
  const venue = await prisma.venue.upsert({
    where: { slug },
    update: {},
    create: { slug, name },
  })
  venueCache.set(name, venue.id)
  return venue.id
}

async function getOrCreateCompetition(filePrefix: string): Promise<string> {
  if (competitionCache.has(filePrefix)) return competitionCache.get(filePrefix)!
  const cfg = COMPETITION_MAP[filePrefix]
  if (!cfg) {
    throw new Error(`Préfixe de fichier non mappé : "${filePrefix}" — ajoute-le dans COMPETITION_MAP`)
  }
  const comp = await prisma.competition.upsert({
    where: { slug: cfg.slug },
    update: { name: cfg.name },
    create: {
      slug: cfg.slug,
      name: cfg.name,
      type: cfg.type,
      country: cfg.country ?? null,
      region: cfg.region ?? null,
      governingBody: cfg.governingBody,
    },
  })
  competitionCache.set(filePrefix, comp.id)
  return comp.id
}

async function getOrCreateSeason(
  competitionId: string,
  seasonName: string,
  startYear: number,
  worldCup: boolean,
): Promise<string> {
  const key = `${competitionId}__${seasonName}`
  if (seasonCache.has(key)) return seasonCache.get(key)!

  const now = new Date().getFullYear()
  const status =
    startYear + (worldCup ? 0 : 1) < now ? 'completed' : startYear > now ? 'upcoming' : 'in_progress'
  const startDate = worldCup ? new Date(`${startYear}-06-01`) : new Date(`${startYear}-07-01`)
  const endDate = worldCup ? new Date(`${startYear}-11-30`) : new Date(`${startYear + 1}-06-30`)

  let season = await prisma.season.findUnique({
    where: { competitionId_name: { competitionId, name: seasonName } },
  })

  if (!season) {
    try {
      season = await prisma.season.create({
        data: {
          competitionId,
          name: seasonName,
          startDate,
          endDate,
          status,
        },
      })
    } catch (e: unknown) {
      const code = typeof e === 'object' && e !== null && 'code' in e ? (e as { code: string }).code : ''
      if (code === 'P2002') {
        const legacyFull = `${startYear}-${startYear + 1}`
        season = await prisma.season.findFirst({
          where: {
            competitionId,
            OR: [{ name: seasonName }, { name: legacyFull }],
          },
        })
      } else {
        throw e
      }
    }
  }

  if (!season) {
    throw new Error(`Impossible de résoudre la saison "${seasonName}" pour la compétition ${competitionId}`)
  }

  seasonCache.set(key, season.id)
  return season.id
}

/**
 * top14-2021-2022.json → { filePrefix: top14, seasonName: 2021-22, startYear: 2021 }
 * pro-d2-2022-2023.json → pro-d2
 * rugby-world-cup-2023.json → rugby-world-cup, season 2023
 */
function parseFilename(filename: string): { filePrefix: string; seasonName: string; startYear: number; worldCup: boolean } | null {
  const base = filename.replace(/\.json$/i, '')

  const wc = base.match(/^rugby-world-cup-(\d{4})$/)
  if (wc) {
    const y = parseInt(wc[1], 10)
    return { filePrefix: 'rugby-world-cup', seasonName: String(y), startYear: y, worldCup: true }
  }

  const m = base.match(/^(.+)-(\d{4})-(\d{4})$/)
  if (!m) return null
  const startYear = parseInt(m[2], 10)
  const seasonName = `${m[2]}-${m[3].slice(2)}`
  return { filePrefix: m[1], seasonName, startYear, worldCup: false }
}

async function importFile(filePath: string, filename: string): Promise<{ imported: number; skipped: number; errors: number }> {
  const meta = parseFilename(filename)
  if (!meta) return { imported: 0, skipped: 0, errors: 1 }

  const raw = await readFile(filePath, 'utf-8')
  let matches: Record<string, unknown>[]
  try {
    const parsed = JSON.parse(raw)
    matches = Array.isArray(parsed) ? parsed : []
  } catch {
    return { imported: 0, skipped: 0, errors: 1 }
  }

  let competitionId: string
  try {
    competitionId = await getOrCreateCompetition(meta.filePrefix)
  } catch (e) {
    console.warn(`  ⚠️  ${filename}: ${e instanceof Error ? e.message : e}`)
    return { imported: 0, skipped: 0, errors: 1 }
  }

  const seasonId = await getOrCreateSeason(competitionId, meta.seasonName, meta.startYear, meta.worldCup)

  let imported = 0, skipped = 0, errors = 0

  for (const m of matches) {
    try {
      const home = m.home as Record<string, unknown>
      const away = m.away as Record<string, unknown>
      if (!home?.team || !away?.team) {
        skipped++
        continue
      }

      const homeTeamId = await getOrCreateTeam(home.team as string)
      const awayTeamId = await getOrCreateTeam(away.team as string)

      const dateStr = m.date as string
      const kickoffAt = dateStr ? new Date(dateStr) : null
      if (!kickoffAt || isNaN(kickoffAt.getTime())) {
        skipped++
        continue
      }

      const existing = await prisma.match.findFirst({
        where: { seasonId, homeTeamId, awayTeamId, kickoffAt },
      })
      if (existing) {
        skipped++
        continue
      }

      const venueId = m.stadium ? await getOrCreateVenue(m.stadium as string) : null

      const match = await prisma.match.create({
        data: {
          seasonId,
          competitionId,
          homeTeamId,
          awayTeamId,
          venueId,
          homeScore: typeof home.score === 'number' ? home.score : null,
          awayScore: typeof away.score === 'number' ? away.score : null,
          status: 'completed',
          kickoffAt,
          attendance: typeof m.attendance === 'number' ? m.attendance : null,
          round: typeof m.round === 'number' ? m.round : null,
          roundLabel: (m.round_type as string) ?? null,
          source: 'transientlunatic',
          worldCup: meta.worldCup,
        },
      })

      for (const [lineupRoot, sideData] of [[home, homeTeamId], [away, awayTeamId]] as [Record<string, unknown>, string][]) {
        const lineup = lineupRoot.lineup as Record<string, unknown> | undefined
        if (!lineup) continue

        for (const [jerseyStr, playerData] of Object.entries(lineup)) {
          const p = playerData as { name?: string; on?: number[]; off?: number[]; yellows?: number[]; reds?: number[] }
          if (!p.name) continue

          const playerId = await getOrCreatePlayer(p.name, sideData)
          const jersey = parseInt(jerseyStr, 10)
          const pos = jerseyToPosition(jersey)
          const started = jersey <= 15
          const subOn = !started && p.on?.[0] != null ? p.on[0] : null
          const subOff = p.off?.[0] != null ? p.off[0] : null

          await prisma.playerMatchStat.upsert({
            where: { matchId_playerId: { matchId: match.id, playerId } },
            update: {},
            create: {
              matchId: match.id,
              playerId,
              teamId: sideData,
              jerseyNumber: jersey,
              position: (pos as never) ?? undefined,
              started,
              subOn,
              subOff,
              yellowCards: p.yellows?.length ?? 0,
              redCards: p.reds?.length ?? 0,
            },
          })

          for (const min of p.yellows ?? []) {
            await prisma.matchEvent.create({
              data: { matchId: match.id, playerId, teamId: sideData, type: 'yellow_card', minute: min },
            })
          }
          for (const min of p.reds ?? []) {
            await prisma.matchEvent.create({
              data: { matchId: match.id, playerId, teamId: sideData, type: 'red_card', minute: min },
            })
          }
        }
      }

      imported++
    } catch {
      errors++
    }
  }

  return { imported, skipped, errors }
}

/** Préfixes de fichiers (segment avant -AAAA-BBBB.json ou rugby-world-cup-AAAA.json) */
const KNOWN_PREFIXES = new Set(Object.keys(COMPETITION_MAP))

type OnlyArg = { mode: 'all' } | { mode: 'filter'; prefixes: Set<string> }

function parseOnlyPrefixesFromArgv(): OnlyArg {
  const args = process.argv.slice(2)
  let raw: string | undefined
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a === '--only' && args[i + 1]) {
      raw = args[i + 1]
      break
    }
    if (a.startsWith('--only=')) {
      raw = a.slice('--only='.length)
      break
    }
  }
  if (!raw?.trim()) return { mode: 'all' }
  const set = new Set(
    raw
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean),
  )
  for (const p of [...set]) {
    if (!KNOWN_PREFIXES.has(p)) {
      console.warn(`⚠️  Préfixe inconnu ignoré : "${p}"`)
      set.delete(p)
    }
  }
  if (set.size === 0) {
    console.error(`❌ --only : aucun préfixe valide. Ex. top14, pro-d2, six-nations, rugby-world-cup`)
    console.error(`   Préfixes connus : ${[...KNOWN_PREFIXES].sort().join(', ')}`)
    process.exit(1)
  }
  return { mode: 'filter', prefixes: set }
}

async function main() {
  const dataDir = join(process.cwd(), 'data', 'transientlunatic')
  const allFiles = (await readdir(dataDir)).filter(f => f.endsWith('.json')).sort()

  const onlyArg = parseOnlyPrefixesFromArgv()
  const onlyPrefixes = onlyArg.mode === 'filter' ? onlyArg.prefixes : null

  const files = onlyPrefixes
    ? allFiles.filter(f => {
        const meta = parseFilename(f)
        return meta !== null && onlyPrefixes.has(meta.filePrefix)
      })
    : allFiles

  console.log('\n🏉 Import data/transientlunatic → PostgreSQL (Supabase OK via DATABASE_URL)')
  if (onlyPrefixes) {
    console.log(`🔎 Filtre --only : ${[...onlyPrefixes].join(', ')}`)
  }
  console.log(`📁 ${files.length} fichier(s) sur ${allFiles.length} JSON\n`)

  let totalImported = 0, totalSkipped = 0, totalErrors = 0

  for (let i = 0; i < files.length; i++) {
    const file = files[i]!
    const label = `[${String(i + 1).padStart(3)}/${files.length}] ${file}`
    process.stdout.write(`  ${label} … `)
    const { imported, skipped, errors } = await importFile(join(dataDir, file), file)
    totalImported += imported
    totalSkipped += skipped
    totalErrors += errors
    console.log(`+${imported} nouv. · ${skipped} skip · ${errors} err`)
  }

  console.log('\n📊 Total')
  console.log(`   Matchs importés : ${totalImported}`)
  console.log(`   Ignorés / doublons: ${totalSkipped}`)
  console.log(`   Erreurs lignes    : ${totalErrors}`)
  console.log(`   Équipes (cache)   : ${teamCache.size}`)
  console.log(`   Joueurs (cache)   : ${playerCache.size}`)
}

main()
  .catch(e => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
