const PRODUCTION_API = 'https://wedding-api.jabukekana59.workers.dev'
const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? PRODUCTION_API : '')).replace(/\/$/u, '')

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...options.headers,
    },
  })

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Something went wrong. Please try again.')
  return payload
}

export const getWishes = () => request('/api/wishes')
export const createWish = (wish) => request('/api/wishes', { method: 'POST', body: JSON.stringify(wish) })
export const getSchedule = () => request('/api/schedule')
export const createRsvp = (rsvp) => request('/api/rsvps', { method: 'POST', body: JSON.stringify(rsvp) })

export const adminLogin = (password) => request('/api/admin/login', {
  method: 'POST',
  body: JSON.stringify({ password }),
})

const adminHeaders = (token) => ({ authorization: `Bearer ${token}` })

export const getAdminDashboard = (token) => request('/api/admin/dashboard', { headers: adminHeaders(token) })
export const deleteWish = (token, id) => request(`/api/admin/wishes/${encodeURIComponent(id)}`, {
  method: 'DELETE',
  headers: adminHeaders(token),
})
export const deleteRsvp = (token, id) => request(`/api/admin/rsvps/${encodeURIComponent(id)}`, {
  method: 'DELETE',
  headers: adminHeaders(token),
})
export const saveSchedule = (token, items) => request('/api/admin/schedule', {
  method: 'PUT',
  headers: adminHeaders(token),
  body: JSON.stringify({ items }),
})
