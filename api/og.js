// Imagem de prévia (1200x630) de cada linkpage: aparece quando o link é enviado no WhatsApp, Instagram, etc.
const fs = require('fs')
const path = require('path')
const SB_URL = process.env.SUPABASE_URL || 'https://tmkkfuocbokfrupxinfk.supabase.co'
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_-5oVP0UJaoIe4FwSsriO7g_0mwju0tj'
const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,29}$/
const HEX = /^#[0-9a-fA-F]{6}$/

const lum = (h) => { const n = parseInt(h.slice(1), 16), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255) }
const onColor = (h) => (lum(h) > 0.42 ? '#161616' : '#FFFFFF')
const clean = (s) => String(s || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim()
const nodeEl = (type, style, children, extra) => ({ type, props: Object.assign({ style: Object.assign({ display: 'flex' }, style), children }, extra || {}) })

async function photo(url, w, h) {
  try {
    if (!url || !String(url).startsWith(SB_URL + '/storage/v1/object/public/')) return null
    const r = await fetch(url)
    if (!r.ok) return null
    const buf = Buffer.from(await r.arrayBuffer())
    const sharp = require('sharp')
    const out = await sharp(buf).rotate().resize(w, h, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toBuffer()
    return 'data:image/jpeg;base64,' + out.toString('base64')
  } catch { return null }
}

async function build(slug) {
  const r = await fetch(`${SB_URL}/rest/v1/pages?select=pub_data&published=eq.true&slug=eq.${slug}&limit=1`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } })
  const rows = r.ok ? await r.json() : []
  const pd = rows[0] && rows[0].pub_data
  if (!pd || !pd.p) return null
  const d = pd.data || {}, im = pd.imgs || {}, c = pd.colors || {}
  const bg = HEX.test(c.bg) ? c.bg : '#FAF7F2', ink = HEX.test(c.ink) ? c.ink : onColor(bg), ac = HEX.test(c.ac) ? c.ac : '#C9A227'
  let name = clean(d.name); if (!name || /sua marca/i.test(name)) name = slug
  const tag = clean(d.tagline || d.bio || '').slice(0, 130)
  const mainUrl = im.hero || (im.g || []).find(Boolean) || im.cover || ''
  const [main, logo] = await Promise.all([photo(mainUrl, 500, 630), photo(im.logo, 160, 160)])
  const nameSize = name.length <= 18 ? 70 : name.length <= 28 ? 56 : 44
  const right = nodeEl('div', { flex: 1, flexDirection: 'column', justifyContent: 'space-between', padding: main ? '56px 60px 56px 56px' : '64px 80px' }, [
    nodeEl('div', { flexDirection: 'column' }, [
      logo ? nodeEl('img', { width: 96, height: 96, borderRadius: 48, marginBottom: 26, border: `3px solid ${ac}` }, undefined, { src: logo, width: 96, height: 96 }) : null,
      nodeEl('div', { fontSize: nameSize, fontWeight: 800, color: ink, lineHeight: 1.08, letterSpacing: -1.5 }, name.slice(0, 48)),
      tag ? nodeEl('div', { marginTop: 22, fontSize: 30, fontWeight: 400, color: ink, opacity: 0.78, lineHeight: 1.3, lineClamp: 3 }, tag) : null,
    ].filter(Boolean)),
    nodeEl('div', { alignItems: 'center' }, [
      nodeEl('div', { background: ac, color: onColor(ac), fontSize: 27, fontWeight: 700, padding: '14px 28px', borderRadius: 40 }, `linkezito.com.br/${slug}`),
    ]),
  ])
  const kids = main ? [nodeEl('img', { width: 500, height: 630 }, undefined, { src: main, width: 500, height: 630 }), right] : [right]
  return nodeEl('div', { width: 1200, height: 630, background: bg }, kids)
}

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || '').toLowerCase()
  try {
    const el = SLUG_RE.test(slug) ? await build(slug) : null
    if (!el) { res.statusCode = 302; res.setHeader('Location', '/og.png'); res.setHeader('Cache-Control', 'public, s-maxage=300'); return res.end() }
    const satori = (await import('satori')).default
    const { Resvg } = require('@resvg/resvg-js')
    const dir = path.join(__dirname, '_fonts')
    const fonts = [400, 700, 800].map((w) => ({ name: 'Inter', data: fs.readFileSync(path.join(dir, `inter-latin-${w}-normal.woff`)), weight: w, style: 'normal' }))
    const svg = await satori(el, { width: 1200, height: 630, fonts })
    const png = await require('sharp')(new Resvg(svg).render().asPng()).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
    res.statusCode = 200
    res.setHeader('Content-Type', 'image/jpeg')
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400')
    res.end(png)
  } catch (e) {
    res.statusCode = 302; res.setHeader('Location', '/og.png'); res.setHeader('Cache-Control', 'public, s-maxage=60'); res.end()
  }
}
