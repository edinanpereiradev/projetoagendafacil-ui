// Serviço de prestadores (US05, US06)
const PrestadorService = {
  listar: () => api.get('/prestadores').then(corpo),
  servicos: (idPrestador) => api.get(`/prestadores/${idPrestador}/servicos`).then(corpo)
};
