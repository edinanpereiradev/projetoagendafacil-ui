// prestador.js — gestão de serviços, horários e agenda do prestador
const usuario = Sessao.exigirLogin('prestador');
if (usuario) document.getElementById('nomeUsuario').textContent = usuario.nome;

const DIAS_SEMANA = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];

// Campo informado pela API ({ erro, campo }) -> id do input na tela
const CAMPOS_SERVICO = { nome: 'svNome', preco: 'svPreco', duracaoMin: 'svDuracao' };
const CAMPOS_DISPONIBILIDADE = { diaSemana: 'dispDia', horaInicio: 'dispInicio', horaFim: 'dispFim' };

const VAZIO = (texto) => `<p style="color:#8a7576;font-size:13px">${texto}</p>`;

function carregarStats() {
  return carregarLista(
    document.getElementById('stats'),
    'Carregando indicadores...',
    () => DashboardService.prestador(),
    (s, box) => {
      box.innerHTML = `
        <div class="stat-card"><div class="valor">${s.totalHoje}</div><div class="rotulo">Atendimentos hoje</div></div>
        <div class="stat-card"><div class="valor">${s.totalConfirmados}</div><div class="rotulo">Confirmados</div></div>
        <div class="stat-card"><div class="valor">${s.totalCancelados}</div><div class="rotulo">Cancelados</div></div>
        <div class="stat-card"><div class="valor">R$ ${s.faturamentoPrevisto.toFixed(2)}</div><div class="rotulo">Faturamento previsto</div></div>`;
    }
  );
}

function carregarAgenda() {
  return carregarLista(
    document.getElementById('listaAgenda'),
    'Carregando agenda...',
    () => AgendamentoService.meus(),
    (lista, box) => {
      if (lista.length === 0) { box.innerHTML = VAZIO('Nenhum agendamento ainda.'); return; }
      lista.forEach(a => {
        const div = document.createElement('div');
        div.className = 'item';
        div.innerHTML = `
          <div class="info">
            <h4>${esc(a.servico)} — ${esc(a.clienteNome)}</h4>
            <span>${formatarData(a.data)} às ${esc(a.hora)} · ${esc(a.clienteTelefone || 'sem telefone')}</span>
          </div>
          <div style="text-align:right">
            <span class="badge ${esc(a.status)}">${esc(a.status)}</span>
            ${a.status === 'confirmado' ? `<div><span class="tag-remove" onclick="cancelar(${a.id}, this)">Cancelar</span></div>` : ''}
          </div>`;
        box.appendChild(div);
      });
    }
  );
}

function cancelar(id, el) {
  if (!confirm('Cancelar este atendimento?')) return undefined;
  return executar({
    botao: el,
    textoCarregando: 'Cancelando...',
    tarefa: () => AgendamentoService.cancelar(id),
    aoSucesso: () => {
      sucessoGlobal('Atendimento cancelado.');
      carregarAgenda(); carregarStats(); carregarNotificacoes();
    },
    aoErro: (erro) => erroGlobal(erro.message)
  });
}

function carregarServicos() {
  return carregarLista(
    document.getElementById('listaServicos'),
    'Carregando serviços...',
    () => PrestadorService.servicos(usuario.id),
    (lista, box) => {
      if (lista.length === 0) { box.innerHTML = VAZIO('Nenhum serviço cadastrado ainda.'); return; }
      lista.forEach(s => {
        const div = document.createElement('div');
        div.className = 'servico-item';
        div.innerHTML = `<h3>${esc(s.nome)} <span class="tag-remove" onclick="removerServico(${s.id}, this)">remover</span></h3><p>${s.duracaoMin} min</p><div class="preco">R$ ${s.preco.toFixed(2)}</div>`;
        box.appendChild(div);
      });
    }
  );
}

document.getElementById('formServico').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;

  // 1. Ocioso: validação síncrona local antes de acionar a rede
  const valido = Validar.formulario(form, [
    { id: 'svNome', ok: (v) => v.trim().length > 0 && v.trim().length <= 100, msg: 'Informe o nome (até 100 caracteres).' },
    { id: 'svPreco', ok: (v) => v !== '' && Number(v) >= 0, msg: 'Informe um preço válido.' },
    { id: 'svDuracao', ok: (v) => Number.isInteger(Number(v)) && Number(v) >= 5 && Number(v) <= 480, msg: 'A duração deve ser de 5 a 480 minutos.' }
  ]);
  if (!valido) return;

  executar({
    botao: form.querySelector('button[type=submit]'),
    textoCarregando: 'Salvando...',
    tarefa: () => ServicoService.criar({
      nome: document.getElementById('svNome').value.trim(),
      preco: parseFloat(document.getElementById('svPreco').value),
      duracaoMin: parseInt(document.getElementById('svDuracao').value, 10)
    }),
    aoSucesso: () => { form.reset(); sucessoGlobal('Serviço adicionado!'); carregarServicos(); },
    aoErro: (erro) => { if (!Validar.erroDaApi(form, erro, CAMPOS_SERVICO)) erroGlobal(erro.message); }
  });
});

function removerServico(id, el) {
  if (!confirm('Remover este serviço?')) return undefined;
  return executar({
    botao: el,
    textoCarregando: 'removendo...',
    tarefa: () => ServicoService.remover(id),
    aoSucesso: () => { sucessoGlobal('Serviço removido.'); carregarServicos(); },
    aoErro: (erro) => erroGlobal(erro.message)
  });
}

function carregarDisponibilidade() {
  return carregarLista(
    document.getElementById('listaDisponibilidade'),
    'Carregando horários...',
    () => DisponibilidadeService.listar(usuario.id),
    (lista, box) => {
      if (lista.length === 0) { box.innerHTML = VAZIO('Nenhum horário configurado ainda.'); return; }
      lista.forEach(d => {
        const div = document.createElement('div');
        div.className = 'item';
        div.innerHTML = `
          <div class="info"><h4>${DIAS_SEMANA[d.diaSemana]}</h4><span>${esc(d.horaInicio)} às ${esc(d.horaFim)}</span></div>
          <span class="tag-remove" onclick="removerDisponibilidade(${d.id}, this)">remover</span>`;
        box.appendChild(div);
      });
    }
  );
}

document.getElementById('formDisponibilidade').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;

  // 1. Ocioso: validação síncrona local antes de acionar a rede
  const valido = Validar.formulario(form, [
    { id: 'dispInicio', ok: (v) => v !== '', msg: 'Informe o horário de início.' },
    { id: 'dispFim', ok: (v) => v !== '', msg: 'Informe o horário de fim.' },
    { id: 'dispFim', ok: (v) => v > document.getElementById('dispInicio').value, msg: 'O fim deve ser depois do início.' }
  ]);
  if (!valido) return;

  executar({
    botao: form.querySelector('button[type=submit]'),
    textoCarregando: 'Salvando...',
    tarefa: () => DisponibilidadeService.criar({
      diaSemana: parseInt(document.getElementById('dispDia').value, 10),
      horaInicio: document.getElementById('dispInicio').value,
      horaFim: document.getElementById('dispFim').value
    }),
    aoSucesso: () => { sucessoGlobal('Horário adicionado!'); carregarDisponibilidade(); },
    aoErro: (erro) => { if (!Validar.erroDaApi(form, erro, CAMPOS_DISPONIBILIDADE)) erroGlobal(erro.message); }
  });
});

function removerDisponibilidade(id, el) {
  return executar({
    botao: el,
    textoCarregando: 'removendo...',
    tarefa: () => DisponibilidadeService.remover(id),
    aoSucesso: () => carregarDisponibilidade(),
    aoErro: (erro) => erroGlobal(erro.message)
  });
}

function carregarNotificacoes() {
  return carregarLista(
    document.getElementById('listaNotificacoes'),
    'Carregando notificações...',
    () => NotificacaoService.listar(),
    (lista, box) => {
      box.innerHTML = lista.length === 0
        ? VAZIO('Sem notificações.')
        : lista.map(n => `<div class="notif-item">${esc(n.mensagem)}<div class="data">${formatarDataHora(n.data)}</div></div>`).join('');
    }
  );
}

// ---------- Relatório de atendimentos ----------
let ultimoRelatorio = null;


// Função pura: recebe a lista de agendamentos e o período (YYYY-MM-DD) e devolve os totais.
function calcularRelatorio(lista, de, ate) {
  const itens = lista
    .filter(a => a.data >= de && a.data <= ate)
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));

  const ativos = itens.filter(a => a.status !== 'cancelado');
  const cancelados = itens.length - ativos.length;
  const porServico = {};
  itens.forEach(a => {
    const s = porServico[a.servico] || (porServico[a.servico] = { atendimentos: 0, cancelados: 0, receita: 0 });
    if (a.status === 'cancelado') { s.cancelados++; return; }
    s.atendimentos++;
    s.receita += Number(a.preco) || 0;
  });

  return {
    de, ate, itens, porServico,
    total: itens.length,
    atendimentos: ativos.length,
    cancelados,
    taxaCancelamento: itens.length ? (cancelados / itens.length) * 100 : 0,
    receita: ativos.reduce((soma, a) => soma + (Number(a.preco) || 0), 0)
  };
}

function gerarRelatorio() {
  const form = document.getElementById('formRelatorio');
  const de = document.getElementById('relDe').value;
  const ate = document.getElementById('relAte').value;

  // 1. Ocioso: validação síncrona local antes de acionar a rede
  const valido = Validar.formulario(form, [
    { id: 'relDe', ok: (v) => v !== '', msg: 'Informe a data inicial.' },
    { id: 'relAte', ok: (v) => v !== '', msg: 'Informe a data final.' },
    { id: 'relAte', ok: (v) => v >= de, msg: 'A data final não pode ser antes da inicial.' }
  ]);
  if (!valido) return undefined;

  return executar({
    botao: form.querySelector('button[type=submit]'),
    textoCarregando: 'Gerando...',
    tarefa: async () => calcularRelatorio(await AgendamentoService.meus(), de, ate),
    aoSucesso: (relatorio) => { ultimoRelatorio = relatorio; renderizarRelatorio(relatorio); },
    aoErro: (erro) => erroGlobal(erro.message)
  });
}

function renderizarRelatorio(r) {

  document.getElementById('relResumo').innerHTML = `
    <div class="stat-card"><div class="valor">${r.atendimentos}</div><div class="rotulo">Atendimentos no período</div></div>
    <div class="stat-card"><div class="valor">${r.cancelados}</div><div class="rotulo">Cancelados (${r.taxaCancelamento.toFixed(0)}%)</div></div>
    <div class="stat-card"><div class="valor">${moeda(r.receita)}</div><div class="rotulo">Receita prevista</div></div>
    <div class="stat-card"><div class="valor">${r.atendimentos ? moeda(r.receita / r.atendimentos) : '—'}</div><div class="rotulo">Valor médio por atendimento</div></div>`;

  const servicos = Object.entries(r.porServico).sort((a, b) => b[1].receita - a[1].receita);
  document.getElementById('relPorServico').innerHTML = r.total === 0
    ? '<p style="color:#8a7576;font-size:13px">Nenhum agendamento neste período.</p>'
    : `<h4 style="margin:18px 0 6px;font-size:14px">Por serviço</h4>
       <table class="tabela-rel">
         <thead><tr><th>Serviço</th><th>Atend.</th><th>Cancel.</th><th>Receita</th></tr></thead>
         <tbody>${servicos.map(([nome, s]) =>
           `<tr><td>${esc(nome)}</td><td>${s.atendimentos}</td><td>${s.cancelados}</td><td>${moeda(s.receita)}</td></tr>`).join('')}</tbody>
       </table>`;

  document.getElementById('relDetalhe').innerHTML = r.total === 0 ? '' : `
    <h4 style="margin:18px 0 6px;font-size:14px">Detalhe</h4>
    <table class="tabela-rel">
      <thead><tr><th>Data</th><th>Cliente</th><th>Serviço</th><th>Status</th><th>Valor</th></tr></thead>
      <tbody>${r.itens.map(a =>
        `<tr><td>${formatarData(a.data)} ${esc(a.hora)}</td><td>${esc(a.clienteNome)}</td><td>${esc(a.servico)}</td>
         <td><span class="badge ${esc(a.status)}">${esc(a.status)}</span></td><td>${moeda(Number(a.preco) || 0)}</td></tr>`).join('')}</tbody>
    </table>`;

  document.getElementById('btnCsv').classList.toggle('oculto', r.total === 0);
}

function exportarRelatorioCsv() {
  if (!ultimoRelatorio) return;
  const campo = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const linhas = [['Data', 'Hora', 'Cliente', 'Serviço', 'Status', 'Valor'].map(campo).join(';')];
  ultimoRelatorio.itens.forEach(a => {
    linhas.push([formatarData(a.data), a.hora, a.clienteNome, a.servico, a.status,
      (Number(a.preco) || 0).toFixed(2).replace('.', ',')].map(campo).join(';'));
  });
  // BOM para o Excel abrir os acentos corretamente
  const blob = new Blob(['\ufeff' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `relatorio_${ultimoRelatorio.de}_a_${ultimoRelatorio.ate}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

document.getElementById('formRelatorio').addEventListener('submit', (e) => {
  e.preventDefault();
  gerarRelatorio();
});

// Período padrão: mês atual
(function definirPeriodoPadrao() {
  const hoje = new Date();
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  document.getElementById('relDe').value = fmt(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  document.getElementById('relAte').value = fmt(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
})();

carregarStats();
carregarAgenda();
carregarServicos();
carregarDisponibilidade();
carregarNotificacoes();
gerarRelatorio();
