import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EmptyState, LoadingState, PageHeader, StatusBadge, cn } from '../components/ui'

export default function Sessions() {
  const [sessions, setSessions] = useState([])
  const [filtered, setFiltered] = useState([])
  const [loading, setLoading] = useState(true)
  const [hodId, setHodId] = useState(null)
  const [dateFilter, setDateFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [detailModal, setDetailModal] = useState(false)
  const [selectedSession, setSelectedSession] = useState(null)
  const [sessionRecords, setSessionRecords] = useState([])
  const [recordsLoading, setRecordsLoading] = useState(false)

  useEffect(() => {
    init()
  }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    setHodId(user.id)
    await loadSessions(user.id)
  }

  async function loadSessions(hid) {
    setLoading(true)

    try {
      const { data: teachers } = await supabase
        .from('teacher')
        .select('id')
        .eq('hod_id', hid || hodId)

      const teacherIds = teachers?.map((teacher) => teacher.id) || []

      if (!teacherIds.length) {
        setSessions([])
        setFiltered([])
        setLoading(false)
        return
      }

      const { data, error } = await supabase
        .from('attendance_session')
        .select('*, teacher:teacher_id(name, subject)')
        .in('teacher_id', teacherIds)
        .order('date', { ascending: false })
        .order('opened_at', { ascending: false })

      if (error) throw error

      const sessionIds = data?.map((session) => session.id) || []
      const countMap = {}

      if (sessionIds.length) {
        const { data: records } = await supabase
          .from('attendance_record')
          .select('session_id, status')
          .in('session_id', sessionIds)

        records?.forEach((record) => {
          if (!countMap[record.session_id]) countMap[record.session_id] = { present: 0, total: 0 }
          countMap[record.session_id].total += 1
          if (record.status === 'present') countMap[record.session_id].present += 1
        })
      }

      const enriched = data?.map((session) => ({
        ...session,
        present: countMap[session.id]?.present || 0,
        total: countMap[session.id]?.total || 0,
      })) || []

      setSessions(enriched)
      setFiltered(enriched)
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let list = sessions
    if (dateFilter) list = list.filter((session) => session.date === dateFilter)
    if (yearFilter) list = list.filter((session) => String(session.year) === yearFilter)
    if (statusFilter === 'active') list = list.filter((session) => session.is_active)
    if (statusFilter === 'closed') list = list.filter((session) => !session.is_active)
    setFiltered(list)
  }, [dateFilter, yearFilter, statusFilter, sessions])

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
    } catch (error) {
      console.error(error)
    } finally {
      setRecordsLoading(false)
    }
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="Sessions"
        subtitle={`${filtered.length} session${filtered.length !== 1 ? 's' : ''} in view`}
        action={<button className="btn-ghost" onClick={() => loadSessions()}>Refresh</button>}
      />

      <div className="surface-panel p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input type="date" className="filter-input" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} />
          <select className="filter-select" value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
            <option value="">All Years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
          </select>
          <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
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
            Clear filters
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading sessions..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon="SS" text="No sessions found for the current filters." />
      ) : (
        <div className="table-card">
          <div className="tbl-wrap">
            <table className="app-table">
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
                {filtered.map((session) => {
                  const pct = session.total > 0 ? Math.round((session.present / session.total) * 100) : 0

                  return (
                    <tr key={session.id}>
                      <td className="font-semibold text-white">{session.subject}</td>
                      <td>{session.teacher?.name || '--'}</td>
                      <td><span className="year-chip">Year {session.year}</span></td>
                      <td className="text-slate-400">{formatDate(session.date)}</td>
                      <td><span className="code-pill">{session.session_pin}</span></td>
                      <td className="text-slate-400">{formatTime(session.opened_at)}</td>
                      <td className="text-slate-400">{formatTime(session.closed_at)}</td>
                      <td>
                        <span className={cn('font-semibold', toneText(pct))}>
                          {session.present} / {session.total}
                        </span>
                        {session.total > 0 ? <span className="ml-2 text-xs text-slate-500">({pct}%)</span> : null}
                      </td>
                      <td>
                        {session.is_active ? <StatusBadge tone="success">Active</StatusBadge> : <StatusBadge tone="muted">Closed</StatusBadge>}
                      </td>
                      <td>
                        <button className="btn-ghost btn-sm" onClick={() => openDetail(session)}>
                          View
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

      {detailModal && selectedSession ? (
        <div className="modal-overlay" onClick={() => setDetailModal(false)}>
          <div className="modal-card modal-card-lg" onClick={(event) => event.stopPropagation()}>
            <div className="flex flex-col gap-5 border-b border-white/10 pb-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h3 className="text-2xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                  {selectedSession.subject}
                </h3>
                <p className="mt-2 text-sm text-slate-400">
                  {selectedSession.teacher?.name || '--'} | Year {selectedSession.year} | {formatDate(selectedSession.date)}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <SessionMetric label="Present" value={selectedSession.present} tone="text-emerald-300" />
                <SessionMetric label="Absent" value={selectedSession.total - selectedSession.present} tone="text-rose-300" />
                <SessionMetric label="Total" value={selectedSession.total} tone="text-white" />
              </div>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <InfoTile label="PIN" value={selectedSession.session_pin} code />
              <InfoTile label="Subnet" value={selectedSession.router_subnet || '--'} />
              <InfoTile label="Opened" value={formatTime(selectedSession.opened_at)} />
              <InfoTile label="Closed" value={formatTime(selectedSession.closed_at)} />
              <InfoTile
                label="Status"
                value={selectedSession.is_active ? 'Active' : 'Closed'}
                badge={selectedSession.is_active ? 'success' : 'muted'}
              />
            </div>

            <div className="mt-6">
              {recordsLoading ? (
                <LoadingState label="Loading attendance records..." />
              ) : sessionRecords.length === 0 ? (
                <EmptyState icon="RC" text="No attendance records for this session." />
              ) : (
                <div className="table-card">
                  <div className="tbl-wrap">
                    <table className="app-table">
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
                        {sessionRecords.map((record, index) => (
                          <tr key={record.id}>
                            <td className="text-slate-500">{index + 1}</td>
                            <td className="font-semibold text-white">{record.student?.name || '--'}</td>
                            <td><span className="code-pill">{record.student?.enrollment_no || '--'}</span></td>
                            <td>
                              {record.status === 'present' ? (
                                <StatusBadge tone="success">Present</StatusBadge>
                              ) : (
                                <StatusBadge tone="danger">Absent</StatusBadge>
                              )}
                            </td>
                            <td className="text-slate-400">{formatTime(record.marked_at)}</td>
                            <td>
                              {record.face_verified ? <StatusBadge tone="success">Verified</StatusBadge> : <StatusBadge tone="muted">--</StatusBadge>}
                            </td>
                            <td>
                              {record.is_manual_edit ? <StatusBadge tone="warning">Edited</StatusBadge> : <StatusBadge tone="muted">--</StatusBadge>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button className="btn-ghost" onClick={() => setDetailModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function SessionMetric({ label, value, tone }) {
  return (
    <div className="soft-panel px-4 py-3 text-center">
      <div className={cn('text-3xl font-bold', tone)} style={{ fontFamily: 'var(--font-display)' }}>
        {value}
      </div>
      <div className="mt-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
    </div>
  )
}

function InfoTile({ label, value, code = false, badge }) {
  return (
    <div className="soft-panel p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-2">
        {badge ? (
          <StatusBadge tone={badge}>{value}</StatusBadge>
        ) : code ? (
          <span className="code-pill">{value}</span>
        ) : (
          <div className="text-sm text-slate-200">{value}</div>
        )}
      </div>
    </div>
  )
}

function toneText(pct) {
  if (pct >= 75) return 'text-emerald-300'
  if (pct >= 50) return 'text-amber-200'
  return 'text-rose-300'
}

function formatTime(timestamp) {
  if (!timestamp) return '--'
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDate(value) {
  if (!value) return '--'
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
