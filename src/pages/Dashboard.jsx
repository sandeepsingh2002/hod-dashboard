import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import './Dashboard.css'

export default function Dashboard() {
  const [stats, setStats]     = useState({ students:0, teachers:0, todaySessions:0, avgAttendance:'—' })
  const [subjects, setSubjects] = useState([])
  const [yearData, setYearData] = useState([])
  const [recentSessions, setRecentSessions] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadDashboard()
  }, [])

  async function loadDashboard() {
    setLoading(true)
    try {
      // Get current HOD
      const { data: { user } } = await supabase.auth.getUser()
      const { data: hod } = await supabase
        .from('hod')
        .select('id')
        .eq('id', user.id)
        .single()

      const hodId = hod.id

      // ── 1. Total Students ──
      const { count: studentCount } = await supabase
        .from('student')
        .select('*', { count: 'exact', head: true })
        .eq('hod_id', hodId)

      // ── 2. Total Teachers ──
      const { count: teacherCount } = await supabase
        .from('teacher')
        .select('*', { count: 'exact', head: true })
        .eq('hod_id', hodId)

      // ── 3. Get all teachers for this HOD ──
      const { data: teachers } = await supabase
        .from('teacher')
        .select('id')
        .eq('hod_id', hodId)

      const teacherIds = teachers?.map(t => t.id) || []

      // ── 4. Sessions today ──
      const today = new Date().toISOString().split('T')[0]
      const { count: todayCount } = await supabase
        .from('attendance_session')
        .select('*', { count: 'exact', head: true })
        .in('teacher_id', teacherIds.length ? teacherIds : ['none'])
        .eq('date', today)

      // ── 5. All sessions ──
      const { data: allSessions } = await supabase
        .from('attendance_session')
        .select('id, subject, year, date, is_active, teacher:teacher_id(name)')
        .in('teacher_id', teacherIds.length ? teacherIds : ['none'])
        .order('date', { ascending: false })

      const sessionIds = allSessions?.map(s => s.id) || []

      // ── 6. All attendance records ──
      const { data: allRecords } = sessionIds.length
        ? await supabase
            .from('attendance_record')
            .select('session_id, status')
            .in('session_id', sessionIds)
        : { data: [] }

      // ── 7. Avg attendance ──
      const total   = allRecords?.length || 0
      const present = allRecords?.filter(r => r.status === 'present').length || 0
      const avg     = total > 0 ? Math.round((present / total) * 100) + '%' : '—'

      setStats({
        students:      studentCount || 0,
        teachers:      teacherCount || 0,
        todaySessions: todayCount   || 0,
        avgAttendance: avg,
      })

      // ── 8. Subject-wise attendance ──
      const subjectMap = {}
      allSessions?.forEach(s => {
        if (!subjectMap[s.subject]) subjectMap[s.subject] = { sessIds: [] }
        subjectMap[s.subject].sessIds.push(s.id)
      })

      const subjectStats = Object.entries(subjectMap).map(([subject, val]) => {
        const recs    = allRecords?.filter(r => val.sessIds.includes(r.session_id)) || []
        const total   = recs.length
        const present = recs.filter(r => r.status === 'present').length
        const pct     = total > 0 ? Math.round((present / total) * 100) : 0
        return { subject, pct, total }
      })
      // Sort by percentage descending
      subjectStats.sort((a, b) => b.pct - a.pct)
      setSubjects(subjectStats)

      // ── 9. Year-wise breakdown ──
      const { data: students } = await supabase
        .from('student')
        .select('year')
        .eq('hod_id', hodId)

      const yearStats = [1, 2, 3, 4].map(yr => {
        const yrStudents = students?.filter(s => s.year === yr).length || 0
        const yrSessions = allSessions?.filter(s => s.year === yr) || []
        const yrSessIds  = yrSessions.map(s => s.id)
        const yrRecords  = allRecords?.filter(r => yrSessIds.includes(r.session_id)) || []
        const yrPresent  = yrRecords.filter(r => r.status === 'present').length
        const yrPct      = yrRecords.length > 0
          ? Math.round((yrPresent / yrRecords.length) * 100)
          : 0
        return {
          year: yr,
          students: yrStudents,
          sessions: yrSessions.length,
          pct: yrPct,
        }
      })
      setYearData(yearStats)

      // ── 10. Recent 8 sessions ──
      const recent = allSessions?.slice(0, 8).map(s => {
        const recs    = allRecords?.filter(r => r.session_id === s.id) || []
        const present = recs.filter(r => r.status === 'present').length
        return { ...s, present, total: recs.length }
      })
      setRecentSessions(recent || [])

    } catch (err) {
      console.error('Dashboard error:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="dash-loading">
        <div className="spin" />
        <p>Loading dashboard…</p>
      </div>
    )
  }

  return (
    <div className="dashboard">

      {/* ── STAT CARDS ── */}
      <div className="stats-grid">
        <StatCard
          label="Total Students"
          value={stats.students}
          sub="Across all years"
          color="blue"
        />
        <StatCard
          label="Total Teachers"
          value={stats.teachers}
          sub="Active accounts"
          color="purple"
        />
        <StatCard
          label="Sessions Today"
          value={stats.todaySessions}
          sub={new Date().toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'short' })}
          color="amber"
        />
        <StatCard
          label="Avg Attendance"
          value={stats.avgAttendance}
          sub="Overall all sessions"
          color="green"
        />
      </div>

      {/* ── TWO COLUMN ROW ── */}
      <div className="dash-row">

        {/* Subject-wise attendance */}
        <div className="dash-card">
          <div className="dash-card-head">
            <h3>Attendance by Subject</h3>
            <p>All-time session stats</p>
          </div>
          {subjects.length === 0
            ? <Empty text="No sessions found yet" />
            : subjects.map(s => (
              <SubjectBar key={s.subject} subject={s.subject} pct={s.pct} />
            ))
          }
        </div>

        {/* Year-wise breakdown */}
        <div className="dash-card">
          <div className="dash-card-head">
            <h3>Year-wise Breakdown</h3>
            <p>Students and sessions per year</p>
          </div>
          {yearData.map(y => (
            <div className="year-row" key={y.year}>
              <div className="year-label">
                <span className="year-badge">Y{y.year}</span>
                <span className="year-info">{y.students} students · {y.sessions} sessions</span>
              </div>
              <div className="year-pct" style={{ color: pctColor(y.pct) }}>
                {y.sessions > 0 ? y.pct + '%' : '—'}
              </div>
            </div>
          ))}
        </div>

      </div>

      {/* ── RECENT SESSIONS TABLE ── */}
      <div className="dash-card">
        <div className="dash-card-head">
          <h3>Recent Sessions</h3>
          <p>Last 8 attendance sessions</p>
        </div>
        {recentSessions.length === 0
          ? <Empty text="No sessions yet" />
          : (
            <div className="tbl-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Teacher</th>
                    <th>Year</th>
                    <th>Date</th>
                    <th>Present / Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSessions.map(s => (
                    <tr key={s.id}>
                      <td><strong>{s.subject}</strong></td>
                      <td>{s.teacher?.name || '—'}</td>
                      <td>Year {s.year}</td>
                      <td>{s.date}</td>
                      <td>
                        <span style={{ color: pctColor(s.total > 0 ? Math.round(s.present/s.total*100) : 0) }}>
                          {s.present} / {s.total}
                        </span>
                      </td>
                      <td>
                        {s.is_active
                          ? <span className="badge badge-green">● Active</span>
                          : <span className="badge badge-muted">Closed</span>
                        }
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </div>

    </div>
  )
}

// ── HELPER COMPONENTS ──

function StatCard({ label, value, sub, color }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className={`stat-value color-${color}`}>{value}</div>
      <div className="stat-sub">{sub}</div>
    </div>
  )
}

function SubjectBar({ subject, pct }) {
  const color = pctColor(pct)
  return (
    <div className="subject-row">
      <div className="subject-name">{subject}</div>
      <div className="subject-bar-wrap">
        <div className="subject-bar">
          <div
            className="subject-bar-fill"
            style={{ width: pct + '%', background: color }}
          />
        </div>
      </div>
      <div className="subject-pct" style={{ color }}>{pct}%</div>
    </div>
  )
}

function Empty({ text }) {
  return (
    <div className="dash-empty">
      <span>📭</span>
      <p>{text}</p>
    </div>
  )
}

// Returns color based on attendance percentage
function pctColor(pct) {
  if (pct >= 75) return 'var(--green)'
  if (pct >= 50) return 'var(--amber)'
  return 'var(--red)'
}