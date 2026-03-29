import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin(event) {
    event.preventDefault()
    setError('')

    if (!email || !password) {
      setError('Please enter email and password.')
      return
    }

    setLoading(true)

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) throw authError

      const { data: hodData, error: hodError } = await supabase
        .from('hod')
        .select('*')
        .eq('id', data.user.id)
        .single()

      if (hodError || !hodData) {
        await supabase.auth.signOut()
        throw new Error('No HOD account found for this email.')
      }
    } catch (loginError) {
      setError(loginError.message || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setError('Enter your email first, then try password reset.')
      return
    }

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    })

    if (resetError) {
      setError(resetError.message)
      return
    }

    setError('')
    alert('Password reset email sent. Check your inbox.')
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-10rem] h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-amber-300/10 blur-3xl" />
        <div className="absolute bottom-[-8rem] right-[-6rem] h-[18rem] w-[18rem] rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="surface-panel relative z-10 w-full max-w-md p-8 sm:p-10">
        <div className="mb-8 flex items-center gap-4">
          <div className="flex h-14 w-18 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-cyan-300 text-base font-bold text-slate-950">
            WAMS
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Wireless Attendance Management System
            </div>
            <div className="text-xs uppercase tracking-[0.18em] text-slate-500">
              HOD portal
            </div>
          </div>
        </div>

        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
            Sign in
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            This is the head of department dashboard sign in to manage attendance, sessions, and reports.
          </p>
        </div>

        <form className="space-y-5" onSubmit={handleLogin}>
          <div className="field-stack">
            <label className="field-label" htmlFor="email">
              Email address
            </label>
            <input
              id="email"
              type="email"
              className="field-input"
              placeholder="hod@college.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="field-stack">
            <label className="field-label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="field-input"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </div>

          {error ? <div className="form-error">{error}</div> : null}

          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? (
              <span className="flex items-center gap-3">
                <span className="spin h-[18px] w-[18px]" />
                Signing in...
              </span>
            ) : (
              'Sign in'
            )}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between gap-4 text-sm text-slate-400">
          <button type="button" className="font-medium text-amber-200 transition hover:text-amber-100" onClick={handleForgotPassword}>
            Forgot password
          </button>
        </div>
      </div>
    </div>
  )
}
