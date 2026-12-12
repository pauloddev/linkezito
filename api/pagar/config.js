const { enviar, DIAS_TESTE } = require('../_mp')

// Só o que o navegador precisa para montar o formulário seguro. A chave pública do Mercado Pago não é segredo.
module.exports = (req, res) => {
  if (!process.env.MP_PUBLIC_KEY || !process.env.MP_ACCESS_TOKEN) return enviar(res, 503, { erro: 'indisponivel' })
  enviar(res, 200, { chave: process.env.MP_PUBLIC_KEY, ativo: process.env.MP_COBRANCA === '1', teste_dias: DIAS_TESTE })
}
