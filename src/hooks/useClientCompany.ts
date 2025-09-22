// src/hooks/useClientCompany.ts
'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

type Result = { loading: boolean; email?: string; company?: { id: number; name: string } | null }

export function useClientCompany(): Result {
  const [state, setState] = useState<Result>({ loading: true })

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: auth } = await supabase.auth.getUser()
      const email = auth?.user?.email
      if (!auth?.user) { setState({ loading: false, company: null }); return }

      const { data: mapping } = await supabase
        .from('client_members')
        .select('getro_company_id')
        .eq('user_id', auth.user.id)
        .maybeSingle()

      if (!mapping) { setState({ loading: false, email, company: null }); return }

      const { data: company } = await supabase
        .from('getro_companies')
        .select('id,name')
        .eq('id', mapping.getro_company_id)
        .single()

      if (!mounted) return
      setState({ loading: false, email, company: company ?? null })
    })()

    return () => { mounted = false }
  }, [])

  return state
}
