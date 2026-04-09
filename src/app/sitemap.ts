import { MetadataRoute } from 'next'
import { prisma } from '@/lib/prisma'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://monxv.fr'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [players, matches, competitions, teams] = await Promise.all([
    prisma.player.findMany({ select: { slug: true, updatedAt: true }, orderBy: { updatedAt: 'desc' } }),
    prisma.match.findMany({ select: { id: true, updatedAt: true, kickoffAt: true }, orderBy: { kickoffAt: 'desc' }, take: 10000 }),
    prisma.competition.findMany({ select: { slug: true, updatedAt: true } }),
    prisma.team.findMany({ select: { slug: true, updatedAt: true } }),
  ])

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: 'hourly', priority: 1.0 },
    { url: `${BASE_URL}/joueurs`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${BASE_URL}/scores`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.85 },
    { url: `${BASE_URL}/classement/top-14`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/classement/champions-cup`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
  ]

  const playerRoutes: MetadataRoute.Sitemap = players.map(p => ({
    url: `${BASE_URL}/joueur/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: 'weekly',
    priority: 0.7,
  }))

  const matchRoutes: MetadataRoute.Sitemap = matches.map(m => ({
    url: `${BASE_URL}/match/${m.id}`,
    lastModified: m.updatedAt,
    changeFrequency: m.kickoffAt > new Date() ? 'hourly' : 'monthly',
    priority: m.kickoffAt > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) ? 0.8 : 0.5,
  }))

  const competitionRoutes: MetadataRoute.Sitemap = competitions.map(c => ({
    url: `${BASE_URL}/competition/${c.slug}`,
    lastModified: c.updatedAt,
    changeFrequency: 'daily',
    priority: 0.8,
  }))

  const teamRoutes: MetadataRoute.Sitemap = teams.map(t => ({
    url: `${BASE_URL}/equipe/${t.slug}`,
    lastModified: t.updatedAt,
    changeFrequency: 'weekly',
    priority: 0.7,
  }))

  return [...staticRoutes, ...playerRoutes, ...matchRoutes, ...competitionRoutes, ...teamRoutes]
}
