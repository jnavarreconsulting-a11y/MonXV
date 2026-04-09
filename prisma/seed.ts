import 'dotenv/config'
import { PrismaClient } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('🌱 Seeding MonXV database...')

  // ── COMPETITIONS ────────────────────────────────────────────────────────────
  const competitions = await Promise.all([
    prisma.competition.upsert({ where: { slug: 'top-14' }, update: {}, create: { slug: 'top-14', name: 'Top 14', shortName: 'T14', type: 'league', country: 'FR', governingBody: 'LNR' } }),
    prisma.competition.upsert({ where: { slug: 'pro-d2' }, update: {}, create: { slug: 'pro-d2', name: 'Pro D2', shortName: 'PD2', type: 'league', country: 'FR', governingBody: 'LNR' } }),
    prisma.competition.upsert({ where: { slug: 'federale-1' }, update: {}, create: { slug: 'federale-1', name: 'Fédérale 1', shortName: 'F1', type: 'league', country: 'FR', governingBody: 'FFR' } }),
    prisma.competition.upsert({ where: { slug: 'champions-cup' }, update: {}, create: { slug: 'champions-cup', name: 'Champions Cup', shortName: 'CC', type: 'cup', region: 'Europe', governingBody: 'EPCR' } }),
    prisma.competition.upsert({ where: { slug: 'challenge-cup' }, update: {}, create: { slug: 'challenge-cup', name: 'EPCR Challenge Cup', shortName: 'CCup', type: 'cup', region: 'Europe', governingBody: 'EPCR' } }),
    prisma.competition.upsert({ where: { slug: 'six-nations' }, update: {}, create: { slug: 'six-nations', name: 'Six Nations', shortName: '6N', type: 'international', region: 'Europe', governingBody: 'World Rugby' } }),
    prisma.competition.upsert({ where: { slug: 'rugby-championship' }, update: {}, create: { slug: 'rugby-championship', name: 'The Rugby Championship', shortName: 'TRC', type: 'international', region: 'Southern Hemisphere', governingBody: 'World Rugby' } }),
    prisma.competition.upsert({ where: { slug: 'world-cup' }, update: {}, create: { slug: 'world-cup', name: 'Coupe du Monde Rugby', shortName: 'RWC', type: 'cup', governingBody: 'World Rugby' } }),
    prisma.competition.upsert({ where: { slug: 'premiership' }, update: {}, create: { slug: 'premiership', name: 'Gallagher Premiership', shortName: 'PRM', type: 'league', country: 'GB', governingBody: 'PRL' } }),
    prisma.competition.upsert({ where: { slug: 'urc' }, update: {}, create: { slug: 'urc', name: 'United Rugby Championship', shortName: 'URC', type: 'league', region: 'Europe', governingBody: 'URC' } }),
  ])
  console.log(`✅ ${competitions.length} compétitions créées`)

  // ── ÉQUIPES TOP 14 2024-25 ──────────────────────────────────────────────────
  const top14Teams = [
    { slug: 'stade-toulousain', name: 'Stade Toulousain', shortName: 'Toulouse', abbreviation: 'TLS', country: 'FR', city: 'Toulouse', foundedYear: 1907, primaryColor: '#E63B2E', secondaryColor: '#191919', stadiumName: 'Stade Ernest-Wallon', stadiumCapacity: 19500 },
    { slug: 'leinster', name: 'Leinster Rugby', shortName: 'Leinster', abbreviation: 'LEI', country: 'IE', city: 'Dublin', foundedYear: 1879, primaryColor: '#003DA5', secondaryColor: '#F5A800', stadiumName: 'Aviva Stadium', stadiumCapacity: 51700 },
    { slug: 'racing-92', name: 'Racing 92', shortName: 'Racing', abbreviation: 'R92', country: 'FR', city: 'Nanterre', foundedYear: 1882, primaryColor: '#001E6C', secondaryColor: '#87CEEB', stadiumName: 'Paris La Défense Arena', stadiumCapacity: 32000 },
    { slug: 'asm-clermont', name: 'ASM Clermont Auvergne', shortName: 'Clermont', abbreviation: 'ASM', country: 'FR', city: 'Clermont-Ferrand', foundedYear: 1911, primaryColor: '#FFD700', secondaryColor: '#003DA5', stadiumName: 'Stade Marcel-Michelin', stadiumCapacity: 17000 },
    { slug: 'castres-olympique', name: 'Castres Olympique', shortName: 'Castres', abbreviation: 'CO', country: 'FR', city: 'Castres', foundedYear: 1906, primaryColor: '#003DA5', secondaryColor: '#FFFFFF', stadiumName: 'Stade Pierre-Antoine', stadiumCapacity: 12000 },
    { slug: 'union-bordeaux-begles', name: 'Union Bordeaux Bègles', shortName: 'Bordeaux', abbreviation: 'UBB', country: 'FR', city: 'Bordeaux', foundedYear: 2006, primaryColor: '#000000', secondaryColor: '#FFFFFF', stadiumName: 'Stade Chaban-Delmas', stadiumCapacity: 34462 },
    { slug: 'stade-francais', name: 'Stade Français Paris', shortName: 'Stade Français', abbreviation: 'SFP', country: 'FR', city: 'Paris', foundedYear: 1883, primaryColor: '#FF69B4', secondaryColor: '#003DA5', stadiumName: 'Stade Jean-Bouin', stadiumCapacity: 20000 },
    { slug: 'rc-toulon', name: 'RC Toulon', shortName: 'Toulon', abbreviation: 'RCT', country: 'FR', city: 'Toulon', foundedYear: 1908, primaryColor: '#B22222', secondaryColor: '#003DA5', stadiumName: 'Stade Mayol', stadiumCapacity: 18000 },
    { slug: 'la-rochelle', name: 'Stade Rochelais', shortName: 'La Rochelle', abbreviation: 'SR', country: 'FR', city: 'La Rochelle', foundedYear: 1898, primaryColor: '#FFA500', secondaryColor: '#000000', stadiumName: 'Stade Marcel-Deflandre', stadiumCapacity: 16500 },
    { slug: 'montpellier-hr', name: 'Montpellier Hérault Rugby', shortName: 'Montpellier', abbreviation: 'MHR', country: 'FR', city: 'Montpellier', foundedYear: 1902, primaryColor: '#003DA5', secondaryColor: '#FF8C00', stadiumName: 'GGL Stadium', stadiumCapacity: 32000 },
    { slug: 'section-paloise', name: 'Section Paloise', shortName: 'Pau', abbreviation: 'PAU', country: 'FR', city: 'Pau', foundedYear: 1928, primaryColor: '#006400', secondaryColor: '#FFFFFF', stadiumName: 'Stade du Hameau', stadiumCapacity: 13750 },
    { slug: 'lyon-ou', name: 'Lyon OU', shortName: 'Lyon', abbreviation: 'LOU', country: 'FR', city: 'Lyon', foundedYear: 1899, primaryColor: '#E60026', secondaryColor: '#003DA5', stadiumName: 'Matmut Stadium', stadiumCapacity: 41000 },
    { slug: 'bayonne', name: 'Aviron Bayonnais', shortName: 'Bayonne', abbreviation: 'BAB', country: 'FR', city: 'Bayonne', foundedYear: 1913, primaryColor: '#003DA5', secondaryColor: '#FFFFFF', stadiumName: 'Stade Jean-Dauger', stadiumCapacity: 21500 },
    { slug: 'perpignan', name: 'USA Perpignan', shortName: 'Perpignan', abbreviation: 'USP', country: 'FR', city: 'Perpignan', foundedYear: 1902, primaryColor: '#8B0000', secondaryColor: '#FFD700', stadiumName: 'Stade Aimé-Giral', stadiumCapacity: 14450 },
  ]

  const teams = await Promise.all(
    top14Teams.map(t => prisma.team.upsert({ where: { slug: t.slug }, update: {}, create: t }))
  )
  console.log(`✅ ${teams.length} équipes Top 14 créées`)

  // ── SAISON TOP 14 2024-25 ───────────────────────────────────────────────────
  const top14 = await prisma.competition.findUnique({ where: { slug: 'top-14' } })
  if (!top14) throw new Error('Top 14 not found')

  const season2425 = await prisma.season.upsert({
    where: { competitionId_name: { competitionId: top14.id, name: '2024-25' } },
    update: {},
    create: {
      competitionId: top14.id,
      name: '2024-25',
      startDate: new Date('2024-09-06'),
      endDate: new Date('2025-06-28'),
      status: 'in_progress',
    },
  })
  console.log(`✅ Saison Top 14 2024-25 créée`)

  // Associer les équipes à la saison
  await Promise.all(
    teams.map(t =>
      prisma.seasonTeam.upsert({
        where: { seasonId_teamId: { seasonId: season2425.id, teamId: t.id } },
        update: {},
        create: { seasonId: season2425.id, teamId: t.id },
      })
    )
  )

  // ── CLASSEMENT INITIAL (positions d'exemple) ────────────────────────────────
  const standingsData = [
    { team: 'stade-toulousain',     pos: 1,  j: 26, v: 20, n: 1, d: 5,  pf: 725, pc: 425, tf: 89, bv: 16, bd: 3, pts: 91 },
    { team: 'la-rochelle',          pos: 2,  j: 26, v: 19, n: 0, d: 7,  pf: 648, pc: 441, tf: 74, bv: 14, bd: 4, pts: 94 },
    { team: 'union-bordeaux-begles',pos: 3,  j: 26, v: 18, n: 1, d: 7,  pf: 621, pc: 467, tf: 68, bv: 13, bd: 5, pts: 90 },
    { team: 'racing-92',            pos: 4,  j: 26, v: 17, n: 1, d: 8,  pf: 598, pc: 478, tf: 62, bv: 12, bd: 4, pts: 86 },
    { team: 'asm-clermont',         pos: 5,  j: 26, v: 16, n: 2, d: 8,  pf: 567, pc: 489, tf: 58, bv: 11, bd: 5, pts: 83 },
    { team: 'montpellier-hr',       pos: 6,  j: 26, v: 15, n: 0, d: 11, pf: 534, pc: 510, tf: 55, bv: 10, bd: 3, pts: 73 },
    { team: 'castres-olympique',    pos: 7,  j: 26, v: 13, n: 1, d: 12, pf: 498, pc: 523, tf: 51, bv: 9,  bd: 4, pts: 69 },
    { team: 'stade-francais',       pos: 8,  j: 26, v: 12, n: 2, d: 12, pf: 487, pc: 534, tf: 48, bv: 8,  bd: 5, pts: 67 },
    { team: 'rc-toulon',            pos: 9,  j: 26, v: 11, n: 1, d: 14, pf: 465, pc: 556, tf: 45, bv: 7,  bd: 3, pts: 61 },
    { team: 'lyon-ou',              pos: 10, j: 26, v: 10, n: 2, d: 14, pf: 445, pc: 578, tf: 42, bv: 6,  bd: 4, pts: 58 },
    { team: 'bayonne',              pos: 11, j: 26, v: 9,  n: 1, d: 16, pf: 423, pc: 598, tf: 39, bv: 5,  bd: 3, pts: 52 },
    { team: 'section-paloise',      pos: 12, j: 26, v: 8,  n: 2, d: 16, pf: 412, pc: 612, tf: 36, bv: 4,  bd: 4, pts: 50 },
    { team: 'perpignan',            pos: 13, j: 26, v: 6,  n: 1, d: 19, pf: 378, pc: 645, tf: 31, bv: 3,  bd: 2, pts: 39 },
    { team: 'leinster',             pos: 14, j: 26, v: 4,  n: 0, d: 22, pf: 334, pc: 712, tf: 26, bv: 2,  bd: 1, pts: 29 },
  ]

  for (const s of standingsData) {
    const team = await prisma.team.findUnique({ where: { slug: s.team } })
    if (!team) continue
    await prisma.standing.upsert({
      where: { seasonId_teamId: { seasonId: season2425.id, teamId: team.id } },
      update: {},
      create: {
        seasonId: season2425.id,
        teamId: team.id,
        position: s.pos,
        played: s.j,
        won: s.v,
        drawn: s.n,
        lost: s.d,
        pointsFor: s.pf,
        pointsAgainst: s.pc,
        triesFor: s.tf,
        bonusWin: s.bv,
        bonusLoss: s.bd,
        totalPoints: s.pts,
      },
    })
  }
  console.log(`✅ Classement Top 14 2024-25 seeded`)

  // ── QUELQUES JOUEURS EMBLÉMATIQUES ──────────────────────────────────────────
  const players = [
    { slug: 'antoine-dupont', firstName: 'Antoine', lastName: 'Dupont', dateOfBirth: new Date('1996-11-15'), nationality: 'FR', position: 'scrum_half' as const, heightCm: 174, weightKg: 84, bio: 'Demi de mêlée du Stade Toulousain et du XV de France. Meilleur joueur du monde 2021 et 2023.' },
    { slug: 'romain-ntamack', firstName: 'Romain', lastName: 'Ntamack', dateOfBirth: new Date('1999-05-01'), nationality: 'FR', position: 'fly_half' as const, heightCm: 186, weightKg: 87 },
    { slug: 'grégory-alldritt', firstName: 'Grégory', lastName: 'Alldritt', dateOfBirth: new Date('1997-02-23'), nationality: 'FR', position: 'number_eight' as const, heightCm: 196, weightKg: 115 },
    { slug: 'victor-vito', firstName: 'Thomas', lastName: 'Ramos', dateOfBirth: new Date('1996-01-24'), nationality: 'FR', position: 'fullback' as const, heightCm: 176, weightKg: 84 },
    { slug: 'yoram-moefana', firstName: 'Yoram', lastName: 'Moefana', dateOfBirth: new Date('2000-01-21'), nationality: 'FR', position: 'outside_centre' as const, heightCm: 187, weightKg: 98 },
    { slug: 'paul-willemse', firstName: 'Paul', lastName: 'Willemse', dateOfBirth: new Date('1993-09-04'), nationality: 'FR', position: 'lock' as const, heightCm: 207, weightKg: 120 },
    { slug: 'uini-atonio', firstName: 'Uini', lastName: 'Atonio', dateOfBirth: new Date('1990-10-07'), nationality: 'FR', position: 'tighthead_prop' as const, heightCm: 188, weightKg: 135 },
    { slug: 'julien-marchand', firstName: 'Julien', lastName: 'Marchand', dateOfBirth: new Date('1996-10-22'), nationality: 'FR', position: 'hooker' as const, heightCm: 177, weightKg: 102 },
  ]

  for (const p of players) {
    await prisma.player.upsert({ where: { slug: p.slug }, update: {}, create: p })
  }
  console.log(`✅ ${players.length} joueurs créés`)

  // Contrats joueurs Toulouse
  const toulouse = await prisma.team.findUnique({ where: { slug: 'stade-toulousain' } })
  if (toulouse) {
    const tlsPlayers = ['antoine-dupont', 'romain-ntamack', 'julien-marchand']
    for (const slug of tlsPlayers) {
      const player = await prisma.player.findUnique({ where: { slug } })
      if (!player) continue
      const existing = await prisma.playerContract.findFirst({ where: { playerId: player.id, teamId: toulouse.id, status: 'active' } })
      if (!existing) {
        await prisma.playerContract.create({
          data: { playerId: player.id, teamId: toulouse.id, startDate: new Date('2024-07-01'), status: 'active' },
        })
      }
    }
  }

  // Contrats La Rochelle
  const laRochelle = await prisma.team.findUnique({ where: { slug: 'la-rochelle' } })
  if (laRochelle) {
    const lrPlayers = ['grégory-alldritt']
    for (const slug of lrPlayers) {
      const player = await prisma.player.findUnique({ where: { slug } })
      if (!player) continue
      const existing = await prisma.playerContract.findFirst({ where: { playerId: player.id, teamId: laRochelle.id, status: 'active' } })
      if (!existing) {
        await prisma.playerContract.create({
          data: { playerId: player.id, teamId: laRochelle.id, startDate: new Date('2024-07-01'), status: 'active' },
        })
      }
    }
  }

  console.log('✅ Contrats joueurs créés')
  console.log('\n🎉 Seed terminé avec succès !')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
