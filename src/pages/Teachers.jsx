import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sha256 } from '../lib/crypto'
import { EmptyState, LoadingState, PageHeader } from '../components/ui'

export default function Teachers() {
  const [teachers, setTeachers] = useState([])
  const [filtered, setFiltered] = useState([])
  const [loading, setLoading] = useState(true)
  const [hodId, setHodId] = useState(null)
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [modal, setModal] = useState(false)
  const [editTeacher, setEditTeacher] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [form, setForm] = useState({ name: '', subject: '', year: '1', username: '', password: '' })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    init()
  }, [])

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

  useEffect(() => {
    let list = teachers

    if (yearFilter) list = list.filter((teacher) => String(teacher.year) === yearFilter)
    if (search) {
      const query = search.toLowerCase()
      list = list.filter((teacher) =>
        teacher.name.toLowerCase().includes(query) ||
        teacher.username.toLowerCase().includes(query) ||
        teacher.subject.toLowerCase().includes(query)
      )
    }

    setFiltered(list)
  }, [search, yearFilter, teachers])

  function openAdd() {
    setEditTeacher(null)
    setForm({ name: '', subject: '', year: '1', username: '', password: '' })
    setFormError('')
    setModal(true)
  }

  function openEdit(teacher) {
    setEditTeacher(teacher)
    setForm({
      name: teacher.name,
      subject: teacher.subject,
      year: String(teacher.year),
      username: teacher.username,
      password: '',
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

    if (!form.subject.trim()) {
      setFormError('Subject is required.')
      return
    }

    if (!form.username.trim()) {
      setFormError('Username is required.')
      return
    }

    if (!editTeacher && !form.password) {
      setFormError('Password is required for a new teacher.')
      return
    }

    setSaving(true)

    try {
      const payload = {
        name: form.name.trim(),
        subject: form.subject.trim(),
        year: parseInt(form.year, 10),
        username: form.username.trim(),
      }

      if (form.password) {
        payload.password_hash = await sha256(form.password)
      }

      if (editTeacher) {
        const { error } = await supabase
          .from('teacher')
          .update(payload)
          .eq('id', editTeacher.id)

        if (error) throw error
      } else {
        payload.hod_id = hodId

        const { error } = await supabase
          .from('teacher')
          .insert(payload)

        if (error) throw error
      }

      setModal(false)
      await loadTeachers()
    } catch (error) {
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(teacher) {
    const confirmed = window.confirm(
      `Delete ${teacher.name}?\nThis also removes their sessions and cannot be undone.`
    )
    if (!confirmed) return

    setDeleting(teacher.id)

    const { error } = await supabase
      .from('teacher')
      .delete()
      .eq('id', teacher.id)

    if (error) {
      alert(`Delete failed: ${error.message}`)
    } else {
      await loadTeachers()
    }

    setDeleting(null)
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="Teachers"
        subtitle={`${filtered.length} teacher${filtered.length !== 1 ? 's' : ''} in view`}
        action={<button className="btn-primary" onClick={openAdd}>Add teacher</button>}
      />

      <div className="surface-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <input
            className="filter-input lg:flex-1"
            placeholder="Search by name, username, or subject"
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
          <button className="btn-ghost" onClick={() => loadTeachers()}>
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading teachers..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon="TC" text="No teachers found for the current filters." />
      ) : (
        <div className="table-card">
          <div className="tbl-wrap">
            <table className="app-table">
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
                {filtered.map((teacher) => (
                  <tr key={teacher.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-cyan-300 font-bold text-slate-950">
                          {teacher.name[0].toUpperCase()}
                        </div>
                        <span className="font-semibold text-white">{teacher.name}</span>
                      </div>
                    </td>
                    <td>{teacher.subject}</td>
                    <td><span className="year-chip">Year {teacher.year}</span></td>
                    <td><span className="code-pill">{teacher.username}</span></td>
                    <td className="text-slate-400">
                      {new Date(teacher.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn-ghost btn-sm" onClick={() => openEdit(teacher)}>
                          Edit
                        </button>
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => handleDelete(teacher)}
                          disabled={deleting === teacher.id}
                        >
                          {deleting === teacher.id ? 'Deleting...' : 'Delete'}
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
              {editTeacher ? 'Edit teacher' : 'Add teacher'}
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              {editTeacher ? 'Update profile details and optionally change the password.' : 'Create a teacher account for attendance sessions.'}
            </p>

            <div className="mt-6 space-y-4">
              <div className="field-stack">
                <label className="field-label">Full name</label>
                <input
                  type="text"
                  className="field-input"
                  placeholder="Dr. Priya Mehta"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>

              <div className="field-stack">
                <label className="field-label">Subject</label>
                <input
                  type="text"
                  className="field-input"
                  placeholder="Data Structures"
                  value={form.subject}
                  onChange={(event) => setForm({ ...form, subject: event.target.value })}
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

              <div className="field-stack">
                <label className="field-label">Username</label>
                <input
                  type="text"
                  className="field-input"
                  placeholder="priya_mehta"
                  value={form.username}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                />
              </div>

              <div className="field-stack">
                <label className="field-label">
                  Password {editTeacher ? '(leave blank to keep existing)' : ''}
                </label>
                <input
                  type="password"
                  className="field-input"
                  placeholder={editTeacher ? 'Leave blank to keep current password' : 'Minimum 6 characters'}
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                />
              </div>

              {formError ? <div className="form-error">{formError}</div> : null}
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button className="btn-ghost" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : editTeacher ? 'Update teacher' : 'Add teacher'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
