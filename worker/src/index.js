const encoder = new TextEncoder()

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  },
})

const allowedOrigins = (env) => (env.ALLOWED_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

function corsHeaders(request, env) {
  const origin = request.headers.get('origin')
  if (!origin || !allowedOrigins(env).includes(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'Content-Type, Authorization',
    'access-control-max-age': '86400',
    vary: 'Origin',
  }
}

const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : ''

async function bodyFrom(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function toBase64Url(value) {
  const bytes = typeof value === 'string' ? encoder.encode(value) : value
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}

function fromBase64Url(value) {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4)
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0))
}

async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}

async function createAdminToken(env) {
  const payload = toBase64Url(JSON.stringify({ role: 'admin', exp: Date.now() + 12 * 60 * 60 * 1000 }))
  return `${payload}.${toBase64Url(await hmac(env.ADMIN_SESSION_SECRET, payload))}`
}

async function isAdmin(request, env) {
  const header = request.headers.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const [payload, signature] = token.split('.')
  if (!payload || !signature || !env.ADMIN_SESSION_SECRET) return false

  try {
    const expected = await hmac(env.ADMIN_SESSION_SECRET, payload)
    const supplied = fromBase64Url(signature)
    if (expected.length !== supplied.length) return false
    let difference = 0
    for (let index = 0; index < expected.length; index += 1) difference |= expected[index] ^ supplied[index]
    if (difference !== 0) return false
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)))
    return claims.role === 'admin' && Number(claims.exp) > Date.now()
  } catch {
    return false
  }
}

function sameText(left, right) {
  const a = encoder.encode(left || '')
  const b = encoder.encode(right || '')
  const length = Math.max(a.length, b.length)
  let difference = a.length ^ b.length
  for (let index = 0; index < length; index += 1) difference |= (a[index] || 0) ^ (b[index] || 0)
  return difference === 0
}

async function listWishes(env) {
  const result = await env.DB.prepare('SELECT id, name, message, created_at FROM wishes ORDER BY created_at DESC LIMIT 100').all()
  return result.results || []
}

async function listSchedule(env) {
  const result = await env.DB.prepare('SELECT id, time, title, position FROM schedule_items ORDER BY position ASC').all()
  return result.results || []
}

async function handlePublic(request, env, path, cors) {
  if (request.method === 'GET' && path === '/api/wishes') {
    return json({ wishes: await listWishes(env) }, 200, cors)
  }

  if (request.method === 'POST' && path === '/api/wishes') {
    const body = await bodyFrom(request)
    const name = clean(body?.name, 100)
    const message = clean(body?.message, 1000)
    if (name.length < 2 || message.length < 2) return json({ error: 'Please enter your name and message.' }, 400, cors)

    const wish = { id: crypto.randomUUID(), name, message, created_at: new Date().toISOString() }
    await env.DB.prepare('INSERT INTO wishes (id, name, message, created_at) VALUES (?, ?, ?, ?)')
      .bind(wish.id, wish.name, wish.message, wish.created_at)
      .run()
    return json({ wish }, 201, cors)
  }

  if (request.method === 'GET' && path === '/api/schedule') {
    return json({ schedule: await listSchedule(env) }, 200, cors)
  }

  if (request.method === 'POST' && path === '/api/rsvps') {
    const body = await bodyFrom(request)
    const fullName = clean(body?.fullName, 120)
    const attendance = body?.attendance === 'declined' ? 'declined' : body?.attendance === 'attending' ? 'attending' : ''
    const partySize = attendance === 'attending' ? Math.min(10, Math.max(1, Number.parseInt(body?.partySize, 10) || 1)) : 0
    const guestNames = attendance === 'attending' ? clean(body?.guestNames, 500) : ''
    const dietary = attendance === 'attending' ? clean(body?.dietary, 500) : ''
    const message = clean(body?.message, 1000)

    if (fullName.length < 2 || !attendance) return json({ error: 'Please enter your name and attendance choice.' }, 400, cors)
    if (partySize > 1 && guestNames.length < 2) return json({ error: 'Please tell us who will be joining you.' }, 400, cors)

    const rsvp = {
      id: crypto.randomUUID(),
      fullName,
      attendance,
      partySize,
      guestNames,
      dietary,
      message,
      createdAt: new Date().toISOString(),
    }
    await env.DB.prepare(`INSERT INTO rsvps
      (id, full_name, attendance, party_size, guest_names, dietary_requirements, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(rsvp.id, fullName, attendance, partySize, guestNames, dietary, message, rsvp.createdAt)
      .run()
    return json({ rsvp }, 201, cors)
  }

  return null
}

async function handleAdmin(request, env, path, cors) {
  if (request.method === 'POST' && path === '/api/admin/login') {
    if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return json({ error: 'Admin secrets are not configured.' }, 503, cors)
    const body = await bodyFrom(request)
    if (!sameText(clean(body?.password, 256), env.ADMIN_PASSWORD)) return json({ error: 'Incorrect password.' }, 401, cors)
    return json({ token: await createAdminToken(env) }, 200, cors)
  }

  if (!(await isAdmin(request, env))) return json({ error: 'Admin authentication required.' }, 401, cors)

  if (request.method === 'GET' && path === '/api/admin/dashboard') {
    const [rsvpResult, wishes, schedule, totals] = await Promise.all([
      env.DB.prepare(`SELECT id, full_name, attendance, party_size, guest_names,
        dietary_requirements, message, created_at FROM rsvps ORDER BY created_at DESC`).all(),
      listWishes(env),
      listSchedule(env),
      env.DB.prepare(`SELECT
        SUM(CASE WHEN attendance = 'attending' THEN 1 ELSE 0 END) AS main_guests_attending,
        COALESCE(SUM(CASE WHEN attendance = 'attending' THEN party_size ELSE 0 END), 0) AS total_people_attending,
        SUM(CASE WHEN attendance = 'declined' THEN 1 ELSE 0 END) AS declined
        FROM rsvps`).first(),
    ])
    return json({ rsvps: rsvpResult.results || [], wishes, schedule, totals }, 200, cors)
  }

  const wishMatch = path.match(/^\/api\/admin\/wishes\/([^/]+)$/u)
  if (request.method === 'DELETE' && wishMatch) {
    await env.DB.prepare('DELETE FROM wishes WHERE id = ?').bind(decodeURIComponent(wishMatch[1])).run()
    return json({ ok: true }, 200, cors)
  }

  const rsvpMatch = path.match(/^\/api\/admin\/rsvps\/([^/]+)$/u)
  if (request.method === 'DELETE' && rsvpMatch) {
    await env.DB.prepare('DELETE FROM rsvps WHERE id = ?').bind(decodeURIComponent(rsvpMatch[1])).run()
    return json({ ok: true }, 200, cors)
  }

  if (request.method === 'PUT' && path === '/api/admin/schedule') {
    const body = await bodyFrom(request)
    if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 30) {
      return json({ error: 'The schedule must contain between 1 and 30 items.' }, 400, cors)
    }

    const items = body.items.map((item, position) => ({
      id: clean(item?.id, 100) || crypto.randomUUID(),
      time: clean(item?.time, 10),
      title: clean(item?.title, 180),
      position,
    }))
    if (items.some((item) => !/^([01]\d|2[0-3]):[0-5]\d$/u.test(item.time) || item.title.length < 2)) {
      return json({ error: 'Each schedule item needs a valid 24-hour time and title.' }, 400, cors)
    }

    const statements = [env.DB.prepare('DELETE FROM schedule_items')]
    for (const item of items) {
      statements.push(env.DB.prepare('INSERT INTO schedule_items (id, time, title, position) VALUES (?, ?, ?, ?)')
        .bind(item.id, item.time, item.title, item.position))
    }
    await env.DB.batch(statements)
    return json({ schedule: await listSchedule(env) }, 200, cors)
  }

  return json({ error: 'Admin route not found.' }, 404, cors)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const cors = corsHeaders(request, env)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (url.pathname === '/api/health') return json({ ok: true }, 200, cors)

    try {
      if (url.pathname.startsWith('/api/admin/')) return await handleAdmin(request, env, url.pathname, cors)
      const response = await handlePublic(request, env, url.pathname, cors)
      return response || json({ error: 'Route not found.' }, 404, cors)
    } catch (error) {
      console.error(error)
      return json({ error: 'The server could not complete this request.' }, 500, cors)
    }
  },
}
