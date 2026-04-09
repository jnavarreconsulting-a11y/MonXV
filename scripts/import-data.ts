/**
 * MonXV — Script d'import de données
 *
 * Sources supportées :
 *   1. rugbypy    → CSV depuis https://github.com/eddwebster/football-analytics (rugby)
 *   2. Kaggle     → Rugby World Cup dataset + International Rugby dataset
 *   3. GitHub     → Rugby-Data (Opie Hughes)
 *
 * Usage :
 *   npx tsx scripts/import-data.ts --source rugbypy --file ./data/matches.csv
 *   npx tsx scripts/import-data.ts --source kaggle  --file ./data/rugby_wc.csv
 *   npx tsx scripts/import-data.ts --source json    --file ./data/players.json
 */

import 'dotenv/config'
import { createReadStream } from 'fs'
import { createInterface } from 'readline'
import { PrismaClient } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import * as path from 'path'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

// ── UTILS ─────────────────────────────────────────────────────────────────────

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

async function parseCSV(filePath: string): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    const rows: Record<string, string>[] = []
    const rl = createInterface({ input: createReadStream(filePath), crlfDelay: Infinity })
    let headers: string[] = []
    let isFirst = true

    rl.on('line', (line) => {
      if (!line.trim()) return
      // Simple CSV parser (handles quoted fields)
      const values = line.match(/(".*?"|[^,]+|(?<=,)(?=,)|(?<=,)$|^(?=,))/g) ?? line.split(',')
      const cleaned = values.map(v => v.replace(/^"|"$/g, '').trim())

      if (isFirst) {
        headers = cleaned
        isFirst = false
      } else {
        const row: Record<string, string> = {}
        headers.forEach((h, i) => { row[h] = cleaned[i] ?? '' })
        rows.push(row)
      }
    })

    rl.on('close', () => resolve(rows))
    rl.on('error', reject)
  })
}

// ── IMPORTEURS ────────────────────────────────────────────────────────────────

/**
 * Format rugbypy / Kaggle international matches
 * Colonnes attendues : date, home_team, away_team, home_score, away_score, competition, neutral
 */
async function importMatches(rows: Record<string, string>[]): Promise<void> {
  console.log(`📥 Import de ${rows.length} matchs...`)
  let imported = 0, skipped = 0

  for (const row of rows) {
    try {
      const homeSlug = slugify(row.home_team ?? row.home ?? '')
      const awaySlug = slugify(row.away_team ?? row.away ?? '')
      const compSlug = slugify(row.competition ?? row.tournament ?? 'friendly')
      const dateStr = row.date ?? row.match_date ?? ''

      if (!homeSlug || !awaySlug || !dateStr) { skipped++; continue }

      // Upsert équipes
      const [homeTeam, awayTeam] = await Promise.all([
        prisma.team.upsert({
          where: { slug: homeSlug },
          update: {},
          create: { slug: homeSlug, name: row.home_team ?? row.home, country: row.home_country ?? 'XX' },
        }),
        prisma.team.upsert({
          where: { slug: awaySlug },
          update: {},
          create: { slug: awaySlug, name: row.away_team ?? row.away, country: row.away_country ?? 'XX' },
        }),
      ])

      // Upsert compétition
      const competition = await prisma.competition.upsert({
        where: { slug: compSlug },
        update: {},
        create: { slug: compSlug, name: row.competition ?? row.tournament ?? 'Friendly', type: 'friendly' },
      })

      // Upsert saison (year)
      const year = dateStr.split('-')[0] ?? '2000'
      const season = await prisma.season.upsert({
        where: { competitionId_name: { competitionId: competition.id, name: year } },
        update: {},
        create: {
          competitionId: competition.id,
          name: year,
          startDate: new Date(`${year}-01-01`),
          endDate: new Date(`${year}-12-31`),
          status: parseInt(year) < new Date().getFullYear() ? 'completed' : 'in_progress',
        },
      })

      const homeScore = row.home_score != null && row.home_score !== '' ? parseInt(row.home_score) : null
      const awayScore = row.away_score != null && row.away_score !== '' ? parseInt(row.away_score) : null

      await prisma.match.create({
        data: {
          seasonId: season.id,
          competitionId: competition.id,
          homeTeamId: homeTeam.id,
          awayTeamId: awayTeam.id,
          homeScore,
          awayScore,
          status: 'completed',
          kickoffAt: new Date(dateStr),
          venue: row.venue ?? row.stadium ?? null,
          city: row.city ?? null,
        },
      })

      imported++
      if (imported % 500 === 0) console.log(`  → ${imported} matchs importés...`)
    } catch {
      skipped++
    }
  }

  console.log(`✅ ${imported} matchs importés, ${skipped} ignorés`)
}

/**
 * Format joueurs JSON
 * Champs attendus : first_name, last_name, date_of_birth, nationality, position, height_cm, weight_kg
 */
async function importPlayers(data: Record<string, string>[]): Promise<void> {
  console.log(`📥 Import de ${data.length} joueurs...`)
  let imported = 0, skipped = 0

  for (const p of data) {
    try {
      const firstName = p.first_name ?? p.firstName ?? ''
      const lastName = p.last_name ?? p.lastName ?? ''
      if (!firstName || !lastName) { skipped++; continue }

      const slug = slugify(`${firstName}-${lastName}`)

      await prisma.player.upsert({
        where: { slug },
        update: {},
        create: {
          slug,
          firstName,
          lastName,
          dateOfBirth: p.date_of_birth ? new Date(p.date_of_birth) : null,
          nationality: p.nationality ?? p.country ?? null,
          heightCm: p.height_cm ? parseInt(p.height_cm) : null,
          weightKg: p.weight_kg ? parseInt(p.weight_kg) : null,
        },
      })

      imported++
    } catch {
      skipped++
    }
  }

  console.log(`✅ ${imported} joueurs importés, ${skipped} ignorés`)
}

// ── MAIN ──────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)
  const sourceIdx = args.indexOf('--source')
  const fileIdx = args.indexOf('--file')

  const source = sourceIdx !== -1 ? args[sourceIdx + 1] : 'csv'
  const filePath = fileIdx !== -1 ? args[fileIdx + 1] : null

  if (!filePath) {
    console.log(`
Usage:
  npx tsx scripts/import-data.ts --source <type> --file <path>

Types disponibles:
  matches   CSV avec colonnes: date, home_team, away_team, home_score, away_score, competition
  players   JSON array avec: first_name, last_name, date_of_birth, nationality, position

Exemples:
  npx tsx scripts/import-data.ts --source matches --file ./data/results.csv
  npx tsx scripts/import-data.ts --source players --file ./data/players.json

Sources de données suggérées:
  • rugbypy:    https://github.com/eddwebster/football-analytics
  • Kaggle:     https://www.kaggle.com/datasets/lylebegbie/international-rugby-union-results-from-18712022
  • GitHub:     https://github.com/opiehughes/rugby-data
    `)
    return
  }

  const absolutePath = path.resolve(filePath)
  console.log(`\n🏉 MonXV Data Importer`)
  console.log(`Source: ${source}`)
  console.log(`Fichier: ${absolutePath}\n`)

  if (source === 'matches') {
    const rows = await parseCSV(absolutePath)
    await importMatches(rows)
  } else if (source === 'players') {
    const { readFileSync } = await import('fs')
    const data = JSON.parse(readFileSync(absolutePath, 'utf-8'))
    await importPlayers(Array.isArray(data) ? data : data.players ?? [])
  } else {
    // Détection automatique
    const ext = path.extname(absolutePath)
    if (ext === '.json') {
      const { readFileSync } = await import('fs')
      const data = JSON.parse(readFileSync(absolutePath, 'utf-8'))
      const arr = Array.isArray(data) ? data : data.players ?? data.matches ?? []
      if (arr[0]?.home_team || arr[0]?.home) await importMatches(arr)
      else await importPlayers(arr)
    } else {
      const rows = await parseCSV(absolutePath)
      if (rows[0]?.home_team || rows[0]?.home) await importMatches(rows)
      else await importPlayers(rows)
    }
  }
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
