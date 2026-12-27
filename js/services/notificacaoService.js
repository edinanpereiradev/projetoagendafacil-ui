// Serviço de notificações (US10, US11)
const NotificacaoService = {
  listar: () => api.get('/notificacoes').then(corpo)
};
