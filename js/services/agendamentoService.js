// Serviço de agendamentos (US06 a US09, US13)
const AgendamentoService = {
  horariosDisponiveis: ({ idPrestador, idServico, data }) =>
    api.get('/agendamentos/horarios-disponiveis', { params: { idPrestador, idServico, data } }).then(corpo),
  criar: (dados) => api.post('/agendamentos', dados).then(corpo),
  meus: () => api.get('/agendamentos/meus').then(corpo),
  cancelar: (id) => api.put(`/agendamentos/${id}/cancelar`).then(corpo),
  remarcar: (id, { data, hora }) => api.put(`/agendamentos/${id}/remarcar`, { data, hora }).then(corpo),
  atualizarStatus: (id, status) => api.put(`/agendamentos/${id}/status`, { status }).then(corpo)
};
