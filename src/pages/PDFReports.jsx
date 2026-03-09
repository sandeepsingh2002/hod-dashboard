import { useState } from 'react'
import { supabase } from '../lib/supabase'
import './PDFReports.css'

export default function PDFReports() {
  const [loading, setLoading]     = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [previewData, setPreviewData] = useState([])
  const [previewType, setPreviewType] = useState('')

  // Filters
  const [fromDate, setFromDate]   = useState('')
  const [toDate, setToDate]       = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [reportType, setReportType] = useState('summary')

  async function fetchData() {
    const { data: { user } } = await supabase.auth.getUser()
    const hodId = user.id

    // Get teachers
    const { data: teachers } = await supabase
      .from('teacher')
      .select('id, name, subject')
      .eq('hod_id', hodId)

    const teacherIds = teachers?.map(t => t.id) || []
    if (!teacherIds.length) return null

    // Build session query
    let sessQuery = supabase
      .from('attendance_session')
      .select('*, teacher:teacher_id(name, subject)')
      .in('teacher_id', teacherIds)
      .order('date', { ascending: true })

    if (fromDate)   sessQuery = sessQuery.gte('date', fromDate)
    if (toDate)     sessQuery = sessQuery.lte('date', toDate)
    if (yearFilter) sessQuery = sessQuery.eq('year', parseInt(yearFilter))

    const { data: sessions } = await sessQuery
    const sessionIds = sessions?.map(s => s.id) || []
    if (!sessionIds.length) return { sessions: [], records: [], teachers }

    // Get records
    const { data: records } = await supabase
      .from('attendance_record')
      .select('*, student:student_id(name, enrollment_no, year)')
      .in('session_id', sessionIds)

    return { sessions, records: records || [], teachers }
  }

  async function handlePreview() {
    if (!fromDate || !toDate) {
      alert('Please select From Date and To Date')
      return
    }
    setPreviewing(true)
    setPreviewData([])
    try {
      const result = await fetchData()
      if (!result) { alert('No data found'); setPreviewing(false); return }

      const rows = buildRows(result, reportType)
      setPreviewData(rows)
      setPreviewType(reportType)
    } catch (err) {
      console.error(err)
      alert('Error fetching data: ' + err.message)
    } finally {
      setPreviewing(false)
    }
  }

  function buildRows({ sessions, records, teachers }, type) {
    if (type === 'summary') {
      // One row per student — overall attendance %
      const studentMap = {}
      records.forEach(r => {
        const sid = r.student_id
        if (!studentMap[sid]) {
          studentMap[sid] = {
            name:       r.student?.name || '—',
            enrollment: r.student?.enrollment_no || '—',
            year:       r.student?.year,
            present:    0,
            total:      0,
          }
        }
        studentMap[sid].total++
        if (r.status === 'present') studentMap[sid].present++
      })
      return Object.values(studentMap).map(s => ({
        ...s,
        pct: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
      })).sort((a, b) => a.year - b.year || a.name.localeCompare(b.name))
    }

    if (type === 'detailed') {
      // One row per attendance record
      const sessMap = {}
      sessions.forEach(s => { sessMap[s.id] = s })
      return records.map(r => ({
        name:       r.student?.name || '—',
        enrollment: r.student?.enrollment_no || '—',
        year:       r.student?.year,
        subject:    sessMap[r.session_id]?.subject || '—',
        date:       sessMap[r.session_id]?.date    || '—',
        status:     r.status,
        face:       r.face_verified   ? 'Yes' : 'No',
        manual:     r.is_manual_edit  ? 'Yes' : 'No',
      })).sort((a, b) => a.date.localeCompare(b.date))
    }

    if (type === 'teacher') {
      // One row per teacher — sessions count and avg attendance
      const teacherMap = {}
      sessions.forEach(s => {
        const tid = s.teacher_id
        const tname = s.teacher?.name || '—'
        if (!teacherMap[tid]) {
          teacherMap[tid] = { name: tname, sessions: 0, present: 0, total: 0, subjects: new Set() }
        }
        teacherMap[tid].sessions++
        teacherMap[tid].subjects.add(s.subject)

        const sessRecs = records.filter(r => r.session_id === s.id)
        teacherMap[tid].total   += sessRecs.length
        teacherMap[tid].present += sessRecs.filter(r => r.status === 'present').length
      })
      return Object.values(teacherMap).map(t => ({
        name:     t.name,
        subjects: [...t.subjects].join(', '),
        sessions: t.sessions,
        present:  t.present,
        total:    t.total,
        pct:      t.total > 0 ? Math.round((t.present / t.total) * 100) : 0,
      })).sort((a, b) => a.name.localeCompare(b.name))
    }

    return []
  }

  async function handleDownload() {
    if (!fromDate || !toDate) {
      alert('Please select From Date and To Date')
      return
    }
    setLoading(true)
    try {
      const result = await fetchData()
      if (!result) { alert('No data found'); setLoading(false); return }

      const rows = buildRows(result, reportType)
      if (!rows.length) { alert('No records found for selected filters'); setLoading(false); return }

      generatePDF(rows, reportType)

    } catch (err) {
      console.error(err)
      alert('Error generating PDF: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  function generatePDF(rows, type) {
    const { jsPDF } = window.jspdf
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })

    const titleMap = {
      summary:  'Student Attendance Summary Report',
      detailed: 'Detailed Attendance Report',
      teacher:  'Teacher-wise Attendance Report',
    }

    const dateRange = `${fromDate} to ${toDate}`
    const yearText  = yearFilter ? ` | Year ${yearFilter}` : ' | All Years'

    // ── Header ──
    doc.setFillColor(108, 99, 255)
    doc.rect(0, 0, 297, 22, 'F')

    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text(titleMap[type], 14, 10)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(`Date Range: ${dateRange}${yearText}`, 14, 17)
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 200, 17)

    doc.setTextColor(0, 0, 0)

    // ── Table columns based on type ──
    let columns = []
    let dataRows = []

    if (type === 'summary') {
      columns = [
        { header: '#',           dataKey: 'idx'        },
        { header: 'Student Name',dataKey: 'name'       },
        { header: 'Enrollment',  dataKey: 'enrollment' },
        { header: 'Year',        dataKey: 'year'       },
        { header: 'Present',     dataKey: 'present'    },
        { header: 'Total',       dataKey: 'total'      },
        { header: 'Attendance %',dataKey: 'pct'        },
        { header: '75% Status',  dataKey: 'status'     },
      ]
      dataRows = rows.map((r, i) => ({
        idx:        i + 1,
        name:       r.name,
        enrollment: r.enrollment,
        year:       `Year ${r.year}`,
        present:    r.present,
        total:      r.total,
        pct:        r.pct + '%',
        status:     r.pct >= 75 ? '✓ Safe' : '⚠ Low',
      }))
    }

    if (type === 'detailed') {
      columns = [
        { header: '#',          dataKey: 'idx'        },
        { header: 'Student',    dataKey: 'name'       },
        { header: 'Enrollment', dataKey: 'enrollment' },
        { header: 'Year',       dataKey: 'year'       },
        { header: 'Subject',    dataKey: 'subject'    },
        { header: 'Date',       dataKey: 'date'       },
        { header: 'Status',     dataKey: 'status'     },
        { header: 'Face',       dataKey: 'face'       },
        { header: 'Manual',     dataKey: 'manual'     },
      ]
      dataRows = rows.map((r, i) => ({
        idx:        i + 1,
        name:       r.name,
        enrollment: r.enrollment,
        year:       `Year ${r.year}`,
        subject:    r.subject,
        date:       r.date,
        status:     r.status === 'present' ? 'Present' : 'Absent',
        face:       r.face,
        manual:     r.manual,
      }))
    }

    if (type === 'teacher') {
      columns = [
        { header: '#',           dataKey: 'idx'      },
        { header: 'Teacher',     dataKey: 'name'     },
        { header: 'Subjects',    dataKey: 'subjects' },
        { header: 'Sessions',    dataKey: 'sessions' },
        { header: 'Present',     dataKey: 'present'  },
        { header: 'Total',       dataKey: 'total'    },
        { header: 'Avg Attend %',dataKey: 'pct'      },
      ]
      dataRows = rows.map((r, i) => ({
        idx:      i + 1,
        name:     r.name,
        subjects: r.subjects,
        sessions: r.sessions,
        present:  r.present,
        total:    r.total,
        pct:      r.pct + '%',
      }))
    }

    // ── Draw table using jspdf-autotable ──
    doc.autoTable({
      startY: 28,
      columns,
      body: dataRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 30, 40],
        textColor: [165, 148, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [40, 40, 50],
      },
      alternateRowStyles: {
        fillColor: [245, 245, 252],
      },
      didParseCell(data) {
        // Color attendance % cell
        if (data.column.dataKey === 'pct' && data.section === 'body') {
          const val = parseInt(data.cell.raw)
          if (val >= 75)       data.cell.styles.textColor = [30, 160, 90]
          else if (val >= 50)  data.cell.styles.textColor = [200, 120, 20]
          else                 data.cell.styles.textColor = [200, 50, 50]
        }
        // Color status cell
        if (data.column.dataKey === 'status' && data.section === 'body') {
          if (data.cell.raw === '✓ Safe' || data.cell.raw === 'Present') {
            data.cell.styles.textColor = [30, 160, 90]
          } else {
            data.cell.styles.textColor = [200, 50, 50]
          }
        }
      },
    })

    // ── Footer ──
    const pageCount = doc.internal.getNumberOfPages()
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i)
      doc.setFontSize(8)
      doc.setTextColor(150)
      doc.text(
        `Page ${i} of ${pageCount} | AttendanceOS HOD Portal`,
        14,
        doc.internal.pageSize.height - 8
      )
    }

    // ── Download ──
    const filename = `attendance_${type}_${fromDate}_${toDate}.pdf`
    doc.save(filename)
  }

  // Preview column headers
  const previewHeaders = {
    summary:  ['#', 'Name', 'Enrollment', 'Year', 'Present', 'Total', '%', '75% Status'],
    detailed: ['#', 'Name', 'Enrollment', 'Year', 'Subject', 'Date', 'Status', 'Face', 'Manual'],
    teacher:  ['#', 'Teacher', 'Subjects', 'Sessions', 'Present', 'Total', 'Avg %'],
  }

  function pctColor(pct) {
    if (pct >= 75) return 'var(--green)'
    if (pct >= 50) return 'var(--amber)'
    return 'var(--red)'
  }

  return (
    <div className="pdf-page">

      {/* ── HEADER ── */}
      <div className="page-header">
        <div>
          <h2>PDF Reports</h2>
          <p>Generate and download attendance reports</p>
        </div>
      </div>

      {/* ── REPORT CONFIG ── */}
      <div className="report-config">

        <div className="config-section">
          <h4>Date Range</h4>
          <div className="config-row">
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
              <label>Year (optional)</label>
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
          </div>
        </div>

        <div className="config-section">
          <h4>Report Type</h4>
          <div className="report-type-grid">

            <div
              className={`report-type-card ${reportType === 'summary' ? 'active' : ''}`}
              onClick={() => setReportType('summary')}
            >
              <div className="rt-icon">👥</div>
              <div className="rt-name">Student Summary</div>
              <div className="rt-desc">
                One row per student showing total present, total classes and attendance %
              </div>
            </div>

            <div
              className={`report-type-card ${reportType === 'detailed' ? 'active' : ''}`}
              onClick={() => setReportType('detailed')}
            >
              <div className="rt-icon">📋</div>
              <div className="rt-name">Detailed Report</div>
              <div className="rt-desc">
                Every single attendance record with subject, date, face verification status
              </div>
            </div>

            <div
              className={`report-type-card ${reportType === 'teacher' ? 'active' : ''}`}
              onClick={() => setReportType('teacher')}
            >
              <div className="rt-icon">👩‍🏫</div>
              <div className="rt-name">Teacher-wise</div>
              <div className="rt-desc">
                Per teacher breakdown showing sessions conducted and average attendance
              </div>
            </div>

          </div>
        </div>

        <div className="config-actions">
          <button
            className="btn-ghost"
            onClick={handlePreview}
            disabled={previewing}
          >
            {previewing ? 'Loading…' : '👁 Preview Data'}
          </button>
          <button
            className="btn-primary"
            onClick={handleDownload}
            disabled={loading}
          >
            {loading ? 'Generating…' : '⬇ Download PDF'}
          </button>
        </div>

      </div>

      {/* ── PREVIEW ── */}
      {previewData.length > 0 && (
        <div className="preview-section">
          <div className="preview-header">
            <h4>
              Preview —{' '}
              {{ summary:'Student Summary', detailed:'Detailed Report', teacher:'Teacher-wise' }[previewType]}
            </h4>
            <span className="preview-count">{previewData.length} rows</span>
          </div>

          <div className="table-card">
            <div className="tbl-wrap">
              <table>
                <thead>
                  <tr>
                    {previewHeaders[previewType].map(h => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewData.slice(0, 20).map((row, i) => (
                    <tr key={i}>
                      {previewType === 'summary' && <>
                        <td className="muted-text">{i + 1}</td>
                        <td><strong>{row.name}</strong></td>
                        <td><code className="code-text">{row.enrollment}</code></td>
                        <td><span className="year-chip">Year {row.year}</span></td>
                        <td style={{ color:'var(--green)', fontWeight:600 }}>{row.present}</td>
                        <td>{row.total}</td>
                        <td>
                          <span style={{ color: pctColor(row.pct), fontWeight:700 }}>
                            {row.pct}%
                          </span>
                        </td>
                        <td>
                          {row.pct >= 75
                            ? <span className="badge badge-green">✓ Safe</span>
                            : <span className="badge badge-red">⚠ Low</span>
                          }
                        </td>
                      </>}

                      {previewType === 'detailed' && <>
                        <td className="muted-text">{i + 1}</td>
                        <td><strong>{row.name}</strong></td>
                        <td><code className="code-text">{row.enrollment}</code></td>
                        <td><span className="year-chip">Year {row.year}</span></td>
                        <td>{row.subject}</td>
                        <td className="muted-text">{row.date}</td>
                        <td>
                          {row.status === 'present'
                            ? <span className="badge badge-green">Present</span>
                            : <span className="badge badge-red">Absent</span>
                          }
                        </td>
                        <td>
                          {row.face === 'Yes'
                            ? <span className="badge badge-green">✓</span>
                            : <span className="badge badge-muted">—</span>
                          }
                        </td>
                        <td>
                          {row.manual === 'Yes'
                            ? <span className="badge badge-amber">Edited</span>
                            : <span className="badge badge-muted">—</span>
                          }
                        </td>
                      </>}

                      {previewType === 'teacher' && <>
                        <td className="muted-text">{i + 1}</td>
                        <td><strong>{row.name}</strong></td>
                        <td className="muted-text">{row.subjects}</td>
                        <td>{row.sessions}</td>
                        <td style={{ color:'var(--green)', fontWeight:600 }}>{row.present}</td>
                        <td>{row.total}</td>
                        <td>
                          <span style={{ color: pctColor(row.pct), fontWeight:700 }}>
                            {row.pct}%
                          </span>
                        </td>
                      </>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previewData.length > 20 && (
              <div className="preview-more">
                + {previewData.length - 20} more rows in the PDF
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  )
}