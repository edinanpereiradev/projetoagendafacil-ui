// Confere se a UI (Vercel) e a API (Render) estão publicadas e integradas.
// Uso: node scripts/verificar-deploy.js https://SEU-APP.vercel.app https://SEU-SERVICO.onrender.com/api
const TEMPO_MAXIMO_MS = 90000; // o plano gratuito do Render pode levar ~1 minuto para acordar

async function pedir(fetchFn, url, opcoes = {}) {
  const controle = new AbortController();
  const temporizador = setTimeout(() => controle.abort(), TEMPO_MAXIMO_MS);
  try {
    return await fetchFn(url, { ...opcoes, signal: controle.signal });
  } finally {
    clearTimeout(temporizador);
  }
}

async function verificarDeploy({ uiUrl, apiUrl, fetchFn = fetch }) {
  const ui = uiUrl.replace(/\/+$/, '');
  const api = apiUrl.replace(/\/+$/, '');
  const resultados = [];
  const checar = async (nome, funcao) => {
    try {
      const detalhe = await funcao();
      resultados.push({ nome, ok: true, detalhe: detalhe || '' });
    } catch (erro) {
      resultados.push({ nome, ok: false, detalhe: erro.message });
    }
  };

  await checar('API responde em /saude (pode demorar se estava dormindo)', async () => {
    const r = await pedir(fetchFn, `${api}/saude`);
    if (r.status !== 200) throw new Error(`status ${r.status}`);
    const j = await r.json();
    if (j.status !== 'ok') throw new Error('corpo inesperado');
  });

  await checar('CORS: a API aceita a origem da UI (preflight)', async () => {
    const r = await pedir(fetchFn, `${api}/auth/login`, {
      method: 'OPTIONS',
      headers: { Origin: ui, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' }
    });
    const liberada = r.headers.get('access-control-allow-origin');
    if (liberada !== ui) throw new Error(`Access-Control-Allow-Origin = ${liberada || '(ausente)'}; confira CORS_ORIGIN no Render`);
  });

  await checar('Banco conectado: login com senha errada devolve 401 em JSON', async () => {
    const r = await pedir(fetchFn, `${api}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ui },
      body: JSON.stringify({ email: 'verificacao@naoexiste.com', senha: 'senha-incorreta' })
    });
    if (r.status !== 401) throw new Error(`esperado 401, veio ${r.status} (500 indica falha de banco: confira DATABASE_URL)`);
    const j = await r.json();
    if (!j.erro) throw new Error('resposta sem o campo "erro"');
  });

  await checar('Segurança: rota protegida sem token devolve 401', async () => {
    const r = await pedir(fetchFn, `${api}/agendamentos/meus`);
    if (r.status !== 401) throw new Error(`esperado 401, veio ${r.status}`);
  });

  await checar('UI publicada: index.html abre', async () => {
    const r = await pedir(fetchFn, `${ui}/index.html`);
    if (r.status !== 200) throw new Error(`status ${r.status}`);
    const html = await r.text();
    if (!/AgendaF/i.test(html)) throw new Error('página inesperada');
  });

  await checar('UI aponta para a API correta (js/config.js)', async () => {
    const r = await pedir(fetchFn, `${ui}/js/config.js`);
    if (r.status !== 200) throw new Error(`status ${r.status}`);
    const js = await r.text();
    if (!js.includes(api)) throw new Error(`config.js não contém ${api}; confira API_URL na Vercel e faça um novo deploy`);
  });

  return resultados;
}

async function principal() {
  const [uiUrl, apiUrl] = process.argv.slice(2);
  if (!uiUrl || !apiUrl) {
    console.error('Uso: node scripts/verificar-deploy.js <URL-da-UI> <URL-da-API-com-/api>');
    process.exit(2);
  }
  console.log('Verificando a publicação (a primeira chamada pode levar cerca de 1 minuto)...\n');
  const resultados = await verificarDeploy({ uiUrl, apiUrl });
  for (const r of resultados) console.log(`${r.ok ? 'OK  ' : 'FALHA'}  ${r.nome}${r.ok ? '' : `\n         -> ${r.detalhe}`}`);
  const falhas = resultados.filter((r) => !r.ok).length;
  console.log(falhas === 0 ? '\nTudo certo: UI e API publicadas e integradas.' : `\n${falhas} verificação(ões) falharam.`);
  process.exit(falhas === 0 ? 0 : 1);
}

if (require.main === module) principal();

module.exports = { verificarDeploy };
