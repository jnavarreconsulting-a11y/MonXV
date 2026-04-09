import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { positionLabel } from '@/lib/utils'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Joueurs',
  description: 'Recherche et fiches joueurs — stats, carrière et matchs sur MonXV.',
}

type Props = { searchParams: Promise<{ q?: string; page?: string }> }

const PAGE_SIZE = 48

export default async function JoueursPage({ searchParams }: Props) {
  const { q = '', page: pageStr } = await searchParams
  const query = q.trim()
  const page = Math.max(1, parseInt(pageStr ?? '1', 10) || 1)
  const skip = (page - 1) * PAGE_SIZE

  const parts = query.split(/\s+/).filter(Boolean)
  const where =
    parts.length === 0
      ? {}
      : {
          AND: parts.map(part => ({
            OR: [
              { firstName: { contains: part, mode: 'insensitive' as const } },
              { lastName: { contains: part, mode: 'insensitive' as const } },
            ],
          })),
        }

  const orderBy = [{ lastName: 'asc' as const }, { firstName: 'asc' as const }]

  const [players, total] = await Promise.all([
    prisma.player.findMany({
      where,
      orderBy,
      skip,
      take: PAGE_SIZE,
      select: {
        slug: true,
        firstName: true,
        lastName: true,
        fullName: true,
        position: true,
        nationality: true,
        _count: { select: { playerMatchStats: true } },
        contracts: { select: { matches: true } },
      },
    }),
    prisma.player.count({ where }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const buildPageHref = (p: number) => {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (p > 1) params.set('page', String(p))
    const s = params.toString()
    return s ? `/joueurs?${s}` : '/joueurs'
  }

  return (
    <div className="jx-page animate-fadein">
      <header className="jx-hero">
        <p className="jx-eyebrow">Répertoire</p>
        <h1 className="jx-title">Joueurs</h1>
        <p className="jx-subtitle">
          {total.toLocaleString('fr-FR')} fiche{total > 1 ? 's' : ''} en base — recherche par nom ou prénom.
        </p>

        <form method="get" className="jx-search-form" action="/joueurs">
          <label htmlFor="jq" className="sr-only">Rechercher un joueur</label>
          <input
            id="jq"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Ex. Dupont, Ntamack…"
            className="jx-search-input"
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="submit" className="jx-search-btn">
            Rechercher
          </button>
        </form>
      </header>

      <section className="jx-grid" aria-label="Liste des joueurs">
        {players.length === 0 ? (
          <div className="jx-empty">
            <p>Aucun joueur ne correspond à « {query} ».</p>
            <Link href="/joueurs" className="jx-link">Voir tout le répertoire</Link>
          </div>
        ) : (
          players.map(p => {
            const name = p.fullName ?? `${p.firstName} ${p.lastName}`.trim()
            const pos = p.position ? positionLabel(p.position) : null
            const apps = p._count.playerMatchStats
            const careerMatches = p.contracts.reduce((acc, c) => acc + (c.matches || 0), 0)
            const displayMatches = apps > 0 ? apps : careerMatches

            return (
              <Link key={p.slug} href={`/joueur/${p.slug}`} className="jx-card">
                <span className="jx-card-name">{name}</span>
                <span className="jx-card-meta">
                  {pos && <span>{pos}</span>}
                  {p.nationality && <span className="jx-flag">{p.nationality}</span>}
                  {displayMatches > 0 && <span style={{ marginLeft: 'auto', color: 'var(--gold)', fontWeight: 700 }}>{displayMatches} matchs</span>}
                </span>
              </Link>
            )
          })
        )}
      </section>

      {totalPages > 1 && (
        <nav className="jx-pagination" aria-label="Pagination">
          {page > 1 ? (
            <Link href={buildPageHref(page - 1)} className="jx-page-link">← Précédent</Link>
          ) : (
            <span className="jx-page-link jx-page-link--disabled">← Précédent</span>
          )}
          <span className="jx-page-info">{page} / {totalPages}</span>
          {page < totalPages ? (
            <Link href={buildPageHref(page + 1)} className="jx-page-link">Suivant →</Link>
          ) : (
            <span className="jx-page-link jx-page-link--disabled">Suivant →</span>
          )}
        </nav>
      )}
    </div>
  )
}
