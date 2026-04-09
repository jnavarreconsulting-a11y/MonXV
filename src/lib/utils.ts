export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function formatScore(home: number | null, away: number | null): string {
  if (home === null || away === null) return '- / -'
  return `${home} – ${away}`
}

export function formatDate(date: Date | string, locale = 'fr-FR'): string {
  return new Date(date).toLocaleDateString(locale, {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export function formatTime(date: Date | string): string {
  return new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function positionLabel(pos: string): string {
  const labels: Record<string, string> = {
    loosehead_prop: '1 - Pilier gauche', hooker: '2 - Talonneur',
    tighthead_prop: '3 - Pilier droit', lock: '4/5 - Deuxième ligne',
    blindside_flanker: '6 - Flanker côté fermé', openside_flanker: '7 - Flanker côté ouvert',
    number_eight: '8 - Numéro 8', scrum_half: '9 - Demi de mêlée',
    fly_half: '10 - Demi d\'ouverture', left_wing: '11 - Ailier gauche',
    inside_centre: '12 - Centre intérieur', outside_centre: '13 - Centre extérieur',
    right_wing: '14 - Ailier droit', fullback: '15 - Arrière',
  }
  return labels[pos] ?? pos
}
