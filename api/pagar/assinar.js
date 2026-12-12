const { SITE, DIAS_TESTE, PLANOS, enviar, origemValida, corpoJson, usuarioDaRequisicao, minhaConta, rpc, mp, referencia, configurado } = require('../_mp')

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/

// Cartão de crédito: o número NUNCA passa por aqui. O navegador troca o cartão por um "token" direto com o
// Mercado Pago e só o token chega ao servidor. O preço vem daqui, nunca do navegador.
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return enviar(res, 405, { erro: 'metodo' })
    if (!origemValida(req)) return enviar(res, 403, { erro: 'origem_invalida' })
    if (!configurado()) return enviar(res, 503, { erro: 'indisponivel' })
    const usuario = await usuarioDaRequisicao(req)
    if (!usuario) return enviar(res, 401, { erro: 'nao_autorizado' })
    const c = await corpoJson(req)
    const plano = PLANOS[c?.plano] ? c.plano : null
    const token = typeof c?.token === 'string' && /^[A-Za-z0-9]{16,80}$/.test(c.token) ? c.token : null
    const email = typeof c?.email === 'string' && EMAIL.test(c.email.trim()) ? c.email.trim() : null
    if (!plano || !token || !email) return enviar(res, 400, { erro: 'dados_invalidos' })

    const conta = await minhaConta(usuario)
    if (conta === null) return enviar(res, 503, { erro: 'indisponivel' })
    if (conta.mp_assinatura_id) return enviar(res, 409, { erro: 'ja_assinante' })
    const comTeste = !conta.trial_usado

    const { nome, preco } = PLANOS[plano]
    const r = await mp('/preapproval', {
      method: 'POST',
      body: JSON.stringify({
        reason: `Linkezito ${nome}`,
        external_reference: referencia(usuario.id, plano),
        payer_email: email,
        card_token_id: token,
        back_url: `${SITE}/#editor`,
        status: 'authorized',
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: preco,
          currency_id: 'BRL',
          ...(comTeste ? { free_trial: { frequency: DIAS_TESTE, frequency_type: 'days' } } : {}),
        },
      }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.id) {
      console.error('mp assinar', r.status, JSON.stringify(d).slice(0, 300))
      const causa = Array.isArray(d.cause) ? d.cause.map((x) => x?.description || x?.code).filter(Boolean).join('; ') : ''
      return enviar(res, 424, { erro: 'mp', detalhe: [d.message || d.error, causa].filter(Boolean).join(' | ').slice(0, 300), codigo: r.status })
    }
    if (d.status !== 'authorized') return enviar(res, 402, { erro: 'recusado', status: d.status })

    const g = await rpc('assinatura_iniciar', { p_segredo: process.env.PUSH_SECRET, p_owner: usuario.id, p_plano: plano, p_assinatura: String(d.id), p_dias: comTeste ? DIAS_TESTE : 0 })
    if (g?.erro) console.error('assinatura_iniciar', JSON.stringify(g))
    return enviar(res, 200, { ok: true, teste: comTeste })
  } catch (e) {
    console.error('pagar/assinar', String(e))
    return enviar(res, 500, { erro: 'interno' })
  }
}
