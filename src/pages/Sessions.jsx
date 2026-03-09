import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import './Sessions.css'

export default function Sessions() {
  const [sessions, setSessions]   = useState([])
  const [filtered, setFiltered]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [hodId, setHodId]         = useState(null)

  // Filters
  const [dateFilter, setDateFilter]   = useState('')
  const [yearFilter, setYearFilter]   = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Detail modal
  const [detailModal, setDetailModal]   = useState(false)
  const [selectedSession, setSelectedSession] = useState(null)
  const [sessionRecords, setSessionRecords]   = useState([])
  const [recordsLoading, setRecordsLoading]   = useState(false)

  useEffect(() => { init() }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    setHodId(user.id)
    await loadSessions(user.id)
  }

  async function loadSessions(hid) {
    setLoading(true)
    try {
      // Get all teachers for this HOD
      const { data: teachers } = await supabase
        .from('teacher')
        .select('id')
        .eq('hod_id', hid || hodId)

      const teacherIds = teachers?.map(t => t.id) || []

      if (!teacherIds.length) {
        setSessions([])
        setFiltered([])
        setLoading(false)
        return
      }

      // Get all sessions with teacher name joined
      const { data, error } = await supabase
        .from('attendance_session')
        .select('*, teacher:teacher_id(name, subject)')
        .in('teacher_id', teacherIds)
        .order('date', { ascending: false })
        .order('opened_at', { ascending: false })

      if (error) throw error

      // Get attendance counts per session
      const sessionIds = data?.map(s => s.id) || []
      let countMap = {}

      if (sessionIds.length) {
        const { data: records } = await supabase
          .from('attendance_record')
          .select('session_id, status')
          .in('session_id', sessionIds)

        records?.forEach(r => {
          if (!countMap[r.session_id]) countMap[r.session_id] = { present: 0, total: 0 }
          countMap[r.session_id].total++
          if (r.status === 'present') countMap[r.session_id].present++
        })
      }

      const enriched = data?.map(s => ({
        ...s,
        present: countMap[s.id]?.present || 0,
        total:   countMap[s.id]?.total   || 0,
      })) || []

      setSessions(enriched)
      setFiltered(enriched)

    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  // Apply filters
  useEffect(() => {
    let list = sessions
    if (dateFilter)   list = list.filter(s => s.date === dateFilter)
    if (yearFilter)   list = list.filter(s => String(s.year) === yearFilter)
    if (statusFilter === 'active')  list = list.filter(s => s.is_active)
    if (statusFilter === 'closed')  list = list.filter(s => !s.is_active)
    setFiltered(list)
  }, [dateFilter, yearFilter, statusFilter, sessions])

  // Open session detail modal
  async function openDetail(session) {
    setSelectedSession(session)
    setDetailModal(true)
    setRecordsLoading(true)
    setSessionRecords([])

    try {
      const { data, error } = await supabase
        .from('attendance_record')
        .select('*, student:student_id(name, enrollment_no)')
        .eq('session_id', session.id)
        .order('marked_at', { ascending: true })

      if (error) throw error
      setSessionRecords(data || [])
    } catch (err) {
      console.error(err)
    } finally {
      setRecordsLoading(false)
    }
  }

  function formatTime(ts) {
    if (!ts) return '—'
    return new Date(ts).toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit'
    })
  }

  function formatDate(d) {
    if (!d) return '—'
    return new Date(d).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric'
    })
  }

  return (
    <div className="sessions-page">

      {/* ── HEADER ── */}
      <div className="page-header">
        <div>
          <h2>Sessions</h2>
          <p>{filtered.length} session{filtered.length !== 1 ? 's' : ''} found</p>
        </div>
        <button className="btn-ghost" onClick={() => loadSessions()}>
          ↻ Refresh
        </button>
      </div>

      {/* ── FILTERS ── */}
      <div className="filter-bar">
        <input
          type="date"
          className="filter-input"
          value={dateFilter}
          onChange={e => setDateFilter(e.target.value)}
          title="Filter by date"
        />
        <select
          className="filter-select"
          value={yearFilter}
          onChange={e => setYearFilter(e.target.value)}
        >
          <option value="">All Years</option>
          <option value="1">Year 1</option>
          <option value="2">Year 2</option>
          <option value="3">Year 3</option>
          <option value="4">Year 4</option>
        </select>
        <select
          className="filter-select"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="closed">Closed</option>
        </select>
        <button
          className="btn-ghost"
          onClick={() => {
            setDateFilter('')
            setYearFilter('')
            setStatusFilter('')
          }}
        >
          Clear
        </button>
      </div>

      {/* ── TABLE ── */}
      {loading ? (
        <div className="page-loading"><div className="spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="page-empty">
          <span>📋</span>
          <p>No sessions found</p>
        </div>
      ) : (
        <div className="table-card">
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Teacher</th>
                  <th>Year</th>
                  <th>Date</th>
                  <th>PIN</th>
                  <th>Opened</th>
                  <th>Closed</th>
                  <th>Present / Total</th>
                  <th>Status</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(s => {
                  const pct = s.total > 0
                    ? Math.round((s.present / s.total) * 100)
                    : 0

                  return (
                    <tr key={s.id}>

                      <td><strong>{s.subject}</strong></td>

                      <td>{s.teacher?.name || '—'}</td>

                      <td>
                        <span className="year-chip">Year {s.year}</span>
                      </td>

                      <td>{formatDate(s.date)}</td>

                      <td>
                        <code className="pin-code">{s.session_pin}</code>
                      </td>

                      <td className="muted-text">{formatTime(s.opened_at)}</td>

                      <td className="muted-text">{formatTime(s.closed_at)}</td>

                      <td>
                        <span style={{ color: pctColor(pct), fontWeight: 600 }}>
                          {s.present} / {s.total}
                        </span>
                        {s.total > 0 && (
                          <span className="pct-text"> ({pct}%)</span>
                        )}
                      </td>

                      <td>
                        {s.is_active
                          ? <span className="badge badge-green">● Active</span>
                          : <span className="badge badge-muted">Closed</span>
                        }
                      </td>

                      <td>
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() => openDetail(s)}
                        >
                          View →
                        </button>
                      </td>

                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── DETAIL MODAL ── */}
      {detailModal && selectedSession && (
        <div className="modal-overlay" onClick={() => setDetailModal(false)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>

            {/* Modal header */}
            <div className="detail-header">
              <div>
                <h3>{selectedSession.subject}</h3>
                <p className="modal-sub">
                  {selectedSession.teacher?.name} · Year {selectedSession.year} · {formatDate(selectedSession.date)}
                </p>
              </div>
              <div className="detail-stats">
                <div className="detail-stat">
                  <span className="detail-stat-val" style={{ color: 'var(--green)' }}>
                    {selectedSession.present}
                  </span>
                  <span className="detail-stat-label">Present</span>
                </div>
                <div className="detail-stat">
                  <span className="detail-stat-val" style={{ color: 'var(--red)' }}>
                    {selectedSession.total - selectedSession.present}
                  </span>
                  <span className="detail-stat-label">Absent</span>
                </div>
                <div className="detail-stat">
                  <span className="detail-stat-val">{selectedSession.total}</span>
                  <span className="detail-stat-label">Total</span>
                </div>
              </div>
            </div>

            {/* Session info row */}
            <div className="session-info-row">
              <div className="session-info-item">
                <span className="info-label">PIN</span>
                <code className="pin-code">{selectedSession.session_pin}</code>
              </div>
              <div className="session-info-item">
                <span className="info-label">Subnet</span>
                <span className="info-val">{selectedSession.router_subnet || '—'}</span>
              </div>
              <div className="session-info-item">
                <span className="info-label">Opened</span>
                <span className="info-val">{formatTime(selectedSession.opened_at)}</span>
              </div>
              <div className="session-info-item">
                <span className="info-label">Closed</span>
                <span className="info-val">{formatTime(selectedSession.closed_at)}</span>
              </div>
              <div className="session-info-item">
                <span className="info-label">Status</span>
                {selectedSession.is_active
                  ? <span className="badge badge-green">● Active</span>
                  : <span className="badge badge-muted">Closed</span>
                }
              </div>
            </div>

            {/* Attendance list */}
            {recordsLoading ? (
              <div className="page-loading"><div className="spin" /></div>
            ) : sessionRecords.length === 0 ? (
              <div className="page-empty" style={{ padding: '30px' }}>
                <span>📭</span>
                <p>No attendance records for this session</p>
              </div>
            ) : (
              <div className="tbl-wrap" style={{ marginTop: 16 }}>
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student</th>
                      <th>Enrollment</th>
                      <th>Status</th>
                      <th>Marked At</th>
                      <th>Face</th>
                      <th>Manual Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionRecords.map((r, i) => (
                      <tr key={r.id}>
                        <td className="muted-text">{i + 1}</td>
                        <td><strong>{r.student?.name || '—'}</strong></td>
                        <td>
                          <code className="code-text">{r.student?.enrollment_no || '—'}</code>
                        </td>
                        <td>
                          {r.status === 'present'
                            ? <span className="badge badge-green">✓ Present</span>
                            : <span className="badge badge-red">✗ Absent</span>
                          }
                        </td>
                        <td className="muted-text">{formatTime(r.marked_at)}</td>
                        <td>
                          {r.face_verified
                            ? <span className="badge badge-green">✓</span>
                            : <span className="badge badge-muted">—</span>
                          }
                        </td>
                        <td>
                          {r.is_manual_edit
                            ? <span className="badge badge-amber">Edited</span>
                            : <span className="badge badge-muted">—</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="modal-footer">
              <button className="btn-ghost" onClick={() => setDetailModal(false)}>
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}

function pctColor(pct) {
  if (pct >= 75) return 'var(--green)'
  if (pct >= 50) return 'var(--amber)'
  return 'var(--red)'
}