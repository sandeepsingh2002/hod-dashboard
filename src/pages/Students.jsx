import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EmptyState, LoadingState, PageHeader, StatusBadge } from '../components/ui'

export default function Students() {
  const [students, setStudents] = useState([])
  const [filtered, setFiltered] = useState([])
  const [loading, setLoading] = useState(true)
  const [hodId, setHodId] = useState(null)
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [modal, setModal] = useState(false)
  const [editStudent, setEditStudent] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [photoUploading, setPhotoUploading] = useState(null)
  const [form, setForm] = useState({ name: '', enrollment_no: '', mobile_no: '', year: '1' })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    init()
  }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    setHodId(user.id)
    await loadStudents(user.id)
  }

  async function loadStudents(hid) {
    setLoading(true)

    const { data, error } = await supabase
      .from('student')
      .select('*')
      .eq('hod_id', hid || hodId)
      .order('year')
      .order('name')

    if (error) {
      console.error(error)
    } else {
      setStudents(data || [])
      setFiltered(data || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    let list = students

    if (yearFilter) list = list.filter((student) => String(student.year) === yearFilter)
    if (search) {
      const query = search.toLowerCase()
      list = list.filter((student) =>
        student.name.toLowerCase().includes(query) ||
        student.enrollment_no.toLowerCase().includes(query) ||
        student.mobile_no.includes(query)
      )
    }

    setFiltered(list)
  }, [search, yearFilter, students])

  function openAdd() {
    setEditStudent(null)
    setForm({ name: '', enrollment_no: '', mobile_no: '', year: '1' })
    setFormError('')
    setModal(true)
  }

  function openEdit(student) {
    setEditStudent(student)
    setForm({
      name: student.name,
      enrollment_no: student.enrollment_no,
      mobile_no: student.mobile_no,
      year: String(student.year),
    })
    setFormError('')
    setModal(true)
  }

  async function handleSave() {
    setFormError('')

    if (!form.name.trim()) {
      setFormError('Name is required.')
      return
    }

    if (!form.enrollment_no.trim()) {
      setFormError('Enrollment number is required.')
      return
    }

    if (!form.mobile_no.trim()) {
      setFormError('Mobile number is required.')
      return
    }

    setSaving(true)

    try {
      if (editStudent) {
        const { error } = await supabase
          .from('student')
          .update({
            name: form.name.trim(),
            enrollment_no: form.enrollment_no.trim(),
            mobile_no: form.mobile_no.trim(),
            year: parseInt(form.year, 10),
          })
          .eq('id', editStudent.id)

        if (error) throw error
      } else {
        const { error } = await supabase
          .from('student')
          .insert({
            hod_id: hodId,
            name: form.name.trim(),
            enrollment_no: form.enrollment_no.trim(),
            mobile_no: form.mobile_no.trim(),
            year: parseInt(form.year, 10),
          })

        if (error) throw error
      }

      setModal(false)
      await loadStudents()
    } catch (error) {
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(student) {
    const confirmed = window.confirm(`Delete ${student.name}?\nThis cannot be undone.`)
    if (!confirmed) return

    setDeleting(student.id)

    const { error } = await supabase
      .from('student')
      .delete()
      .eq('id', student.id)

    if (error) {
      alert(`Delete failed: ${error.message}`)
    } else {
      await loadStudents()
    }

    setDeleting(null)
  }

  async function handlePhotoUpload(student, file) {
    if (!file) return
    setPhotoUploading(student.id)

    try {
      const ext = file.name.split('.').pop()
      const path = `${hodId}/${student.enrollment_no}_${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('face-photos')
        .upload(path, file, { upsert: true })

      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage
        .from('face-photos')
        .getPublicUrl(path)

      const { error: updateError } = await supabase
        .from('student')
        .update({ face_image_url: urlData.publicUrl })
        .eq('id', student.id)

      if (updateError) throw updateError

      await loadStudents()
    } catch (error) {
      alert(`Photo upload failed: ${error.message}`)
    } finally {
      setPhotoUploading(null)
    }
  }

  function triggerPhotoInput(studentId) {
    document.getElementById(`photo-input-${studentId}`).click()
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="Students"
        subtitle={`${filtered.length} student${filtered.length !== 1 ? 's' : ''} in view`}
        action={<button className="btn-primary" onClick={openAdd}>Add student</button>}
      />

      <div className="surface-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <input
            className="filter-input lg:flex-1"
            placeholder="Search by name, enrollment number, or mobile"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select className="filter-select lg:w-40" value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
            <option value="">All Years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
          </select>
          <button className="btn-ghost" onClick={() => loadStudents()}>
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading students..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon="ST" text="No students found for the current filters." />
      ) : (
        <div className="table-card">
          <div className="tbl-wrap">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Name</th>
                  <th>Enrollment</th>
                  <th>Mobile</th>
                  <th>Year</th>
                  <th>Device</th>
                  <th>Face</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td>
                      {student.face_image_url ? (
                        <img
                          src={student.face_image_url}
                          alt={student.name}
                          className="h-11 w-11 rounded-2xl border border-white/10 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.03] text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                          N/A
                        </div>
                      )}
                    </td>
                    <td className="font-semibold text-white">{student.name}</td>
                    <td><span className="code-pill">{student.enrollment_no}</span></td>
                    <td>{student.mobile_no}</td>
                    <td><span className="year-chip">Year {student.year}</span></td>
                    <td>
                      {student.is_device_bound ? (
                        <StatusBadge tone="success">Bound</StatusBadge>
                      ) : (
                        <StatusBadge tone="muted">Free</StatusBadge>
                      )}
                    </td>
                    <td>
                      {student.face_registered ? (
                        <StatusBadge tone="success">Ready</StatusBadge>
                      ) : (
                        <StatusBadge tone="warning">Pending</StatusBadge>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn-ghost btn-sm" onClick={() => openEdit(student)}>
                          Edit
                        </button>
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() => triggerPhotoInput(student.id)}
                          disabled={photoUploading === student.id}
                        >
                          {photoUploading === student.id ? 'Uploading...' : 'Photo'}
                        </button>
                        <input
                          type="file"
                          id={`photo-input-${student.id}`}
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => handlePhotoUpload(student, event.target.files[0])}
                        />
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => handleDelete(student)}
                          disabled={deleting === student.id}
                        >
                          {deleting === student.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal ? (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal-card max-w-xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-2xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              {editStudent ? 'Edit student' : 'Add student'}
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              {editStudent ? 'Update the selected student record.' : 'Create a new student record for your department.'}
            </p>

            <div className="mt-6 space-y-4">
              <div className="field-stack">
                <label className="field-label">Full name</label>
                <input
                  type="text"
                  className="field-input"
                  placeholder="Rahul Sharma"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>

              <div className="field-stack">
                <label className="field-label">Enrollment number</label>
                <input
                  type="text"
                  className="field-input"
                  placeholder="21CS001"
                  value={form.enrollment_no}
                  onChange={(event) => setForm({ ...form, enrollment_no: event.target.value })}
                />
              </div>

              <div className="field-stack">
                <label className="field-label">Mobile number</label>
                <input
                  type="text"
                  className="field-input"
                  placeholder="9876543210"
                  value={form.mobile_no}
                  onChange={(event) => setForm({ ...form, mobile_no: event.target.value })}
                />
              </div>

              <div className="field-stack">
                <label className="field-label">Year</label>
                <select
                  className="field-select"
                  value={form.year}
                  onChange={(event) => setForm({ ...form, year: event.target.value })}
                >
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
              </div>

              {formError ? <div className="form-error">{formError}</div> : null}
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button className="btn-ghost" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : editStudent ? 'Update student' : 'Add student'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
