// api.js — camada de serviço base: configuração, sessão, instância do Axios e interceptors
// (as camadas de js/services/ chamam sempre a instância `api` daqui)
const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || 'http://localhost:3000/api';

// ---------- Sessão: o token JWT fica no localStorage ----------
const Sessao = {
  salvar(token, usuario) {
    localStorage.setItem('af_token', token);
    localStorage.setItem('af_usuario', JSON.stringify(usuario));
  },
  token() { return localStorage.getItem('af_token'); },
  usuario() {
    const raw = localStorage.getItem('af_usuario');
    return raw ? JSON.parse(raw) : null;
  },
  limpar() {
    localStorage.removeItem('af_token');
    localStorage.removeItem('af_usuario');
  },
  // Derruba a sessão e força novo login; o aviso aparece na tela de login
  encerrar(aviso) {
    this.limpar();
    if (aviso && typeof sessionStorage !== 'undefined') sessionStorage.setItem('af_aviso', aviso);
    window.location.href = 'index.html';
  },
  exigirLogin(tipoEsperado) {
    const u = this.usuario();
    if (!u || !this.token()) { window.location.href = 'index.html'; return null; }
    if (tipoEsperado && u.tipo !== tipoEsperado) {
      window.location.href = u.tipo === 'cliente' ? 'cliente.html' : 'prestador.html';
      return null;
    }
    return u;
  }
};

// Erro padronizado da API: { erro, campo? } vira ErroApi com message, status e campo.
class ErroApi extends Error {
  constructor(mensagem, { status = 0, campo = null } = {}) {
    super(mensagem);
    this.name = 'ErroApi';
    this.status = status;
    this.campo = campo; // nome do campo inválido, quando a API informa
  }
}

// ---------- Instância base do Axios ----------
const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000, // no plano gratuito do Render, a primeira chamada pode esperar o servidor acordar
  headers: { 'Content-Type': 'application/json' }
});

// Aviso de "servidor acordando": aparece se alguma requisição passar de 4 segundos
let requisicoesPendentes = 0;
let temporizadorAviso = null;

function mostrarAvisoServidor(mostrar) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('avisoServidor');
  if (mostrar && !el) {
    el = document.createElement('div');
    el.id = 'avisoServidor';
    el.className = 'aviso-servidor';
    el.textContent = 'Conectando ao servidor... no plano gratuito ele pode levar até 1 minuto para acordar.';
    document.body.appendChild(el);
  } else if (!mostrar && el) {
    el.remove();
  }
}
function iniciarEspera() {
  requisicoesPendentes += 1;
  if (!temporizadorAviso) temporizadorAviso = setTimeout(() => mostrarAvisoServidor(true), 4000);
}
function encerrarEspera() {
  requisicoesPendentes = Math.max(0, requisicoesPendentes - 1);
  if (requisicoesPendentes === 0) {
    clearTimeout(temporizadorAviso);
    temporizadorAviso = null;
    mostrarAvisoServidor(false);
  }
}

// interceptors.request: toda requisição que sai ganha o token (as telas não sabem nada sobre isso)
api.interceptors.request.use((config) => {
  const token = Sessao.token();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  iniciarEspera();
  return config;
});

// interceptors.response: toda resposta passa por aqui antes de chegar ao try/catch das telas
api.interceptors.response.use(
  (resposta) => {
    encerrarEspera();
    return resposta;
  },
  (erro) => {
    encerrarEspera();
    const resposta = erro.response;
    let erroApi;

    if (resposta) {
      const corpoErro = resposta.data || {};
      erroApi = new ErroApi(corpoErro.erro || 'Erro inesperado no servidor.', {
        status: resposta.status,
        campo: corpoErro.campo || null
      });
      // 401 (não autenticado ou token vencido) e 403 (sem permissão): apaga o token e força novo login.
      // Login e cadastro ficam de fora, pois ali um 401/409 é um erro normal de formulário.
      const ehAuth = String((erro.config && erro.config.url) || '').startsWith('/auth/');
      if ((resposta.status === 401 || resposta.status === 403) && !ehAuth && Sessao.token()) {
        Sessao.encerrar(resposta.status === 401
          ? 'Sua sessão expirou. Faça login novamente.'
          : 'Você não tem permissão para esta ação. Faça login novamente.');
      }
    } else if (erro.code === 'ECONNABORTED') {
      erroApi = new ErroApi('A requisição demorou demais. Tente novamente.');
    } else {
      erroApi = new ErroApi('Não foi possível conectar ao servidor. Verifique se a API está no ar.');
    }
    return Promise.reject(erroApi);
  }
);

// Os serviços devolvem só o corpo da resposta
const corpo = (resposta) => resposta.data;
