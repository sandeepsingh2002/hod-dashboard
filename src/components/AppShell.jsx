import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Dashboard from '../pages/Dashboard'
import Students from '../pages/Students'
import Teachers from '../pages/Teachers'
import Sessions from '../pages/Sessions'
import Records from '../pages/Records'
import PDFReports from '../pages/PDFReports'
import { cn } from './ui'

const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', tag: 'DB', section: 'Overview' },
  { path: '/students', label: 'Students', tag: 'ST', section: 'Management' },
  { path: '/teachers', label: 'Teachers', tag: 'TC', section: 'Management' },
  { path: '/sessions', label: 'Sessions', tag: 'SS', section: 'Attendance' },
  { path: '/records', label: 'Records', tag: 'RC', section: 'Attendance' },
  { path: '/reports', label: 'PDF Reports', tag: 'PDF', section: 'Reports' },
]

export default function AppShell() {
  const [hod, setHod] = useState(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    loadHOD()
  }, [])

  async function loadHOD() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data } = await supabase
      .from('hod')
      .select('*')
      .eq('id', user.id)
      .single()

    setHod(data)
    setLoading(false)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  const currentPage = NAV_ITEMS.find((item) => item.path === location.pathname)
  const pageTitle = currentPage?.label || 'Dashboard'
  const sections = [...new Set(NAV_ITEMS.map((item) => item.section))]

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="surface-panel flex items-center gap-3 rounded-full px-5 py-4 text-sm text-slate-300">
          <span className="spin" />
          <span>Loading workspace...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-white/10 bg-[#111116]/95 backdrop-blur lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-16 w-24 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-cyan-300 text-sm font-bold text-slate-950">
            WAMS
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Wireless Attendance Management System
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-x-auto px-3 py-4 lg:overflow-y-auto">
          {sections.map((section) => (
            <div key={section} className="mb-4 last:mb-0">
              <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {section}
              </div>
              <div className="flex gap-2 lg:flex-col">
                {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
                  const isActive = location.pathname === item.path

                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => navigate(item.path)}
                      className={cn(
                        'flex min-w-fit items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm transition lg:min-w-0',
                        isActive
                          ? 'bg-amber-300/10 text-amber-200 ring-1 ring-amber-300/20'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-9 w-9 items-center justify-center rounded-xl border text-[11px] font-bold tracking-[0.16em]',
                          isActive
                            ? 'border-amber-300/25 bg-amber-300/15 text-amber-100'
                            : 'border-white/10 bg-white/[0.03] text-slate-400'
                        )}
                      >
                        {item.tag}
                      </span>
                      <span className="whitespace-nowrap lg:truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-cyan-300 font-bold text-slate-950">
              {hod?.name?.[0]?.toUpperCase() || 'H'}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold text-white">{hod?.name || 'HOD'}</div>
              <div className="truncate text-sm text-slate-400">{hod?.department || 'Department'}</div>
            </div>
          </div>

          <button type="button" className="btn-ghost mt-3 w-full" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-h-screen flex-1">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0d1119]/85 px-4 py-4 backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4">
            <div>
              <div className="text-2xl font-bold tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
                {pageTitle}
              </div>
              <div className="text-sm text-slate-400">
                {hod?.department || 'Department dashboard'}
              </div>
            </div>

            <div className="hidden rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-300 sm:block">
              Signed in as {hod?.name || 'HOD'}
            </div>
          </div>
        </header>

        <main className="px-4 py-5 sm:px-6 sm:py-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/students" element={<Students />} />
            <Route path="/teachers" element={<Teachers />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/records" element={<Records />} />
            <Route path="/reports" element={<PDFReports />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
