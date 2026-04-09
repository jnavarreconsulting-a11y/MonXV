/**
 * MonXV — Import depuis API-Rugby (api-sports.io)
 *
 * Importe : matchs, scores, équipes, saisons pour les compétitions cibles.
 * NE gère PAS les compositions (pas disponibles dans l'API) — utiliser
 * import-transientlunatic.ts en complément pour les lineups 2021+.
 *
 * Usage :
 *   npx tsx scripts/import-api-rugby.ts
 *   npx tsx scripts/import-api-rugby.ts --only top14,pro-d2
 *   npx tsx scripts/import-api-rugby.ts --dry-run   (compte les requêtes sans importer)
 *
 * Rate limit : 100 req/jour, 10 req/min → délai 7s entre chaque appel API.
 */

import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'
import pg from 'pg'
import * as dotenv from 'dotenv'
import * as fs from 'fs'
import * as path from 'path'

dotenv.config({ path: '.env' })

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter } as never)

const API_KEY = process.env.API_RUGBY_KEY!
const BASE_URL = 'https://v1.rugby.api-sports.io'
const DELAY_MS = 7000 // 7s entre requêtes → ~8 req/min (safe sous la limite de 10/min)
const PROGRESS_FILE = path.join(__dirname, '../.import-api-rugby-progress.json')

// ── Compétitions cibles ──────────────────────────────────────────────────────

interface CompConfig {
  leagueId: number
  slug: string
  name: string
  type: 'league' | 'cup' | 'international'
  country?: string
  region?: string
  governingBody: string
  seasonLabel: (year: number) => string  // ex: 2024 → "2024-25"
}

const COMPETITIONS: CompConfig[] = [
  {
    leagueId: 16,
    slug: 'top-14',
    name: 'Top 14',
    type: 'league',
    country: 'FR',
    governingBody: 'LNR',
    seasonLabel: y => `${y}-${String(y + 1).slice(2)}`,
  },
  {
    leagueId: 17,
    slug: 'pro-d2',
    name: 'Pro D2',
    type: 'league',
    country: 'FR',
    governingBody: 'LNR',
    seasonLabel: y => `${y}-${String(y + 1).slice(2)}`,
  },
  {
    leagueId: 51,
    slug: 'six-nations',
    name: 'Six Nations',
    type: 'international',
    region: 'Europe',
    governingBody: 'World Rugby',
    seasonLabel: y => `${y}`,
  },
  {
    leagueId: 54,
    slug: 'champions-cup',
    name: 'Champions Cup',
    type: 'cup',
    region: 'Europe',
    governingBody: 'EPCR',
    seasonLabel: y => `${y}-${String(y + 1).slice(2)}`,
  },
  {
    leagueId: 52,
    slug: 'challenge-cup',
    name: 'EPCR Challenge Cup',
    type: 'cup',
    region: 'Europe',
    governingBody: 'EPCR',
    seasonLabel: y => `${y}-${String(y + 1).slice(2)}`,
  },
  {
    leagueId: 69,
    slug: 'world-cup',
    name: 'Coupe du monde de rugby',
    type: 'international',
    region: 'World',
    governingBody: 'World Rugby',
    seasonLabel: y => `${y}`,
  },
]

// ── Helpers ──────────────────────────────────────────────────────────────────

const args = process.argv.slice(2)
const onlyArg = args.find(a => a.startsWith('--only='))?.slice(7) ??
                (args.find(a => a === '--only') ? args[args.indexOf('--only') + 1] : null)
const isDryRun = args.includes('--dry-run')

const targetSlugs = onlyArg ? new Set(onlyArg.split(',').map(s => s.trim())) : null
const targetComps = COMPETITIONS.filter(c => !targetSlugs || targetSlugs.has(c.slug))

let requestCount = 0

async function apiFetch(endpoint: string): Promise<unknown> {
  if (isDryRun) {
    requestCount++
    console.log(`  [DRY] GET ${endpoint}`)
    return { response: [], results: 0 }
  }
  await sleep(DELAY_MS)
  requestCount++
  const url = `${BASE_URL}${endpoint}`
  const res = await fetch(url, { headers: { 'x-apisports-key': API_KEY } })
  const data = await res.json() as { response: unknown[]; results: number; errors?: unknown }
  if (data.errors && Object.keys(data.errors as object).length > 0) {
    console.error(`  ⚠️  API error on ${endpoint}:`, data.errors)
  }
  return data
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function slugify(str: string): string {
  return str.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function parseRound(week: string | null | undefined): number | null {
  if (!week) return null
  const n = parseInt(week)
  if (!isNaN(n)) return n
  // Handle "Round 1", "Semi Final", "Final", etc.
  const m = week.match(/\d+/)
  if (m) return parseInt(m[0])
  const specials: Record<string, number> = {
    'final': 99, 'grand final': 99,
    'semi final': 98, 'semi-final': 98,
    'quarter final': 97, 'quarter-final': 97,
    'bronze final': 96, 'play-off': 95, 'playoff': 95,
    'pool a': 1, 'pool b': 2, 'pool c': 3, 'pool d': 4,
  }
  return specials[week.toLowerCase()] ?? null
}

function mapStatus(short: string): string {
  if (['FT', 'AET', 'PEN', 'AWN', 'WO'].includes(short)) return 'completed'
  if (['NS', 'TBD'].includes(short)) return 'upcoming'
  if (['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE'].includes(short)) return 'live'
  if (['CANC', 'ABD', 'SUSP', 'INT'].includes(short)) return 'cancelled'
  if (['PST'].includes(short)) return 'postponed'
  return 'upcoming'
}

// ── Progress tracking ────────────────────────────────────────────────────────

interface Progress {
  done: string[]  // "leagueId:season"
}

function loadProgress(): Progress {
  try {
    return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf-8'))
  } catch {
    return { done: [] }
  }
}

function saveProgress(p: Progress) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(p, null, 2))
}

// ── DB upserts ───────────────────────────────────────────────────────────────

async function upsertTeam(apiTeam: { id: number; name: string; logo?: string }, countryCode = 'XX') {
  const slug = slugify(apiTeam.name)
  return prisma.team.upsert({
    where: { slug },
    update: { name: apiTeam.name, logoUrl: apiTeam.logo ?? null },
    create: {
      slug,
      name: apiTeam.name,
      shortName: null,
      country: countryCode.slice(0, 2).toUpperCase(),
      logoUrl: apiTeam.logo ?? null,
      externalId: String(apiTeam.id),
    },
    select: { id: true },
  })
}

async function upsertCompetition(cfg: CompConfig) {
  return prisma.competition.upsert({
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
    select: { id: true },
  })
}

async function upsertSeason(compId: string, name: string, startYear: number) {
  const startDate = new Date(`${startYear}-07-01`)
  const endDate = new Date(`${startYear + 1}-07-01`)
  return prisma.season.upsert({
    where: { competitionId_name: { competitionId: compId, name } },
    update: {},
    create: {
      competitionId: compId,
      name,
      startDate,
      endDate,
      status: 'completed',
    },
    select: { id: true },
  })
}

// ── Main import ──────────────────────────────────────────────────────────────

interface ApiGame {
  id: number
  date: string
  week: string | null
  status: { short: string }
  teams: {
    home: { id: number; name: string; logo: string }
    away: { id: number; name: string; logo: string }
  }
  scores: { home: number | null; away: number | null }
  periods: {
    first: { home: number | null; away: number | null }
    second: { home: number | null; away: number | null }
  }
}

interface ApiLeague {
  seasons: Array<{ season: number; start: string; end: string }>
}

async function importSeason(cfg: CompConfig, compDbId: string, seasonYear: number) {
  const seasonName = cfg.seasonLabel(seasonYear)
  const key = `${cfg.leagueId}:${seasonYear}`

  console.log(`  📅 Saison ${seasonName}…`)

  const gamesData = await apiFetch(`/games?league=${cfg.leagueId}&season=${seasonYear}`) as {
    results: number
    response: ApiGame[]
  }

  if (!gamesData.response?.length) {
    console.log(`     → 0 matchs`)
    return { key, matchCount: 0 }
  }

  const games = gamesData.response
  const seasonDb = await upsertSeason(compDbId, seasonName, seasonYear)

  let imported = 0
  let skipped = 0

  for (const g of games) {
    const status = mapStatus(g.status.short)
    const homeScore = g.scores.home
    const awayScore = g.scores.away
    const round = parseRound(g.week)
    const kickoffAt = new Date(g.date)

    const countryCode = (g as unknown as { country?: { code?: string } }).country?.code ?? cfg.country ?? 'XX'
    const homeTeamDb = await upsertTeam(g.teams.home, countryCode)
    const awayTeamDb = await upsertTeam(g.teams.away, countryCode)

    // Upsert match — identify by (seasonId + homeTeamId + awayTeamId + date)
    const existing = await prisma.match.findFirst({
      where: {
        seasonId: seasonDb.id,
        homeTeamId: homeTeamDb.id,
        awayTeamId: awayTeamDb.id,
        kickoffAt: { gte: new Date(kickoffAt.getTime() - 86400000), lte: new Date(kickoffAt.getTime() + 86400000) },
      },
      select: { id: true },
    })

    if (existing) {
      await prisma.match.update({
        where: { id: existing.id },
        data: {
          homeScore: homeScore ?? undefined,
          awayScore: awayScore ?? undefined,
          status,
          round,
          kickoffAt,
          externalId: String(g.id),
          source: 'api-rugby',
        },
      })
      skipped++
    } else {
      await prisma.match.create({
        data: {
          seasonId: seasonDb.id,
          competitionId: compDbId,
          homeTeamId: homeTeamDb.id,
          awayTeamId: awayTeamDb.id,
          homeScore: homeScore ?? null,
          awayScore: awayScore ?? null,
          status,
          round,
          kickoffAt,
          externalId: String(g.id),
          source: 'api-rugby',
        },
      })
      imported++
    }
  }

  console.log(`     → ${games.length} matchs (${imported} nouveaux, ${skipped} mis à jour)`)
  return { key, matchCount: games.length }
}

async function importCompetition(cfg: CompConfig, progress: Progress) {
  console.log(`\n🏆 ${cfg.name} (league=${cfg.leagueId})`)

  // Fetch league metadata (seasons list)
  const leagueData = await apiFetch(`/leagues?id=${cfg.leagueId}`) as {
    response: Array<{ seasons: ApiLeague['seasons'] }>
  }

  if (!leagueData.response?.length) {
    console.log('  ❌ Ligue introuvable')
    return
  }

  const compDb = await upsertCompetition(cfg)
  const seasons = leagueData.response[0].seasons ?? []

  let totalMatches = 0

  // Plan Free limité aux saisons 2022, 2023, 2024
  const FREE_SEASONS = new Set([2022, 2023, 2024, 2025])

  for (const s of seasons) {
    const key = `${cfg.leagueId}:${s.season}`
    if (progress.done.includes(key)) {
      console.log(`  ✓ ${cfg.seasonLabel(s.season)} (déjà importé)`)
      continue
    }
    if (!FREE_SEASONS.has(s.season)) {
      console.log(`  ⏭  ${cfg.seasonLabel(s.season)} (non disponible plan Free)`)
      continue
    }

    const result = await importSeason(cfg, compDb.id, s.season)
    totalMatches += result.matchCount

    progress.done.push(key)
    saveProgress(progress)
  }

  console.log(`  ✅ ${cfg.name} terminé — ${totalMatches} matchs au total`)
}

async function main() {
  console.log(`\n🏉 Import API-Rugby — ${targetComps.length} compétition(s)`)
  if (isDryRun) console.log('🔍 Mode dry-run activé\n')

  const progress = loadProgress()

  for (const cfg of targetComps) {
    await importCompetition(cfg, progress)
  }

  console.log(`\n✅ Import terminé — ${requestCount} requêtes API utilisées`)
  if (!isDryRun) {
    // Clean up progress file on success
    try { fs.unlinkSync(PROGRESS_FILE) } catch { /* ok */ }
  }
}

main()
  .catch(e => {
    console.error('\n❌ Erreur fatale:', e)
    process.exit(1)
  })
  .finally(() => pool.end())
