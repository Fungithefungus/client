// app/admin/dashboard/submissions/page.tsx
import { redirect } from 'next/navigation'
import { getServerSupabase } from '@/lib/supabaseServer'
import AdminSubmissionsClient from './AdminSubmissionsClient'

export default async function AdminSubmissionsPage() {
  const supabase = await getServerSupabase()

  // 1) Auth via cookies (RLS-aware)
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login?next=/admin/dashboard/submissions')
  }

  // 2) Their company mapping
  const { data: cm, error: eCM } = await supabase
    .from('client_members')
    .select('getro_company_id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (eCM) throw new Error(eCM.message)

  if (!cm?.getro_company_id) {
    // Auth present but not onboarded
    redirect('/onboarding')
  }

  // 3) Company info (name/logo)
  const { data: co, error: eCo } = await supabase
    .from('getro_companies')
    .select('name, logo_url')
    .eq('id', cm.getro_company_id)
    .maybeSingle()
  if (eCo) throw new Error(eCo.message)

  const companyName = co?.name ?? 'Your Company'
  const logoUrl = co?.logo_url ?? null

  return (
    <AdminSubmissionsClient
      companyName={companyName}
      logoUrl={logoUrl}
    />
  )
}

