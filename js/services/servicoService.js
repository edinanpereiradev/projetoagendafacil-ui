// Serviço de serviços do prestador (US05)
const ServicoService = {
  criar: (dados) => api.post('/servicos', dados).then(corpo),
  remover: (id) => api.delete(`/servicos/${id}`).then(corpo)
};
