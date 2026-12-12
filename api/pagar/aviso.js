const { PLANOS, TIPOS_RECUSADOS, enviar, corpoJson, rpc, mp, lerReferencia, configurado } = require('../_mp')

// O Mercado Pago avisa aqui. O aviso em si não vale nada: o pagamento é reconferido na API do MP com o nosso
// token, e só então o plano é liberado (uma vez por pagamento).
async function aplicar(ref, pagamento, assinatura) {
  const r = lerReferencia(ref)
  if (!r || !pagamento?.id) return { ignorado: 'sem_referencia' }
  const valor = Number(pagamento.transaction_amount)
  if (pagamento.currency_id && pagamento.currency_id !== 'BRL') return { ignorado: 'moeda' }
  if (!(valor >= PLANOS[r.plano].preco)) return { ignorado: 'valor' }
  const tipo = pagamento.payment_type_id || ''
  if (TIPOS_RECUSADOS.includes(tipo)) return { ignorado: 'forma_nao_aceita' }
  return rpc('pagamento_aplicar', {
    p_segredo: process.env.PUSH_SECRET, p_owner: r.owner, p_plano: r.plano, p_mp_id: String(pagamento.id),
    p_valor: valor, p_metodo: tipo || pagamento.payment_method_id || null, p_assinatura: assinatura || null,
  })
}

async function referenciaDaAssinatura(pre) {
  const a = await mp(`/preapproval/${pre}`)
  const d = await a.json().catch(() => ({}))
  return { ref: d.external_reference, status: d.status }
}

async function tratar(tipo, id) {
  if (!/^\d{3,20}$/.test(String(id || '')) && !/^[A-Za-z0-9]{8,64}$/.test(String(id || ''))) return { ignorado: 'id' }
  if (tipo === 'payment') {
    const r = await mp(`/v1/payments/${id}`)
    const p = await r.json().catch(() => null)
    if (!r.ok || !p) return { erro: 'mp' }
    let ref = p.external_reference
    let assinatura = null
    const pre = p.metadata?.preapproval_id || p.point_of_interaction?.transaction_data?.subscription_id
    if (pre) {
      assinatura = String(pre)
      if (!ref) ref = (await referenciaDaAssinatura(pre)).ref
    }
    // Reembolso (garantia da primeira cobrança) ou contestação: encerra o plano e cancela a renovação.
    if (p.status === 'refunded' || p.status === 'charged_back') {
      const r2 = lerReferencia(ref)
      if (r2 && Number(p.transaction_amount) >= PLANOS[r2.plano].preco) {
        if (assinatura) await mp(`/preapproval/${assinatura}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) })
        return rpc('assinatura_encerrar', { p_segredo: process.env.PUSH_SECRET, p_owner: r2.owner })
      }
      return { ignorado: p.status }
    }
    if (p.status !== 'approved') return { ignorado: p.status }
    return aplicar(ref, p, assinatura)
  }
  if (tipo === 'subscription_authorized_payment') {
    const r = await mp(`/authorized_payments/${id}`)
    const a = await r.json().catch(() => null)
    if (!r.ok || !a?.preapproval_id) return { erro: 'mp' }
    if (a.status !== 'processed' || a.payment?.status !== 'approved') return { ignorado: a.status }
    const { ref } = await referenciaDaAssinatura(a.preapproval_id)
    return aplicar(ref, { id: a.payment.id, transaction_amount: a.transaction_amount, currency_id: a.currency_id }, String(a.preapproval_id))
  }
  if (tipo === 'subscription_preapproval') {
    const s = await mp(`/preapproval/${id}`)
    const pre = await s.json().catch(() => null)
    if (!s.ok || !pre) return { erro: 'mp' }
    const r = lerReferencia(pre.external_reference)
    if (r && (pre.status === 'cancelled' || pre.status === 'paused')) return rpc('assinatura_cancelada', { p_segredo: process.env.PUSH_SECRET, p_owner: r.owner })
    return { ignorado: pre.status }
  }
  return { ignorado: 'tipo' }
}

module.exports = async (req, res) => {
  if (!configurado()) return enviar(res, 503, { erro: 'indisponivel' })
  const q = req.query || {}
  const corpo = req.method === 'POST' ? await corpoJson(req) : {}
  const tipo = q.type || q.topic || corpo?.type || corpo?.topic || ''
  const id = q['data.id'] || q.id || corpo?.data?.id || ''
  try {
    const r = await tratar(tipo, id)
    if (r?.erro === 'mp') return enviar(res, 503, { erro: 'mp' }) // o MP tenta de novo
    return enviar(res, 200, { ok: true })
  } catch (e) {
    console.error('aviso mp', String(e))
    return enviar(res, 500, { erro: 'interno' })
  }
}
