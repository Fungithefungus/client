'use client'

import Link from 'next/link'
import ClientCompanySubmissions from '@/app/components/ClientCompanySubmissions'

export default function AdminSubmissionsClient({
  companyName,
  logoUrl,
}: {
  companyName: string
  logoUrl: string | null
}) {
  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-50 to-white text-slate-900">
      {/* Top bar */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/60 bg-white/70 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e05f84] text-white font-semibold overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt="Company logo" className="h-10 w-10 object-cover" />
            ) : (
              <span>Z</span>
            )}
          </div>
          <div>
            <div className="text-lg font-semibold flex items-center gap-2">
              Submissions <span className="text-sm font-normal text-slate-600">• {companyName}</span>
            </div>
            <div className="text-xs text-slate-600">Full view</div>
          </div>
        </div>

        <Link
          href="/admin/dashboard/welcome"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          ← Back to Welcome
        </Link>
      </header>

      {/* Body */}
      <section className="px-6 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="rounded-3xl border border-slate-200 bg-white/80 backdrop-blur shadow-sm">
            <ClientCompanySubmissions />
          </div>
        </div>
      </section>
    </main>
  )
}
