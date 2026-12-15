export function normalizeUsername(value) {
  return String(value ?? '').trim().replace(/^@+/, '').toLowerCase()
}

export function resolveIdentity({ mode = 'auto', username = '', headers = {} } = {}) {
  if (mode === 'w' || mode === 'b') return { side: mode, source: 'manual' }

  const handle = normalizeUsername(username)
  const white = normalizeUsername(headers.White)
  const black = normalizeUsername(headers.Black)

  if (handle && handle === white) return { side: 'w', source: 'username' }
  if (handle && handle === black) return { side: 'b', source: 'username' }
  if (handle) return { side: 'w', source: 'unmatched' }
  return { side: 'w', source: 'default' }
}
