// src/app/components/AdminSidebar.tsx
'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { useClientCompany } from '@/hooks/useClientCompany' // ⬅️ new

type NavItem = { href: string; label: string; icon: React.ReactNode }

const nav: NavItem[] = [
  { href: '/admin/dashboard', label: 'Dashboard',  icon: <IconHome /> },
  { href: '/admin/dashboard/jobs', label: 'Jobs',  icon: <IconBriefcase /> },
  { href: '/admin/dashboard/welcome',label:'Welcome', icon: <IconBuilding />},
]

export default function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState<boolean>(false)

  // 🔐 who/where am I?
  const { loading, email, company } = useClientCompany()

  // Hydrate from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem('zigg:sidebar:collapsed')
      if (raw) setCollapsed(raw === '1')
    } catch {}
  }, [])

  // Persist + CSS var for layout spacing
  useEffect(() => {
    try {
      localStorage.setItem('zigg:sidebar:collapsed', collapsed ? '1' : '0')
    } catch {}
    const w = collapsed ? '4rem' : '16rem' // 64px / 256px
    document.documentElement.style.setProperty('--sidebar-w', w)
  }, [collapsed])

  // Keyboard toggle: Cmd/Ctrl + B
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setCollapsed(c => !c)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Helper: initials for the little avatar in footer
  const initials = (email || company?.name || 'U')
    .split('@')[0]
    .split(/[.\s_-]/)
    .filter(Boolean)
    .slice(0, 2)
    .map(s => s[0]?.toUpperCase())
    .join('') || 'U'

  return (
    <aside
      className={[
        'fixed left-0 top-0 z-30 h-screen shrink-0',
        'transition-[width] duration-200 ease-in-out',
        'bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950',
        'border-r border-white/10 text-slate-100',
        collapsed ? 'w-16' : 'w-64',
      ].join(' ')}
      aria-expanded={!collapsed}
      data-collapsed={collapsed ? '1' : '0'}
    >
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className={['flex items-center', collapsed ? 'justify-center px-2' : 'justify-between px-4', 'py-4'].join(' ')}>
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 ring-1 ring-white/10 shadow-sm overflow-hidden">
              <img
                src="/images/logo.png"
                alt="Zigg Logo"
                className="h-8 w-8 object-contain"
              />
            </div>
            {!collapsed && (
              <div className="leading-tight select-none">
                <div className="text-base font-semibold tracking-wide text-white">Zigg Admin</div>
                <div className="text-[11px] text-slate-300">AI Recruiter Platform</div>
              </div>
            )}
          </div>

          {!collapsed ? (
            <button
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-blue-400/40"
              onClick={() => setCollapsed(true)}
              title="Collapse (⌘/Ctrl+B)"
            >
              <IconCollapse />
            </button>
          ) : null}
        </div>

        {/* Divider */}
        <div className="mx-3 mb-1 h-px bg-white/10" />

        {/* Nav (scrollable) */}
        <nav className="mt-1 flex flex-1 flex-col gap-0.5 overflow-y-auto">
          {nav.map(({ href, label, icon }) => {
            const active = pathname === href || (href !== '/admin/dashboard' && pathname?.startsWith(href))
            return (
              <div key={href} className="relative group">
                <Link
                  href={href}
                  title={collapsed ? label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={[
                    'mx-2 flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition',
                    'focus:outline-none focus:ring-2 focus:ring-blue-400/40',
                    active
                      ? 'bg-white/10 text-white ring-1 ring-white/10 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white',
                    collapsed ? 'justify-center' : '',
                  ].join(' ')}
                >
                  {active && (
                    <span className="absolute -left-px top-1/2 -translate-y-1/2 h-5 w-1 rounded-r bg-blue-400" aria-hidden="true" />
                  )}
                  <span className={`grid h-5 w-5 place-items-center ${active ? 'text-white' : 'text-slate-300'}`}>{icon}</span>
                  {!collapsed && <span className="truncate">{label}</span>}
                </Link>

                {/* Tooltip in collapsed mode */}
                {collapsed && (
                  <span className="pointer-events-none absolute left-[110%] top-1/2 -translate-y-1/2 whitespace-nowrap rounded-md bg-black/80 px-2 py-1 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                    {label}
                  </span>
                )}
              </div>
            )
          })}
        </nav>

        {/* Footer — personalized account block */}
        <div className={['border-t border-white/10', collapsed ? 'px-2' : 'px-3', 'py-3'].join(' ')}>
          {collapsed ? (
            <div className="flex items-center justify-between">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-xs text-white">
                {loading ? '…' : initials}
              </div>
              <button
                aria-label="Expand sidebar"
                className="ml-2 rounded-xl p-2 text-center text-xs text-slate-300 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-blue-400/40"
                onClick={() => setCollapsed(false)}
                title="Expand (⌘/Ctrl+B)"
              >
                <IconExpand />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-sm text-white">
                {loading ? '…' : initials}
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-sm text-white">{email || '—'}</div>
                <div className="truncate text-[11px] text-slate-300">
                  {loading ? 'Loading company…' : company ? `${company.name} · #${company.id}` : 'No company linked'}
                </div>
              </div>
              <button
                onClick={async () => {
                  try { await supabase.auth.signOut() } finally { router.push('/login') }
                }}
                className="shrink-0 rounded-lg px-2 py-1 text-xs text-red-200 hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400/40"
                title="Logout"
              >
                <span className="inline-flex items-center gap-1">
                  <IconLogout /> <span>Logout</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}

/* --- inline icons --- */
function IconHome() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M3 10.5L12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-10.5z"/></svg>)}
function IconBriefcase() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/></svg>)}
function IconUsers() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>)}
function IconMic() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/></svg>)}
function IconBuilding() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M7 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2M7 11h10M7 15h10M7 19h10"/></svg>)}
function IconFlow() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="M7 6h10M5 8v6h7m7-6v6h-7"/></svg>)}
function IconMail() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>)}
function IconLogout() { return (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>)}
function IconCollapse() { return (<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 8l-4 4 4 4M16 8l4 4-4 4"/><path d="M12 4v16"/></svg>)}
function IconExpand() { return (<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 12l4-4m-4 4l4 4M20 12l-4-4m4 4l-4 4"/><path d="M12 4v16"/></svg>)}
