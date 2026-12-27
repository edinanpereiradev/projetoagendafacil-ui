// Serviço de autenticação (US01, US02, US03)
const AuthService = {
  login: (dados) => api.post('/auth/login', dados).then(corpo),
  registrar: (dados) => api.post('/auth/registrar', dados).then(corpo)
};
