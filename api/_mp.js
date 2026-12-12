// Mercado Pago + Supabase: utilitários das funções de pagamento do Linkezito (rodam na Vercel).
// A URL e a chave "publishable" do Supabase são públicas; a segurança está no RLS e em conferir o login.
const SB_URL = process.env.SUPABASE_URL || 'https://tmkkfuocbokfrupxinfk.supabase.co'
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_-5oVP0UJaoIe4FwSsriO7g_0mwju0tj'
const SITE = 'https://linkezito.com.br'
const DIAS_TESTE = 7
// Preços definidos aqui no servidor; o navegador nunca decide o valor.
const PLANOS = {
  basic: { nome: 'Básico', preco: 9.9 },
  pro: { nome: 'Pro', preco: 19.9 },
  biz: { nome: 'Negócio', preco: 39.9 },
}
const TIPOS_RECUSADOS = ['debit_card', 'ticket', 'prepaid_card', 'atm']

function enviar(res, status, corpo) {
  res.status(status)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.send(JSON.stringify(corpo))
}

function origemValida(req) {
  const o = req.headers.origin || ''
  return o === SITE || o === 'https://www.linkezito.com.br'
}

async function corpoJson(req) {
  if (req.body && typeof req.body === 'object') return req.body
  try { return JSON.parse(req.body || '{}') } catch { return {} }
}

async function usuarioDaRequisicao(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return null
  let r
  try { r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` } }) } catch { return null }
  if (!r.ok) return null
  const u = await r.json().catch(() => null)
  return u?.id ? { id: u.id, token, email: u.email || '' } : null
}

// Leitura da conta usando o token do próprio usuário (RLS vale).
async function minhaConta(usuario) {
  const r = await fetch(`${SB_URL}/rest/v1/contas?select=trial_usado,mp_assinatura_id,plan,plan_expires_at&user_id=eq.${usuario.id}`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${usuario.token}` },
  })
  if (!r.ok) return null
  return (await r.json().catch(() => []))?.[0] || {}
}

async function rpc(nome, args) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!r.ok) return { erro: 'falha_banco' }
  return r.json().catch(() => ({ erro: 'falha_banco' }))
}

function mp(caminho, init = {}) {
  return fetch(`https://api.mercadopago.com${caminho}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  })
}

const referencia = (userId, plano) => `${userId}|${plano}`
function lerReferencia(ref) {
  const [owner, plano] = String(ref || '').split('|')
  if (!/^[0-9a-f-]{36}$/i.test(owner || '') || !PLANOS[plano]) return null
  return { owner, plano }
}

const configurado = () => !!(process.env.MP_ACCESS_TOKEN && process.env.PUSH_SECRET)

module.exports = { SITE, DIAS_TESTE, PLANOS, TIPOS_RECUSADOS, enviar, origemValida, corpoJson, usuarioDaRequisicao, minhaConta, rpc, mp, referencia, lerReferencia, configurado }
