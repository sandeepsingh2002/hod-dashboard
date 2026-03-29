import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { PageHeader, StatusBadge, cn } from '../components/ui'
import jsPDF from 'jspdf'
import 'jspdf-autotable'

export default function PDFReports() {
  const [loading, setLoading] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [previewData, setPreviewData] = useState([])
  const [previewType, setPreviewType] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [reportType, setReportType] = useState('summary')
  const [cutoff, setCutoff] = useState(75)
  const [previewSubjects, setPreviewSubjects] = useState([])

  async function fetchData() {
    const { data: { user } } = await supabase.auth.getUser()
    const hodId = user.id

    const { data: teachers } = await supabase
      .from('teacher')
      .select('id, name, subject')
      .eq('hod_id', hodId)

    const teacherIds = teachers?.map((teacher) => teacher.id) || []
    if (!teacherIds.length) return null

    let sessionQuery = supabase
      .from('attendance_session')
      .select('*, teacher:teacher_id(name, subject)')
      .in('teacher_id', teacherIds)
      .order('date', { ascending: true })

    if (fromDate) sessionQuery = sessionQuery.gte('date', fromDate)
    if (toDate) sessionQuery = sessionQuery.lte('date', toDate)
    if (yearFilter) sessionQuery = sessionQuery.eq('year', parseInt(yearFilter, 10))

    const { data: sessions } = await sessionQuery
    const sessionIds = sessions?.map((session) => session.id) || []
    if (!sessionIds.length) return { sessions: [], records: [], teachers }

    const { data: records } = await supabase
      .from('attendance_record')
      .select('*, student:student_id(name, enrollment_no, year)')
      .in('session_id', sessionIds)

    return { sessions, records: records || [], teachers }
  }

  async function handlePreview() {
    if (!fromDate || !toDate) {
      alert('Please select both From Date and To Date.')
      return
    }

    setPreviewing(true)
    setPreviewData([])
    setPreviewSubjects([])

    try {
      const result = await fetchData()
      if (!result) {
        alert('No data found.')
        setPreviewing(false)
        return
      }

      const { rows, subjects } = buildRows(result, reportType, cutoff)
      setPreviewData(rows)
      setPreviewSubjects(subjects)
      setPreviewType(reportType)
    } catch (error) {
      console.error(error)
      alert(`Error fetching data: ${error.message}`)
    } finally {
      setPreviewing(false)
    }
  }

  async function handleDownload() {
    if (!fromDate || !toDate) {
      alert('Please select both From Date and To Date.')
      return
    }

    setLoading(true)

    try {
      const result = await fetchData()
      if (!result) {
        alert('No data found.')
        setLoading(false)
        return
      }

      const { rows, subjects } = buildRows(result, reportType, cutoff)
      if (!rows.length) {
        alert('No records found for the selected filters.')
        setLoading(false)
        return
      }

      generatePDF(rows, reportType, fromDate, toDate, yearFilter, subjects, cutoff)
    } catch (error) {
      console.error(error)
      alert(`Error generating PDF: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-shell max-w-[1000px]">
      <PageHeader
        title="PDF reports"
        subtitle="Generate summary, detailed, and teacher-wise attendance exports."
      />

      <div className="surface-panel p-5">
        <div className="space-y-8">
          <section>
            <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Date range
            </h3>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <Field label="From date">
                <input type="date" className="field-input" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
              </Field>
              <Field label="To date">
                <input type="date" className="field-input" value={toDate} onChange={(event) => setToDate(event.target.value)} />
              </Field>
              <Field label="Year (optional)">
                <select className="field-select" value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
                  <option value="">All Years</option>
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
              </Field>
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Report type
            </h3>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {REPORT_OPTIONS.map((option) => {
                const active = reportType === option.value

                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setReportType(option.value)}
                    className={cn(
                      'rounded-3xl border p-5 text-left transition',
                      active
                        ? 'border-amber-300/40 bg-amber-300/10 shadow-[0_12px_40px_rgba(245,158,11,0.12)]'
                        : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.05]'
                    )}
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      {option.tag}
                    </div>
                    <div className="mt-3 text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                      {option.label}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-400">{option.description}</p>
                  </button>
                )
              })}
            </div>
          </section>
          {reportType === 'detention' && (
            <div className="mt-4">
              <Field label={`Cutoff % (currently ${cutoff}% — below this = Detained)`}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="field-input w-32"
                  value={cutoff}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10)
                    if (!isNaN(val) && val >= 0 && val <= 100) setCutoff(val)
                  }}
                />
              </Field>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button className="btn-ghost" onClick={handlePreview} disabled={previewing}>
              {previewing ? 'Loading preview...' : 'Preview data'}
            </button>
            <button className="btn-primary" onClick={handleDownload} disabled={loading}>
              {loading ? 'Generating PDF...' : 'Download PDF'}
            </button>
          </div>
        </div>
      </div>

      {previewData.length > 0 ? (
        <div className="table-card">
          <div className="flex flex-col gap-2 border-b border-white/10 px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                Preview: {REPORT_OPTIONS.find((option) => option.value === previewType)?.label}
              </h3>
              <p className="text-sm text-slate-400">Showing the first 20 rows before export.</p>
            </div>
            <StatusBadge tone="info">{previewData.length} rows</StatusBadge>
          </div>

          <div className="tbl-wrap">
            <table className="app-table">
              <thead>
                <tr>
                  {previewType === 'detention'
                    ? ['#', 'Enrollment', 'Name', ...previewSubjects].map((h) => <th key={h}>{h}</th>)
                    : PREVIEW_HEADERS[previewType].map((header) => <th key={header}>{header}</th>)
                  }
                </tr>
              </thead>
              <tbody>
                {previewData.slice(0, 20).map((row, index) => (
                  <PreviewRow key={`${previewType}-${index}`} index={index} row={row} previewType={previewType} />
                ))}
              </tbody>
            </table>
          </div>

          {previewData.length > 20 ? (
            <div className="border-t border-white/10 px-5 py-4 text-center text-sm text-slate-400">
              + {previewData.length - 20} more rows will be included in the PDF.
            </div>
          ) : null}
        </div>
      ) : null}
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

function PreviewRow({ index, row, previewType }) {
  if (previewType === 'summary') {
    return (
      <tr>
        <td className="text-slate-500">{index + 1}</td>
        <td className="font-semibold text-white">{row.name}</td>
        <td><span className="code-pill">{row.enrollment}</span></td>
        <td><span className="year-chip">Year {row.year}</span></td>
        <td className="font-semibold text-emerald-300">{row.present}</td>
        <td>{row.total}</td>
        <td className={cn('font-semibold', toneText(row.pct))}>{row.pct}%</td>
        <td>{row.pct >= 75 ? <StatusBadge tone="success">Safe</StatusBadge> : <StatusBadge tone="danger">Low</StatusBadge>}</td>
      </tr>
    )
  }

  if (previewType === 'detailed') {
    return (
      <tr>
        <td className="text-slate-500">{index + 1}</td>
        <td className="font-semibold text-white">{row.name}</td>
        <td><span className="code-pill">{row.enrollment}</span></td>
        <td><span className="year-chip">Year {row.year}</span></td>
        <td>{row.subject}</td>
        <td className="text-slate-400">{row.date}</td>
        <td>{row.status === 'present' ? <StatusBadge tone="success">Present</StatusBadge> : <StatusBadge tone="danger">Absent</StatusBadge>}</td>
        <td>{row.face === 'Yes' ? <StatusBadge tone="success">Yes</StatusBadge> : <StatusBadge tone="muted">No</StatusBadge>}</td>
        <td>{row.manual === 'Yes' ? <StatusBadge tone="warning">Edited</StatusBadge> : <StatusBadge tone="muted">No</StatusBadge>}</td>
      </tr>
    )
  }

  if (previewType === 'detention') {
    return (
      <tr>
        <td className="text-slate-500">{index + 1}</td>
        <td><span className="code-pill">{row.enrollment}</span></td>
        <td className="font-semibold text-white">{row.name}</td>
        {row.subjectList.map((sub) => {
          const status = row.statuses[sub]
          return (
            <td key={sub}>
              {status === 'E'
                ? <StatusBadge tone="success">E</StatusBadge>
                : <StatusBadge tone="danger">D</StatusBadge>
              }
            </td>
          )
        })}
      </tr>
    )
  }

  return (
    <tr>
      <td className="text-slate-500">{index + 1}</td>
      <td className="font-semibold text-white">{row.name}</td>
      <td className="max-w-[18rem] truncate text-slate-400">{row.subjects}</td>
      <td>{row.sessions}</td>
      <td className="font-semibold text-emerald-300">{row.present}</td>
      <td>{row.total}</td>
      <td className={cn('font-semibold', toneText(row.pct))}>{row.pct}%</td>
    </tr>
  )
}

function buildRows({ sessions, records }, type, cutoff = 75) {
  if (type === 'summary') {
    const studentMap = {}

    records.forEach((record) => {
      const studentId = record.student_id
      if (!studentMap[studentId]) {
        studentMap[studentId] = {
          name: record.student?.name || '--',
          enrollment: record.student?.enrollment_no || '--',
          year: record.student?.year,
          present: 0,
          total: 0,
        }
      }

      studentMap[studentId].total += 1
      if (record.status === 'present') studentMap[studentId].present += 1
    })

    const rows = Object.values(studentMap)
      .map((student) => ({
        ...student,
        pct: student.total > 0 ? Math.round((student.present / student.total) * 100) : 0,
      }))
      .sort((left, right) => left.year - right.year || left.name.localeCompare(right.name))

    return { rows, subjects: [] }
  }

  if (type === 'detailed') {
    const sessionMap = {}
    sessions.forEach((session) => {
      sessionMap[session.id] = session
    })

    const rows = records
      .map((record) => ({
        name: record.student?.name || '--',
        enrollment: record.student?.enrollment_no || '--',
        year: record.student?.year,
        subject: sessionMap[record.session_id]?.subject || '--',
        date: sessionMap[record.session_id]?.date || '--',
        status: record.status,
        face: record.face_verified ? 'Yes' : 'No',
        manual: record.is_manual_edit ? 'Yes' : 'No',
      }))
      .sort((left, right) => left.date.localeCompare(right.date))

    return { rows, subjects: [] }
  }

  if (type === 'detention') {
    const sessionMap = {}
    sessions.forEach((s) => { sessionMap[s.id] = s })

    const subjectSet = new Set()
    sessions.forEach((s) => { if (s.subject) subjectSet.add(s.subject) })
    const subjectList = [...subjectSet].sort()

    const studentMap = {}

    records.forEach((record) => {
      const studentId = record.student_id
      const subject = sessionMap[record.session_id]?.subject
      if (!subject) return

      if (!studentMap[studentId]) {
        studentMap[studentId] = {
          name: record.student?.name || '--',
          enrollment: record.student?.enrollment_no || '--',
          year: record.student?.year,
          subjectList,
          stats: Object.fromEntries(subjectList.map((s) => [s, { total: 0, present: 0 }])),
        }
      }

      if (!studentMap[studentId].stats[subject]) {
        studentMap[studentId].stats[subject] = { total: 0, present: 0 }
      }

      studentMap[studentId].stats[subject].total += 1
      if (record.status === 'present') studentMap[studentId].stats[subject].present += 1
    })

    const rows = Object.values(studentMap)
      .map((student) => ({
        ...student,
        statuses: Object.fromEntries(
          subjectList.map((sub) => {
            const stat = student.stats[sub] || { total: 0, present: 0 }
            const pct = stat.total > 0 ? (stat.present / stat.total) * 100 : 0
            const status = stat.total === 0 ? 'E' : pct >= cutoff ? 'E' : 'D'
            return [sub, status]
          })
        ),
      }))
      .sort((a, b) => a.enrollment.localeCompare(b.enrollment))

    return { rows, subjects: subjectList }
  }

  return { rows: [], subjects: [] }
}

function generatePDF(rows, type, fromDate, toDate, yearFilter, subjects = [], cutoff = 75) {
  // Detention uses portrait to match college format; others stay landscape
  const doc =
    type === 'detention'
      ? new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      : new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })

  // ── Non-detention: keep existing amber banner header ─────────────────────

  if (type !== 'detention') {
    const titleMap = {
      summary: 'Student Attendance Summary Report',
      detailed: 'Detailed Attendance Report',
    }

    const dateRange = `${fromDate} to ${toDate}`
    const yearText = yearFilter ? ` | Year ${yearFilter}` : ' | All Years'

    doc.setFillColor(245, 158, 11)
    doc.rect(0, 0, 297, 22, 'F')

    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text(titleMap[type], 14, 10)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(`Date Range: ${dateRange}${yearText}`, 14, 17)
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 205, 17)

    doc.setTextColor(0, 0, 0)
  }

  // ── Build columns + dataRows ──────────────────────────────────────────────

  let columns = []
  let dataRows = []

  if (type === 'summary') {
    columns = [
      { header: '#', dataKey: 'idx' },
      { header: 'Student Name', dataKey: 'name' },
      { header: 'Enrollment', dataKey: 'enrollment' },
      { header: 'Year', dataKey: 'year' },
      { header: 'Present', dataKey: 'present' },
      { header: 'Total', dataKey: 'total' },
      { header: 'Attendance %', dataKey: 'pct' },
      { header: '75% Status', dataKey: 'status' },
    ]
    dataRows = rows.map((row, index) => ({
      idx: index + 1,
      name: row.name,
      enrollment: row.enrollment,
      year: `Year ${row.year}`,
      present: row.present,
      total: row.total,
      pct: `${row.pct}%`,
      status: row.pct >= 75 ? 'Safe' : 'Low',
    }))
  }

  if (type === 'detailed') {
    columns = [
      { header: '#', dataKey: 'idx' },
      { header: 'Student', dataKey: 'name' },
      { header: 'Enrollment', dataKey: 'enrollment' },
      { header: 'Year', dataKey: 'year' },
      { header: 'Subject', dataKey: 'subject' },
      { header: 'Date', dataKey: 'date' },
      { header: 'Status', dataKey: 'status' },
      { header: 'Face', dataKey: 'face' },
      { header: 'Manual', dataKey: 'manual' },
    ]
    dataRows = rows.map((row, index) => ({
      idx: index + 1,
      name: row.name,
      enrollment: row.enrollment,
      year: `Year ${row.year}`,
      subject: row.subject,
      date: row.date,
      status: row.status === 'present' ? 'Present' : 'Absent',
      face: row.face,
      manual: row.manual,
    }))
  }

  if (type === 'detention') {
    columns = [
      { header: 'S.NO.', dataKey: 'idx' },
      { header: 'Enrolment No.', dataKey: 'enrollment' },
      { header: 'NAME', dataKey: 'name' },
      ...subjects.map((sub) => ({ header: sub, dataKey: sub })),
    ]
    dataRows = rows.map((row, index) => ({
      idx: index + 1,
      enrollment: row.enrollment,
      name: row.name,
      ...Object.fromEntries(subjects.map((sub) => [sub, row.statuses[sub]])),
    }))
  }

  // ── Detention: college-style centered header ──────────────────────────────

  if (type === 'detention') {
    const pageW = doc.internal.pageSize.width // 210mm portrait
    const yearText = yearFilter ? ` | Year ${yearFilter}` : ' | All Years'

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(0, 0, 0)
    doc.text('UIT RGPV Bhopal', pageW / 2, 16, { align: 'center' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(11)
    doc.text(`Attendance taken : ${fromDate} to ${toDate}`, pageW / 2, 22, { align: 'center' })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text(`Detention List ${yearText}`, pageW / 2, 29, { align: 'center' })
  }

  // ── Render table ─────────────────────────────────────────────────────────

  const isDetention = type === 'detention'

  doc.autoTable({
    startY: isDetention ? 34 : 28,
    columns,
    body: dataRows,
    theme: 'grid',

    headStyles: isDetention
      ? {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        fontSize: 9,
        lineColor: [0, 0, 0],
        lineWidth: 0.3,
        halign: 'center',
      }
      : {
        fillColor: [15, 23, 42],
        textColor: [245, 158, 11],
        fontStyle: 'bold',
        fontSize: 8,
      },

    bodyStyles: isDetention
      ? {
        fontSize: 9,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.3,
        halign: 'center',
      }
      : {
        fontSize: 8,
        textColor: [39, 39, 42],
      },

    alternateRowStyles: isDetention ? {} : { fillColor: [248, 250, 252] },

    // Fixed widths for the fixed columns; subject columns are auto
    columnStyles: isDetention
      ? {
        idx: { cellWidth: 14, halign: 'center' },
        enrollment: { cellWidth: 36, halign: 'center' },
        name: { cellWidth: 48, halign: 'left' },
      }
      : {},

    didParseCell(data) {
      if (data.section !== 'body') return

      if (type === 'detention') {
        if (subjects.includes(data.column.dataKey)) {
          data.cell.styles.halign = 'center'
          if (data.cell.raw === 'D') {
            data.cell.styles.fillColor = [204, 204, 204] // grey background for D
          }
          // No text color changes — both E and D are plain black like the original
          data.cell.styles.textColor = [0, 0, 0]
        }
        if (data.column.dataKey === 'name') {
          data.cell.styles.halign = 'left'
        }
      }

      if (type === 'summary') {
        if (data.column.dataKey === 'pct') {
          const value = parseInt(data.cell.raw, 10)
          if (value >= 75) data.cell.styles.textColor = [16, 185, 129]
          else if (value >= 50) data.cell.styles.textColor = [245, 158, 11]
          else data.cell.styles.textColor = [244, 63, 94]
        }
        if (data.column.dataKey === 'status') {
          data.cell.styles.textColor =
            data.cell.raw === 'Safe' ? [16, 185, 129] : [244, 63, 94]
        }
      }

      if (type === 'detailed' && data.column.dataKey === 'status') {
        data.cell.styles.textColor =
          data.cell.raw === 'Present' ? [16, 185, 129] : [244, 63, 94]
      }
    },
  })

  // ── Detention: legend right below the table ───────────────────────────────

  if (type === 'detention') {
    const legendY = doc.lastAutoTable.finalY + 6
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(80)
    doc.text(`E = Eligible (>=${cutoff}%)    D = Detained (<${cutoff}%)`, 14, legendY)
  }

  // ── Page numbers ─────────────────────────────────────────────────────────

  const pageCount = doc.internal.getNumberOfPages()
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page)
    doc.setFontSize(8)
    doc.setTextColor(150)

    if (type === 'detention') {
      // Centered plain page number like the original
      doc.text(
        `Page ${page} of ${pageCount}`,
        doc.internal.pageSize.width / 2,
        doc.internal.pageSize.height - 8,
        { align: 'center' }
      )
    } else {
      doc.text(
        `Page ${page} of ${pageCount} `,
        14,
        doc.internal.pageSize.height - 8
      )
    }
  }

  doc.save(`attendance_${type}_${fromDate}_${toDate}.pdf`)
}

function toneText(pct) {
  if (pct >= 75) return 'text-emerald-300'
  if (pct >= 50) return 'text-amber-200'
  return 'text-rose-300'
}

const REPORT_OPTIONS = [
  {
    value: 'summary',
    tag: 'SUM',
    label: 'Student summary',
    description: 'One row per student with present classes, total classes, and attendance percentage.',
  },
  {
    value: 'detailed',
    tag: 'DET',
    label: 'Detailed report',
    description: 'Every attendance record with subject, date, face verification, and manual edit status.',
  },
  {
    value: 'detention',
    tag: 'DTN',
    label: 'Detention list',
    description: 'Subject-wise E/D status per student based on a configurable attendance cutoff.',
  },
]

const PREVIEW_HEADERS = {
  summary: ['#', 'Name', 'Enrollment', 'Year', 'Present', 'Total', '%', '75% Status'],
  detailed: ['#', 'Name', 'Enrollment', 'Year', 'Subject', 'Date', 'Status', 'Face', 'Manual'],
  teacher: ['#', 'Teacher', 'Subjects', 'Sessions', 'Present', 'Total', 'Avg %'],
}
