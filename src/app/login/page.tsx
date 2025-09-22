'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

export default function LoginPage() {
  const search = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [caps, setCaps] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Sanitize next param (must start with "/")
  const safeNext = useMemo(() => {
    const raw = search.get('next') || '/admin/dashboard/welcome';
    return raw.startsWith('/') ? raw : '/admin/dashboard/welcome';
  }, [search]);

  const emailInvalid = !!email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setNote(null);

    if (!email || !password) return setErr('Please enter both email and password.');
    if (emailInvalid) return setErr('Please enter a valid email address.');

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return setErr(error.message);

      // Ensure the session is materialized before navigating
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        // Rare edge case: prompt a user fetch which can refresh cookies
        await supabase.auth.getUser();
      }

      // HARD redirect so middleware re-evaluates with fresh cookies
      const params = new URLSearchParams(window.location.search);
      const next = params.get('next');
      const finalNext = next && next.startsWith('/') ? next : 'admin/dashboard/welcome';
      window.location.replace(finalNext);
    } catch (e: any) {
      setErr(e?.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const sendReset = async () => {
    if (!email || emailInvalid) return setErr('Enter a valid email to receive a reset link.');
    setLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset` });
      if (error) setErr(error.message);
      else setNote('Password reset email sent. Check your inbox.');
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
              <div className="text-xs text-gray-600">Sign in to continue</div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white/80 backdrop-blur-sm shadow-sm p-6 sm:p-7">
            <h1 className="text-2xl font-semibold">Welcome back</h1>
            <p className="mt-1 text-sm text-gray-600">Use your email and password.</p>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium">Email</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none transition ${
                    emailInvalid
                      ? 'border-red-300 focus:ring-2 focus:ring-red-200'
                      : 'border-gray-300 focus:ring-2 focus:ring-pink-200'
                  }`}
                  placeholder="you@company.com"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium">Password</label>
                  {caps && <span className="text-xs text-amber-700">Caps Lock is ON</span>}
                </div>
                <div className="mt-1 relative">
                  <input
                    id="password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) => setCaps((e.getModifierState && e.getModifierState('CapsLock')) || false)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm outline-none focus:ring-2 focus:ring-pink-200"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-600 hover:bg-gray-100"
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </div>

              {err && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  {err}
                </div>
              )}
              {note && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  {note}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full rounded-lg bg-[#e05f84] px-4 py-2.5 text-white font-semibold shadow-sm transition hover:bg-pink-700 disabled:opacity-60"
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </button>

              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={sendReset}
                  className="text-[#e05f84] hover:underline"
                  disabled={loading}
                >
                  Forgot password?
                </button>
                <a
                  href={`/signup${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ''}`}
                  className="text-gray-700 hover:underline"
                >
                  Need an account? Sign up
                </a>
              </div>
            </form>

            <p className="mt-6 text-[11px] leading-5 text-gray-500">
              By continuing you agree to our Terms and acknowledge our Privacy Policy.
            </p>
          </div>
        </div>
      </section>

      {/* Right: hero image */}
      <AuthHero />
    </main>
  );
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

