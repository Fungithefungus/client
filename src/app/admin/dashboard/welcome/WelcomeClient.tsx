'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'
import ClientCompanySubmissions from '@/app/components/ClientCompanySubmissions'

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

/* ========= Small UI helpers ========= */
function classNames(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(' ')
}

function initialsFromName(name?: string | null) {
  if (!name) return '—'
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map(p => p[0]?.toUpperCase() || '').join('') || '—'
}

function CompanyAvatar({
  name,
  src,
  size = 40,
  rounded = 'rounded-xl',
}: {
  name?: string | null
  src?: string | null
  size?: number
  rounded?: string
}) {
  const [broken, setBroken] = useState(false)
  const initials = useMemo(() => initialsFromName(name), [name])
  const dimensionStyle = { width: size, height: size }

  if (!src || broken) {
    return (
      <div
        className={classNames('grid place-items-center bg-[#e05f84] text-white font-semibold', rounded)}
        style={dimensionStyle}
        aria-label={name || 'Company'}
        title={name || 'Company'}
      >
        {initials}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={name || 'Company logo'}
      className={classNames('object-cover', rounded)}
      style={dimensionStyle}
      onError={() => setBroken(true)}
    />
  )
}

function StatCard({
  label,
  value,
  small = false,
}: {
  label: string
  value: string | number
  small?: boolean
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={classNames('mt-1 font-semibold', small ? 'text-base' : 'text-2xl')}>{value}</div>
    </div>
  )
}

export default function WelcomeClient({
  userEmail,
  member,
  company,
  submissionCount,
}: {
  userEmail: string | null
  member: ClientMember
  company: GetroCompany | null
  submissionCount: number
}) {
  const router = useRouter()

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut()
    } finally {
      router.push('/login')
    }
  }

  // Greeting + fallbacks
  const firstName = (member?.full_name || userEmail || 'There').split(' ')[0]
  const companyName = company?.name || 'your company'
  const logo = company?.logo_url || null

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-white text-slate-900">
      {/* Header */}
      <header className="flex items-center justify-between px-6 md:px-8 py-4 border-b border-white/60 bg-white/70 backdrop-blur">
        <div className="flex items-center gap-3">
          <CompanyAvatar name={companyName} src={logo} size={40} />
          <div className="leading-tight">
            <div className="text-[13px] text-slate-600">Candidate Portal</div>
            <div className="text-base font-semibold">{companyName}</div>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
          title="Sign out"
        >
          Logout
        </button>
      </header>

      {/* Body */}
      <section className="px-6 md:px-8 py-10">
        <div className="max-w-5xl mx-auto">
          {/* Hero + stats */}
          <div className="relative rounded-3xl border border-slate-200 bg-white/80 backdrop-blur shadow-sm p-6 sm:p-8 overflow-hidden">
            <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-pink-200/40 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -left-20 h-56 w-56 rounded-full bg-fuchsia-200/40 blur-3xl" />

            <h1 className="text-2xl sm:text-3xl font-semibold">
              Hey {firstName}, welcome back to <span className="text-[#e05f84]">{companyName}</span>’s candidates portal.
            </h1>
            <p className="mt-2 text-sm text-slate-700">
              View candidate submissions, track progress, and collaborate with our team.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <StatCard label="Total Submissions" value={submissionCount ?? '—'} />
              <StatCard label="Your Email" value={member?.work_email || userEmail || '—'} small />
              <StatCard label="Company ID" value={member?.getro_company_id ?? '—'} small />
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="./submissions"
                className="rounded-xl bg-[#e05f84] text-white px-4 py-2.5 text-sm font-semibold shadow-sm hover:bg-pink-700"
              >
                View Submissions
              </Link>

              <Link
                href="/client/profile"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm hover:bg-slate-50"
              >
                My Profile
              </Link>
            </div>
          </div>

          <p className="mt-4 text-[11px] text-slate-500">
            Tip: bookmark this page for quick access. Your access is scoped to your organization’s data.
          </p>

          {/* Inline submissions list */}
          <div className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Your fresh candidates</h2>
              <Link href="/admin/dashboard/submissions" className="text-sm text-[#e05f84] hover:underline">
                Open full view
              </Link>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white/80 backdrop-blur shadow-sm">
              <ClientCompanySubmissions />
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
