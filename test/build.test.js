// Testa o build que gera dist/js/config.js a partir da variável de ambiente API_URL.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { normalizarUrl, gerarConfig, build, lerEnvLocal } = require('../scripts/build');

const pastaTemporaria = () => fs.mkdtempSync(path.join(os.tmpdir(), 'agendafacil-build-'));

test('normalizarUrl: tira a barra final e acrescenta /api quando vem só o domínio', () => {
  assert.equal(normalizarUrl('https://agendafacil-api.onrender.com'), 'https://agendafacil-api.onrender.com/api');
  assert.equal(normalizarUrl('https://agendafacil-api.onrender.com/'), 'https://agendafacil-api.onrender.com/api');
  assert.equal(normalizarUrl('https://agendafacil-api.onrender.com/api/'), 'https://agendafacil-api.onrender.com/api');
  assert.equal(normalizarUrl(' http://localhost:3000/api '), 'http://localhost:3000/api');
});

test('normalizarUrl: recusa valores que não são http(s)', () => {
  assert.throws(() => normalizarUrl('agendafacil-api.onrender.com'), /API_URL inválida/);
  assert.throws(() => normalizarUrl('ftp://servidor/api'), /http/);
});

test('gerarConfig produz um JavaScript válido que define window.APP_CONFIG', () => {
  const janela = {};
  new Function('window', gerarConfig('https://x.onrender.com/api'))(janela);
  assert.deepEqual(janela.APP_CONFIG, { API_URL: 'https://x.onrender.com/api' });
});

test('build copia as telas e grava o config.js com a API_URL, sem alterar o código-fonte', () => {
  const saida = pastaTemporaria();
  const antes = fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8');
  const r = build({ env: { VERCEL: '1', API_URL: 'https://agendafacil-api.onrender.com/api' }, saida, envLocal: {} });
  assert.equal(r.urlApi, 'https://agendafacil-api.onrender.com/api');
  for (const arquivo of ['index.html', 'cliente.html', 'prestador.html', 'css/style.css', 'js/api.js', 'js/services/authService.js']) {
    assert.equal(fs.existsSync(path.join(saida, arquivo)), true, arquivo);
  }
  assert.match(fs.readFileSync(path.join(saida, 'js', 'config.js'), 'utf8'), /agendafacil-api\.onrender\.com\/api/);
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8'), antes);
  fs.rmSync(saida, { recursive: true, force: true });
});

test('build local sem API_URL usa o endereço padrão de desenvolvimento', () => {
  const saida = pastaTemporaria();
  assert.equal(build({ env: {}, saida, envLocal: {} }).urlApi, 'http://localhost:3000/api');
  fs.rmSync(saida, { recursive: true, force: true });
});

test('build na nuvem (Vercel) falha sem API_URL, com localhost ou sem https', () => {
  const saida = pastaTemporaria();
  assert.throws(() => build({ env: { VERCEL: '1' }, saida, envLocal: {} }), /API_URL/);
  assert.throws(() => build({ env: { VERCEL: '1', API_URL: 'http://localhost:3000/api' }, saida, envLocal: {} }), /localhost/);
  assert.throws(() => build({ env: { VERCEL: '1', API_URL: 'http://api.exemplo.com/api' }, saida, envLocal: {} }), /https/);
  fs.rmSync(saida, { recursive: true, force: true });
});

test('lerEnvLocal lê KEY=VALOR e ignora comentários', () => {
  const pasta = pastaTemporaria();
  const arquivo = path.join(pasta, '.env');
  fs.writeFileSync(arquivo, '# comentário\nAPI_URL="https://x.onrender.com/api"\n\nOUTRA = 1\n');
  assert.deepEqual(lerEnvLocal(arquivo), { API_URL: 'https://x.onrender.com/api', OUTRA: '1' });
  fs.rmSync(pasta, { recursive: true, force: true });
});
