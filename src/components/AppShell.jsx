import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import './AppShell.css'

// Pages — uncomment as we build them
 import Dashboard from '../pages/Dashboard'
 import Students from '../pages/Students'
 import Teachers from '../pages/Teachers'
 import Sessions from '../pages/Sessions'
 import Records from '../pages/Records'
 import PDFReports from '../pages/PDFReports'

const NAV_ITEMS = [
  { path: '/',          label: 'Dashboard',    icon: '📊', section: 'Overview'    },
  { path: '/students',  label: 'Students',     icon: '👨‍🎓', section: 'Management'  },
  { path: '/teachers',  label: 'Teachers',     icon: '👩‍🏫', section: 'Management'  },
  { path: '/sessions',  label: 'Sessions',     icon: '📋', section: 'Attendance'  },
  { path: '/records',   label: 'Records',      icon: '🗂️',  section: 'Attendance'  },
  { path: '/reports',   label: 'PDF Reports',  icon: '📄', section: 'Attendance'  },
]

export default function AppShell() {
  const [hod, setHod]           = useState(null)
  const [loading, setLoading]   = useState(true)
  const navigate                = useNavigate()
  const location                = useLocation()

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

  // Current page title from nav items
  const currentPage = NAV_ITEMS.find(n => n.path === location.pathname)
  const pageTitle   = currentPage?.label || 'Dashboard'

  // Group nav items by section
  const sections = [...new Set(NAV_ITEMS.map(n => n.section))]

  if (loading) {
    return (
      <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh' }}>
        <div className="spin" />
      </div>
    )
  }

  return (
    <div className="shell">

      {/* ── SIDEBAR ── */}
      <aside className="sidebar">

        {/* Brand */}
        <div className="sb-brand">
          <div className="sb-brand-icon">🎓</div>
          <div className="sb-brand-name">
            Attendance<span>OS</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="sb-nav">
          {sections.map(section => (
            <div key={section}>
              <div className="sb-section">{section}</div>
              {NAV_ITEMS.filter(n => n.section === section).map(item => (
                <div
                  key={item.path}
                  className={`sb-item ${location.pathname === item.path ? 'active' : ''}`}
                  onClick={() => navigate(item.path)}
                >
                  <span className="sb-icon">{item.icon}</span>
                  {item.label}
                </div>
              ))}
            </div>
          ))}
        </nav>

        {/* HOD Info + Logout */}
        <div className="sb-footer">
          <div className="hod-chip">
            <div className="hod-av">
              {hod?.name?.[0]?.toUpperCase() || 'H'}
            </div>
            <div>
              <div className="hod-nm">{hod?.name || 'HOD'}</div>
              <div className="hod-dep">{hod?.department || ''}</div>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            Sign Out
          </button>
        </div>

      </aside>

      {/* ── MAIN ── */}
      <div className="main">

        {/* Topbar */}
        <header className="topbar">
          <div className="topbar-title">{pageTitle}</div>
          <div className="topbar-right">
            <span className="topbar-dept">{hod?.department}</span>
          </div>
        </header>

        {/* Page Content */}
        <div className="content">
          <Routes>

            {/* Each page route — uncomment as we build them */}
            {/* <Route path="/"         element={<Dashboard />} /> */}
            {/* <Route path="/students" element={<Students />}  /> */}
            {/* <Route path="/teachers" element={<Teachers />}  /> */}
            {/* <Route path="/sessions" element={<Sessions />}  /> */}
            {/* <Route path="/records"  element={<Records />}   /> */}
            {/* <Route path="/reports"  element={<PDFReports />}/> */}

            {/* Temporary placeholders — replaced step by step */}
           <Route path="/" element={<Dashboard />} />
           <Route path="/students" element={<Students />} /> 
           <Route path="/teachers" element={<Teachers />} />

           <Route path="/sessions" element={<Sessions />} />
           <Route path="/records" element={<Records />} />
           <Route path="/reports" element={<PDFReports />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>

      </div>
    </div>
  )
}

// Temporary placeholder shown until each page is built
function Placeholder({ title, icon, step }) {
  return (
    <div className="placeholder">
      <div className="placeholder-icon">{icon}</div>
      <div className="placeholder-title">{title}</div>
      <div className="placeholder-step">Coming in {step}</div>
    </div>
  )
}