import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EmptyState, LoadingState, MetricCard, PageHeader, StatusBadge, cn } from '../components/ui'

export default function Dashboard() {
  const [stats, setStats] = useState({ students: 0, teachers: 0, todaySessions: 0, avgAttendance: '--' })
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
      const { data: { user } } = await supabase.auth.getUser()
      const { data: hod } = await supabase
        .from('hod')
        .select('id')
        .eq('id', user.id)
        .single()

      const hodId = hod.id

      const { count: studentCount } = await supabase
        .from('student')
        .select('*', { count: 'exact', head: true })
        .eq('hod_id', hodId)

      const { count: teacherCount } = await supabase
        .from('teacher')
        .select('*', { count: 'exact', head: true })
        .eq('hod_id', hodId)

      const { data: teachers } = await supabase
        .from('teacher')
        .select('id')
        .eq('hod_id', hodId)

      const teacherIds = teachers?.map((teacher) => teacher.id) || []
      const today = new Date().toISOString().split('T')[0]

      const { count: todayCount } = await supabase
        .from('attendance_session')
        .select('*', { count: 'exact', head: true })
        .in('teacher_id', teacherIds.length ? teacherIds : ['none'])
        .eq('date', today)

      const { data: allSessions } = await supabase
        .from('attendance_session')
        .select('id, subject, year, date, is_active, teacher:teacher_id(name)')
        .in('teacher_id', teacherIds.length ? teacherIds : ['none'])
        .order('date', { ascending: false })

      const sessionIds = allSessions?.map((session) => session.id) || []

      const { data: allRecords } = sessionIds.length
        ? await supabase
            .from('attendance_record')
            .select('session_id, status')
            .in('session_id', sessionIds)
        : { data: [] }

      const total = allRecords?.length || 0
      const present = allRecords?.filter((record) => record.status === 'present').length || 0
      const avg = total > 0 ? `${Math.round((present / total) * 100)}%` : '--'

      setStats({
        students: studentCount || 0,
        teachers: teacherCount || 0,
        todaySessions: todayCount || 0,
        avgAttendance: avg,
      })

      const subjectMap = {}
      allSessions?.forEach((session) => {
        if (!subjectMap[session.subject]) subjectMap[session.subject] = { sessionIds: [] }
        subjectMap[session.subject].sessionIds.push(session.id)
      })

      const subjectStats = Object.entries(subjectMap).map(([subject, value]) => {
        const records = allRecords?.filter((record) => value.sessionIds.includes(record.session_id)) || []
        const subjectTotal = records.length
        const subjectPresent = records.filter((record) => record.status === 'present').length
        const pct = subjectTotal > 0 ? Math.round((subjectPresent / subjectTotal) * 100) : 0
        return { subject, pct, total: subjectTotal }
      })

      subjectStats.sort((left, right) => right.pct - left.pct)
      setSubjects(subjectStats)

      const { data: students } = await supabase
        .from('student')
        .select('year')
        .eq('hod_id', hodId)

      const yearStats = [1, 2, 3, 4].map((year) => {
        const yearStudents = students?.filter((student) => student.year === year).length || 0
        const yearSessions = allSessions?.filter((session) => session.year === year) || []
        const yearSessionIds = yearSessions.map((session) => session.id)
        const yearRecords = allRecords?.filter((record) => yearSessionIds.includes(record.session_id)) || []
        const yearPresent = yearRecords.filter((record) => record.status === 'present').length
        const pct = yearRecords.length > 0 ? Math.round((yearPresent / yearRecords.length) * 100) : 0

        return {
          year,
          students: yearStudents,
          sessions: yearSessions.length,
          pct,
        }
      })

      setYearData(yearStats)

      const recent = allSessions?.slice(0, 8).map((session) => {
        const records = allRecords?.filter((record) => record.session_id === session.id) || []
        const sessionPresent = records.filter((record) => record.status === 'present').length
        return { ...session, present: sessionPresent, total: records.length }
      })

      setRecentSessions(recent || [])
    } catch (error) {
      console.error('Dashboard error:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <LoadingState label="Loading dashboard..." />
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="Department snapshot"
        subtitle="Live attendance metrics across students, teachers, sessions, and risk zones."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total Students" value={stats.students} subtext="Across all years" tone="text-cyan-200" />
        <MetricCard label="Total Teachers" value={stats.teachers} subtext="Active teaching accounts" tone="text-violet-200" />
        <MetricCard
          label="Sessions Today"
          value={stats.todaySessions}
          subtext={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
          tone="text-amber-200"
        />
        <MetricCard label="Avg Attendance" value={stats.avgAttendance} subtext="Across all recorded sessions" tone="text-emerald-200" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="surface-panel p-5">
          <div className="mb-5">
            <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Attendance by subject
            </h3>
            <p className="text-sm text-slate-400">All-time session performance by subject.</p>
          </div>

          {subjects.length === 0 ? (
            <EmptyState icon="SB" text="No attendance sessions found yet." />
          ) : (
            <div className="space-y-4">
              {subjects.map((subject) => (
                <div key={subject.subject} className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="truncate font-medium text-slate-200">{subject.subject}</div>
                    <div className={cn('shrink-0 font-semibold', toneText(subject.pct))}>{subject.pct}%</div>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06]">
                    <div
                      className={cn('h-2 rounded-full transition-all', toneBar(subject.pct))}
                      style={{ width: `${subject.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="surface-panel p-5">
          <div className="mb-5">
            <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Year-wise breakdown
            </h3>
            <p className="text-sm text-slate-400">Students, sessions, and attendance quality by year.</p>
          </div>

          <div className="space-y-3">
            {yearData.map((year) => (
              <div
                key={year.year}
                className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="year-chip">Year {year.year}</span>
                  <span className="text-sm text-slate-400">
                    {year.students} students, {year.sessions} sessions
                  </span>
                </div>
                <div className={cn('text-2xl font-bold', toneText(year.pct))} style={{ fontFamily: 'var(--font-display)' }}>
                  {year.sessions > 0 ? `${year.pct}%` : '--'}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="surface-panel p-0">
        <div className="flex flex-col gap-1 border-b border-white/10 px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Recent sessions
            </h3>
            <p className="text-sm text-slate-400">The latest eight attendance sessions in your department.</p>
          </div>
        </div>

        {recentSessions.length === 0 ? (
          <div className="p-5">
            <EmptyState icon="RS" text="No sessions have been created yet." />
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="app-table">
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
                {recentSessions.map((session) => {
                  const pct = session.total > 0 ? Math.round((session.present / session.total) * 100) : 0

                  return (
                    <tr key={session.id}>
                      <td className="font-semibold text-white">{session.subject}</td>
                      <td>{session.teacher?.name || '--'}</td>
                      <td><span className="year-chip">Year {session.year}</span></td>
                      <td className="text-slate-400">{session.date}</td>
                      <td className={cn('font-semibold', toneText(pct))}>
                        {session.present} / {session.total}
                      </td>
                      <td>
                        {session.is_active ? (
                          <StatusBadge tone="success">Active</StatusBadge>
                        ) : (
                          <StatusBadge tone="muted">Closed</StatusBadge>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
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
