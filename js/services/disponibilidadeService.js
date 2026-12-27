// Serviço de disponibilidade do prestador (US04)
const DisponibilidadeService = {
  listar: (idPrestador) => api.get(`/disponibilidade/${idPrestador}`).then(corpo),
  criar: (dados) => api.post('/disponibilidade', dados).then(corpo),
  remover: (id) => api.delete(`/disponibilidade/${id}`).then(corpo)
};
