'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'

type Submission = {
  id: string | number
  candidate_id: string | number | null
  getro_company_id: number
  getro_job_id: number | null
  interview_id: string | number | null
  submitted_at: string | null
}

type Candidate = {
  id: string | number
  first_name: string | null
  last_name: string | null
  title: string | null
  personal_email: string | null
}

type Job = { id: number; title: string | null }

type TranscriptRow = {
  transcript_text: string | null
  summary?: string | null
  recording_url?: string | null
  created_at?: string | null
  provider?: string | null
}

/* ============ Tiny helpers ============ */
const fmtDateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '—')
const nameOf = (c?: Candidate) => ((`${c?.first_name ?? ''} ${c?.last_name ?? ''}`).trim() || 'Unknown')
const toISODate = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}
const initials = (c?: Candidate) =>
  c ? `${(c.first_name?.[0] || '').toUpperCase()}${(c.last_name?.[0] || '').toUpperCase()}` || '•' : '•'

/* Virtualized text viewer for long transcripts (no deps) */
function VirtualizedPre({
  text,
  height = 256,
  lineHeight = 20,
  overscan = 40,
}: {
  text: string
  height?: number
  lineHeight?: number
  overscan?: number
}) {
  const [scrollTop, setScrollTop] = useState(0)
  const lines = useMemo(() => text.split(/\r?\n/), [text])
  const totalHeight = lines.length * lineHeight

  if (lines.length * lineHeight <= height + overscan * lineHeight) {
    return (
      <pre
        className="max-h-64 overflow-auto text-xs leading-relaxed whitespace-pre-wrap break-words p-3"
        style={{ lineHeight: `${lineHeight}px` }}
      >
        {text}
      </pre>
    )
  }

  const startIndex = Math.max(0, Math.floor(scrollTop / lineHeight) - overscan)
  const viewLines = Math.ceil(height / lineHeight) + overscan * 2
  const endIndex = Math.min(lines.length, startIndex + viewLines)
  const offsetY = startIndex * lineHeight

  return (
    <div
      className="rounded border bg-white text-slate-800 text-xs overflow-auto"
      style={{ height }}
      onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <pre
          className="absolute left-0 right-0 p-3 whitespace-pre-wrap break-words"
          style={{ top: offsetY, lineHeight: `${lineHeight}px` }}
        >
          {lines.slice(startIndex, endIndex).join('\n')}
        </pre>
      </div>
    </div>
  )
}

/* ============ Component ============ */
export default function ClientCompanySubmissions() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [companyId, setCompanyId] = useState<number | null>(null)

  const [subs, setSubs] = useState<Submission[]>([])
  const [candMap, setCandMap] = useState<Record<string | number, Candidate>>({})
  const [jobMap, setJobMap] = useState<Record<number, Job>>({})

  // Modal state
  const [openId, setOpenId] = useState<string | number | null>(null)
  const [modalLoading, setModalLoading] = useState(false)
  const [modalCandidate, setModalCandidate] = useState<Candidate | null>(null)
  const [modalTranscripts, setModalTranscripts] = useState<TranscriptRow[]>([])
  const [modalError, setModalError] = useState<string | null>(null)

  // Global quick search + per-column filters
  const [query, setQuery] = useState('')
  const [candFilter, setCandFilter] = useState('')
  const [jobFilter, setJobFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('') // yyyy-mm-dd
  const [dateTo, setDateTo] = useState('')     // yyyy-mm-dd
  const [idFilter, setIdFilter] = useState('')

  // Pagination
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const { data: userRes } = await supabase.auth.getUser()
        const user = userRes?.user
        if (!user) { setError('Not signed in.'); return }

        const { data: map, error: mapErr } = await supabase
          .from('client_members')
          .select('getro_company_id')
          .eq('user_id', user.id)
          .maybeSingle()
        if (mapErr) throw mapErr
        if (!map?.getro_company_id) { setError('Your account is not linked to a company yet.'); return }

        if (!active) return
        setCompanyId(Number(map.getro_company_id))

        const { data: subRows, error: subErr } = await supabase
          .from('submissions')
          .select('id, candidate_id, getro_company_id, getro_job_id, interview_id, submitted_at')
          .eq('getro_company_id', map.getro_company_id)
          .order('submitted_at', { ascending: false })
        if (subErr) throw subErr
        if (!active) return
        const rows = (subRows ?? []) as Submission[]
        setSubs(rows)

        const candIds = Array.from(new Set(rows.map(s => s.candidate_id).filter(Boolean) as Array<string | number>))
        const jobIds  = Array.from(new Set(rows.map(s => s.getro_job_id).filter(Boolean) as number[]))

        const [candRes, jobRes] = await Promise.all([
          candIds.length
            ? supabase.from('candidates').select('id, first_name, last_name, title, personal_email').in('id', candIds)
            : Promise.resolve({ data: [] as Candidate[], error: null }),
          jobIds.length
            ? supabase.from('getro_jobs').select('id, title').in('id', jobIds)
            : Promise.resolve({ data: [] as Job[], error: null }),
        ])
        if (!active) return
        if (candRes.error) throw candRes.error
        if (jobRes.error) throw jobRes.error

        setCandMap(Object.fromEntries((candRes.data ?? []).map(c => [c.id, c])))
        setJobMap(Object.fromEntries((jobRes.data ?? []).map(j => [j.id, j])))
      } catch (e: any) {
        console.error(e)
        if (active) setError(e?.message || 'Failed to load submissions.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  const openDetails = async (submission: Submission) => {
    setOpenId(submission.id)
    setModalLoading(true)
    setModalError(null)
    setModalCandidate(null)
    setModalTranscripts([])

    try {
      const cached = submission.candidate_id != null ? candMap[submission.candidate_id] : null
      if (cached) setModalCandidate(cached)
      else if (submission.candidate_id != null) {
        const { data, error } = await supabase
          .from('candidates')
          .select('id, first_name, last_name, title, personal_email')
          .eq('id', submission.candidate_id)
          .maybeSingle()
        if (error) throw error
        if (data) setModalCandidate(data as Candidate)
      }

      if (submission.interview_id != null) {
        const { data: tx, error: tErr } = await supabase
          .from('interview_transcripts')
          .select('transcript_text, summary, recording_url, created_at, provider')
          .eq('interview_id', submission.interview_id)
          .order('created_at', { ascending: true })
        if (tErr) throw tErr
        setModalTranscripts((tx ?? []) as TranscriptRow[])
      } else {
        setModalTranscripts([])
      }
    } catch (e: any) {
      console.error(e)
      setModalError(e?.message || 'Failed to load details.')
    } finally {
      setModalLoading(false)
    }
  }

  const closeDetails = () => {
    setOpenId(null)
    setModalCandidate(null)
    setModalTranscripts([])
    setModalError(null)
  }

  useEffect(() => {
    if (openId == null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDetails() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId])

  // Filters + search
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const candQ = candFilter.trim().toLowerCase()
    const jobQ = jobFilter.trim().toLowerCase()
    const idQ = idFilter.trim().toLowerCase()
    const from = dateFrom ? new Date(dateFrom + 'T00:00:00Z').getTime() : NaN
    const to   = dateTo   ? new Date(dateTo   + 'T23:59:59Z').getTime() : NaN

    return subs.filter((s) => {
      const cand = s.candidate_id != null ? candMap[s.candidate_id] : undefined
      const name = cand ? `${cand.first_name ?? ''} ${cand.last_name ?? ''}`.toLowerCase().trim() : ''
      const job  = s.getro_job_id ? (jobMap[s.getro_job_id]?.title?.toLowerCase() ?? '') : ''
      const idStr = String(s.id).toLowerCase()

      const passGlobal = !q || name.includes(q) || job.includes(q) || idStr.includes(q)
      const passCand = !candQ || name.includes(candQ)
      const passJob  = !jobQ || job.includes(jobQ)
      const passId   = !idQ || idStr.includes(idQ)

      const ts = s.submitted_at ? new Date(s.submitted_at).getTime() : NaN
      const passFrom = Number.isNaN(from) || (!Number.isNaN(ts) && ts >= from)
      const passTo   = Number.isNaN(to)   || (!Number.isNaN(ts) && ts <= to)

      return passGlobal && passCand && passJob && passId && passFrom && passTo
    })
  }, [subs, candMap, jobMap, query, candFilter, jobFilter, idFilter, dateFrom, dateTo])

  useEffect(() => { setPage(1) }, [query, candFilter, jobFilter, idFilter, dateFrom, dateTo, pageSize])

  // Pagination
  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const pageClamped = Math.max(1, Math.min(page, totalPages))
  const start = (pageClamped - 1) * pageSize
  const end = start + pageSize
  const pageRows = filtered.slice(start, end)

  /* ---------- UI states ---------- */
  if (loading) {
    return (
      <div className="p-6 text-slate-900">
        <div className="animate-pulse rounded-2xl border bg-white p-4 shadow-sm">
          Loading submissions…
        </div>
      </div>
    )
  }
  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</div>
      </div>
    )
  }
  if (!companyId) {
    return (
      <div className="p-6">
        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          Your account isn’t linked to a company yet.
        </div>
      </div>
    )
  }

  const headerCells = [
    { key: 'cand',    text: 'Candidate',     className: 'px-4 py-2' },
    { key: 'job',     text: 'Job',           className: 'px-4 py-2' },
    { key: 'date',    text: 'Submitted',     className: 'px-4 py-2 text-right' },
    { key: 'id',      text: 'Submission ID', className: 'px-4 py-2 text-right' },
    { key: 'actions', text: 'Actions',       className: 'px-4 py-2' },
  ] as const

  return (
    <div className="p-6 text-slate-900">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Submissions</h1>
        <span className="text-sm text-slate-600">Company #{companyId}</span>
        <div className="ml-auto" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Quick search (name, job, ID)…"
          className="w-full sm:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-200"
        />
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-600">Rows:</label>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1 text-sm"
          >
            {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>

      {/* List */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="max-h-[70vh] overflow-auto [--th:theme(colors.slate.50)]">
          <table className="w-full text-left text-sm border-separate border-spacing-0">
            <thead className="bg-[--th] sticky top-0 z-10 shadow-[0_1px_0_0_theme(colors.slate.200)]">
              <tr>
                {headerCells.map(h => (
                  <th key={h.key} className={h.className}>{h.text}</th>
                ))}
              </tr>
              {/* Column filter row (kept) */}
              <tr className="border-t text-xs bg-slate-50/70">
                <th className="px-4 py-2">
                  <input
                    value={candFilter}
                    onChange={(e) => setCandFilter(e.target.value)}
                    placeholder="Filter candidate…"
                    className="w-full rounded-md border border-slate-300 px-2 py-1"
                  />
                </th>
                <th className="px-4 py-2">
                  <input
                    value={jobFilter}
                    onChange={(e) => setJobFilter(e.target.value)}
                    placeholder="Filter job…"
                    className="w-full rounded-md border border-slate-300 px-2 py-1"
                  />
                </th>
                <th className="px-4 py-2">
                  <div className="flex items-center justify-end gap-1">
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="rounded-md border border-slate-300 px-2 py-1 w-[9.5rem]"
                      placeholder="From"
                      max={dateTo || undefined}
                    />
                    <span className="text-slate-400">–</span>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="rounded-md border border-slate-300 px-2 py-1 w-[9.5rem]"
                      placeholder="To"
                      min={dateFrom || undefined}
                    />
                  </div>
                </th>
                <th className="px-4 py-2">
                  <input
                    value={idFilter}
                    onChange={(e) => setIdFilter(e.target.value)}
                    placeholder="Filter ID…"
                    className="w-full rounded-md border border-slate-300 px-2 py-1 text-right"
                  />
                </th>
                <th className="px-4 py-2">
                  <button
                    className="text-xs rounded border px-2 py-1 hover:bg-slate-50"
                    onClick={() => { setCandFilter(''); setJobFilter(''); setDateFrom(''); setDateTo(''); setIdFilter(''); setQuery('') }}
                    title="Clear all filters"
                  >
                    Clear
                  </button>
                </th>
              </tr>
            </thead>

            <tbody className="[&>tr:nth-child(even)]:bg-slate-50/30">
              {pageRows.map((s) => {
                const cand = s.candidate_id != null ? candMap[s.candidate_id] : undefined
                const job  = s.getro_job_id ? jobMap[s.getro_job_id] : undefined
                const candidateIdStr = s.candidate_id != null ? String(s.candidate_id) : null

                return (
                  <tr key={String(s.id)} className="border-t hover:bg-slate-50/80 focus-within:bg-slate-50/90 outline-none">
                    {/* Candidate (avatar + name + title) */}
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-pink-100 text-pink-700 text-xs font-semibold">
                          {initials(cand)}
                        </span>
                        <div className="min-w-0">
                          <button
                            className="text-[#e05f84] hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-pink-200 rounded"
                            onClick={() => openDetails(s)}
                            title="Quick view & transcripts"
                          >
                            <span className="truncate">{nameOf(cand)}</span>
                          </button>
                          {cand?.title && (
                            <div className="text-[11px] text-slate-600 truncate">{cand.title}</div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Job (truncate to avoid layout blow-up) */}
                    <td className="px-4 py-2">
                      <div className="max-w-[34ch] truncate" title={job?.title || (s.getro_job_id ? `Job #${s.getro_job_id}` : '')}>
                        {job?.title || (s.getro_job_id ? `Job #${s.getro_job_id}` : '—')}
                      </div>
                    </td>

                    {/* Submitted (right, tabular) */}
                    <td className="px-4 py-2 text-right tabular-nums">
                      {s.submitted_at ? (
                        <>
                          <div>{fmtDateTime(s.submitted_at)}</div>
                          <div className="text-[10px] text-slate-500">{toISODate(s.submitted_at)}</div>
                        </>
                      ) : '—'}
                    </td>

                    {/* ID (right, mono) */}
                    <td className="px-4 py-2 text-slate-600 text-right font-mono">#{String(s.id)}</td>

                    {/* Actions (gradient button kept) */}
                    <td className="px-4 py-2">
                      {candidateIdStr ? (
                        <Link
                          href={`/admin/dashboard/candidates/${encodeURIComponent(candidateIdStr)}`}
                          className="group inline-block focus:outline-none"
                          title="Open full candidate profile (admin)"
                        >
                          <span className="inline-flex rounded-lg p-[1px] bg-gradient-to-r from-[#e05f84] to-white">
                            <span className="inline-flex items-center rounded-lg bg-white px-3 py-1.5 text-[#e05f84] transition-colors hover:bg-[#ffe6ee] focus-visible:ring-2 focus-visible:ring-pink-200">
                              View profile
                            </span>
                          </span>
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}

              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={headerCells.length} className="px-4 py-12 text-center">
                    <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                      <span className="h-2 w-2 rounded-full bg-[#e05f84] animate-pulse" />
                      <span className="text-slate-600 text-sm">No submissions match your filters.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination footer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="text-slate-600">
          Showing <span className="font-medium">{total === 0 ? 0 : start + 1}</span>–<span className="font-medium">{Math.min(end, total)}</span> of <span className="font-medium">{total}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="rounded border px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50"
            onClick={() => setPage(1)}
            disabled={pageClamped === 1}
          >
            « First
          </button>
          <button
            className="rounded border px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={pageClamped === 1}
          >
            ‹ Prev
          </button>
          <span className="px-2">Page {pageClamped} / {totalPages}</span>
          <button
            className="rounded border px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50"
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={pageClamped === totalPages}
          >
            Next ›
          </button>
          <button
            className="rounded border px-3 py-1.5 hover:bg-slate-50 disabled={pageClamped===totalPages}"
            onClick={() => setPage(totalPages)}
            disabled={pageClamped === totalPages}
          >
            Last »
          </button>
        </div>
      </div>

      {/* Modal (unchanged logic) */}
      {openId != null && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-dialog-panel]')) return
            closeDetails()
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            data-dialog-panel
            className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="text-lg font-semibold">Candidate details</h3>
              <button
                onClick={closeDetails}
                className="rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50"
                aria-label="Close modal"
              >
                Close
              </button>
            </div>

            <div className="p-6 space-y-6">
              {modalLoading ? (
                <div className="rounded-xl border p-4 animate-pulse">Loading…</div>
              ) : modalError ? (
                <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800 text-sm">
                  {modalError}
                </div>
              ) : (
                <>
                  {/* Profile */}
                  <div className="rounded-xl border border-slate-200 p-4 bg-white shadow-sm">
                    <h4 className="text-sm font-semibold mb-2">Profile</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                      <div>
                        <div className="text-slate-600">Name</div>
                        <div className="font-medium">
                          {nameOf(modalCandidate || undefined)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-600">Title</div>
                        <div className="font-medium">{modalCandidate?.title || '—'}</div>
                      </div>
                      <div className="sm:col-span-2">
                        <div className="text-slate-600">Email</div>
                        <div className="font-medium text-blue-700 break-all">
                          {modalCandidate?.personal_email || '—'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Transcripts */}
                  <div className="rounded-xl border border-slate-200 p-4 bg-white shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-semibold">Transcripts</h4>
                      <span className="text-xs text-slate-600">
                        {modalTranscripts.length} file{modalTranscripts.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {modalTranscripts.length ? (
                      <ul className="space-y-3">
                        {modalTranscripts.map((t, idx) => {
                          const header = [
                            t.provider || 'Transcript',
                            t.created_at ? `• ${fmtDateTime(t.created_at)}` : '',
                          ].filter(Boolean).join(' ')
                          return (
                            <li key={idx} className="rounded-lg border overflow-hidden">
                              <div className="px-3 py-1.5 bg-slate-50 text-xs text-slate-700 flex items-center justify-between">
                                <span className="truncate">{header}</span>
                                {t.recording_url && (
                                  <a
                                    href={t.recording_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] px-2 py-0.5 rounded border hover:bg-white"
                                    onClick={(e) => e.stopPropagation()}
                                    title="Open audio"
                                  >
                                    Open audio
                                  </a>
                                )}
                              </div>
                              {t.summary && (
                                <div className="px-3 py-2 text-[13px] font-medium text-slate-800">
                                  {t.summary}
                                </div>
                              )}
                              {t.transcript_text ? (
                                <VirtualizedPre text={t.transcript_text} height={256} lineHeight={20} overscan={40} />
                              ) : (
                                <div className="p-3 text-xs text-slate-600">No text available.</div>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-slate-700">No transcripts found for this submission.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
