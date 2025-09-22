// src/app/admin/dashboard/candidates/[id]/page.tsx
'use client'

import React from 'react'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import ClientCandidateProfile from '@/app/components/ClientCandidateProfile'

// Shim the prop type to include companyScope while your component file catches up.
const ClientCandidateProfileShim = ClientCandidateProfile as React.ComponentType<{
  candidateId: string
  companyScope?: number
}>

export default function ClientCandidateProfilePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [companyId, setCompanyId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        setLoading(true)
        setErr(null)

        // Auth
        const { data: u } = await supabase.auth.getUser()
        const user = u?.user
        if (!user) {
          router.replace('/login?next=/admin/dashboard/welcome')
          return
        }

        // Tenant scope
        const { data: cm, error: e } = await supabase
          .from('client_members')
          .select('getro_company_id')
          .eq('user_id', user.id)
          .maybeSingle()
        if (e) throw e
        if (!active) return

        if (!cm?.getro_company_id) {
          router.replace('/onboarding')
          return
        }

        setCompanyId(Number(cm.getro_company_id))
      } catch (e: any) {
        if (active) setErr(e?.message || 'Failed to load access context.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [router])

  if (!id) {
    return <div className="p-6 text-rose-700">Missing candidate id.</div>
  }

  if (loading) return <div className="p-6">Loading…</div>
  if (err) return <div className="p-6 text-rose-700">{err}</div>
  if (!companyId) return null

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-50 to-white text-slate-900">
      <div className="max-w-6xl mx-auto px-4 py-6">
        <ClientCandidateProfileShim
          candidateId={String(id)}
          companyScope={companyId}
        />
      </div>
    </main>
  )
}
