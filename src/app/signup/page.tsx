'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

export default function SignupPage() {
  const router = useRouter();
  const search = useSearchParams();

  // We'll still read next, but onboarding is the first stop after signup
  const nextPath = useMemo(() => search.get('next') || '/admin/dashboard', [search]);

  const [fullName, setFullName] = useState(''); // NEW
  const [email, setEmail] = useState('');
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showPwd2, setShowPwd2] = useState(false);
  const [agree, setAgree] = useState(false);

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const emailInvalid = !!email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const score = passwordScore(pwd);
  const mismatch = !!pwd && !!pwd2 && pwd !== pwd2;

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setNote(null);

    if (!fullName.trim() || !email || !pwd || !pwd2) return setErr('Please fill all fields.');
    if (emailInvalid) return setErr('Please enter a valid email address.');
    if (mismatch) return setErr('Passwords do not match.');
    if (score < 2) return setErr('Please choose a stronger password.');
    if (!agree) return setErr('Please accept the Terms to continue.');

    setLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { data, error } = await supabase.auth.signUp({
        email,
        password: pwd,
        options: {
          // After confirming email, send them straight to onboarding
          emailRedirectTo: `${origin}/onboarding`,
          // Seed basic metadata (onboarding will still collect role/company)
          data: { full_name: fullName.trim() },
        },
      });

      if (error) return setErr(error.message);

      if (data?.session) {
        // If email confirmations are OFF, we already have a session → onboarding now
        router.replace('/onboarding');
      } else {
        // If confirmations are ON, they must click the magic link
        setNote('We’ve sent a confirmation link to your email. After confirming, you’ll be redirected to onboarding.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-gradient-to-br from-rose-50 to-white text-gray-900">
      {/* Left: form */}
      <section className="relative flex items-center justify-center p-6 sm:p-8 lg:p-12">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-pink-200/30 blur-3xl" />
          <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-fuchsia-200/30 blur-3xl" />
        </div>

        <div className="w-full max-w-md">
          {/* Brand */}
          <div className="mb-8 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e05f84] text-white font-bold">Z</div>
            <div>
              <div className="text-xl font-semibold">Zigg Portal</div>
              <div className="text-xs text-gray-600">Create your account</div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white/80 backdrop-blur-sm shadow-sm p-6 sm:p-7">
            <h1 className="text-2xl font-semibold">Sign up</h1>
            <p className="mt-1 text-sm text-gray-600">It only takes a minute.</p>

            <form onSubmit={handleSignup} className="mt-6 space-y-4">
              {/* NEW: Full name */}
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium">Full name</label>
                <input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-200"
                  placeholder="Jane Doe"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium">Email</label>
                <input
                  id="email" type="email" autoComplete="email"
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none transition ${
                    emailInvalid ? 'border-red-300 focus:ring-2 focus:ring-red-200'
                                  : 'border-gray-300 focus:ring-2 focus:ring-pink-200'
                  }`}
                  placeholder="you@company.com"
                />
              </div>

              <div>
                <label htmlFor="pwd" className="block text-sm font-medium">Password</label>
                <div className="mt-1 relative">
                  <input
                    id="pwd" type={showPwd ? 'text' : 'password'} autoComplete="new-password"
                    value={pwd} onChange={(e) => setPwd(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm outline-none focus:ring-2 focus:ring-pink-200"
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button" onClick={() => setShowPwd((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-600 hover:bg-gray-100"
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
                <StrengthBar score={score} />
              </div>

              <div>
                <label htmlFor="pwd2" className="block text-sm font-medium">Confirm password</label>
                <div className="mt-1 relative">
                  <input
                    id="pwd2" type={showPwd2 ? 'text' : 'password'} autoComplete="new-password"
                    value={pwd2} onChange={(e) => setPwd2(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 pr-10 text-sm outline-none focus:ring-2 ${
                      mismatch ? 'border-red-300 focus:ring-red-200' : 'border-gray-300 focus:ring-pink-200'
                    }`}
                    placeholder="Re-type password"
                  />
                  <button
                    type="button" onClick={() => setShowPwd2((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-600 hover:bg-gray-100"
                    aria-label={showPwd2 ? 'Hide password' : 'Show password'}
                  >
                    {showPwd2 ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>I agree to the <a className="underline" href="/terms" target="_blank">Terms</a> and <a className="underline" href="/privacy" target="_blank">Privacy Policy</a>.</span>
              </label>

              {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</div>}
              {note && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{note}</div>}

              <button
                type="submit" disabled={loading}
                className="mt-2 w-full rounded-lg bg-[#e05f84] px-4 py-2.5 text-white font-semibold shadow-sm transition hover:bg-pink-700 disabled:opacity-60"
              >
                {loading ? 'Creating account…' : 'Create account'}
              </button>

              <div className="flex items-center justify-between text-sm">
                <a href={`/login${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''}`} className="text-gray-700 hover:underline">
                  Have an account? Sign in
                </a>
              </div>
            </form>

            <p className="mt-6 text-[11px] leading-5 text-gray-500">
              You may need to verify your email depending on project settings.
            </p>
          </div>
        </div>
      </section>

      <AuthHero />
    </main>
  );
}

/* --- tiny helpers (inline, no deps) --- */
function StrengthBar({ score }: { score: number }) {
  const labels = ['Weak', 'Fair', 'Good', 'Strong'];
  const label = labels[Math.max(0, Math.min(3, score))];
  const color =
    score <= 0 ? 'bg-red-400' :
    score === 1 ? 'bg-amber-400' :
    score === 2 ? 'bg-yellow-500' :
    'bg-emerald-500';

  return (
    <div className="mt-2">
      <div className="h-1.5 w-full rounded bg-gray-200 overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${((score + 1) / 4) * 100}%` }} />
      </div>
      <div className="mt-1 text-[11px] text-gray-600">{label}</div>
    </div>
  );
}

function passwordScore(pwd: string) {
  let s = 0;
  if (pwd.length >= 8) s++;
  if (/[A-Z]/.test(pwd)) s++;
  if (/[0-9]/.test(pwd)) s++;
  if (/[^A-Za-z0-9]/.test(pwd)) s++;
  return Math.min(3, Math.max(0, s - 1)); // normalize to 0..3
}

function AuthHero() {
  return (
    <section className="hidden lg:block relative">
      <div className="absolute inset-0">
        <img src="/images/hero1.png" alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-black/0" />
      </div>
    </section>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 3l18 18" />
      <path d="M10.58 10.58a3 3 0 104.24 4.24" />
      <path d="M9.88 4.24A10.94 10.94 0 0112 4c7 0 11 8 11 8a18.2 18.2 0 01-5.09 5.58M6.13 6.13A18.2 18.2 0 001 12s4 8 11 8a10.94 10.94 0 004.12-.76" />
    </svg>
  );
}
