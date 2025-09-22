// src/app/onboarding/page.tsx
'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

type Company = { id: number; name: string }

export default function OnboardingPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Stepper: 1 = company, 2 = profile
  const [step, setStep] = useState<1 | 2>(1)

  // Auth/session
  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string>('') // current auth email

  // Step 1: company selection
  const [companyQuery, setCompanyQuery] = useState('')
  const [companies, setCompanies] = useState<Company[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null)

  // Step 2: profile fields
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState('')
  const [workEmail, setWorkEmail] = useState('')

  // UI
  const [err, setErr] = useState<string | null>(null)

  const emailInvalid = useMemo(() => {
    if (!workEmail) return false
    return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail)
  }, [workEmail])

  // ------------------------------
  // Boot: get user + prefill mapping/profile (pull from client_members, then fall back to Auth metadata)
  // ------------------------------
  useEffect(() => {
    let mounted = true
    ;(async () => {
      setLoading(true)
      setErr(null)
      try {
        const { data: auth } = await supabase.auth.getUser()
        const u = auth?.user
        if (!u) {
          router.replace('/login?next=/onboarding')
          return
        }
        if (!mounted) return

        setUserId(u.id)
        setUserEmail(u.email ?? '')

        // 1) Try to prefill from client_members
        const { data: map } = await supabase
          .from('client_members')
          .select('getro_company_id, full_name, role, work_email')
          .eq('user_id', u.id)
          .maybeSingle()

        if (map) {
          if (map.getro_company_id) setSelectedCompanyId(Number(map.getro_company_id))
          if (map.full_name) setFullName(map.full_name)
          if (map.role) setRole(map.role)
          if (map.work_email) {
            setWorkEmail(map.work_email)
            setUserEmail(map.work_email) // treat as canonical for change detection
          }
        }

        // 2) Fall back to Auth metadata if client_members fields are empty
        const metaFull = (u.user_metadata?.full_name as string) || ''
        const metaRole = (u.user_metadata?.role as string) || ''
        const metaEmail = u.email ?? ''

        if (!map?.full_name && metaFull && !fullName) setFullName(metaFull)
        if (!map?.role && metaRole && !role) setRole(metaRole)
        if (!map?.work_email && metaEmail && !workEmail) {
          setWorkEmail(metaEmail)
          setUserEmail(metaEmail)
        }

        // 3) If they already have company + profile, skip to dashboard
        if (
          (map?.getro_company_id ?? selectedCompanyId) &&
          ((map?.full_name || metaFull) && (map?.role || metaRole) && (map?.work_email || metaEmail))
        ) {
          router.replace('/client/dashboard/welcome')
          return
        }

        // If company already chosen, jump to step 2
        if (map?.getro_company_id) setStep(2)
      } catch (e: any) {
        console.error(e)
        setErr('Could not load your onboarding data.')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [router]) // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------
  // Fetch companies (simple search)
  // ------------------------------
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        let q = supabase.from('getro_companies').select('id,name').order('name').limit(50)
        if (companyQuery.trim()) {
          q = q.ilike('name', `%${companyQuery.trim()}%`)
        }
        const { data, error } = await q
        if (error) throw error
        if (!active) return
        setCompanies(data ?? [])
      } catch (e) {
        console.error('load companies error', e)
        if (active) setCompanies([])
      }
    })()
    return () => {
      active = false
    }
  }, [companyQuery])

  // ------------------------------
  // Actions
  // ------------------------------
  const saveCompany = async () => {
    if (!userId) return
    if (!selectedCompanyId) {
      setErr('Please select a company.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      // Upsert mapping; if user already typed profile fields, include them so they persist
      const payload: any = {
        user_id: userId,
        getro_company_id: selectedCompanyId,
      }
      if (fullName.trim()) payload.full_name = fullName.trim()
      if (role.trim()) payload.role = role.trim()
      if (workEmail.trim()) payload.work_email = workEmail.trim()

      const { error } = await supabase.from('client_members').upsert(payload, { onConflict: 'user_id' })
      if (error) throw error

      setStep(2)
    } catch (e: any) {
      console.error(e)
      setErr(e?.message || 'Could not save company selection.')
    } finally {
      setSaving(false)
    }
  }

  const saveProfile = async () => {
    if (!userId) return
    if (!fullName.trim()) return setErr('Please enter your name.')
    if (!role.trim()) return setErr('Please enter your role.')
    if (!workEmail.trim() || emailInvalid) return setErr('Enter a valid work email.')

    setSaving(true)
    setErr(null)
    try {
      // 1) Update Auth metadata (and email if changed)
      {
        const nextEmail = workEmail.trim()
        const update: { data: Record<string, any>; email?: string } = {
          data: { full_name: fullName.trim(), role: role.trim() },
        }
        if (nextEmail !== userEmail) update.email = nextEmail
        const { error: mdErr } = await supabase.auth.updateUser(update)
        if (mdErr) throw mdErr
      }

      // 2) Upsert to client_members (canonical tenant-linked profile)
      {
        const payload: any = {
          user_id: userId,
          full_name: fullName.trim(),
          role: role.trim(),
          work_email: workEmail.trim(),
        }
        if (selectedCompanyId) payload.getro_company_id = selectedCompanyId

        const { error: cmErr } = await supabase
          .from('client_members')
          .upsert(payload, { onConflict: 'user_id' })
        if (cmErr) throw cmErr
      }

      // 3) Done → dashboard
      router.replace('/client/dashboard')
    } catch (e: any) {
      console.error(e)
      setErr(e?.message || 'Could not save your profile.')
    } finally {
      setSaving(false)
    }
  }

  // ------------------------------
  // UI
  // ------------------------------
  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center bg-gradient-to-br from-rose-50 to-white text-gray-900">
        <div className="rounded-xl border bg-white/80 backdrop-blur p-6 shadow-sm">Loading…</div>
      </main>
    )
  }

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-gradient-to-br from-rose-50 to-white text-gray-900">
      {/* Left: form card */}
      <section className="relative flex items-center justify-center p-6 sm:p-8 lg:p-12">
        {/* background accents like login */}
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-pink-200/30 blur-3xl" />
          <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-fuchsia-200/30 blur-3xl" />
        </div>

        <div className="w-full max-w-xl">
          {/* Brand */}
          <div className="mb-8 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e05f84] text-white font-bold">
              Z
            </div>
            <div>
              <div className="text-xl font-semibold">Zigg Client</div>
              <div className="text-xs text-gray-600">AI Recruiter Platform</div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white/80 backdrop-blur-sm shadow-sm p-6 sm:p-7">
            {/* Stepper */}
            <div className="mb-6 flex items-center gap-3 text-sm">
              <StepDot active={step === 1} done={step > 1}>Company</StepDot>
              <span className="text-gray-400">—</span>
              <StepDot active={step === 2} done={false}>Profile</StepDot>
            </div>

            {step === 1 ? (
              <>
                <h1 className="text-2xl font-semibold">Choose your company</h1>
                <p className="mt-1 text-sm text-gray-600">
                  Link your account to your organization so you only see your own data.
                </p>

                <div className="mt-6 space-y-3">
                  <input
                    value={companyQuery}
                    onChange={(e) => setCompanyQuery(e.target.value)}
                    placeholder="Search companies…"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-200"
                  />
                  <div className="max-h-64 overflow-auto rounded-lg border">
                    <ul>
                      {companies.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedCompanyId(c.id)}
                            className={[
                              'w-full text-left px-3 py-2 text-sm hover:bg-gray-50',
                              selectedCompanyId === c.id ? 'bg-pink-50' : ''
                            ].join(' ')}
                          >
                            {c.name} <span className="text-xs text-gray-500">&nbsp;#{c.id}</span>
                          </button>
                        </li>
                      ))}
                      {companies.length === 0 && (
                        <li className="px-3 py-2 text-sm text-gray-600">No results</li>
                      )}
                    </ul>
                  </div>
                </div>

                {err && (
                  <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                    {err}
                  </div>
                )}

                <div className="mt-6 flex items-center justify-end gap-2">
                  <button
                    onClick={saveCompany}
                    disabled={saving || !selectedCompanyId}
                    className="rounded-lg bg-[#e05f84] px-4 py-2.5 text-white text-sm font-semibold shadow-sm transition hover:bg-pink-700 disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Continue'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-semibold">Tell us about you</h1>
                <p className="mt-1 text-sm text-gray-600">
                  We’ll use this to personalize your workspace and emails.
                </p>

                <form
                  className="mt-6 space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    saveProfile()
                  }}
                >
                  <div>
                    <label className="block text-sm font-medium">Full name</label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-200"
                      placeholder="Jane Doe"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium">Role</label>
                    <input
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-200"
                      placeholder="Hiring Manager"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium">Work email</label>
                    <input
                      type="email"
                      value={workEmail}
                      onChange={(e) => setWorkEmail(e.target.value)}
                      className={[
                        'mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2',
                        emailInvalid
                          ? 'border-red-300 focus:ring-red-200'
                          : 'border-gray-300 focus:ring-pink-200'
                      ].join(' ')}
                      placeholder="you@company.com"
                    />
                    <p className="mt-1 text-[11px] text-gray-600">
                      If this differs from your login email, we’ll update your account email (you may need to re-verify).
                    </p>
                    {emailInvalid && (
                      <p className="mt-1 text-xs text-rose-700">Enter a valid email.</p>
                    )}
                  </div>

                  {err && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                      {err}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="rounded-lg px-3 py-2 text-sm border hover:bg-gray-50"
                      disabled={saving}
                    >
                      Back
                    </button>

                    <button
                      type="submit"
                      disabled={saving || !fullName.trim() || !role.trim() || !workEmail.trim() || emailInvalid}
                      className="rounded-lg bg-[#e05f84] px-4 py-2.5 text-white text-sm font-semibold shadow-sm transition hover:bg-pink-700 disabled:opacity-60"
                    >
                      {saving ? 'Saving…' : 'Finish'}
                    </button>
                  </div>
                </form>
              </>
            )}

            {/* Fine print */}
            <p className="mt-6 text-[11px] leading-5 text-gray-500">
              By continuing you agree to our Terms and acknowledge our Privacy Policy.
            </p>
          </div>
        </div>
      </section>

      {/* Right: hero image (same style as login) */}
      <section className="hidden lg:block relative">
        <div className="absolute inset-0">
          <img
            src="/images/hero1.png"
            alt="Join high-growth startups"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-black/0" />
        </div>
      </section>
    </main>
  )
}

function StepDot({
  active,
  done,
  children,
}: {
  active?: boolean
  done?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={[
          'h-5 w-5 rounded-full grid place-items-center text-[11px]',
          done ? 'bg-green-500 text-white' : active ? 'bg-[#e05f84] text-white' : 'bg-gray-200 text-gray-700',
        ].join(' ')}
      >
        {done ? '✓' : '•'}
      </span>
      <span className={active ? 'font-medium text-gray-900' : 'text-gray-600'}>{children}</span>
    </div>
  )
}
