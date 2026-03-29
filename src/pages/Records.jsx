import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { EmptyState, LoadingState, PageHeader, StatusBadge, cn } from '../components/ui'

export default function Records() {
  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState([])
  const [loading, setLoading] = useState(false)
  const [hodId, setHodId] = useState(null)
  const [searched, setSearched] = useState(false)
  const [yearFilter, setYearFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [viewMode, setViewMode] = useState('summary')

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

      const { data: teachers } = await supabase
        .from('teacher')
        .select('id')
        .eq('hod_id', hid)

      const teacherIds = teachers?.map((teacher) => teacher.id) || []
      if (!teacherIds.length) {
        setRecords([])
        setSummary([])
        setLoading(false)
        return
      }

      let sessionQuery = supabase
        .from('attendance_session')
        .select('id, subject, year, date, teacher:teacher_id(name)')
        .in('teacher_id', teacherIds)

      if (yearFilter) sessionQuery = sessionQuery.eq('year', parseInt(yearFilter, 10))
      if (fromDate) sessionQuery = sessionQuery.gte('date', fromDate)
      if (toDate) sessionQuery = sessionQuery.lte('date', toDate)
      if (subjectFilter) sessionQuery = sessionQuery.ilike('subject', `%${subjectFilter}%`)

      const { data: sessions, error: sessionError } = await sessionQuery
      if (sessionError) throw sessionError

      const sessionIds = sessions?.map((session) => session.id) || []
      if (!sessionIds.length) {
        setRecords([])
        setSummary([])
        setLoading(false)
        return
      }

      const { data: fetchedRecords, error: recordError } = await supabase
        .from('attendance_record')
        .select('*, student:student_id(name, enrollment_no, year)')
        .in('session_id', sessionIds)
        .order('marked_at', { ascending: false })

      if (recordError) throw recordError

      const sessionMap = {}
      sessions?.forEach((session) => {
        sessionMap[session.id] = session
      })

      const enriched = fetchedRecords?.map((record) => ({
        ...record,
        session: sessionMap[record.session_id],
      })) || []

      enriched.sort((left, right) => {
        const leftEnrollment = left.student?.enrollment_no || ''
        const rightEnrollment = right.student?.enrollment_no || ''
        return leftEnrollment.localeCompare(rightEnrollment, undefined, { numeric: true, sensitivity: 'base' })
      })

      setRecords(enriched)

      const studentMap = {}
      enriched.forEach((record) => {
        const studentId = record.student_id
        if (!studentMap[studentId]) {
          studentMap[studentId] = {
            id: studentId,
            name: record.student?.name || '--',
            enrollment: record.student?.enrollment_no || '--',
            year: record.student?.year,
            present: 0,
            total: 0,
            subjects: new Set(),
          }
        }

        studentMap[studentId].total += 1
        if (record.status === 'present') studentMap[studentId].present += 1
        if (record.session?.subject) studentMap[studentId].subjects.add(record.session.subject)
      })

      const summaryList = Object.values(studentMap).map((student) => ({
        ...student,
        pct: student.total > 0 ? Math.round((student.present / student.total) * 100) : 0,
        subjects: [...student.subjects].join(', '),
      }))

      summaryList.sort((left, right) => {
        const leftEnrollment = left.enrollment || ''
        const rightEnrollment = right.enrollment || ''
        return leftEnrollment.localeCompare(rightEnrollment, undefined, { numeric: true, sensitivity: 'base' })
      })
      setSummary(summaryList)
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  const below75 = summary.filter((student) => student.pct < 75).length
  const above75 = summary.filter((student) => student.pct >= 75).length
  const avgPct = summary.length ? Math.round(summary.reduce((sum, student) => sum + student.pct, 0) / summary.length) : 0

  return (
    <div className="page-shell">
      <PageHeader
        title="Attendance records"
        subtitle="Filter by date range, year, or subject to inspect detailed and summary attendance."
      />

      <div className="surface-panel p-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Field label="From date">
            <input type="date" className="field-input" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
          </Field>
          <Field label="To date">
            <input type="date" className="field-input" value={toDate} onChange={(event) => setToDate(event.target.value)} />
          </Field>
          <Field label="Year">
            <select className="field-select" value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
              <option value="">All Years</option>
              <option value="1">Year 1</option>
              <option value="2">Year 2</option>
              <option value="3">Year 3</option>
              <option value="4">Year 4</option>
            </select>
          </Field>
          <Field label="Subject">
            <input
              type="text"
              className="field-input"
              placeholder="Data Structures"
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            />
          </Field>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button className="btn-primary" onClick={handleFilter} disabled={loading}>
            {loading ? 'Searching...' : 'Search records'}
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

      {loading ? (
        <LoadingState label="Searching attendance records..." />
      ) : !searched ? (
        <EmptyState icon="AR" text="Set your filters and run a search to load attendance records." />
      ) : summary.length === 0 ? (
        <EmptyState icon="NR" text="No records found for the selected filters." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatTile label="Students" value={summary.length} />
            <StatTile label="Total Records" value={records.length} />
            <StatTile label="Above 75%" value={above75} tone="text-emerald-300" />
            <StatTile label="Below 75%" value={below75} tone="text-rose-300" />
            <StatTile label="Avg Attendance" value={`${avgPct}%`} tone={toneText(avgPct)} />
          </div>

          <div className="flex w-full flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-2 sm:w-fit sm:flex-row">
            <button
              className={cn(
                'rounded-xl px-4 py-2 text-sm font-medium transition',
                viewMode === 'summary' ? 'bg-amber-300 text-slate-950' : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
              )}
              onClick={() => setViewMode('summary')}
            >
              Student summary
            </button>
            <button
              className={cn(
                'rounded-xl px-4 py-2 text-sm font-medium transition',
                viewMode === 'detailed' ? 'bg-amber-300 text-slate-950' : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
              )}
              onClick={() => setViewMode('detailed')}
            >
              Detailed records
            </button>
          </div>

          {viewMode === 'summary' ? (
            <div className="table-card">
              <div className="tbl-wrap">
                <table className="app-table">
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
                    {summary.map((student, index) => (
                      <tr key={student.id}>
                        <td className="text-slate-500">{index + 1}</td>
                        <td className="font-semibold text-white">{student.name}</td>
                        <td><span className="code-pill">{student.enrollment}</span></td>
                        <td><span className="year-chip">Year {student.year}</span></td>
                        <td className="max-w-[16rem] truncate text-slate-400">{student.subjects}</td>
                        <td className="font-semibold text-emerald-300">{student.present}</td>
                        <td>{student.total}</td>
                        <td>
                          <div className="flex min-w-[12rem] items-center gap-3">
                            <span className={cn('w-12 font-semibold', toneText(student.pct))}>{student.pct}%</span>
                            <div className="h-2 flex-1 rounded-full bg-white/[0.06]">
                              <div className={cn('h-2 rounded-full', toneBar(student.pct))} style={{ width: `${student.pct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td>
                          {student.pct >= 75 ? <StatusBadge tone="success">Safe</StatusBadge> : <StatusBadge tone="danger">Low</StatusBadge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="table-card">
              <div className="tbl-wrap">
                <table className="app-table">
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
                    {records.map((record, index) => (
                      <tr key={record.id}>
                        <td className="text-slate-500">{index + 1}</td>
                        <td className="font-semibold text-white">{record.student?.name || '--'}</td>
                        <td><span className="code-pill">{record.student?.enrollment_no || '--'}</span></td>
                        <td>{record.session?.subject || '--'}</td>
                        <td><span className="year-chip">Year {record.session?.year}</span></td>
                        <td className="text-slate-400">{formatDate(record.session?.date)}</td>
                        <td className="text-slate-400">{formatTime(record.marked_at)}</td>
                        <td>
                          {record.status === 'present' ? <StatusBadge tone="success">Present</StatusBadge> : <StatusBadge tone="danger">Absent</StatusBadge>}
                        </td>
                        <td>
                          {record.face_verified ? <StatusBadge tone="success">Yes</StatusBadge> : <StatusBadge tone="muted">No</StatusBadge>}
                        </td>
                        <td>
                          {record.is_manual_edit ? <StatusBadge tone="warning">Edited</StatusBadge> : <StatusBadge tone="muted">No</StatusBadge>}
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

function Field({ label, children }) {
  return (
    <div className="field-stack">
      <label className="field-label">{label}</label>
      {children}
    </div>
  )
}

function StatTile({ label, value, tone = 'text-white' }) {
  return (
    <div className="surface-panel p-5 text-center">
      <div className={cn('text-3xl font-bold', tone)} style={{ fontFamily: 'var(--font-display)' }}>
        {value}
      </div>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">{label}</div>
    </div>
  )
}

function toneText(pct) {
  if (pct >= 75) return 'text-emerald-300'
  if (pct >= 50) return 'text-amber-200'
  return 'text-rose-300'
}

function toneBar(pct) {
  if (pct >= 75) return 'bg-emerald-400'
  if (pct >= 50) return 'bg-amber-300'
  return 'bg-rose-400'
}

function formatDate(value) {
  if (!value) return '--'
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function formatTime(timestamp) {
  if (!timestamp) return '--'
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}
