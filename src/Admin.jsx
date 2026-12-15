import { useCallback, useEffect, useState } from 'react'
import { adminLogin, deleteRsvp, deleteWish, getAdminDashboard, saveSchedule } from './api'
import './Admin.css'

const TOKEN_KEY = 'wedding-admin-session'

const displayDate = (value) => new Intl.DateTimeFormat('en-ZA', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Johannesburg',
}).format(new Date(value))

function Admin() {
  const [token, setToken] = useState(() => window.sessionStorage.getItem(TOKEN_KEY) || '')
  const [password, setPassword] = useState('')
  const [dashboard, setDashboard] = useState(null)
  const [schedule, setSchedule] = useState([])
  const [loading, setLoading] = useState(Boolean(token))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const logout = useCallback(() => {
    window.sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
    setDashboard(null)
    setSchedule([])
  }, [])

  const loadDashboard = useCallback(async (sessionToken) => {
    setLoading(true)
    setError('')
    try {
      const data = await getAdminDashboard(sessionToken)
      setDashboard(data)
      setSchedule(data.schedule)
    } catch (requestError) {
      setError(requestError.message)
      if (/authentication/iu.test(requestError.message)) logout()
    } finally {
      setLoading(false)
    }
  }, [logout])

  useEffect(() => {
    if (!token) return undefined
    let active = true
    getAdminDashboard(token).then((data) => {
      if (!active) return
      setDashboard(data)
      setSchedule(data.schedule)
      setLoading(false)
    }).catch((requestError) => {
      if (!active) return
      setError(requestError.message)
      setLoading(false)
      if (/authentication/iu.test(requestError.message)) logout()
    })
    return () => { active = false }
  }, [token, logout])

  const signIn = async (event) => {
    event.preventDefault()
    setBusy(true)
    setLoading(true)
    setError('')
    try {
      const result = await adminLogin(password)
      window.sessionStorage.setItem(TOKEN_KEY, result.token)
      setToken(result.token)
      setPassword('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const removeWish = async (id) => {
    if (!window.confirm('Delete this well wish permanently?')) return
    setBusy(true)
    try {
      await deleteWish(token, id)
      await loadDashboard(token)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const removeRsvp = async (id) => {
    if (!window.confirm('Delete this RSVP permanently?')) return
    setBusy(true)
    try {
      await deleteRsvp(token, id)
      await loadDashboard(token)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const updateSchedule = (index, field, value) => {
    setSchedule((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item))
  }

  const moveScheduleItem = (index, direction) => {
    const destination = index + direction
    if (destination < 0 || destination >= schedule.length) return
    setSchedule((items) => {
      const next = [...items]
      ;[next[index], next[destination]] = [next[destination], next[index]]
      return next
    })
  }

  const submitSchedule = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await saveSchedule(token, schedule)
      setSchedule(result.schedule)
      setNotice('Order of the day saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  if (!token) {
    return <main className="admin-login"><form onSubmit={signIn} className="admin-login-card"><div className="admin-ring" aria-hidden="true">◇</div><span>Private wedding administration</span><h1>Admin sign in</h1><p>Enter the password configured in the Wedding API Worker.</p><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>{error && <p className="admin-error" role="alert">{error}</p>}<button className="admin-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><a href="/">Return to invitation</a></form></main>
  }

  if (loading && !dashboard) return <main className="admin-loading">Loading wedding data…</main>

  const totals = dashboard?.totals || {}
  return <main className="admin-page">
    <header className="admin-header"><div><span>Sibusiso &amp; Zinhle</span><h1>Wedding dashboard</h1></div><div><a href="/">View invitation</a><button onClick={logout}>Sign out</button></div></header>
    <div className="admin-content">
      {error && <p className="admin-alert admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-alert admin-notice" role="status">{notice}</p>}
      <section className="admin-stats" aria-label="Attendance summary">
        <article><span>Main guests coming</span><strong>{Number(totals.main_guests_attending || 0)}</strong></article>
        <article><span>Total people coming</span><strong>{Number(totals.total_people_attending || 0)}</strong></article>
        <article><span>Regretfully declined</span><strong>{Number(totals.declined || 0)}</strong></article>
      </section>

      <section className="admin-panel"><div className="admin-panel-heading"><div><span>Attendance</span><h2>RSVP list</h2></div><button onClick={() => loadDashboard(token)} disabled={busy}>Refresh</button></div>
        <div className="admin-table-wrap"><table><thead><tr><th>Main guest</th><th>Status</th><th>Party</th><th>Coming with</th><th>Dietary needs</th><th>Message</th><th>Received</th><th /></tr></thead><tbody>{dashboard?.rsvps?.length ? dashboard.rsvps.map((rsvp) => <tr key={rsvp.id}><td>{rsvp.full_name}</td><td><span className={`admin-status ${rsvp.attendance}`}>{rsvp.attendance}</span></td><td>{rsvp.party_size}</td><td>{rsvp.guest_names || '—'}</td><td>{rsvp.dietary_requirements || '—'}</td><td>{rsvp.message || '—'}</td><td>{displayDate(rsvp.created_at)}</td><td><button className="admin-delete" onClick={() => removeRsvp(rsvp.id)} disabled={busy}>Delete</button></td></tr>) : <tr><td colSpan="8" className="admin-empty">No RSVPs received yet.</td></tr>}</tbody></table></div>
      </section>

      <section className="admin-panel"><div className="admin-panel-heading"><div><span>Guestbook moderation</span><h2>Well wishes</h2></div></div><div className="admin-wishes">{dashboard?.wishes?.length ? dashboard.wishes.map((wish) => <article key={wish.id}><div><strong>{wish.name}</strong><time>{displayDate(wish.created_at)}</time></div><p>{wish.message}</p><button className="admin-delete" onClick={() => removeWish(wish.id)} disabled={busy}>Delete message</button></article>) : <p className="admin-empty">No well wishes received yet.</p>}</div></section>

      <section className="admin-panel"><div className="admin-panel-heading"><div><span>Programme editor</span><h2>Order of the day</h2></div><button className="admin-primary" onClick={submitSchedule} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div><div className="schedule-editor">{schedule.map((item, index) => <div className="schedule-editor-row" key={item.id}><input type="time" value={item.time} onChange={(event) => updateSchedule(index, 'time', event.target.value)} aria-label={`Time for item ${index + 1}`} /><input value={item.title} onChange={(event) => updateSchedule(index, 'title', event.target.value)} aria-label={`Title for item ${index + 1}`} /><div><button onClick={() => moveScheduleItem(index, -1)} disabled={index === 0} aria-label={`Move ${item.title} up`}>↑</button><button onClick={() => moveScheduleItem(index, 1)} disabled={index === schedule.length - 1} aria-label={`Move ${item.title} down`}>↓</button><button className="admin-delete" onClick={() => setSchedule((items) => items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></div></div>)}<button className="admin-add" onClick={() => setSchedule((items) => [...items, { id: crypto.randomUUID(), time: '12:00', title: '' }])}>Add programme item</button></div></section>
    </div>
  </main>
}

export default Admin
