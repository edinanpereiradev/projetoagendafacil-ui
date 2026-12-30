// cliente.js — fluxo de agendamento do cliente
const usuario = Sessao.exigirLogin('cliente');
if (usuario) document.getElementById('nomeUsuario').textContent = usuario.nome;

const DIAS_SEMANA = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

let estado = {
  prestadorId: null,
  servicoId: null,
  dataEscolhida: null,
  horaEscolhida: null,
};

// Remarcação: guarda o agendamento que será trocado pelo novo horário
let remarcando = null;
let meusAgendamentos = [];

const VAZIO = (texto) => `<p style="color:#8a7576;font-size:13px">${texto}</p>`;

function carregarPrestadores() {
  return carregarLista(
    document.getElementById('listaPrestadores'),
    'Carregando prestadores...',
    () => PrestadorService.listar(),
    (prestadores, box) => {
      if (prestadores.length === 0) { box.innerHTML = VAZIO('Nenhum prestador cadastrado ainda.'); return; }
      prestadores.forEach(p => {
        const div = document.createElement('div');
        div.className = 'servico-item';
        div.style.marginBottom = '10px';
        div.innerHTML = `<h3>${esc(p.nomeNegocio || p.nome)}</h3><p>${esc(p.especialidade || '')} ${p.descricao ? '· ' + esc(p.descricao) : ''}</p>`;
        div.onclick = () => escolherPrestador(p.id, div);
        box.appendChild(div);
      });
    }
  );
}

function escolherPrestador(id, elClicado) {
  estado = { prestadorId: id, servicoId: null, dataEscolhida: null, horaEscolhida: null };
  document.querySelectorAll('#listaPrestadores .servico-item').forEach(el => el.classList.remove('selecionado'));
  elClicado.classList.add('selecionado');
  document.getElementById('cardServicos').classList.remove('oculto');
  document.getElementById('cardHorarios').classList.add('oculto');
  carregarServicos(id);
}

function carregarServicos(idPrestador) {
  return carregarLista(
    document.getElementById('listaServicos'),
    'Carregando serviços...',
    () => PrestadorService.servicos(idPrestador),
    (servicos, box) => {
      if (servicos.length === 0) { box.innerHTML = VAZIO('Este prestador ainda não cadastrou serviços.'); return; }
      servicos.forEach(s => {
        const div = document.createElement('div');
        div.className = 'servico-item';
        div.innerHTML = `<h3>${esc(s.nome)}</h3><p>${s.duracaoMin} min</p><div class="preco">R$ ${s.preco.toFixed(2)}</div>`;
        div.onclick = () => escolherServico(s.id, div);
        box.appendChild(div);
      });
    }
  );
}

function escolherServico(id, elClicado) {
  estado.servicoId = id;
  estado.dataEscolhida = null;
  estado.horaEscolhida = null;
  document.querySelectorAll('#listaServicos .servico-item').forEach(el => el.classList.remove('selecionado'));
  elClicado.classList.add('selecionado');
  document.getElementById('cardHorarios').classList.remove('oculto');
  document.getElementById('btnConfirmar').classList.add('oculto');
  montarDias();
}

function montarDias() {
  const box = document.getElementById('listaDias');
  box.innerHTML = '';
  const hoje = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(hoje);
    d.setDate(hoje.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const btn = document.createElement('div');
    btn.className = 'dia-btn';
    btn.innerHTML = `${DIAS_SEMANA[d.getDay()]}<span class="n">${d.getDate()}</span>`;
    btn.onclick = () => escolherData(iso, btn);
    box.appendChild(btn);
  }
}

async function escolherData(iso, elClicado) {
  estado.dataEscolhida = iso;
  estado.horaEscolhida = null;
  document.querySelectorAll('.dia-btn').forEach(el => el.classList.remove('ativo'));
  if (elClicado) elClicado.classList.add('ativo');
  document.getElementById('btnConfirmar').classList.add('oculto');

  const box = document.getElementById('listaSlots');
  box.innerHTML = '<p class="carregando" style="grid-column:1/-1">Carregando horários...</p>';

  try {
    const resp = await AgendamentoService.horariosDisponiveis({
      idPrestador: estado.prestadorId, idServico: estado.servicoId, data: iso
    });
    box.innerHTML = '';
    if (resp.slots.length === 0) {
      box.innerHTML = '<div class="slot-vazio">Sem horários disponíveis neste dia.</div>';
      return;
    }
    resp.slots.forEach(hora => {
      const btn = document.createElement('div');
      btn.className = 'slot-btn';
      btn.textContent = hora;
      btn.onclick = () => {
        document.querySelectorAll('.slot-btn').forEach(el => el.classList.remove('ativo'));
        btn.classList.add('ativo');
        estado.horaEscolhida = hora;
        document.getElementById('btnConfirmar').classList.remove('oculto');
      };
      box.appendChild(btn);
    });
  } catch (erro) {
    box.innerHTML = '';
    erroGlobal(erro.message);
  }
}

function confirmarAgendamento() {
  // 1. Ocioso: validação síncrona local antes de acionar a rede
  if (!estado.prestadorId || !estado.servicoId || !estado.dataEscolhida || !estado.horaEscolhida) {
    erroGlobal('Escolha prestador, serviço, data e horário antes de confirmar.');
    return undefined;
  }

  const antigo = remarcando;
  // US09: mesmo prestador e serviço do agendamento original -> endpoint de remarcação da API
  const remarcacaoDireta = antigo && antigo.idPrestador && antigo.idServico
    && antigo.idPrestador === estado.prestadorId && antigo.idServico === estado.servicoId;

  // 2. Carregando (botão desabilitado) -> 3. Sucesso ou 4. Erro (try/catch/finally em executar)
  return executar({
    botao: document.getElementById('btnConfirmar'),
    textoCarregando: antigo ? 'Remarcando...' : 'Confirmando...',
    tarefa: async () => {
      if (remarcacaoDireta) {
        await AgendamentoService.remarcar(antigo.id, { data: estado.dataEscolhida, hora: estado.horaEscolhida });
        return { modo: 'remarcado' };
      }
      await AgendamentoService.criar({
        idPrestador: estado.prestadorId,
        idServico: estado.servicoId,
        data: estado.dataEscolhida,
        hora: estado.horaEscolhida
      });
      if (!antigo) return { modo: 'criado' };
      // Outro prestador ou serviço: o novo horário já está garantido; só agora o antigo é cancelado.
      try {
        await AgendamentoService.cancelar(antigo.id);
        return { modo: 'remarcado' };
      } catch (erro) {
        return { modo: 'parcial', motivo: erro.message };
      }
    },
    aoSucesso: (r) => {
      if (r.modo === 'criado') sucessoGlobal('Agendamento confirmado! ✅');
      else if (r.modo === 'remarcado') sucessoGlobal('Agendamento remarcado! ✅');
      else erroGlobal(`Novo horário confirmado, mas o anterior não foi cancelado: ${r.motivo} Cancele-o manualmente.`);

      if (antigo) encerrarRemarcacao();
      document.getElementById('btnConfirmar').classList.add('oculto');
      carregarMeusAgendamentos();
      carregarNotificacoes();
      // Recarrega os horários para refletir o slot ocupado
      escolherData(estado.dataEscolhida, document.querySelector('.dia-btn.ativo'));
    },
    aoErro: (erro) => erroGlobal(erro.message)
  });
}

function iniciarRemarcacao(id) {
  const a = meusAgendamentos.find(x => x.id === id);
  if (!a) return;
  remarcando = a;
  estado = { prestadorId: null, servicoId: null, dataEscolhida: null, horaEscolhida: null };

  document.querySelectorAll('.servico-item.selecionado').forEach(el => el.classList.remove('selecionado'));
  document.getElementById('cardServicos').classList.add('oculto');
  document.getElementById('cardHorarios').classList.add('oculto');
  document.getElementById('btnConfirmar').textContent = 'Confirmar remarcação';

  const dados = `${a.servico} com ${a.prestadorNome} (${formatarData(a.data)} às ${a.hora})`;
  if (a.idPrestador && a.idServico) {
    // Mantém prestador e serviço: o cliente só escolhe a nova data e horário.
    estado.prestadorId = a.idPrestador;
    estado.servicoId = a.idServico;
    document.getElementById('listaSlots').innerHTML = '';
    document.getElementById('cardHorarios').classList.remove('oculto');
    montarDias();
    document.getElementById('textoRemarcacao').textContent =
      `Remarcando ${dados}. Escolha a nova data e o novo horário abaixo.`;
  } else {
    document.getElementById('textoRemarcacao').textContent =
      `Remarcando ${dados}. Escolha o novo prestador, serviço, data e horário. ` +
      'O agendamento atual só é cancelado depois que o novo for confirmado.';
  }
  document.getElementById('avisoRemarcacao').classList.remove('oculto');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function encerrarRemarcacao() {
  remarcando = null;
  document.getElementById('avisoRemarcacao').classList.add('oculto');
  document.getElementById('btnConfirmar').textContent = 'Confirmar agendamento';
}

function carregarMeusAgendamentos() {
  return carregarLista(
    document.getElementById('listaMeusAgendamentos'),
    'Carregando agendamentos...',
    async () => { meusAgendamentos = await AgendamentoService.meus(); return meusAgendamentos; },
    (lista, box) => {
      if (lista.length === 0) { box.innerHTML = VAZIO('Você ainda não tem agendamentos.'); return; }
      lista.forEach(a => {
        const div = document.createElement('div');
        div.className = 'item';
        div.innerHTML = `
          <div class="info">
            <h4>${esc(a.servico)} — ${esc(a.prestadorNome)}</h4>
            <span>${formatarData(a.data)} às ${esc(a.hora)} · R$ ${a.preco.toFixed(2)}</span>
          </div>
          <div style="text-align:right">
            <span class="badge ${esc(a.status)}">${esc(a.status)}</span>
            ${a.status === 'confirmado' ? `<div><span class="tag-link" onclick="iniciarRemarcacao(${a.id})">Remarcar</span><span class="tag-remove" onclick="cancelar(${a.id}, this)">Cancelar</span></div>` : ''}
          </div>`;
        box.appendChild(div);
      });
    }
  );
}

function cancelar(id, el) {
  if (!confirm('Deseja cancelar este agendamento?')) return undefined;
  return executar({
    botao: el,
    textoCarregando: 'Cancelando...',
    tarefa: () => AgendamentoService.cancelar(id),
    aoSucesso: () => {
      if (remarcando && remarcando.id === id) encerrarRemarcacao();
      sucessoGlobal('Agendamento cancelado.');
      carregarMeusAgendamentos();
      carregarNotificacoes();
    },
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

carregarPrestadores();
carregarMeusAgendamentos();
carregarNotificacoes();
