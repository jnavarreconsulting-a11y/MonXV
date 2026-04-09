import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import { formatDate, formatTime, positionLabel } from '@/lib/utils'
import type { Metadata } from 'next'
import RatingWidget from './RatingWidget'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const match = await prisma.match.findUnique({
    where: { id },
    include: { homeTeam: true, awayTeam: true, competition: true },
  })
  if (!match) return { title: 'Match introuvable' }
  const title = `${match.homeTeam.name} vs ${match.awayTeam.name}`
  return {
    title,
    description: `${title} — ${match.competition.name}. Score, essais, cartons et compositions.`,
  }
}

const POSITION_SHORT: Record<string, string> = {
  loosehead_prop: 'PLG', hooker: 'TLN', tighthead_prop: 'PLD',
  lock: '2L', blindside_flanker: 'FLF', openside_flanker: 'FLO',
  number_eight: 'N°8', scrum_half: 'DM', fly_half: 'DO',
  left_wing: 'AG', inside_centre: 'CI', outside_centre: 'CE',
  right_wing: 'AD', fullback: 'ARR',
}

// Décomposition indicative d'un score (non exhaustive, plusieurs combinaisons possibles)
function ScoreEstimate({ score }: { score: number }) {
  // Essai (5) + transformation (2) = 7 | Pénalité = 3 | Drop = 3
  // On cherche une décomposition naturelle
  const rows: { icon: string; label: string; val: number; pts: number }[] = []
  let remaining = score
  const tries = Math.floor(remaining / 7)
  if (tries > 0) { rows.push({ icon: '🏉', label: 'Essai(s) transformé(s)', val: tries, pts: tries * 7 }); remaining -= tries * 7 }
  const pens = Math.floor(remaining / 3)
  if (pens > 0) { rows.push({ icon: '⚡', label: 'Pénalité(s)', val: pens, pts: pens * 3 }); remaining -= pens * 3 }
  if (remaining === 5) rows.push({ icon: '🏉', label: 'Essai non transformé', val: 1, pts: 5 })
  if (remaining === 2) rows.push({ icon: '🎯', label: 'Transformation seule', val: 1, pts: 2 })

  if (rows.length === 0) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {rows.map(r => (
        <div key={r.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '3px 0' }}>
          <span style={{ fontSize: 12, color: 'var(--text)' }}>{r.icon} {r.label}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--muted)' }}>×{r.val} = {r.pts}pts</span>
        </div>
      ))}
      <div style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 4, opacity: 0.6 }}>
        * estimation indicative
      </div>
    </div>
  )
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      homeTeam: true,
      awayTeam: true,
      competition: true,
      season: true,
      events: {
        include: { player: { select: { fullName: true, slug: true } }, team: { select: { id: true, name: true } } },
        orderBy: { minute: 'asc' },
      },
      playerMatchStats: {
        include: { player: { select: { fullName: true, firstName: true, lastName: true, slug: true } } },
        orderBy: { jerseyNumber: 'asc' },
      },
    },
  })
  if (!match) notFound()

  const isLive = match.status === 'live' || match.status === 'half_time'
  const homeStats = match.playerMatchStats.filter(s => s.teamId === match.homeTeamId)
  const awayStats = match.playerMatchStats.filter(s => s.teamId === match.awayTeamId)
  const homeEvents = match.events.filter(e => e.team.id === match.homeTeamId)
  const awayEvents = match.events.filter(e => e.team.id === match.awayTeamId)

  // Comptages discipline
  const homeYellows = homeEvents.filter(e => e.type === 'yellow_card').length
  const awayYellows = awayEvents.filter(e => e.type === 'yellow_card').length
  const homeReds = homeEvents.filter(e => e.type === 'red_card').length
  const awayReds = awayEvents.filter(e => e.type === 'red_card').length

  // Scoring events (essais, pénalités, transformations)
  const scoringEvents = match.events.filter(e =>
    ['try_scored', 'conversion', 'penalty', 'drop_goal', 'penalty_try'].includes(e.type)
  )
  const homeScoring = scoringEvents.filter(e => e.team.id === match.homeTeamId)
  const awayScoring = scoringEvents.filter(e => e.team.id === match.awayTeamId)

  // Scoring depuis playerMatchStats (rugbypy source)
  const homeScoringStats = homeStats.filter(s => s.tries > 0 || s.penaltiesKicked > 0 || s.conversions > 0 || s.dropGoals > 0)
  const awayScoringStats = awayStats.filter(s => s.tries > 0 || s.penaltiesKicked > 0 || s.conversions > 0 || s.dropGoals > 0)
  const hasScoringData = scoringEvents.length > 0 || homeScoringStats.length > 0 || awayScoringStats.length > 0

  // Comptage des remplacements (subOn > 15 = remplaçant entré)
  const homeSubs = homeStats.filter(s => !s.started && s.subOn != null)
  const awaySubs = awayStats.filter(s => !s.started && s.subOn != null)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: `${match.homeTeam.name} vs ${match.awayTeam.name}`,
    startDate: match.kickoffAt.toISOString(),
    location: match.venue ? { '@type': 'Place', name: match.venue } : undefined,
    organizer: { '@type': 'Organization', name: match.competition.name },
    homeTeam: { '@type': 'SportsTeam', name: match.homeTeam.name },
    awayTeam: { '@type': 'SportsTeam', name: match.awayTeam.name },
  }

  const venueName = match.venue ?? null

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div style={{ maxWidth: 860, margin: '0 auto', padding: '24px 20px 56px' }} className="animate-fadein">

        {/* ── Breadcrumb ── */}
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 16, fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
          <Link href="/scores" style={{ color: 'var(--muted)', textDecoration: 'none' }}>Résultats</Link>
          <span>/</span>
          <Link href={`/competition/${match.competition.slug}`} style={{ color: 'var(--muted)', textDecoration: 'none' }}>{match.competition.name}</Link>
          <span>/</span>
          <span style={{ color: 'var(--text)' }}>{match.season.name}</span>
        </div>

        {/* ── Score card principal ── */}
        <div style={{ background: 'linear-gradient(135deg, #001E6C18, #0D1530)', border: `1px solid ${isLive ? '#EF334050' : 'var(--border)'}`, borderRadius: 16, padding: '28px 24px', marginBottom: 20 }}>
          {isLive && (
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#EF334015', border: '1px solid #EF334040', borderRadius: 20, padding: '4px 12px' }}>
                <span className="live-dot" style={{ width: 6, height: 6, borderRadius: '50%', background: '#EF3340', display: 'inline-block' }} />
                <span style={{ fontSize: 9, color: '#EF3340', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>EN DIRECT · {match.minute}&apos;</span>
              </span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 20 }}>
            {/* Équipe domicile */}
            <div style={{ textAlign: 'center' }}>
              <Link href={`/equipe/${match.homeTeam.slug}`} className="match-team-link">
                <div style={{ fontFamily: 'var(--font-bebas)', fontSize: 'clamp(18px, 3.5vw, 26px)', color: 'var(--white)', letterSpacing: '0.04em', lineHeight: 1.1 }}>
                  {match.homeTeam.name}
                </div>
              </Link>
              {match.homeTeam.city && <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>{match.homeTeam.city}</div>}
              {/* Badges cartons domicile */}
              {(homeYellows > 0 || homeReds > 0) && (
                <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 8 }}>
                  {homeYellows > 0 && <span style={{ fontSize: 11, background: '#f5c51820', border: '1px solid #f5c51840', borderRadius: 6, padding: '2px 8px', color: '#f5c518', fontFamily: 'var(--font-mono)' }}>🟨 {homeYellows}</span>}
                  {homeReds > 0 && <span style={{ fontSize: 11, background: '#EF334020', border: '1px solid #EF334040', borderRadius: 6, padding: '2px 8px', color: '#EF3340', fontFamily: 'var(--font-mono)' }}>🟥 {homeReds}</span>}
                </div>
              )}
            </div>

            {/* Score */}
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-bebas)', fontSize: 'clamp(44px, 8vw, 64px)', color: 'var(--white)', letterSpacing: '0.06em', lineHeight: 1 }}>
                {match.homeScore ?? '–'}<span style={{ color: 'var(--muted)', fontSize: '0.6em', margin: '0 4px' }}>–</span>{match.awayScore ?? '–'}
              </div>
              <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 6 }}>
                {match.status === 'completed' ? '● TERMINÉ' : match.status === 'scheduled' ? formatTime(match.kickoffAt) : match.status.toUpperCase()}
              </div>
            </div>

            {/* Équipe extérieure */}
            <div style={{ textAlign: 'center' }}>
              <Link href={`/equipe/${match.awayTeam.slug}`} className="match-team-link">
                <div style={{ fontFamily: 'var(--font-bebas)', fontSize: 'clamp(18px, 3.5vw, 26px)', color: 'var(--white)', letterSpacing: '0.04em', lineHeight: 1.1 }}>
                  {match.awayTeam.name}
                </div>
              </Link>
              {match.awayTeam.city && <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>{match.awayTeam.city}</div>}
              {(awayYellows > 0 || awayReds > 0) && (
                <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 8 }}>
                  {awayYellows > 0 && <span style={{ fontSize: 11, background: '#f5c51820', border: '1px solid #f5c51840', borderRadius: 6, padding: '2px 8px', color: '#f5c518', fontFamily: 'var(--font-mono)' }}>🟨 {awayYellows}</span>}
                  {awayReds > 0 && <span style={{ fontSize: 11, background: '#EF334020', border: '1px solid #EF334040', borderRadius: 6, padding: '2px 8px', color: '#EF3340', fontFamily: 'var(--font-mono)' }}>🟥 {awayReds}</span>}
                </div>
              )}
            </div>
          </div>

          {/* Infos match */}
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap', marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
              📅 {formatDate(match.kickoffAt)}
            </span>
            {venueName && <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>🏟 {venueName}</span>}
            {match.attendance && <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>👥 {match.attendance.toLocaleString('fr-FR')}</span>}
            {match.roundLabel && <span style={{ fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-mono)' }}>{match.roundLabel}</span>}
            {match.round && !match.roundLabel && <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>J{match.round}</span>}
          </div>
        </div>

        {/* ── Marqueurs ── */}
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, marginBottom: 20, overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontFamily: 'var(--font-bebas)', fontSize: 17, color: 'var(--white)', letterSpacing: '0.04em' }}>MARQUEURS</h2>
            {hasScoringData && (
              <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                {scoringEvents.length} actions
              </span>
            )}
          </div>

          {hasScoringData ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              {/* Domicile */}
              <div style={{ padding: '12px 16px', borderRight: '1px solid var(--border)' }}>
                <div style={{ fontSize: 9, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, marginBottom: 10, letterSpacing: '0.1em' }}>
                  {match.homeTeam.shortName ?? match.homeTeam.name}
                </div>
                {/* Depuis events */}
                {homeScoring.map(ev => {
                  const icon = ev.type === 'try_scored' ? '🏉' : ev.type === 'penalty_try' ? '🏉✓' : ev.type === 'conversion' ? '🎯' : ev.type === 'penalty' ? '⚡' : ev.type === 'drop_goal' ? '🦵' : '•'
                  const label = ev.type === 'try_scored' ? 'Essai' : ev.type === 'penalty_try' ? 'Essai de pénalité' : ev.type === 'conversion' ? 'Transformation' : ev.type === 'penalty' ? 'Pénalité' : ev.type === 'drop_goal' ? 'Drop' : ev.type
                  return (
                    <div key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid #1A2A5030' }}>
                      <span style={{ fontSize: 13 }}>{icon}</span>
                      <div style={{ flex: 1 }}>
                        {ev.player ? (
                          <Link href={`/joueur/${ev.player.slug}`} style={{ fontSize: 12, color: 'var(--white)', fontWeight: 500, textDecoration: 'none' }}>
                            {ev.player.fullName}
                          </Link>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
                        )}
                        {ev.player && <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{label}</div>}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>{ev.minute}&apos;</span>
                    </div>
                  )
                })}
                {/* Depuis playerMatchStats */}
                {homeScoringStats.map(s => {
                  const name = s.player.fullName ?? `${s.player.firstName} ${s.player.lastName}`
                  return (
                    <div key={s.id} style={{ padding: '6px 0', borderBottom: '1px solid #1A2A5030' }}>
                      <Link href={`/joueur/${s.player.slug}`} style={{ fontSize: 12, color: 'var(--white)', fontWeight: 500, textDecoration: 'none' }}>
                        {name}
                      </Link>
                      <div style={{ display: 'flex', gap: 8, marginTop: 3 }}>
                        {s.tries > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: '#5ecf8a' }}>🏉 {s.tries > 1 ? `×${s.tries}` : ''}</span>}
                        {s.conversions > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>🎯 {s.conversions > 1 ? `×${s.conversions}` : ''}</span>}
                        {s.penaltiesKicked > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>⚡ {s.penaltiesKicked > 1 ? `×${s.penaltiesKicked}` : ''}</span>}
                        {s.dropGoals > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>🦵 {s.dropGoals > 1 ? `×${s.dropGoals}` : ''}</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
              {/* Extérieur */}
              <div style={{ padding: '12px 16px' }}>
                <div style={{ fontSize: 9, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, marginBottom: 10, letterSpacing: '0.1em' }}>
                  {match.awayTeam.shortName ?? match.awayTeam.name}
                </div>
                {awayScoring.map(ev => {
                  const icon = ev.type === 'try_scored' ? '🏉' : ev.type === 'penalty_try' ? '🏉✓' : ev.type === 'conversion' ? '🎯' : ev.type === 'penalty' ? '⚡' : ev.type === 'drop_goal' ? '🦵' : '•'
                  const label = ev.type === 'try_scored' ? 'Essai' : ev.type === 'penalty_try' ? 'Essai de pénalité' : ev.type === 'conversion' ? 'Transformation' : ev.type === 'penalty' ? 'Pénalité' : ev.type === 'drop_goal' ? 'Drop' : ev.type
                  return (
                    <div key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid #1A2A5030' }}>
                      <span style={{ fontSize: 13 }}>{icon}</span>
                      <div style={{ flex: 1 }}>
                        {ev.player ? (
                          <Link href={`/joueur/${ev.player.slug}`} style={{ fontSize: 12, color: 'var(--white)', fontWeight: 500, textDecoration: 'none' }}>
                            {ev.player.fullName}
                          </Link>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
                        )}
                        {ev.player && <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{label}</div>}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>{ev.minute}&apos;</span>
                    </div>
                  )
                })}
                {awayScoringStats.map(s => {
                  const name = s.player.fullName ?? `${s.player.firstName} ${s.player.lastName}`
                  return (
                    <div key={s.id} style={{ padding: '6px 0', borderBottom: '1px solid #1A2A5030' }}>
                      <Link href={`/joueur/${s.player.slug}`} style={{ fontSize: 12, color: 'var(--white)', fontWeight: 500, textDecoration: 'none' }}>
                        {name}
                      </Link>
                      <div style={{ display: 'flex', gap: 8, marginTop: 3 }}>
                        {s.tries > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: '#5ecf8a' }}>🏉 {s.tries > 1 ? `×${s.tries}` : ''}</span>}
                        {s.conversions > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>🎯 {s.conversions > 1 ? `×${s.conversions}` : ''}</span>}
                        {s.penaltiesKicked > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>⚡ {s.penaltiesKicked > 1 ? `×${s.penaltiesKicked}` : ''}</span>}
                        {s.dropGoals > 0 && <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>🦵 {s.dropGoals > 1 ? `×${s.dropGoals}` : ''}</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            /* Pas de données scoring pour cette source */
            <div style={{ padding: '20px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              {[
                { team: match.homeTeam, score: match.homeScore },
                { team: match.awayTeam, score: match.awayScore },
              ].map((side, i) => (
                <div key={side.team.id} style={{ padding: '0 16px', borderRight: i === 0 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ fontSize: 9, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, marginBottom: 12, letterSpacing: '0.1em' }}>
                    {side.team.shortName ?? side.team.name}
                  </div>
                  {/* Score total affiché */}
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 10 }}>
                    <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 40, color: 'var(--white)', lineHeight: 1 }}>{side.score ?? '–'}</span>
                    <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>pts</span>
                  </div>
                  {/* Décomposition estimée basée sur le score */}
                  {side.score != null && <ScoreEstimate score={side.score} />}
                  <p style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 10, lineHeight: 1.5, opacity: 0.7 }}>
                    Détail des marqueurs non disponible pour cette source de données.
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Résumé discipline ── */}
        {match.events.length > 0 && (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, marginBottom: 20, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={{ fontFamily: 'var(--font-bebas)', fontSize: 17, color: 'var(--white)', letterSpacing: '0.04em' }}>DISCIPLINE</h2>
              <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                {match.events.length} événement{match.events.length > 1 ? 's' : ''}
              </span>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {match.events.map(ev => {
                const isHome = ev.team.id === match.homeTeamId
                const icon = ev.type === 'yellow_card' ? '🟨' : ev.type === 'red_card' ? '🟥' : ev.type === 'try_scored' ? '🏉' : ev.type === 'conversion' ? '⚽' : ev.type === 'penalty' ? '🎯' : '•'
                return (
                  <div key={ev.id} style={{
                    display: 'grid',
                    gridTemplateColumns: isHome ? '1fr auto 60px' : '60px auto 1fr',
                    alignItems: 'center', gap: 10,
                    padding: '6px 8px', borderRadius: 8,
                    background: ev.type === 'red_card' ? '#EF334008' : ev.type === 'yellow_card' ? '#f5c51808' : 'transparent',
                  }}>
                    {isHome ? (
                      <>
                        <div style={{ textAlign: 'right' }}>
                          {ev.player && (
                            <Link href={`/joueur/${ev.player.slug}`} style={{ fontSize: 13, color: 'var(--text)', textDecoration: 'none' }}>
                              {ev.player.fullName}
                            </Link>
                          )}
                        </div>
                        <span style={{ fontSize: 14 }}>{icon}</span>
                        <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{ev.minute}&apos;</span>
                      </>
                    ) : (
                      <>
                        <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', textAlign: 'right' }}>{ev.minute}&apos;</span>
                        <span style={{ fontSize: 14 }}>{icon}</span>
                        <div>
                          {ev.player && (
                            <Link href={`/joueur/${ev.player.slug}`} style={{ fontSize: 13, color: 'var(--text)', textDecoration: 'none' }}>
                              {ev.player.fullName}
                            </Link>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Compositions ── */}
        {(homeStats.length > 0 || awayStats.length > 0) && (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 20 }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={{ fontFamily: 'var(--font-bebas)', fontSize: 17, color: 'var(--white)', letterSpacing: '0.04em' }}>COMPOSITIONS</h2>
              <span style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                {homeStats.length + awayStats.length} joueurs
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              {([
                { team: match.homeTeam, stats: homeStats, subs: homeSubs },
                { team: match.awayTeam, stats: awayStats, subs: awaySubs },
              ] as const).map(({ team, stats }, ti) => {
                const starters = stats.filter(s => s.started)
                const bench = stats.filter(s => !s.started)
                return (
                  <div key={team.id} style={{ padding: '14px 16px', borderRight: ti === 0 ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--font-mono)', fontWeight: 700, marginBottom: 12, letterSpacing: '0.1em' }}>
                      {team.shortName ?? team.name}
                    </div>

                    {/* Titulaires */}
                    {starters.map(s => {
                      const name = s.player.fullName ?? `${s.player.firstName[0]}. ${s.player.lastName}`
                      const hasYellow = s.yellowCards > 0
                      const hasRed = s.redCards > 0
                      return (
                        <div key={s.id} style={{ display: 'flex', gap: 6, padding: '5px 0', borderBottom: '1px solid #1A2A5030', alignItems: 'center' }}>
                          <span style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)', width: 18, textAlign: 'right', flexShrink: 0 }}>{s.jerseyNumber}</span>
                          <Link href={`/joueur/${s.player.slug}`} style={{ fontSize: 12, color: 'var(--text)', textDecoration: 'none', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {name}
                          </Link>
                          <div style={{ display: 'flex', gap: 3, alignItems: 'center', flexShrink: 0 }}>
                            {s.position && <span style={{ fontSize: 8, color: 'var(--muted)', fontFamily: 'var(--font-mono)', background: 'var(--dark)', borderRadius: 4, padding: '1px 4px' }}>{POSITION_SHORT[s.position] ?? s.position}</span>}
                            {hasYellow && <span style={{ fontSize: 10 }}>🟨</span>}
                            {hasRed && <span style={{ fontSize: 10 }}>🟥</span>}
                            {s.subOff != null && <span style={{ fontSize: 9, color: '#e85d5d', fontFamily: 'var(--font-mono)' }}>↓{s.subOff}&apos;</span>}
                          </div>
                        </div>
                      )
                    })}

                    {/* Remplaçants */}
                    {bench.length > 0 && (
                      <>
                        <div style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)', letterSpacing: '0.1em', margin: '10px 0 6px', paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
                          REMPLAÇANTS
                        </div>
                        {bench.map(s => {
                          const name = s.player.fullName ?? `${s.player.firstName[0]}. ${s.player.lastName}`
                          const hasYellow = s.yellowCards > 0
                          const hasRed = s.redCards > 0
                          return (
                            <div key={s.id} style={{ display: 'flex', gap: 6, padding: '4px 0', alignItems: 'center', opacity: 0.8 }}>
                              <span style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)', width: 18, textAlign: 'right', flexShrink: 0 }}>{s.jerseyNumber}</span>
                              <Link href={`/joueur/${s.player.slug}`} style={{ fontSize: 11, color: 'var(--muted)', textDecoration: 'none', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {name}
                              </Link>
                              <div style={{ display: 'flex', gap: 3, alignItems: 'center', flexShrink: 0 }}>
                                {hasYellow && <span style={{ fontSize: 10 }}>🟨</span>}
                                {hasRed && <span style={{ fontSize: 10 }}>🟥</span>}
                                {s.subOn != null && <span style={{ fontSize: 9, color: '#5ecf8a', fontFamily: 'var(--font-mono)' }}>↑{s.subOn}&apos;</span>}
                              </div>
                            </div>
                          )
                        })}
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Notes des fans ── */}
        {match.playerMatchStats.length > 0 && match.status === 'completed' && (
          <RatingWidget
            matchId={match.id}
            stats={match.playerMatchStats.map(s => ({
              id: s.id,
              playerSlug: s.player.slug,
              playerName: s.player.fullName ?? `${s.player.firstName} ${s.player.lastName}`,
              teamId: s.teamId,
              teamName: s.teamId === match.homeTeamId ? match.homeTeam.name : match.awayTeam.name,
              jerseyNumber: s.jerseyNumber,
              fanRating: s.fanRating ? Number(s.fanRating) : null,
              ratingCount: s.ratingCount,
            }))}
          />
        )}

        {/* ── Récap discipline par équipe ── */}
        {(homeYellows + awayYellows + homeReds + awayReds > 0) && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
            {[
              { team: match.homeTeam, yellows: homeYellows, reds: homeReds },
              { team: match.awayTeam, yellows: awayYellows, reds: awayReds },
            ].map(({ team, yellows, reds }) => (
              <div key={team.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginBottom: 10 }}>{team.shortName ?? team.name}</div>
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: 'var(--font-bebas)', fontSize: 28, color: '#f5c518', lineHeight: 1 }}>{yellows}</div>
                    <div style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>🟨 JAUNE</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: 'var(--font-bebas)', fontSize: 28, color: '#EF3340', lineHeight: 1 }}>{reds}</div>
                    <div style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>🟥 ROUGE</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </>
  )
}
