import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Portal Investor | Askara Indonesia',
  description:
    'Portal eksklusif investor PT Askara Indonesia Perkasa untuk memantau portofolio investasi, progress proyek, return, dan kompensasi.',
  robots: { index: false, follow: false },
}

export default function InvestmentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
