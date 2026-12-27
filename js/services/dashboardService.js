// Serviço do painel do prestador (US12)
const DashboardService = {
  prestador: () => api.get('/dashboard/prestador').then(corpo)
};
