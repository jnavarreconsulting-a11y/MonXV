import type { Metadata } from 'next'
import { Bebas_Neue, Inter, DM_Mono } from 'next/font/google'
import './globals.css'
import { Navbar } from '@/components/Navbar'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const bebasNeue = Bebas_Neue({ weight: '400', subsets: ['latin'], variable: '--font-bebas' })
const dmMono = DM_Mono({ weight: ['400', '500'], subsets: ['latin'], variable: '--font-mono' })

export const metadata: Metadata = {
  title: { default: 'MonXV — La référence du rugby français', template: '%s | MonXV' },
  description: 'Stats, scores en direct, fiches joueurs et classements du rugby français. Top 14, Champions Cup, Six Nations.',
  keywords: ['rugby', 'Top 14', 'stats rugby', 'scores rugby', 'joueurs rugby', 'classement Top 14'],
  openGraph: {
    type: 'website',
    locale: 'fr_FR',
    url: 'https://monxv.fr',
    siteName: 'MonXV',
    title: 'MonXV — La référence du rugby français',
    description: 'Stats, scores en direct, fiches joueurs et classements du rugby français.',
    images: [{ url: '/og-default.png', width: 1200, height: 630, alt: 'MonXV' }],
  },
  twitter: { card: 'summary_large_image', site: '@monxv_rugby' },
  robots: { index: true, follow: true },
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://monxv.fr'),
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${bebasNeue.variable} ${dmMono.variable}`}>
      <body className="bg-[#080C1A] text-[#B8C8E8] antialiased">
        <Navbar />
        <main>{children}</main>
      </body>
    </html>
  )
}
