import type { Metadata } from 'next'
import { Suspense } from 'react'
import MonXVBuilder from './MonXVBuilder'

export const metadata: Metadata = {
  title: 'Mon XV — Compose ton équipe idéale',
  description: 'Compose et partage ton XV idéal parmi tous les joueurs de la base MonXV.',
}

export default function MonXVPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>Chargement…</div>}>
      <MonXVBuilder />
    </Suspense>
  )
}
