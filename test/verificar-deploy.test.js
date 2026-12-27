const test = require('node:test');
const assert = require('node:assert/strict');
const { verificarDeploy } = require('../scripts/verificar-deploy');

const UI = 'https://agendafacil.vercel.app';
const API = 'https://agendafacil-api.onrender.com/api';

// "Internet" falsa: devolve o que uma publicação correta devolveria
function fetchFalso(sobrescritas = {}) {
  const resposta = (status, corpo, headers = {}) => ({
    status,
    headers: { get: (k) => headers[k.toLowerCase()] ?? null },
    json: async () => corpo,
    text: async () => (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)),
  });
  return async (url, opcoes = {}) => {
    const chave = `${opcoes.method || 'GET'} ${url}`;
    if (sobrescritas[chave]) return sobrescritas[chave]();
    switch (chave) {
      case `GET ${API}/saude`: return resposta(200, { status: 'ok' });
      case `OPTIONS ${API}/auth/login`: return resposta(204, '', { 'access-control-allow-origin': UI });
      case `POST ${API}/auth/login`: return resposta(401, { erro: 'E-mail ou senha inválidos.' });
      case `GET ${API}/agendamentos/meus`: return resposta(401, { erro: 'Faça login para continuar.' });
      case `GET ${UI}/index.html`: return resposta(200, '<title>AgendaFácil</title>');
      case `GET ${UI}/js/config.js`: return resposta(200, `window.APP_CONFIG = {"API_URL":"${API}"};`);
      default: throw new Error(`chamada inesperada: ${chave}`);
    }
  };
}

const resposta = (status, corpo, headers = {}) => ({ status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => corpo, text: async () => String(corpo) });

test('publicação correta: todas as verificações passam', async () => {
  const r = await verificarDeploy({ uiUrl: `${UI}/`, apiUrl: `${API}/`, fetchFn: fetchFalso() });
  assert.equal(r.length, 6);
  assert.deepEqual(r.filter((x) => !x.ok), []);
});

test('CORS sem a origem da UI é apontado', async () => {
  const r = await verificarDeploy({
    uiUrl: UI, apiUrl: API,
    fetchFn: fetchFalso({ [`OPTIONS ${API}/auth/login`]: async () => resposta(204, '', {}) })
  });
  const falha = r.find((x) => !x.ok);
  assert.match(falha.nome, /CORS/);
  assert.match(falha.detalhe, /CORS_ORIGIN/);
});

test('erro 500 no login indica problema de banco', async () => {
  const r = await verificarDeploy({
    uiUrl: UI, apiUrl: API,
    fetchFn: fetchFalso({ [`POST ${API}/auth/login`]: async () => resposta(500, { erro: 'Erro interno do servidor.' }) })
  });
  assert.match(r.find((x) => !x.ok).detalhe, /DATABASE_URL/);
});

test('UI apontando para outra API é apontada', async () => {
  const r = await verificarDeploy({
    uiUrl: UI, apiUrl: API,
    fetchFn: fetchFalso({ [`GET ${UI}/js/config.js`]: async () => resposta(200, 'window.APP_CONFIG = {"API_URL":"http://localhost:3000/api"};') })
  });
  assert.match(r.find((x) => !x.ok).detalhe, /API_URL/);
});
