// Build da UI para publicação (Vercel). Uso: npm run build
// 1. Lê o endereço da API da variável de ambiente API_URL (ou do arquivo .env, em desenvolvimento).
// 2. Copia as telas, o CSS e os scripts para dist/.
// 3. Gera dist/js/config.js com o endereço da API: o código-fonte não muda entre ambientes.
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const ARQUIVOS = ['index.html', 'cliente.html', 'prestador.html', 'css', 'js'];
const URL_PADRAO_LOCAL = 'http://localhost:3000/api';

// Lê KEY=VALOR do .env sem precisar de nenhuma biblioteca
function lerEnvLocal(arquivo = path.join(RAIZ, '.env')) {
  const valores = {};
  if (!fs.existsSync(arquivo)) return valores;
  for (const linha of fs.readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(linha);
    if (m && !linha.trim().startsWith('#')) valores[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return valores;
}

// Valida e normaliza: exige http(s), tira a barra final e acrescenta /api se vier só o domínio
function normalizarUrl(valor) {
  let url;
  try { url = new URL(String(valor).trim()); } catch { throw new Error(`API_URL inválida: "${valor}". Use algo como https://agendafacil-api.onrender.com/api`); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('API_URL deve começar com http:// ou https://');
  const caminho = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${caminho || '/api'}`;
}

function gerarConfig(urlApi) {
  return `// Gerado por scripts/build.js — não edite. Endereço da API definido pela variável de ambiente API_URL.\n`
    + `window.APP_CONFIG = ${JSON.stringify({ API_URL: urlApi })};\n`;
}

function build({ env = process.env, saida = path.join(RAIZ, 'dist'), envLocal = lerEnvLocal() } = {}) {
  const emNuvem = Boolean(env.VERCEL || env.CI);
  const bruto = (env.API_URL || envLocal.API_URL || '').trim();

  if (!bruto && emNuvem) {
    throw new Error('Defina a variável de ambiente API_URL na Vercel (ex.: https://agendafacil-api.onrender.com/api).');
  }
  const urlApi = normalizarUrl(bruto || URL_PADRAO_LOCAL);
  if (emNuvem && /localhost|127\.0\.0\.1/.test(urlApi)) {
    throw new Error(`Em produção a API_URL não pode apontar para localhost (valor atual: ${urlApi}).`);
  }
  if (emNuvem && !urlApi.startsWith('https://')) {
    throw new Error(`Em produção a API_URL deve usar https:// (valor atual: ${urlApi}).`);
  }

  fs.rmSync(saida, { recursive: true, force: true });
  fs.mkdirSync(saida, { recursive: true });
  for (const item of ARQUIVOS) fs.cpSync(path.join(RAIZ, item), path.join(saida, item), { recursive: true });
  fs.writeFileSync(path.join(saida, 'js', 'config.js'), gerarConfig(urlApi));
  return { urlApi, saida };
}

if (require.main === module) {
  try {
    const { urlApi, saida } = build({ saida: process.env.BUILD_OUT || path.join(RAIZ, 'dist') });
    console.log(`Build concluído em ${saida}\nAPI_URL = ${urlApi}`);
  } catch (erro) {
    console.error(`ERRO: ${erro.message}`);
    process.exit(1);
  }
}

module.exports = { lerEnvLocal, normalizarUrl, gerarConfig, build };
