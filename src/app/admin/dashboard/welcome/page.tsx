// app/welcome/page.tsx
import { redirect } from 'next/navigation'
import { getServerSupabase } from '@/lib/supabaseServer'
import WelcomeClient from './WelcomeClient'

type ClientMember = {
  user_id: string
  getro_company_id: number | null
  full_name: string | null
  role: string | null
  work_email: string | null
}

type GetroCompany = {
  id: number
  name: string | null
  logo_url?: string | null
}

export default async function WelcomePage() {
  const supabase = await getServerSupabase()

  // Auth via cookies (RLS-aware)
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    // Middleware should already prevent this, but this is a safe fallback
    redirect('/login?next=/welcome')
  }

  // Client member
  const { data: cm, error: eCM } = await supabase
    .from('client_members')
    .select('user_id, getro_company_id, full_name, role, work_email')
    .eq('user_id', user.id)
    .maybeSingle()

  if (eCM) {
    // You can render an error page instead if you prefer
    throw new Error(eCM.message)
  }

  if (!cm || !cm.getro_company_id) {
    // Auth is present but onboarding incomplete
    redirect('/onboarding')
  }

  // Company
  const { data: co, error: eCo } = await supabase
    .from('getro_companies')
    .select('id, name, logo_url')
    .eq('id', cm.getro_company_id)
    .maybeSingle()
  if (eCo) throw new Error(eCo.message)

  // Submissions count for this company
  const { count, error: eCount } = await supabase
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('getro_company_id', cm.getro_company_id)
  if (eCount) throw new Error(eCount.message)

  return (
    <WelcomeClient
      userEmail={user.email ?? null}
      member={cm as ClientMember}
      company={(co ?? null) as GetroCompany | null}
      submissionCount={count ?? 0}
    />
  )
}




