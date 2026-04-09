'use client'
import Link from 'next/link'
import { useState, useRef, useEffect } from 'react'
import { usePathname } from 'next/navigation'

function LogoMonXV() {
  return (
    <Link href="/" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1, textDecoration: 'none' }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#C9A84C', letterSpacing: '0.3em', fontWeight: 700 }}>mon</span>
      <span style={{ fontFamily: 'var(--font-bebas)', fontSize: 36, color: '#F8F9FF', letterSpacing: '0.04em', lineHeight: 1 }}>XV</span>
      <div style={{ height: 2, width: '100%', background: '#EF3340', borderRadius: 1 }} />
    </Link>
  )
}

const COMPETITIONS = {
  disponibles: {
    label: '✅ Données disponibles',
    items: [
      { href: '/competition/top-14', label: 'Top 14', desc: '1 988 matchs · 2010→2026 · France' },
      { href: '/competition/urc', label: 'URC', desc: '1 427 matchs · 2003→2026' },
      { href: '/competition/champions-cup', label: 'Champions Cup', desc: 'Europe · EPCR' },
      { href: '/competition/challenge-cup', label: 'Challenge Cup', desc: 'Europe · EPCR' },
      { href: '/competition/six-nations', label: 'Six Nations', desc: 'International · Europe' },
      { href: '/competition/super-rugby', label: 'Super Rugby', desc: 'Hémisphère Sud' },
      { href: '/competition/premiership', label: 'Premiership', desc: 'Angleterre' },
      { href: '/competition/currie-cup', label: 'Currie Cup', desc: 'Afrique du Sud' },
      { href: '/competition/world-cup', label: 'Coupe du monde', desc: '1987→2023 · 10 éditions' },
    ],
  },
}

function MegaMenu({ onClose }: { onClose: () => void }) {
  return (
    <div style={{
      position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)',
      marginTop: 8, background: '#0D1530', border: '1px solid #1A2A50',
      borderRadius: 12, padding: '20px 24px', display: 'flex', gap: 32,
      boxShadow: '0 20px 60px #00000060', zIndex: 100, minWidth: 560,
    }}>
      {Object.values(COMPETITIONS).map(group => (
        <div key={group.label} style={{ flex: 1 }}>
          <p style={{ fontSize: 9, color: '#C9A84C', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10 }}>
            {group.label}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {group.items.map(item => (
              <Link key={item.href} href={item.href} onClick={onClose}
                style={{ padding: '8px 10px', borderRadius: 8, textDecoration: 'none', transition: 'background 0.15s', display: 'block' }}
                onMouseEnter={e => (e.currentTarget.style.background = '#1A2A50')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                <span style={{ fontSize: 13, color: '#F8F9FF', fontWeight: 600, display: 'block' }}>{item.label}</span>
                <span style={{ fontSize: 11, color: '#3A4E7A', fontFamily: 'var(--font-mono)' }}>{item.desc}</span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [compOpen, setCompOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchVal, setSearchVal] = useState('')
  const compRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()

  useEffect(() => {
    setMenuOpen(false)
    setCompOpen(false)
  }, [pathname])

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (compRef.current && !compRef.current.contains(e.target as Node)) {
        setCompOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const navLink = (href: string, label: string) => (
    <Link key={href} href={href} style={{
      padding: '6px 12px', borderRadius: 6, fontSize: 12, fontFamily: 'var(--font-mono)',
      fontWeight: 700, color: pathname === href ? '#F8F9FF' : '#3A4E7A',
      letterSpacing: '0.04em', textDecoration: 'none', transition: 'color 0.15s',
      borderBottom: pathname === href ? '2px solid #EF3340' : '2px solid transparent',
    }}
      onMouseEnter={e => (e.currentTarget.style.color = '#F8F9FF')}
      onMouseLeave={e => (e.currentTarget.style.color = pathname === href ? '#F8F9FF' : '#3A4E7A')}>
      {label}
    </Link>
  )

  return (
    <nav style={{ background: '#0D1530', borderBottom: '1px solid #1A2A50', position: 'sticky', top: 0, zIndex: 50 }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60 }}>
        <LogoMonXV />

        {/* Desktop nav */}
        <div className="hidden md:flex" style={{ alignItems: 'center', gap: 4 }}>
          {navLink('/scores', 'Résultats')}

          {/* Compétitions dropdown */}
          <div ref={compRef} style={{ position: 'relative' }}>
            <button onClick={() => setCompOpen(!compOpen)} style={{
              padding: '6px 12px', borderRadius: 6, fontSize: 12, fontFamily: 'var(--font-mono)',
              fontWeight: 700, color: compOpen ? '#F8F9FF' : '#3A4E7A', letterSpacing: '0.04em',
              background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
              transition: 'color 0.15s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = '#F8F9FF')}
              onMouseLeave={e => (e.currentTarget.style.color = compOpen ? '#F8F9FF' : '#3A4E7A')}>
              Compétitions
              <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" style={{ transform: compOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                <path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {compOpen && <MegaMenu onClose={() => setCompOpen(false)} />}
          </div>

          {navLink('/joueurs', 'Joueurs')}
          {navLink('/classement/top-14', 'Classements')}
          {navLink('/stats', 'Stats')}
          {navLink('/mon-xv', 'Mon XV')}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Search */}
          {searchOpen ? (
            <div style={{ display: 'flex', alignItems: 'center', background: '#080C1A', border: '1px solid #1A2A50', borderRadius: 8, padding: '4px 12px', gap: 8 }}>
              <svg width="14" height="14" viewBox="0 0 20 20" fill="#3A4E7A">
                <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
              </svg>
              <input autoFocus value={searchVal} onChange={e => setSearchVal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && searchVal.trim()) { window.location.href = `/joueurs?q=${encodeURIComponent(searchVal.trim())}` } if (e.key === 'Escape') { setSearchOpen(false); setSearchVal('') } }}
                placeholder="Joueur, équipe..." style={{
                  background: 'none', border: 'none', outline: 'none', color: '#F8F9FF',
                  fontSize: 12, fontFamily: 'var(--font-mono)', width: 160,
                }} />
              <button onClick={() => { setSearchOpen(false); setSearchVal('') }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3A4E7A', padding: 2 }}>✕</button>
            </div>
          ) : (
            <button onClick={() => setSearchOpen(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 8, color: '#3A4E7A', transition: 'color 0.15s' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#F8F9FF')}
              onMouseLeave={e => (e.currentTarget.style.color = '#3A4E7A')}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
              </svg>
            </button>
          )}

          {/* Live badge */}
          <Link href="/scores" style={{
            display: 'flex', alignItems: 'center', gap: 6, background: '#EF334015',
            border: '1px solid #EF334040', borderRadius: 20, padding: '4px 10px', textDecoration: 'none',
          }}>
            <div className="live-dot" style={{ width: 6, height: 6, borderRadius: '50%', background: '#EF3340' }} />
            <span style={{ fontSize: 9, color: '#EF3340', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>LIVE</span>
          </Link>

          {/* Mobile burger */}
          <button onClick={() => setMenuOpen(!menuOpen)} className="md:hidden" style={{ padding: 8, color: '#3A4E7A', background: 'none', border: 'none', cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              {menuOpen
                ? <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                : <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div style={{ borderTop: '1px solid #1A2A50', padding: '8px 20px 16px', background: '#0D1530' }}>
          {/* Search mobile */}
          <div style={{ display: 'flex', alignItems: 'center', background: '#080C1A', border: '1px solid #1A2A50', borderRadius: 8, padding: '8px 12px', gap: 8, marginBottom: 12 }}>
            <svg width="14" height="14" viewBox="0 0 20 20" fill="#3A4E7A">
              <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
            </svg>
            <input
            placeholder="Joueur, équipe..."
            style={{ background: 'none', border: 'none', outline: 'none', color: '#F8F9FF', fontSize: 13, fontFamily: 'var(--font-mono)', flex: 1 }}
            onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) { window.location.href = `/joueurs?q=${encodeURIComponent((e.target as HTMLInputElement).value.trim())}` } }}
          />
          </div>
          <Link href="/scores" onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#B8C8E8', textDecoration: 'none' }}>Scores</Link>
          <p style={{ fontSize: 9, color: '#C9A84C', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.2em', padding: '12px 12px 6px', textTransform: 'uppercase' }}>Compétitions</p>
          {Object.values(COMPETITIONS).flatMap(g => g.items).map(item => (
            <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '8px 12px', borderRadius: 8, fontSize: 13, color: '#B8C8E8', textDecoration: 'none' }}>
              {item.label}
            </Link>
          ))}
          <div style={{ height: 1, background: '#1A2A50', margin: '8px 0' }} />
          <Link href="/joueurs" onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#B8C8E8', textDecoration: 'none' }}>Joueurs</Link>
          <Link href="/classement/top-14" onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#B8C8E8', textDecoration: 'none' }}>Classements</Link>
          <Link href="/stats" onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#B8C8E8', textDecoration: 'none' }}>Stats</Link>
          <Link href="/mon-xv" onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#C9A84C', textDecoration: 'none' }}>Mon XV</Link>
        </div>
      )}
    </nav>
  )
}
