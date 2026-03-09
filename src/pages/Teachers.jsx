import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sha256 } from '../lib/crypto'
import './Teachers.css'

export default function Teachers() {
  const [teachers, setTeachers]   = useState([])
  const [filtered, setFiltered]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [hodId, setHodId]         = useState(null)
  const [search, setSearch]       = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [modal, setModal]         = useState(false)
  const [editTeacher, setEditTeacher] = useState(null)
  const [deleting, setDeleting]   = useState(null)

  // Form state
  const [form, setForm] = useState({
    name: '', subject: '', year: '1', username: '', password: ''
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving]       = useState(false)

  useEffect(() => { init() }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    setHodId(user.id)
    await loadTeachers(user.id)
  }

  async function loadTeachers(hid) {
    setLoading(true)
    const { data, error } = await supabase
      .from('teacher')
      .select('*')
      .eq('hod_id', hid || hodId)
      .order('name')

    if (error) {
      console.error(error)
    } else {
      setTeachers(data || [])
      setFiltered(data || [])
    }
    setLoading(false)
  }

  // Search + year filter
  useEffect(() => {
    let list = teachers
    if (yearFilter) list = list.filter(t => String(t.year) === yearFilter)
    if (search) {
      const q = search.toLowerCase()
      list = list.filter(t =>
        t.name.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
      )
    }
    setFiltered(list)
  }, [search, yearFilter, teachers])

  // Open Add modal
  function openAdd() {
    setEditTeacher(null)
    setForm({ name:'', subject:'', year:'1', username:'', password:'' })
    setFormError('')
    setModal(true)
  }

  // Open Edit modal
  function openEdit(teacher) {
    setEditTeacher(teacher)
    setForm({
      name:     teacher.name,
      subject:  teacher.subject,
      year:     String(teacher.year),
      username: teacher.username,
      password: '', // leave blank = keep existing password
    })
    setFormError('')
    setModal(true)
  }

  // Save (Add or Edit)
  async function handleSave() {
    setFormError('')

    if (!form.name.trim())    { setFormError('Name is required');    return }
    if (!form.subject.trim()) { setFormError('Subject is required'); return }
    if (!form.username.trim()){ setFormError('Username is required');return }
    if (!editTeacher && !form.password) {
      setFormError('Password is required for new teacher')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name:     form.name.trim(),
        subject:  form.subject.trim(),
        year:     parseInt(form.year),
        username: form.username.trim(),
      }

      // Only hash and update password if a new one was entered
      if (form.password) {
        payload.password_hash = await sha256(form.password)
      }

      if (editTeacher) {
        // UPDATE
        const { error } = await supabase
          .from('teacher')
          .update(payload)
          .eq('id', editTeacher.id)

        if (error) throw error

      } else {
        // INSERT
        payload.hod_id = hodId
        const { error } = await supabase
          .from('teacher')
          .insert(payload)

        if (error) throw error
      }

      setModal(false)
      await loadTeachers()

    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Delete teacher
  async function handleDelete(teacher) {
    const confirmed = window.confirm(
      `Delete ${teacher.name}?\nThis will also remove all their sessions.\nThis cannot be undone.`
    )
    if (!confirmed) return

    setDeleting(teacher.id)
    const { error } = await supabase
      .from('teacher')
      .delete()
      .eq('id', teacher.id)

    if (error) {
      alert('Delete failed: ' + error.message)
    } else {
      await loadTeachers()
    }
    setDeleting(null)
  }

  return (
    <div className="teachers-page">

      {/* ── HEADER ── */}
      <div className="page-header">
        <div>
          <h2>Teachers</h2>
          <p>{filtered.length} teacher{filtered.length !== 1 ? 's' : ''} found</p>
        </div>
        <button className="btn-primary" onClick={openAdd}>
          + Add Teacher
        </button>
      </div>

      {/* ── FILTERS ── */}
      <div className="filter-bar">
        <input
          className="filter-input grow"
          placeholder="Search by name, username, subject…"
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
        <button className="btn-ghost" onClick={() => loadTeachers()}>
          ↻ Refresh
        </button>
      </div>

      {/* ── TABLE ── */}
      {loading ? (
        <div className="page-loading"><div className="spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="page-empty">
          <span>👩‍🏫</span>
          <p>No teachers found</p>
        </div>
      ) : (
        <div className="table-card">
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Subject</th>
                  <th>Year</th>
                  <th>Username</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => (
                  <tr key={t.id}>

                    <td>
                      <div className="teacher-name-cell">
                        <div className="teacher-avatar">
                          {t.name[0].toUpperCase()}
                        </div>
                        <strong>{t.name}</strong>
                      </div>
                    </td>

                    <td>{t.subject}</td>

                    <td>
                      <span className="year-chip">Year {t.year}</span>
                    </td>

                    <td>
                      <code className="code-text">{t.username}</code>
                    </td>

                    <td className="muted-text">
                      {new Date(t.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric', month: 'short', year: 'numeric'
                      })}
                    </td>

                    <td>
                      <div className="action-btns">
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() => openEdit(t)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => handleDelete(t)}
                          disabled={deleting === t.id}
                        >
                          {deleting === t.id ? '…' : 'Delete'}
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

            <h3>{editTeacher ? 'Edit Teacher' : 'Add Teacher'}</h3>
            <p className="modal-sub">
              {editTeacher
                ? 'Update teacher details. Leave password blank to keep existing.'
                : 'Create a new teacher account.'
              }
            </p>

            <div className="field">
              <label>Full Name</label>
              <input
                type="text"
                placeholder="e.g. Dr. Priya Mehta"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Subject</label>
              <input
                type="text"
                placeholder="e.g. Data Structures"
                value={form.subject}
                onChange={e => setForm({ ...form, subject: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Year Teaching</label>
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

            <div className="field">
              <label>Username</label>
              <input
                type="text"
                placeholder="e.g. priya_mehta"
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
              />
            </div>

            <div className="field">
              <label>
                Password
                {editTeacher && (
                  <span style={{ color:'var(--muted)', fontWeight:400, marginLeft:6 }}>
                    (leave blank to keep existing)
                  </span>
                )}
              </label>
              <input
                type="password"
                placeholder={editTeacher ? '••••••••' : 'Minimum 6 characters'}
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
              />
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
                {saving ? 'Saving…' : editTeacher ? 'Update Teacher' : 'Add Teacher'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}