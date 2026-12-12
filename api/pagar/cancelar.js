const { enviar, origemValida, usuarioDaRequisicao, minhaConta, rpc, mp, configurado } = require('../_mp')

// Para a renovação automática. O plano segue valendo até o fim do período já pago.
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return enviar(res, 405, { erro: 'metodo' })
    if (!origemValida(req)) return enviar(res, 403, { erro: 'origem_invalida' })
    if (!configurado()) return enviar(res, 503, { erro: 'indisponivel' })
    const usuario = await usuarioDaRequisicao(req)
    if (!usuario) return enviar(res, 401, { erro: 'nao_autorizado' })
    const conta = await minhaConta(usuario)
    const id = conta?.mp_assinatura_id
    if (!id || !/^[A-Za-z0-9]{8,64}$/.test(id)) return enviar(res, 404, { erro: 'sem_assinatura' })
    const c = await mp(`/preapproval/${id}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) })
    if (!c.ok) return enviar(res, 424, { erro: 'mp' })
    await rpc('assinatura_cancelada', { p_segredo: process.env.PUSH_SECRET, p_owner: usuario.id })
    return enviar(res, 200, { ok: true })
  } catch (e) {
    console.error('pagar/cancelar', String(e))
    return enviar(res, 500, { erro: 'interno' })
  }
}
