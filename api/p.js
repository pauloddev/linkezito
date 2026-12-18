// Entrega a página do Linkezito com as tags de prévia (título, descrição e imagem) da linkpage pedida.
// Assim, ao enviar linkezito.com.br/nome no WhatsApp, a prévia mostra a capa daquele cliente.
const fs = require('fs')
const path = require('path')
const SB_URL = process.env.SUPABASE_URL || 'https://tmkkfuocbokfrupxinfk.supabase.co'
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_-5oVP0UJaoIe4FwSsriO7g_0mwju0tj'
const SITE = 'https://linkezito.com.br'
const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,29}$/
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const clean = (s) => String(s || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim()

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || '').toLowerCase()
  let html = ''
  for (const f of [path.join(process.cwd(), 'index.html'), path.join(__dirname, '..', 'index.html')]) { try { html = fs.readFileSync(f, 'utf8'); break } catch {} }
  if (!html) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end() }
  try {
    if (SLUG_RE.test(slug)) {
      const r = await fetch(`${SB_URL}/rest/v1/pages?select=pub_data,updated_at&published=eq.true&slug=eq.${slug}&limit=1`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } })
      const row = r.ok ? (await r.json())[0] : null
      const pd = row && row.pub_data
      if (pd && pd.p) {
        const d = pd.data || {}
        let name = clean(d.name); if (!name || /sua marca/i.test(name)) name = 'Linkezito'
        const desc = clean(d.bio || d.tagline || '').slice(0, 155) || `Links e contatos de ${name}`
        const url = `${SITE}/${slug}`
        const v = row.updated_at ? Date.parse(row.updated_at).toString(36) : '1'
        const img = `${SITE}/api/og?slug=${slug}&v=${v}`
        const set = (re, val) => { html = html.replace(re, (m, a, b) => a + esc(val) + b) }
        html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(name)}</title>`)
        set(/(<meta name="description" content=")[^"]*(")/, desc)
        set(/(<link rel="canonical" href=")[^"]*(")/, url)
        set(/(<meta property="og:url" content=")[^"]*(")/, url)
        set(/(<meta property="og:title" content=")[^"]*(")/, name)
        set(/(<meta property="og:description" content=")[^"]*(")/, desc)
        set(/(<meta property="og:image" content=")[^"]*(")/, img)
        set(/(<meta name="twitter:title" content=")[^"]*(")/, name)
        set(/(<meta name="twitter:image" content=")[^"]*(")/, img)
        html = html.replace(/<meta property="og:type" content="website">/, '<meta property="og:type" content="website">')
        if (/<meta name="twitter:description"/.test(html)) set(/(<meta name="twitter:description" content=")[^"]*(")/, desc)
      }
    }
  } catch {}
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600')
  res.end(html)
}
