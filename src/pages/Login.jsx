import { useState } from 'react'
import { supabase } from '../lib/supabase'
import './Login.css'

export default function Login() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')

  async function handleLogin(e) {
    e.preventDefault()
    setError('')

    // Basic validation
    if (!email || !password) {
      setError('Please enter email and password')
      return
    }

    setLoading(true)

    try {
      // Step 1 — Sign in with Supabase Auth
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) throw authError

      // Step 2 — Check if this user exists in the hod table
      // This ensures only HODs can log in, not just any Supabase Auth user
      const { data: hodData, error: hodError } = await supabase
        .from('hod')
        .select('*')
        .eq('id', data.user.id)
        .single()

      if (hodError || !hodData) {
        // Not an HOD — sign them out immediately
        await supabase.auth.signOut()
        throw new Error('No HOD account found for this email.')
      }

      // ✅ Login successful — App.jsx will auto redirect via onAuthStateChange

    } catch (err) {
      setError(err.message || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setError('Enter your email above first, then click Forgot Password')
      return
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/login',
    })
    if (error) {
      setError(error.message)
    } else {
      setError('')
      alert('Password reset email sent! Check your inbox.')
    }
  }

  return (
    <div className="login-page">

      {/* Background glow */}
      <div className="login-glow" />

      <div className="login-box">

        {/* Brand */}
        <div className="brand">
          <div className="brand-icon">🎓</div>
          <div className="brand-name">
            Attendance<span>OS</span>
          </div>
        </div>

        {/* Heading */}
        <h2 className="login-title">HOD Portal</h2>
        <p className="login-sub">Sign in with your Head of Department credentials</p>

        {/* Form */}
        <form onSubmit={handleLogin}>

          <div className="field">
            <label>Email Address</label>
            <input
              type="email"
              placeholder="hod@college.edu"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label>Password</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          {/* Error message */}
          {error && <div className="login-error">{error}</div>}

          {/* Submit */}
          <button
            type="submit"
            className="login-btn"
            disabled={loading}
          >
            {loading ? <span className="spin" style={{width:18,height:18}} /> : 'Sign In →'}
          </button>

        </form>

        {/* Forgot password */}
        <div className="login-footer">
          <button
            type="button"
            className="forgot-btn"
            onClick={handleForgotPassword}
          >
            Forgot password?
          </button>
        </div>

      </div>
    </div>
  )
}