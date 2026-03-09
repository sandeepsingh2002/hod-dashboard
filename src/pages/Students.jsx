import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import './Students.css'

export default function Students() {
  const [students, setStudents]   = useState([])
  const [filtered, setFiltered]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [hodId, setHodId]         = useState(null)
  const [search, setSearch]       = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [modal, setModal]         = useState(false)
  const [editStudent, setEditStudent] = useState(null)
  const [deleting, setDeleting]   = useState(null)
  const [photoUploading, setPhotoUploading] = useState(null)

  // Form state
  const [form, setForm] = useState({ name:'', enrollment_no:'', mobile_no:'', year:'1' })
  const [formError, setFormError] = useState('')
  const [saving, setSaving]       = useState(false)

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

  // Search + year filter
  useEffect(() => {
    let list = students
    if (yearFilter) list = list.filter(s => String(s.year) === yearFilter)
    if (search) {
      const q = search.toLowerCase()
      list = list.filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.enrollment_no.toLowerCase().includes(q) ||
        s.mobile_no.includes(q)
      )
    }
    setFiltered(list)
  }, [search, yearFilter, students])

  // Open Add modal
  function openAdd() {
    setEditStudent(null)
    setForm({ name:'', enrollment_no:'', mobile_no:'', year:'1' })
    setFormError('')
    setModal(true)
  }

  // Open Edit modal
  function openEdit(student) {
    setEditStudent(student)
    setForm({
      name:          student.name,
      enrollment_no: student.enrollment_no,
      mobile_no:     student.mobile_no,
      year:          String(student.year),
    })
    setFormError('')
    setModal(true)
  }

  // Save (Add or Edit)
  async function handleSave() {
    setFormError('')

    if (!form.name.trim())          { setFormError('Name is required');             return }
    if (!form.enrollment_no.trim()) { setFormError('Enrollment number is required');return }
    if (!form.mobile_no.trim())     { setFormError('Mobile number is required');    return }

    setSaving(true)
    try {
      if (editStudent) {
        // UPDATE
        const { error } = await supabase
          .from('student')
          .update({
            name:          form.name.trim(),
            enrollment_no: form.enrollment_no.trim(),
            mobile_no:     form.mobile_no.trim(),
            year:          parseInt(form.year),
          })
          .eq('id', editStudent.id)

        if (error) throw error

      } else {
        // INSERT
        const { error } = await supabase
          .from('student')
          .insert({
            hod_id:        hodId,
            name:          form.name.trim(),
            enrollment_no: form.enrollment_no.trim(),
            mobile_no:     form.mobile_no.trim(),
            year:          parseInt(form.year),
          })

        if (error) throw error
      }

      setModal(false)
      await loadStudents()

    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Delete student
  async function handleDelete(student) {
    const confirmed = window.confirm(
      `Delete ${student.name}?\nThis cannot be undone.`
    )
    if (!confirmed) return

    setDeleting(student.id)
    const { error } = await supabase
      .from('student')
      .delete()
      .eq('id', student.id)

    if (error) {
      alert('Delete failed: ' + error.message)
    } else {
      await loadStudents()
    }
    setDeleting(null)
  }

  // Upload face photo
  async function handlePhotoUpload(student, file) {
    if (!file) return
    setPhotoUploading(student.id)

    try {
      const ext  = file.name.split('.').pop()
      const path = `${hodId}/${student.enrollment_no}_${Date.now()}.${ext}`

      // Upload to Supabase storage
      const { error: upError } = await supabase.storage
        .from('face-photos')
        .upload(path, file, { upsert: true })

      if (upError) throw upError

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('face-photos')
        .getPublicUrl(path)

      // Save URL to student record
      const { error: updateError } = await supabase
        .from('student')
        .update({ face_image_url: urlData.publicUrl })
        .eq('id', student.id)

      if (updateError) throw updateError

      await loadStudents()

    } catch (err) {
      alert('Photo upload failed: ' + err.message)
    } finally {
      setPhotoUploading(null)
    }
  }

  // Trigger hidden file input
  function triggerPhotoInput(studentId) {
    document.getElementById(`photo-input-${studentId}`).click()
  }

  return (
    <div className="students-page">

      {/* ── HEADER ── */}
      <div className="page-header">
        <div>
          <h2>Students</h2>
          <p>{filtered.length} student{filtered.length !== 1 ? 's' : ''} found</p>
        </div>
        <button className="btn-primary" onClick={openAdd}>
          + Add Student
        </button>
      </div>

      {/* ── FILTERS ── */}
      <div className="filter-bar">
        <input
          className="filter-input grow"
          placeholder="Search by name, enrollment, mobile…"
          value={search}
          onChange={e => setSearch(e.target.value)}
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
        <button className="btn-ghost" onClick={() => loadStudents()}>
          ↻ Refresh
        </button>
      </div>

      {/* ── TABLE ── */}
      {loading ? (
        <div className="page-loading"><div className="spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="page-empty">
          <span>👨‍🎓</span>
          <p>No students found</p>
        </div>
      ) : (
        <div className="table-card">
          <div className="tbl-wrap">
            <table>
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
                {filtered.map(s => (
                  <tr key={s.id}>

                    {/* Photo */}
                    <td>
                      {s.face_image_url
                        ? <img src={s.face_image_url} alt="face" className="face-thumb" />
                        : <div className="face-placeholder">No photo</div>
                      }
                    </td>

                    {/* Name */}
                    <td><strong>{s.name}</strong></td>

                    {/* Enrollment */}
                    <td><code className="code-text">{s.enrollment_no}</code></td>

                    {/* Mobile */}
                    <td>{s.mobile_no}</td>

                    {/* Year */}
                    <td><span className="year-chip">Year {s.year}</span></td>

                    {/* Device bound */}
                    <td>
                      {s.is_device_bound
                        ? <span className="badge badge-green">Bound</span>
                        : <span className="badge badge-muted">Free</span>
                      }
                    </td>

                    {/* Face registered */}
                    <td>
                      {s.face_registered
                        ? <span className="badge badge-green">✓ Done</span>
                        : <span className="badge badge-amber">Pending</span>
                      }
                    </td>

                    {/* Actions */}
                    <td>
                      <div className="action-btns">

                        {/* Edit */}
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() => openEdit(s)}
                        >
                          Edit
                        </button>

                        {/* Upload photo */}
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() => triggerPhotoInput(s.id)}
                          disabled={photoUploading === s.id}
                        >
                          {photoUploading === s.id ? '…' : '📷 Photo'}
                        </button>

                        {/* Hidden file input */}
                        <input
                          type="file"
                          id={`photo-input-${s.id}`}
                          accept="image/*"
                          style={{ display:'none' }}
                          onChange={e => handlePhotoUpload(s, e.target.files[0])}
                        />

                        {/* Delete */}
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => handleDelete(s)}
                          disabled={deleting === s.id}
                        >
                          {deleting === s.id ? '…' : 'Delete'}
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

      {/* ── MODAL ── */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>

            <h3>{editStudent ? 'Edit Student' : 'Add Student'}</h3>
            <p className="modal-sub">
              {editStudent ? 'Update student details' : 'Fill in the new student details'}
            </p>

            <div className="field">
              <label>Full Name</label>
              <input
                type="text"
                placeholder="e.g. Rahul Sharma"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Enrollment Number</label>
              <input
                type="text"
                placeholder="e.g. 21CS001"
                value={form.enrollment_no}
                onChange={e => setForm({ ...form, enrollment_no: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Mobile Number</label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={form.mobile_no}
                onChange={e => setForm({ ...form, mobile_no: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Year</label>
              <select
                value={form.year}
                onChange={e => setForm({ ...form, year: e.target.value })}
              >
                <option value="1">Year 1</option>
                <option value="2">Year 2</option>
                <option value="3">Year 3</option>
                <option value="4">Year 4</option>
              </select>
            </div>

            {formError && <div className="form-error">{formError}</div>}

            <div className="modal-footer">
              <button className="btn-ghost" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? 'Saving…' : editStudent ? 'Update Student' : 'Add Student'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}