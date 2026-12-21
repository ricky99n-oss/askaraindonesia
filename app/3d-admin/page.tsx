import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getAuthenticatedAdmin3D } from '@/lib/tour3d/auth'
import Admin3DDashboardClient from '@/components/tour3d/Admin3DDashboardClient'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Dashboard 3D Tour Admin | Askara Indonesia',
  description:
    'Manajemen model 3D (.glb), pencahayaan HDRI, dan Visual 3D Hotspot Editor untuk Edukasi PKL Teknik Sipil & Arsitektur.',
  robots: { index: false, follow: false },
}

export default async function Admin3DPage() {
  const admin = await getAuthenticatedAdmin3D()
  if (!admin) {
    redirect('/3d-admin/login')
  }
  return <Admin3DDashboardClient initialAdmin={admin} />
}
