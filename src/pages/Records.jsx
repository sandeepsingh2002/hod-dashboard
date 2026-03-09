import { useState } from 'react'
import { supabase } from '../lib/supabase'
import './Records.css'

export default function Records() {
  const [records, setRecords]     = useState([])
  const [summary, setSummary]     = useState([])
  const [loading, setLoading]     = useState(false)
  const [hodId, setHodId]         = useState(null)
  const [searched, setSearched]   = useState(false)

  // Filters
  const [yearFilter, setYearFilter]   = useState('')
  const [fromDate, setFromDate]       = useState('')
  const [toDate, setToDate]           = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [viewMode, setViewMode]       = useState('summary') // 'summary' | 'detailed'

  async function getHodId() {
    if (hodId) return hodId
    const { data: { user } } = await supabase.auth.getUser()
    setHodId(user.id)
    return user.id
  }

  async function handleFilter() {
    setLoading(true)
    setSearched(true)
    try {
      const hid = await getHodId()

      // Get all teachers for this HOD
      const { data: teachers } = await supabase
        .from('teacher')
        .select('id')
        .eq('hod_id', hid)

      const teacherIds = teachers?.map(t => t.id) || []
      if (!teacherIds.length) {
        setRecords([])
        setSummary([])
        setLoading(false)
        return
      }

      // Build session query
      let sessQuery = supabase
        .from('attendance_session')
        .select('id, subject, year, date, teacher:teacher_id(name)')
        .in('teacher_id', teacherIds)

      if (yearFilter)    sessQuery = sessQuery.eq('year', parseInt(yearFilter))
      if (fromDate)      sessQuery = sessQuery.gte('date', fromDate)
      if (toDate)        sessQuery = sessQuery.lte('date', toDate)
      if (subjectFilter) sessQuery = sessQuery.ilike('subject', `%${subjectFilter}%`)

      const { data: sessions, error: sessErr } = await sessQuery
      if (sessErr) throw sessErr

      const sessionIds = sessions?.map(s => s.id) || []

      if (!sessionIds.length) {
        setRecords([])
        setSummary([])
        setLoading(false)
        return
      }

      // Get all records for these sessions
      const { data: recs, error: recErr } = await supabase
        .from('attendance_record')
        .select('*, student:student_id(name, enrollment_no, year)')
        .in('session_id', sessionIds)
        .order('marked_at', { ascending: false })

      if (recErr) throw recErr

      // Enrich records with session info
      const sessMap = {}
      sessions?.forEach(s => { sessMap[s.id] = s })

      const enriched = recs?.map(r => ({
        ...r,
        session: sessMap[r.session_id],
      })) || []

      setRecords(enriched)

      // Build per-student summary
      const studentMap = {}
      enriched.forEach(r => {
        const sid = r.student_id
        if (!studentMap[sid]) {
          studentMap[sid] = {
            id:           sid,
            name:         r.student?.name || '—',
            enrollment:   r.student?.enrollment_no || '—',
            year:         r.student?.year,
            present:      0,
            total:        0,
            subjects:     new Set(),
          }
        }
        studentMap[sid].total++
        if (r.status === 'present') studentMap[sid].present++
        if (r.session?.subject) studentMap[sid].subjects.add(r.session.subject)
      })

      const summaryList = Object.values(studentMap).map(s => ({
        ...s,
        pct:      s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
        subjects: [...s.subjects].join(', '),
      }))

      // Sort by percentage ascending (low attendance first)
      summaryList.sort((a, b) => a.pct - b.pct)
      setSummary(summaryList)

    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  function pctColor(pct) {
    if (pct >= 75) return 'var(--green)'
    if (pct >= 50) return 'var(--amber)'
    return 'var(--red)'
  }

  function formatDate(d) {
    if (!d) return '—'
    return new Date(d).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric'
    })
  }

  function formatTime(ts) {
    if (!ts) return '—'
    return new Date(ts).toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit'
    })
  }

  // Stats from summary
  const below75  = summary.filter(s => s.pct < 75).length
  const above75  = summary.filter(s => s.pct >= 75).length
  const avgPct   = summary.length
    ? Math.round(summary.reduce((a, s) => a + s.pct, 0) / summary.length)
    : 0

  return (
    <div className="records-page">

      {/* ── HEADER ── */}
      <div className="page-header">
        <div>
          <h2>Attendance Records</h2>
          <p>Filter by date range, year or subject</p>
        </div>
      </div>

      {/* ── FILTER PANEL ── */}
      <div className="filter-panel">
        <div className="filter-grid">

          <div className="filter-field">
            <label>From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label>To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label>Year</label>
            <select
              value={yearFilter}
              onChange={e => setYearFilter(e.target.value)}
            >
              <option value="">All Years</option>
              <option value="1">Year 1</option>
              <option value="2">Year 2</option>
              <option value="3">Year 3</option>
              <option value="4">Year 4</option>
            </select>
          </div>

          <div className="filter-field">
            <label>Subject</label>
            <input
              type="text"
              placeholder="e.g. Data Structures"
              value={subjectFilter}
              onChange={e => setSubjectFilter(e.target.value)}
            />
          </div>

        </div>

        <div className="filter-actions">
          <button className="btn-primary" onClick={handleFilter} disabled={loading}>
            {loading ? 'Searching…' : 'Search Records'}
          </button>
          <button
            className="btn-ghost"
            onClick={() => {
              setFromDate('')
              setToDate('')
              setYearFilter('')
              setSubjectFilter('')
              setRecords([])
              setSummary([])
              setSearched(false)
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {/* ── RESULTS ── */}
      {loading ? (
        <div className="page-loading"><div className="spin" /></div>

      ) : !searched ? (
        <div className="page-empty">
          <span>🗂️</span>
          <p>Set filters above and click Search Records</p>
        </div>

      ) : summary.length === 0 ? (
        <div className="page-empty">
          <span>📭</span>
          <p>No records found for selected filters</p>
        </div>

      ) : (
        <>
          {/* ── QUICK STATS ── */}
          <div className="rec-stats-row">
            <div className="rec-stat">
              <div className="rec-stat-val">{summary.length}</div>
              <div className="rec-stat-label">Students</div>
            </div>
            <div className="rec-stat">
              <div className="rec-stat-val">{records.length}</div>
              <div className="rec-stat-label">Total Records</div>
            </div>
            <div className="rec-stat">
              <div className="rec-stat-val" style={{ color: 'var(--green)' }}>{above75}</div>
              <div className="rec-stat-label">Above 75%</div>
            </div>
            <div className="rec-stat">
              <div className="rec-stat-val" style={{ color: 'var(--red)' }}>{below75}</div>
              <div className="rec-stat-label">Below 75%</div>
            </div>
            <div className="rec-stat">
              <div
                className="rec-stat-val"
                style={{ color: pctColor(avgPct) }}
              >
                {avgPct}%
              </div>
              <div className="rec-stat-label">Avg Attendance</div>
            </div>
          </div>

          {/* ── VIEW TOGGLE ── */}
          <div className="view-toggle">
            <button
              className={viewMode === 'summary' ? 'toggle-btn active' : 'toggle-btn'}
              onClick={() => setViewMode('summary')}
            >
              Student Summary
            </button>
            <button
              className={viewMode === 'detailed' ? 'toggle-btn active' : 'toggle-btn'}
              onClick={() => setViewMode('detailed')}
            >
              Detailed Records
            </button>
          </div>

          {/* ── SUMMARY VIEW ── */}
          {viewMode === 'summary' && (
            <div className="table-card">
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student</th>
                      <th>Enrollment</th>
                      <th>Year</th>
                      <th>Subjects</th>
                      <th>Present</th>
                      <th>Total</th>
                      <th>Attendance %</th>
                      <th>75% Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.map((s, i) => (
                      <tr key={s.id}>
                        <td className="muted-text">{i + 1}</td>
                        <td><strong>{s.name}</strong></td>
                        <td>
                          <code className="code-text">{s.enrollment}</code>
                        </td>
                        <td>
                          <span className="year-chip">Year {s.year}</span>
                        </td>
                        <td className="muted-text subject-cell">{s.subjects}</td>
                        <td style={{ color: 'var(--green)', fontWeight: 600 }}>
                          {s.present}
                        </td>
                        <td>{s.total}</td>
                        <td>
                          <div className="pct-cell">
                            <span
                              className="pct-num"
                              style={{ color: pctColor(s.pct) }}
                            >
                              {s.pct}%
                            </span>
                            <div className="mini-bar">
                              <div
                                className="mini-bar-fill"
                                style={{
                                  width: s.pct + '%',
                                  background: pctColor(s.pct)
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td>
                          {s.pct >= 75
                            ? <span className="badge badge-green">✓ Safe</span>
                            : <span className="badge badge-red">⚠ Low</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── DETAILED VIEW ── */}
          {viewMode === 'detailed' && (
            <div className="table-card">
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student</th>
                      <th>Enrollment</th>
                      <th>Subject</th>
                      <th>Year</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Status</th>
                      <th>Face</th>
                      <th>Manual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r, i) => (
                      <tr key={r.id}>
                        <td className="muted-text">{i + 1}</td>
                        <td><strong>{r.student?.name || '—'}</strong></td>
                        <td>
                          <code className="code-text">
                            {r.student?.enrollment_no || '—'}
                          </code>
                        </td>
                        <td>{r.session?.subject || '—'}</td>
                        <td>
                          <span className="year-chip">
                            Year {r.session?.year}
                          </span>
                        </td>
                        <td className="muted-text">
                          {formatDate(r.session?.date)}
                        </td>
                        <td className="muted-text">
                          {formatTime(r.marked_at)}
                        </td>
                        <td>
                          {r.status === 'present'
                            ? <span className="badge badge-green">✓ Present</span>
                            : <span className="badge badge-red">✗ Absent</span>
                          }
                        </td>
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
            </div>
          )}
        </>
      )}

    </div>
  )
}