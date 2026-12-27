# AgendaFácil — Interface (UI)

Interface web do AgendaFácil (HTML, CSS e JavaScript puro). Consome a API do repositório `projetoagendafacil-api`.

## Estrutura

| Caminho | Função |
|---|---|
| `index.html`, `cliente.html`, `prestador.html` | Telas de login/cadastro, cliente e prestador |
| `js/config.js` | Endereço da API (valor local). No deploy é regerado pelo build a partir da variável `API_URL` |
| `js/api.js` | Sessão (token no `localStorage`) e a instância do **Axios** com os **interceptors** |
| `js/services/*.js` | **Camada de serviço**, um arquivo por recurso. As telas nunca chamam o Axios diretamente |
| `js/ui.js` | Ciclo de vida da requisição (`executar`), validação síncrona e destaque de campos, mensagens |
| `js/cliente.js`, `js/prestador.js` | Lógica de cada tela, usando só os serviços |
| `scripts/build.js` | Build para a Vercel: copia os arquivos para `dist/` e gera o `config.js` com a `API_URL` |
| `scripts/verificar-deploy.js` | Confere se UI e API publicadas estão integradas |
| `test/` | Testes automatizados (`node --test`) |

## Tokens e interceptors (`js/api.js`)

1. **Login:** `POST /auth/login` devolve o token JWT e o usuário; a tela grava os dois no `localStorage` (`Sessao.salvar`).
2. **`api.interceptors.request`:** toda requisição que sai ganha `Authorization: Bearer <token>` automaticamente. As telas e os serviços não sabem nada sobre tokens.
3. **`api.interceptors.response`:** toda resposta passa por aqui antes do `try/catch` das telas. Um **401** (não autenticado ou token vencido) ou **403** (sem permissão) apaga o token do `localStorage` e volta para o login, com um aviso. Erros de formulário (400, 409) seguem normalmente para a tela, assim como o 401 do próprio login. Falhas de rede e *timeout* viram mensagens em português.

## Ciclo de vida da requisição

1. **Ocioso:** validação síncrona dos campos antes de acionar a rede.
2. **Carregando:** o botão fica desabilitado, com texto de carregamento (impede envios duplicados).
3. **Sucesso:** feedback visual e/ou redirecionamento.
4. **Erro:** `try / catch / finally` consome o erro padronizado da API (`{ erro, campo }`) e destaca o campo com problema ou mostra a mensagem.

## Rodando localmente

1. Suba a API (veja o README dela): `http://localhost:3000/api`.
2. Abra `index.html` no navegador, ou sirva a pasta com qualquer servidor estático. O Axios é carregado por CDN, então é preciso internet.
3. Testes (Node 20+, sem instalar nada): `node --test`.

## Deploy na Vercel

A UI é um site estático. A única configuração por ambiente é o endereço da API, que entra pela variável de ambiente `API_URL`. O comando `npm run build` gera `dist/` com o `js/config.js` apontando para ela. Para testar o build na sua máquina: copie `.env.example` para `.env` e rode `npm run build`.

**Ordem recomendada** (a API e a UI dependem uma da outra, então são dois passes):

1. Publique a API no Render primeiro (veja o README da API) e anote o endereço, por exemplo `https://agendafacil-api.onrender.com`.
2. Na Vercel: **Add New → Project**, importe o repositório `projetoagendafacil-ui` e confira:
   - Framework Preset: `Other`
   - Root Directory: `./`
   - Build Command: `npm run build` (já está no `vercel.json`)
   - Output Directory: `dist` (já está no `vercel.json`)
   - **Environment Variables:** `API_URL` = `https://agendafacil-api.onrender.com/api`
3. **Deploy.** Ao terminar, anote o endereço da UI, por exemplo `https://agendafacil.vercel.app`.
4. Volte ao Render, no serviço da API, em **Environment**, e defina `CORS_ORIGIN` = o endereço da UI (sem barra no final). O Render reinicia a API.
5. Confira a integração:
   ```bash
   node scripts/verificar-deploy.js https://agendafacil.vercel.app https://agendafacil-api.onrender.com/api
   ```
   A primeira chamada pode levar cerca de 1 minuto se a API estava dormindo. Se alguma linha mostrar `FALHA`, a mensagem diz o que ajustar.
6. Abra a UI, cadastre um prestador (serviços e horários), depois um cliente, e faça um agendamento de ponta a ponta.

Se mudar a `API_URL` na Vercel, é preciso um novo deploy (**Deployments → Redeploy**), porque o endereço entra no build.
