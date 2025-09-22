'use client'

import { useEffect, useMemo, useRef, useState, UIEvent } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'
import {
  Mail, Linkedin, Github, Globe, AlertTriangle, TrendingUp, ArrowLeft,
  Copy as CopyIcon, StickyNote
} from 'lucide-react'

/* ===================== Types ===================== */
type Candidate = {
  id: string
  first_name: string | null
  last_name: string | null
  title: string | null
  personal_email: string | null
  linkedin: string | null
  github: string | null
  location?: string | null
  company?: string | null
  stage?: string | null
  pipeline_status?: string | null
  created_at?: string | null
  background?: string | null
  enriched?: unknown | null
  pdl_full_name?: string | null
  pdl_job_title?: string | null
  pdl_job_company_name?: string | null
  pdl_skills?: unknown | null
  pdl_experience?: unknown | null
  pdl_education?: unknown | null
  pdl_profiles?: unknown | null
}

type Interview = {
  id: string
  candidate_id: string
  job_id: string | null
  company_id: string | null
  interview_url: string | null
  status: 'pending' | 'completed' | string | null
  stage: string | null
  created_at: string | null
  started_at: string | null
  completed_at: string | null
  position: number | null
}

type Transcript = {
  id: string
  interview_id: string | null
  provider: string | null
  call_id: string | null
  recording_url: string | null
  transcript_text: string | null
  summary?: string | null
  created_at: string | null
}

type Job = {
  id: string
  title?: string | null
  required_skills?: string[] | string | null
  skills?: string[] | string | null
  tech_stack?: string[] | string | null
} | null

/* ===================== Helpers ===================== */
const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—')
const addHttp = (url?: string | null) => (!url ? '' : /^https?:\/\//i.test(url) ? url : 'https://' + url)
const hostFromUrl = (url?: string | null) => { if (!url) return ''; try { return new URL(addHttp(url)).hostname } catch { return url || '' } }
const MONTH_MS = 1000 * 60 * 60 * 24 * 30.4375

const toStringish = (v: unknown): string => {
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) {
    const parts = v.map((x: any) => (typeof x === 'string' ? x : x?.name || x?.title || x?.label || x?.value || '')).filter(Boolean)
    return parts.join(', ')
  }
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    return toStringish(o.name ?? o.title ?? o.label ?? o.value ?? '')
  }
  return ''
}

const readPath = (obj: any, path: string): string => {
  if (!obj) return ''
  const segs = path.split('.'); let cur: any = obj
  for (const s of segs) { if (cur == null) return ''; cur = cur[s] }
  return toStringish(cur)
}

const pickFirstDeep = (obj: any, keysOrPaths: string[]): string => {
  for (const k of keysOrPaths) {
    const val = k.includes('.') ? readPath(obj, k) : toStringish(obj?.[k])
    if (val) return val
  }
  return ''
}

// domain helpers for logos
const getDomainFromUrl = (url: string): string => { try { return new URL(addHttp(url)).hostname } catch { return '' } }
const extractFirstUrl = (text?: string): string => { if (!text) return ''; const m = text.match(/https?:\/\/[^\s)]+/i); return m?.[0] || '' }
const KNOWN_DOMAINS: Record<string, string> = { uplight: 'uplight.com', 'hewlett packard enterprise': 'hpe.com', hpe: 'hpe.com' }

/* ===================== Sort & Dedupe ===================== */
const asArray = (x: unknown): any[] => (Array.isArray(x) ? x : x ? [x] : [])
const parseWhen = (item: any): number => {
  const raw = pickFirstDeep(item, ['end','end_date','to','endDate']) || pickFirstDeep(item, ['start','start_date','from','startDate']) || ''
  const t = new Date(raw || 0).getTime()
  return Number.isNaN(t) ? 0 : t
}
const dedupeBy = <T,>(arr: T[], keyFn: (t: T) => string): T[] => { const m = new Map<string, T>(); for (const it of arr){ const k = keyFn(it); if (!m.has(k)) m.set(k, it)} return [...m.values()] }
const prepTimeline = (items?: unknown): any[] => {
  const arr = asArray(items)
  const norm = (s: string) => s.trim().toLowerCase()
  return dedupeBy(
    arr,
    (i) =>
      `${norm(pickFirstDeep(i, ['role','title','position','position_title','job_title','degree','degree_name','name']) || '')}|` +
      `${norm(pickFirstDeep(i, ['company','company_name','employer','organization','org','school','school_name','institution']) || '')}|` +
      `${norm(pickFirstDeep(i, ['start','start_date','from','startDate']) || '')}|` +
      `${norm(pickFirstDeep(i, ['end','end_date','to','endDate']) || '')}`
  ).sort((a, b) => parseWhen(b) - parseWhen(a))
}

/* ===================== UI Bits ===================== */
function Section({ id, title, children, right }: { id: string; title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="rounded-xl shadow-md bg-white p-6 mb-6 border border-slate-200">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          {right}
        </div>
        <div className="space-y-2">{children}</div>
      </div>
    </section>
  )
}

function Chip({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'blue' | 'green' | 'amber' | 'purple' }) {
  const cls = {
    slate: 'bg-slate-100 text-slate-800 border-slate-200',
    blue: 'bg-blue-100 text-blue-800 border-blue-200',
    green: 'bg-green-100 text-green-800 border-green-200',
    amber: 'bg-amber-100 text-amber-900 border-amber-200',
    purple: 'bg-purple-100 text-purple-900 border-purple-200',
  }[tone]
  return <span className={`inline-flex items-center h-7 px-3 rounded-full text-xs font-medium border ${cls}`}>{children}</span>
}

function SkillsList({ skills }: { skills?: unknown }) {
  const list = Array.isArray(skills) ? (skills as any[]) : []
  if (list.length === 0) return <div className="text-sm text-slate-600">No skills found</div>
  return (
    <div className="flex flex-wrap gap-2">
      {list.map((s: any, i: number) => (
        <span key={i} className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm">
          {typeof s === 'string' ? s : toStringish(s?.name) || '—'}
        </span>
      ))}
    </div>
  )
}

/* ====== LOGO CACHING (memory + localStorage) ====== */
type LogoCacheEntry = { stage: 'clearbit' | 'favicon' | 'mono'; domain: string }
const memLogoCache = new Map<string, LogoCacheEntry>() // key: nameKey

function readLogoCache(nameKey: string): LogoCacheEntry | null {
  if (memLogoCache.has(nameKey)) return memLogoCache.get(nameKey)! || null
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem('logoDomainCache')
    if (!raw) return null
    const obj: Record<string, LogoCacheEntry> = JSON.parse(raw)
    const hit = obj[nameKey]
    if (hit) {
      memLogoCache.set(nameKey, hit)
      return hit
    }
  } catch {}
  return null
}

function writeLogoCache(nameKey: string, entry: LogoCacheEntry) {
  memLogoCache.set(nameKey, entry)
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem('logoDomainCache')
    const obj: Record<string, LogoCacheEntry> = raw ? JSON.parse(raw) : {}
    obj[nameKey] = entry
    localStorage.setItem('logoDomainCache', JSON.stringify(obj))
  } catch {}
}

/* ====== Multi-fallback Logo: Clearbit -> Favicon -> Monogram (with cache) ====== */
const hashColorFromString = (str: string) => { let h = 0; for (let i=0;i<str.length;i++) h=(h<<5)-h+str.charCodeAt(i); const hue=Math.abs(h)%360; return `hsl(${hue} 70% 85%)` }
const initialsFromName = (name?: string) => { if (!name) return '?'; const parts = name.trim().split(/\s+/).slice(0,2); return parts.map(p=>p[0]?.toUpperCase()).join('') || '?' }

function Logo({
  domain,
  displayName,
  alt,
  size = 44,
}: {
  domain?: string
  displayName?: string
  alt: string
  size?: number
}) {
  const nameKey = (displayName || alt || '').toLowerCase().trim() || 'unknown'
  const cached = readLogoCache(nameKey)

  const [stage, setStage] = useState<'clearbit' | 'favicon' | 'mono'>(cached?.stage ?? (domain ? 'clearbit' : 'mono'))
  const [dom, setDom] = useState<string>(cached?.domain ?? (domain || ''))

  useEffect(() => {
    if (!cached && domain) {
      setDom(domain)
      setStage('clearbit')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domain])

  const clearbitSrc = dom ? `https://logo.clearbit.com/${dom}` : ''
  const faviconSrc = dom ? `https://www.google.com/s2/favicons?domain=${dom}&sz=${size * 2}` : ''

  if (stage === 'mono') {
    const bg = hashColorFromString(displayName || dom || alt)
    const initials = initialsFromName(displayName || alt)
    return (
      <div
        className="grid place-items-center rounded border border-slate-200 text-sm font-semibold text-slate-700"
        style={{ width: size, height: size, background: bg }}
        aria-label={alt}
        title={displayName || alt}
      >
        {initials}
      </div>
    )
  }

  const src = stage === 'clearbit' ? clearbitSrc : faviconSrc
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      className="rounded bg-white border border-slate-200 object-contain"
      style={{ width: size, height: size }}
      onLoad={() => {
        writeLogoCache(nameKey, { stage, domain: dom })
      }}
      onError={() => {
        const next: 'favicon' | 'mono' = stage === 'clearbit' ? 'favicon' : 'mono'
        setStage(next)
        writeLogoCache(nameKey, { stage: next, domain: dom })
      }}
      loading="lazy"
      title={displayName || alt}
    />
  )
}

/* === Clamp long summaries === */
function Clamp({ text, max = 320 }: { text?: string; max?: number }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  const long = text.length > max
  const body = open ? text : text.slice(0, max) + (long ? '…' : '')
  return (
    <div className="text-sm text-slate-700">
      {body}
      {long && <button className="ml-1 text-blue-700 underline" onClick={() => setOpen(v=>!v)}>{open ? 'Show less' : 'Show more'}</button>}
    </div>
  )
}

/* === Compact Details drawer for extras === */
function DetailsRow({ text }: { text?: string }) {
  if (!text) return null
  return (
    <details className="text-xs text-slate-500">
      <summary className="cursor-pointer select-none">Details</summary>
      <div className="mt-1 break-words">{text}</div>
    </details>
  )
}

/* ===================== Impact Extraction & Risks ===================== */
const IMPACT_NUMBERS = /\b(\d+(?:\.\d+)?\s?(?:%|percent|pct|x|k|m|mm|million|b|bn|billion|users|reqs\/s|qps))\b/i
const IMPACT_VERBS = /(increased|improved|reduced|cut|grew|boosted|launched|built|scaled|migrated|optimized|led|mentored|delivered|owned|designed|implemented|drove|shipped)/i
const OUTDATED_STACK = /(angularjs|backbone\.?js?|dojo|ember\s*1|php\s*5|jquery\s*1\.[0-9]|flash|silverlight)/i

function extractImpactLine(summary?: string): string {
  if (!summary) return ''
  const verb = summary.match(IMPACT_VERBS)?.[0]
  const num = summary.match(IMPACT_NUMBERS)?.[0]
  if (verb && num) return `${verb[0].toUpperCase()}${verb.slice(1)} ${num}`
  if (verb) return `${verb[0].toUpperCase()}${verb.slice(1)} key metrics`
  if (num) return `Achieved ${num}`
  return ''
}

function monthsBetween(a?: string, b?: string): number {
  const ta = a ? new Date(a).getTime() : NaN
  const tb = b ? new Date(b).getTime() : NaN
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 0
  const diff = Math.abs(tb - ta)
  return Math.round(diff / MONTH_MS)
}

type Risk = { shortTenure?: boolean; gapAfter?: boolean; outdatedStack?: boolean }

function assessRisks(list: any[], idx: number): Risk {
  const it = list[idx]
  const start = pickFirstDeep(it, ['start','start_date','from','startDate'])
  const end = pickFirstDeep(it, ['end','end_date','to','endDate']) || new Date().toISOString()
  const months = monthsBetween(start, end)
  const summary = pickFirstDeep(it, ['summary','description','details','about'])
  const title = pickFirstDeep(it, ['role','title','position','job_title'])
  const stackText = `${summary} ${title}`

  const risk: Risk = {}
  if (months > 0 && months < 12) risk.shortTenure = true

  if (idx < list.length - 1) {
    const next = list[idx + 1]
    const thisEnd = end
    const nextStart = pickFirstDeep(next, ['start','start_date','from','startDate'])
    const gap = monthsBetween(thisEnd, nextStart)
    if (gap > 3) risk.gapAfter = true
  }

  if (OUTDATED_STACK.test(stackText)) risk.outdatedStack = true
  return risk
}

function RiskBadges({ risk }: { risk: Risk }) {
  const items: string[] = []
  if (risk.shortTenure) items.push('Short tenure (<12 mo)')
  if (risk.gapAfter) items.push('Gap >3 mo')
  if (risk.outdatedStack) items.push('Outdated stack')
  if (items.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {items.map((t, i) => (
        <span key={i} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
          <AlertTriangle className="h-3 w-3" /> {t}
        </span>
      ))}
    </div>
  )
}

/* === Skill coverage === */
function normalizeStringArray(v: unknown): string[] {
  if (!v) return []
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : String(x?.name || '')).toLowerCase()).filter(Boolean)
  if (typeof v === 'string') return v.split(/[,\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean)
  return []
}
function coverage(candidateSkills: string[], required: string[]) {
  const have = required.filter((r) => candidateSkills.includes(r))
  const pct = required.length ? Math.round((have.length / required.length) * 100) : 0
  return { pct, have, missing: required.filter((r) => !candidateSkills.includes(r)) }
}
function ProgressBar({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="h-2 w-full bg-slate-200 rounded">
      <div className="h-2 rounded bg-green-500" style={{ width: `${v}%` }} />
    </div>
  )
}

/* ============== Sticky Section Header (current section) ============== */
const SECTION_TITLES: Record<string, string> = {
  summary: 'Executive Summary',
  contact: 'Contact',
  skills: 'Skills',
  experience: 'Experience',
  education: 'Education',
  profiles: 'Profiles',
  interviews: 'Interviews',
  meta: 'Meta',
}

/* === Universal Timeline (impact + risks + logos with cache + compact + hover actions) === */
function TimelineUniversal({
  items,
  color = 'blue',
  compact = false,
  onCopyHighlight,
  onAddNote,
  notes,
}: {
  items?: unknown
  color?: 'blue' | 'green'
  compact?: boolean
  onCopyHighlight?: (payload: { text: string; key: string }) => void
  onAddNote?: (payload: { key: string }) => void
  notes?: Record<string, string>
}) {
  const list = useMemo(() => prepTimeline(items), [items])
  if (list.length === 0) return <div className="text-sm text-slate-600">No entries found</div>

  return (
    <ol className={`relative border-l border-slate-300 pl-6 ${compact ? 'space-y-4' : 'space-y-6'}`}>
      {list.map((it: any, i: number) => {
        const role = pickFirstDeep(it, ['role','title','position','position_title','job_title','headline','job','position_name','name'])
        const company = pickFirstDeep(it, ['company','company_name','employer','organization','org','organization_name','org_name','employer_name','companyNames','company.names','company.name','organization.name','employer.name','org.name','current_company','current_company.name','name'])
        const className = pickFirstDeep(it, ['class','class_name','sub_role','function','sub_function','level','levels','type','employment_type'])
        const degree = pickFirstDeep(it, ['degree','degree_name','title','program','name'])
        const school = pickFirstDeep(it, ['school','school_name','institution','institution_name','organization','org','organization.name','org.name','name'])
        const start = pickFirstDeep(it, ['start_date','start','from','startDate','date_start','startYear'])
        const end = pickFirstDeep(it, ['end_date','end','to','endDate','date_end','endYear'])
        const summary = pickFirstDeep(it, ['summary','description','details','about'])
        const impact = extractImpactLine(summary)

        const explicitUrl = pickFirstDeep(it, ['company_domain','company_website','company_url','domain','website','url','organization.url','org.url','employer.url','school_website','school_url','institution_url'])
        const domainFromExplicit = explicitUrl ? getDomainFromUrl(explicitUrl) : ''
        const domainFromSummary = !domainFromExplicit ? getDomainFromUrl(extractFirstUrl(summary)) : ''
        const nameForMap = (company || school || '').toLowerCase().trim()
        const mappedDomain = KNOWN_DOMAINS[nameForMap]
        const logoDomain = domainFromExplicit || domainFromSummary || mappedDomain || ''

        const used = new Set([
          'role','title','position','position_title','job_title','headline','job','position_name','name',
          'company','company_name','employer','organization','org','organization_name','org_name','employer_name','companyNames',
          'class','class_name','sub_role','function','sub_function','level','levels','type','employment_type',
          'degree','school','school_name','institution','institution_name',
          'start_date','start','from','startDate','date_start','startYear','end_date','end','to','endDate','date_end','endYear',
          'summary','description','details','about',
          'company_domain','company_website','company_url','domain','website','url','organization.url','org.url','employer.url','school_website','school_url','institution_url'
        ])
        const extraPairs: string[] = []
        Object.entries(it || {}).forEach(([k, v]) => { if (used.has(k)) return; const vs = toStringish(v); if (vs) extraPairs.push(`${k}: ${vs}`) })
        const extraFields = extraPairs.join(' • ')
        const isExperience = !!(role || company || className)

        const risk = assessRisks(list, i)

        // key for note storage
        const key = [
          (role || degree || '').toLowerCase().trim(),
          (company || school || '').toLowerCase().trim(),
          (start || '').toLowerCase().trim(),
          (end || '').toLowerCase().trim(),
        ].join('|')

        const copyText =
          (impact && `${isExperience ? role : degree} ${company || school ? `@ ${company || school}` : ''} — ${impact}`) ||
          (summary?.split(/[.?!]\s/)[0] || '').trim() ||
          [role || degree, company || school, start && `(${start}–${end || 'present'})`].filter(Boolean).join(' ')

        return (
          <li key={i} className={`ml-2 break-inside-avoid group ${compact ? '' : ''} relative`}>
            <div className={`absolute -left-[9px] top-1.5 h-4 w-4 rounded-full ${color === 'blue' ? 'bg-blue-500' : 'bg-green-500'}`} />
            {/* Hover actions */}
            <div className="absolute right-0 -top-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {onCopyHighlight && (
                <button
                  title="Copy highlight"
                  className="px-2 py-1 rounded border text-[11px] bg-white hover:bg-slate-50"
                  onClick={() => onCopyHighlight({ text: copyText, key })}
                >
                  <CopyIcon className="h-3.5 w-3.5 inline -mt-0.5" /> Copy
                </button>
              )}
              {onAddNote && (
                <button
                  title="Add note"
                  className="px-2 py-1 rounded border text-[11px] bg-white hover:bg-slate-50"
                  onClick={() => onAddNote({ key })}
                >
                  <StickyNote className="h-3.5 w-3.5 inline -mt-0.5" /> Note
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Logo
                domain={logoDomain}
                displayName={isExperience ? (company || role || 'Company') : (school || degree || 'School')}
                alt={isExperience ? (company || 'Company') : (school || 'School')}
                size={compact ? 36 : 44}
              />
              <div className={`font-medium break-words ${compact ? 'text-[13px]' : 'text-sm'}`}>
                {isExperience ? [role, company && `@ ${company}`].filter(Boolean).join(' ') : [degree, school && `@ ${school}`].filter(Boolean).join(' ')}
              </div>
            </div>
            {className && <div className={`text-slate-500 italic break-words mt-0.5 ${compact ? 'text-[11px]' : 'text-xs'}`}>{className}</div>}
            {(start || end) && <div className={`${compact ? 'text-[11px]' : 'text-xs'} text-slate-500 mt-0.5`}>{start || '—'} – {end || '—'}</div>}
            {!!impact && (
              <div className={`mt-2 inline-flex items-center gap-1 text-emerald-700 ${compact ? 'text-[12px]' : 'text-[13px]'}`}>
                <TrendingUp className="h-4 w-4" /> {impact}
              </div>
            )}
            {!!summary && <div className="mt-1"><Clamp text={summary} max={compact ? 220 : 320} /></div>}
            <RiskBadges risk={risk} />
            {!!extraFields && !compact && <div className="mt-1"><DetailsRow text={extraFields} /></div>}
            {notes && notes[key] && (
              <div className="mt-2 text-[12px] text-slate-700 bg-yellow-50 border border-yellow-200 rounded px-2 py-1">
                <StickyNote className="h-3 w-3 inline mr-1" />
                {notes[key]}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function ProfilesList({ profiles }: { profiles?: unknown }) {
  const list = Array.isArray(profiles) ? (profiles as any[]) : []
  if (list.length === 0) return <div className="text-sm text-slate-600">No profiles found</div>
  const pickIcon = (url: string) =>
    /linkedin/i.test(url) ? <Linkedin className="h-4 w-4" /> :
    /github/i.test(url) ? <Github className="h-4 w-4" /> :
    <Globe className="h-4 w-4" />
  return (
    <ul className="space-y-2">
      {list.map((p: any, i: number) => {
        const url = typeof p === 'string' ? p : p?.url
        if (!url) return null
        const label = p?.platform || hostFromUrl(url) || url
        return (
          <li key={i} className="break-words">
            <a href={addHttp(url)} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-blue-700 hover:underline break-words">
              {pickIcon(url)}
              <span>{label}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/* ===================== “Why this candidate” & Role-fit ===================== */
const KEYWORDS = {
  track: /(increased|improved|reduced|cut|grew|boosted|launched|built|scaled|migrated|optimized|led|mentored|delivered|owned|designed|implemented|drove|shipped)/i,
  numbers: /\b(\d+(\.\d+)?\s?(%|percent|pct|x|k|m|million|billion))\b/i,
}
function extractImpactBullets(skills: unknown, experience: unknown): string[] {
  const bullets: string[] = []
  const exp = asArray(experience)
  for (const item of exp.slice(0, 3)) {
    const summary =
      pickFirstDeep(item, ['summary','description','details','about']) ||
      pickFirstDeep(item, ['responsibilities']) ||
      ''
    const role = pickFirstDeep(item, ['role','title','position','job_title'])
    const company = pickFirstDeep(item, ['company','company_name','employer','organization'])
    if (!summary && !role && !company) continue
    const verb = summary.match(KEYWORDS.track)?.[0]
    const num = summary.match(KEYWORDS.numbers)?.[0]
    const line = [
      verb ? verb[0].toUpperCase() + verb.slice(1).toLowerCase() : 'Delivered',
      num ? num : '',
      role ? `as ${role}` : '',
      company ? `@ ${company}` : '',
    ].filter(Boolean).join(' ')
    if (line) bullets.push(line)
    if (bullets.length >= 2) break
  }
  const skillsList = Array.isArray(skills) ? (skills as any[]).map(s => (typeof s === 'string' ? s : s?.name)).filter(Boolean) as string[] : []
  const top = skillsList.slice(0, 6)
  if (top.length) bullets.push(`Core skills: ${top.join(', ')}`)
  return bullets.slice(0, 3)
}

function roleFitChips(title?: string | null, skills?: unknown): string[] {
  const chips: string[] = []
  const t = (title || '').toLowerCase()
  const skillsList = Array.isArray(skills) ? (skills as any[]).map(s => (typeof s === 'string' ? s.toLowerCase() : String(s?.name || '').toLowerCase())) : []

  if (/frontend|react|vue|angular|ui/.test(t) || skillsList.some(s => /react|next|frontend|ui/.test(s))) chips.push('Frontend')
  if (/backend|server|api|node|java|go|golang|python|ruby|scala/.test(t) || skillsList.some(s => /(node|express|django|spring|go|golang)/.test(s))) chips.push('Backend')
  if (/full.?stack/.test(t) || (chips.includes('Frontend') && chips.includes('Backend'))) chips.push('Full-stack')
  if (/data|ml|ai|analytics|science|etl|warehouse|spark|pytorch|tensorflow/.test(t) || skillsList.some(s => /(ml|ai|pandas|spark|pytorch|tensorflow)/.test(s))) chips.push('Data/ML')
  if (/devops|platform|sre|infra|kubernetes|terraform|aws|gcp|azure/.test(t) || skillsList.some(s => /(kubernetes|terraform|devops|sre)/.test(s))) chips.push('DevOps/Platform')
  if (/security|secops|appsec|infosec/.test(t) || skillsList.some(s => /(security|owasp)/.test(s))) chips.push('Security')

  if (/principal|staff|distinguished|architect/.test(t)) chips.push('Principal/Staff')
  else if (/lead|manager|head/.test(t)) chips.push('Lead')
  else if (/senior|sr\./.test(t)) chips.push('Senior')
  else if (/junior|jr\./.test(t)) chips.push('Junior')

  if (/fintech|payments|bank|trading|crypto|defi/.test(t) || skillsList.some(s => /(fintech|stripe|payments|trading)/.test(s))) chips.push('Fintech')
  if (/health|med|bio|pharma/.test(t)) chips.push('Health')
  if (/e-?commerce|retail|marketplace/.test(t)) chips.push('E-commerce')
  if (/energy|utility|smart grid/.test(t)) chips.push('Energy')
  if (/saas|b2b|platform/.test(t)) chips.push('SaaS')

  return Array.from(new Set(chips)).slice(0, 5)
}

/* ===================== Virtualized transcript pre ===================== */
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
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const lines = useMemo(() => text.split(/\r?\n/), [text])
  const totalHeight = lines.length * lineHeight

  if (lines.length * lineHeight <= height + overscan * lineHeight) {
    return (
      <pre
        className="max-h-64 overflow-auto rounded border bg-white text-slate-800 p-3 text-sm whitespace-pre-wrap break-words"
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

  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    setScrollTop((e.target as HTMLDivElement).scrollTop)
  }

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      className="rounded border bg-white text-slate-800 text-sm overflow-auto"
      style={{ height }}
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

/* ===================== Main Component ===================== */
export default function ClientCandidateProfile({
  candidateId,
  initialCandidate,
  initialInterviews,
  initialTranscriptsByInterview,
}: {
  candidateId: string
  initialCandidate?: Candidate | null
  initialInterviews?: Interview[]
  initialTranscriptsByInterview?: Record<string, Transcript[]>
}) {
  const [candidate, setCandidate] = useState<Candidate | null>(initialCandidate ?? null)
  const [interviews, setInterviews] = useState<Interview[]>(initialInterviews ?? [])
  const [transcriptsByInterview, setTranscriptsByInterview] = useState<Record<string, Transcript[]>>(
    initialTranscriptsByInterview ?? {}
  )
  const [jobsMap, setJobsMap] = useState<Record<string, Job>>({})
  const [loading, setLoading] = useState(!initialCandidate)
  const [err, setErr] = useState<string | null>(null)

  // compact mode auto + toggle
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const expCount = Array.isArray(candidate?.pdl_experience) ? (candidate?.pdl_experience as any[]).length : asArray(candidate?.pdl_experience).length
    const eduCount = Array.isArray(candidate?.pdl_education) ? (candidate?.pdl_education as any[]).length : asArray(candidate?.pdl_education).length
    const total = expCount + eduCount
    if (total > 12) setCompact(true)
  }, [candidate?.pdl_experience, candidate?.pdl_education])

  // sticky section tracking
  const [currentSection, setCurrentSection] = useState<keyof typeof SECTION_TITLES>('summary')
  useEffect(() => {
    const ids = Object.keys(SECTION_TITLES)
    const els = ids.map((id) => document.getElementById(id))
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]?.target?.id) {
          setCurrentSection(visible[0].target.id as any)
        } else {
          // fallback: find the one closest to top
          const topMost = entries.sort((a, b) => Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top))[0]
          if (topMost?.target?.id) setCurrentSection(topMost.target.id as any)
        }
      },
      { rootMargin: '-64px 0px -70% 0px', threshold: [0, 0.2, 0.6, 1] }
    )
    els.forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [])

  // notes per role/education entry
  const [notes, setNotes] = useState<Record<string, string>>({})
  const handleCopyHighlight = async ({ text }: { text: string; key: string }) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // no-op fallback
    }
  }
  const handleAddNote = ({ key }: { key: string }) => {
    const existing = notes[key] || ''
    // eslint-disable-next-line no-alert
    const next = window.prompt('Add a note for this entry:', existing) ?? existing
    if (next !== existing) {
      setNotes((m) => ({ ...m, [key]: next }))
    }
  }

  useEffect(() => {
    const load = async () => {
      setLoading(true); setErr(null)
      try {
        const { data: cand } = await supabase.from('candidates').select('*').eq('id', candidateId).maybeSingle()
        setCandidate(cand as Candidate)

        const { data: ints } = await supabase.from('interviews').select('*').eq('candidate_id', candidateId)
        const interviewList = (ints || []) as Interview[]
        setInterviews(interviewList)

        if (interviewList.length > 0) {
          const { data: tx } = await supabase
            .from('interview_transcripts')
            .select('id, interview_id, provider, call_id, recording_url, transcript_text, summary, created_at')
            .in('interview_id', interviewList.map((i) => i.id))
            .order('created_at', { ascending: false })
          const by: Record<string, Transcript[]> = {}
          for (const t of tx || []) {
            if (!t.interview_id) continue
            if (!by[t.interview_id]) by[t.interview_id] = []
            by[t.interview_id].push(t as Transcript)
          }
          setTranscriptsByInterview(by)
        }

        const jobIds = Array.from(new Set(interviewList.map(i => i.job_id).filter(Boolean) as string[]))
        if (jobIds.length) {
          const { data: jobs } = await supabase.from('jobs').select('id,title,required_skills,skills,tech_stack').in('id', jobIds)
          const map: Record<string, Job> = {}
          for (const j of (jobs || []) as any[]) map[j.id] = j as Job
          setJobsMap(map)
        } else {
          setJobsMap({})
        }
      } catch (e: any) {
        setErr(e?.message || 'Failed to load')
      } finally {
        setLoading(false)
      }
    }
    if (!initialCandidate) void load()
  }, [candidateId]) // eslint-disable-line react-hooks/exhaustive-deps

  const fullName = useMemo(() => {
    if (!candidate) return ''
    return `${candidate.first_name ?? ''} ${candidate.last_name ?? ''}`.trim() || candidate.pdl_full_name || 'Candidate'
  }, [candidate])

  const initials = (fn?: string | null, ln?: string | null) =>
    `${(fn?.[0] || '').toUpperCase()}${(ln?.[0] || '').toUpperCase()}` || 'C'

  const execBullets = useMemo(() => extractImpactBullets(candidate?.pdl_skills, candidate?.pdl_experience), [candidate])
  const fitChips = useMemo(() => roleFitChips(candidate?.title || candidate?.pdl_job_title, candidate?.pdl_skills), [candidate])

  if (loading) return <div className="p-6">Loading…</div>
  if (err) return <div className="p-6 text-rose-700">Error: {err}</div>
  if (!candidate) return <div className="p-6">Not found.</div>

  const candidateSkills = normalizeStringArray(
    Array.isArray(candidate.pdl_skills)
      ? (candidate.pdl_skills as any[]).map((s) => (typeof s === 'string' ? s : s?.name))
      : candidate.pdl_skills
  )

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      {/* Sticky current section header */}
      <div className="sticky top-0 z-10 -mx-6 px-6 py-2 bg-white/70 backdrop-blur border-b border-slate-200 flex items-center justify-between print:hidden">
        <div className="text-[13px] text-slate-700 font-medium">
          {SECTION_TITLES[currentSection] || 'Overview'}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[12px] text-slate-700 flex items-center gap-2 select-none">
            <input
              type="checkbox"
              className="accent-slate-800"
              checked={compact}
              onChange={(e) => setCompact(e.target.checked)}
            />
            Compact mode
          </label>
          <Link
            href="../welcome"
            className="inline-flex items-center gap-2 text-[12px] px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Welcome
          </Link>
        </div>
      </div>

      {/* Header */}
      <div className="rounded-xl shadow-md bg-white p-6 border border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-slate-200 grid place-items-center text-lg font-semibold text-slate-700">
            {initials(candidate.first_name, candidate.last_name)}
          </div>
          <div>
            <h1 className="text-2xl font-bold break-words">{fullName}</h1>
            <p className="text-sm text-slate-600 break-words">
              {candidate.title || candidate.pdl_job_title || '—'}
              {candidate.company && ` @ ${candidate.company}`}
            </p>
            {fitChips.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {fitChips.map((c, i) => (
                  <Chip
                    key={i}
                    tone={
                      ['Frontend','Backend','Full-stack'].includes(c) ? 'blue' :
                      ['Senior','Lead','Principal/Staff'].includes(c) ? 'purple' : 'slate'
                    }
                  >
                    {c}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {candidate.personal_email && (
            <a href={`mailto:${candidate.personal_email}`} className="flex items-center gap-1 px-3 py-2 bg-pink-600 text-white rounded">
              <Mail className="h-4 w-4" /> Email
            </a>
          )}
          {candidate.linkedin && (
            <a href={addHttp(candidate.linkedin)} target="_blank" className="flex items-center gap-1 px-3 py-2 border rounded" rel="noreferrer">
              <Linkedin className="h-4 w-4" /> LinkedIn
            </a>
          )}
          {candidate.github && (
            <a href={addHttp(candidate.github)} target="_blank" className="flex items-center gap-1 px-3 py-2 border rounded" rel="noreferrer">
              <Github className="h-4 w-4" /> GitHub
            </a>
          )}
        </div>
      </div>

      {/* Executive Summary */}
      <Section id="summary" title="Executive Summary">
        {execBullets.length === 0 ? (
          <p className="text-sm text-slate-600">Summary will auto-generate as more data is available.</p>
        ) : (
          <ul className="list-disc pl-5 space-y-1 text-sm text-slate-800">
            {execBullets.map((b, i) => <li key={i} className="break-words">{b}</li>)}
          </ul>
        )}
      </Section>

      {/* Contact */}
      <Section id="contact" title="Contact">
        <div className="space-y-1 text-sm">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-slate-500" />
            <span className="break-words">{candidate.personal_email || '—'}</span>
          </div>
          {candidate.linkedin && (
            <div className="flex items-center gap-2">
              <Linkedin className="h-4 w-4 text-slate-500" />
              <a href={addHttp(candidate.linkedin)} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline break-words">
                {hostFromUrl(candidate.linkedin)}
              </a>
            </div>
          )}
          {candidate.github && (
            <div className="flex items-center gap-2">
              <Github className="h-4 w-4 text-slate-500" />
              <a href={addHttp(candidate.github)} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline break-words">
                {hostFromUrl(candidate.github)}
              </a>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-slate-500" />
            <span className="break-words">{candidate.location || '—'}</span>
          </div>
        </div>
      </Section>

      {/* Skills */}
      <Section id="skills" title="Skills">
        <SkillsList skills={candidate.pdl_skills} />
      </Section>

      {/* Experience */}
      <Section
        id="experience"
        title="Experience"
        right={
          <label className="text-xs text-slate-700 flex items-center gap-2 select-none">
            <input type="checkbox" className="accent-slate-800" checked={compact} onChange={(e)=>setCompact(e.target.checked)} />
            Compact
          </label>
        }
      >
        <TimelineUniversal
          items={candidate.pdl_experience}
          color="blue"
          compact={compact}
          onCopyHighlight={handleCopyHighlight}
          onAddNote={handleAddNote}
          notes={notes}
        />
      </Section>

      {/* Education */}
      <Section id="education" title="Education">
        <TimelineUniversal
          items={candidate.pdl_education}
          color="green"
          compact={compact}
          onCopyHighlight={handleCopyHighlight}
          onAddNote={handleAddNote}
          notes={notes}
        />
      </Section>

      {/* Profiles */}
      <Section id="profiles" title="Profiles">
        <ProfilesList profiles={candidate.pdl_profiles} />
      </Section>

      {/* Interviews + Transcripts (+ Skill coverage meter if job has requirements) */}
      <Section id="interviews" title="Interviews">
        {interviews.length === 0 ? (
          <p className="text-sm text-slate-600">No interviews found</p>
        ) : (
          interviews.map((it) => {
            const transcripts = transcriptsByInterview[it.id] || []
            const job = it.job_id ? jobsMap[it.job_id] : null

            const required = normalizeStringArray(job?.required_skills || job?.skills || job?.tech_stack)
            const cov = required.length ? coverage(candidateSkills, required) : null

            return (
              <div key={it.id} className="rounded border border-slate-200 p-4 mb-4 shadow-sm bg-white">
                <div className="flex flex-col gap-1">
                  <p className="font-semibold text-slate-900 break-words">
                    Interview {it.id}{job?.title ? ` • ${job.title}` : ''}
                  </p>
                  <p className="text-sm text-slate-600 break-words">Status: {it.status} • Stage: {it.stage || '—'}</p>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-3 mt-1 break-words">
                    {it.created_at && <span>Created: {fmtDate(it.created_at)}</span>}
                    {it.started_at && <span>Started: {fmtDate(it.started_at)}</span>}
                    {it.completed_at && <span>Completed: {fmtDate(it.completed_at)}</span>}
                    {it.interview_url && (
                      <a href={it.interview_url} target="_blank" className="text-blue-600 underline break-words" rel="noreferrer">
                        Open interview
                      </a>
                    )}
                  </div>

                  {cov && (
                    <div className="mt-3 rounded border border-slate-200 p-3 bg-slate-50">
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span>Skill coverage</span>
                        <span className="font-medium">{cov.pct}%</span>
                      </div>
                      <ProgressBar value={cov.pct} />
                      <div className="mt-2 text-xs text-slate-600">
                        {cov.have.length > 0 && (
                          <div><span className="font-medium text-slate-700">Matched:</span> {cov.have.join(', ')}</div>
                        )}
                        {cov.missing.length > 0 && (
                          <div><span className="font-medium text-slate-700">Missing:</span> {cov.missing.join(', ')}</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-3">
                  {transcripts.length === 0 ? (
                    <p className="text-sm text-slate-600">No transcripts available.</p>
                  ) : (
                    transcripts.map((t) => (
                      <details key={t.id} className="rounded border p-3 bg-slate-50">
                        <summary className="cursor-pointer flex justify-between items-center text-sm font-medium break-words">
                          {t.provider || 'Transcript'} • {t.created_at ? fmtDate(t.created_at) : '—'}
                          {t.recording_url && (
                            <a
                              href={t.recording_url}
                              target="_blank"
                              className="ml-2 text-xs px-2 py-0.5 border rounded hover:bg-slate-100 break-words"
                              onClick={(e) => e.stopPropagation()}
                              rel="noreferrer"
                            >
                              Open Audio
                            </a>
                          )}
                        </summary>
                        <div className="mt-2 space-y-2">
                          {t.summary && (
                            <p className="text-sm font-semibold text-slate-800 break-words">{t.summary}</p>
                          )}
                          {t.recording_url && <audio controls src={t.recording_url} className="w-full" />}
                          {t.transcript_text && (
                            <VirtualizedPre text={t.transcript_text} height={256} lineHeight={20} overscan={40} />
                          )}
                        </div>
                      </details>
                    ))
                  )}
                </div>
              </div>
            )
          })
        )}
      </Section>

      {/* Meta */}
      <Section id="meta" title="Meta">
        <p className="break-words">Created at: {fmtDate(candidate.created_at)}</p>
        <p className="break-words">Status: {candidate.background || '—'}</p>
      </Section>
    </div>
  )
}
