// Mapa do site para o Google: páginas institucionais + todas as páginas publicadas pelos clientes.
const SB_URL = process.env.SUPABASE_URL || 'https://tmkkfuocbokfrupxinfk.supabase.co'
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_-5oVP0UJaoIe4FwSsriO7g_0mwju0tj'
const SITE = 'https://linkezito.com.br'

module.exports = async (req, res) => {
  let urls = [
    { loc: SITE + '/', pr: '1.0' },
    { loc: SITE + '/termos', pr: '0.3' },
    { loc: SITE + '/privacidade', pr: '0.3' },
  ]
  try {
    const r = await fetch(`${SB_URL}/rest/v1/pages?select=slug,updated_at&published=eq.true&slug=not.is.null&order=updated_at.desc&limit=5000`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    })
    if (r.ok) {
      const rows = await r.json()
      // Demos (páginas de contas admin) ficam fora do Google.
      const d = await fetch(`${SB_URL}/rest/v1/rpc/paginas_demo`, {
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
      })
      const demos = new Set(d.ok ? await d.json() : [])
      for (const p of rows) if (d.ok && !demos.has(p.slug) && /^[a-z0-9][a-z0-9-]{2,29}$/.test(p.slug || '')) urls.push({ loc: `${SITE}/${p.slug}`, pr: '0.6', mod: (p.updated_at || '').slice(0, 10) })
    }
  } catch {}
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `<url><loc>${u.loc}</loc>${u.mod ? `<lastmod>${u.mod}</lastmod>` : ''}<priority>${u.pr}</priority></url>`).join('\n') + '\n</urlset>\n'
  res.status(200)
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  res.send(xml)
}
