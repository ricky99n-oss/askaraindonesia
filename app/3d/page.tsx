import type { Metadata } from 'next'
import Tour3DViewerClient from '@/components/tour3d/Tour3DViewerClient'

export const metadata: Metadata = {
  title: '3D Interactive House Tour — Edukasi PKL | Askara Indonesia',
  description:
    'Eksplorasi arsitektur & teknik sipil 3D fotorealistis bergaya game untuk pembelajaran interaktif PKL Teknik Sipil & Arsitektur oleh PT Askara Indonesia Perkasa.',
}

export default function Tour3DPage() {
  return <Tour3DViewerClient />
}
