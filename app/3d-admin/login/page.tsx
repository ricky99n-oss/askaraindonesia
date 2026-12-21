import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getAuthenticatedAdmin3D } from '@/lib/tour3d/auth'
import Admin3DLoginClient from '@/components/tour3d/Admin3DLoginClient'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Login Admin 3D Tour | Askara Indonesia',
  description: 'Portal autentikasi administrator 3D House Tour Edukasi PKL Askara Indonesia.',
  robots: { index: false, follow: false },
}

export default async function Admin3DLoginPage() {
  const admin = await getAuthenticatedAdmin3D()
  if (admin) {
    redirect('/3d-admin')
  }
  return <Admin3DLoginClient />
}
