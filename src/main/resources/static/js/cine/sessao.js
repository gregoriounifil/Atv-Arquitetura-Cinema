import {
    Api, esc, brl, dataLonga, duracao, badgeClassificacao, notice, params, clienteId, assentoId, layoutSala,
    mapearAssentosOcupados, Pedido, LIMITE_POLTRONAS, FATOR_MEIA, segundosRestantesPedido, mmss
} from './core.js';

const elConteudo = document.getElementById('conteudo');
const sessaoId = params().get('id');

let sessao, filme, sala;
// rotulo -> status ('PENDENTE' | 'CONFIRMADA') carregado do servidor
let ocupadas = new Map();
// rotulo -> { tipo, reservaId?, expiraEm?, valor? }
const selecao = new Map();
let enviando = false;

const valorDe = (tipo) => Math.round(Number(sessao.precoBase) * (tipo === 'MEIA' ? FATOR_MEIA : 1) * 100) / 100;

function renderErro(msg, acoes = '<a class="btn btn-small" href="/index.html">Voltar ao cartaz</a>') {
    elConteudo.innerHTML = `<div style="margin-top:40px">${notice(msg, { acoes })}</div>`;
}

async function carregarPedidoDaSessao() {
    const p = Pedido.atual();
    if (!p) return null;
    const vivo = segundosRestantesPedido(p) > 0 && p.itens.some((i) => i.reservaId);
    if (p.sessaoId !== sessaoId) return vivo ? p : (Pedido.limpar(), null);
    // Revalida cada reserva no servidor: so as PENDENTES continuam seguradas.
    for (const item of p.itens) {
        if (!item.reservaId) continue;
        try {
            const r = await Api.reserva(item.reservaId);
            if (r.status === 'PENDENTE') {
                selecao.set(item.rotulo, { tipo: item.tipo, reservaId: item.reservaId, expiraEm: r.expiraEm, valor: Number(r.valor) });
            }
        } catch (_) { /* reserva sumiu: ignora */ }
    }
    if (!selecao.size) Pedido.limpar();
    return null;
}

function cabecalho() {
    return `
        <div style="margin-top:36px">
            <h1 class="display display-l">${esc(filme.titulo)}</h1>
            <p class="typed" style="margin:14px 0 8px">${dataLonga(sessao.inicio)} · ${esc(sala.nome)}</p>
            <div class="bill-meta" style="flex-wrap:wrap">${badgeClassificacao(filme.classificacao)}<span>${duracao(filme.duracaoMinutos)}</span>
            <span>Inteira ${brl(valorDe('INTEIRA'))}</span><span>Meia ${brl(valorDe('MEIA'))}</span></div>
        </div>`;
}

function mapa() {
    const fileiras = layoutSala(sala.capacidade);
    return `
        <div class="auditorium" role="group" aria-label="Mapa de poltronas da ${esc(sala.nome)}">
            <div class="screen" aria-hidden="true">TELA</div>
            <div class="seat-grid">
                ${fileiras.map((f) => `
                    <div class="seat-row">
                        <span class="row-label" aria-hidden="true">${f.letra}</span>
                        ${f.poltronas.map((rot, i) => `${i === f.corredor ? '<span class="aisle" aria-hidden="true"></span>' : ''}<button type="button" class="seat" data-rotulo="${rot}">${rot.replace(f.letra, '')}</button>`).join('')}
                        <span class="row-label" aria-hidden="true">${f.letra}</span>
                    </div>`).join('')}
            </div>
            <div class="legend" aria-hidden="true">
                <span><i class="seat"></i>Livre</span>
                <span><i class="seat" aria-pressed="true"></i>Sua escolha</span>
                <span><i class="seat" data-state="held"></i>Reservada por você</span>
                <span><i class="seat" data-state="taken"></i>Ocupada</span>
            </div>
        </div>`;
}

function atualizarPoltronas() {
    document.querySelectorAll('.seat-grid .seat').forEach((btn) => {
        const rot = btn.dataset.rotulo;
        const item = selecao.get(rot);
        const ocupada = ocupadas.has(rot) && !item?.reservaId;
        btn.dataset.state = ocupada ? 'taken' : item?.reservaId ? 'held' : '';
        btn.setAttribute('aria-pressed', item ? 'true' : 'false');
        btn.disabled = ocupada;
        const estado = ocupada ? 'ocupada' : item?.reservaId ? 'reservada por você' : item ? 'selecionada' : 'livre';
        btn.setAttribute('aria-label', `Poltrona ${rot}, ${estado}`);
    });
}

async function carregarOcupadas() {
    const lista = await Api.assentosOcupados(sessao.id);
    return mapearAssentosOcupados(sala.id, sala.capacidade, lista);
}

async function sincronizarOcupacao() {
    if (enviando || !sessao || !sala) return;
    try {
        ocupadas = await carregarOcupadas();
    } catch (_) {
        return; // falha transitoria durante sincronizacao em segundo plano
    }
    const perdidas = [];
    let mudouPedido = false;
    for (const [rot, it] of selecao) {
        if (it.reservaId) {
            const status = ocupadas.get(rot);
            if (!status || status === 'CONFIRMADA') {
                selecao.delete(rot);
                mudouPedido = true;
            }
        } else if (ocupadas.has(rot)) {
            selecao.delete(rot);
            perdidas.push(rot);
        }
    }
    if (mudouPedido) salvarPedido();
    atualizarPoltronas();
    if (perdidas.length || mudouPedido) renderResumo();
    if (perdidas.length) {
        const lista = perdidas.join(', ');
        aviso(notice(
            `${perdidas.length === 1 ? `A poltrona ${lista} acabou de ser ocupada` : `As poltronas ${lista} acabaram de ser ocupadas`} por outro cliente. Escolha outra no mapa.`
        ));
    }
}

function resumo() {
    const itens = [...selecao.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    const total = itens.reduce((acc, [, it]) => acc + (it.valor ?? valorDe(it.tipo)), 0);
    const novos = itens.filter(([, it]) => !it.reservaId).length;
    const reservadas = itens.length - novos;
    const resta = reservadas ? segundosRestantesPedido({ itens: itens.map(([, it]) => it) }) : null;

    const linhas = itens.map(([rot, it]) => `
        <li class="order-line">
            <span class="seat-tag">${rot}</span>
            <div>
                <div class="segmented" role="group" aria-label="Tipo de ingresso da poltrona ${rot}">
                    <button type="button" data-tipo="INTEIRA" data-rot="${rot}" aria-pressed="${it.tipo === 'INTEIRA'}" ${it.reservaId ? 'disabled' : ''}>Inteira</button>
                    <button type="button" data-tipo="MEIA" data-rot="${rot}" aria-pressed="${it.tipo === 'MEIA'}" ${it.reservaId ? 'disabled' : ''}>Meia</button>
                </div>
                ${it.reservaId ? '<div class="meta" style="font-size:.78rem;margin-top:4px">Reservada · aguardando pagamento</div>'
                    : `<div><button type="button" class="link-quiet" data-remover="${rot}" style="background:none;border:0;padding:0;font-size:.78rem;cursor:pointer;margin-top:4px">Remover</button></div>`}
            </div>
            <span class="price">${brl(it.valor ?? valorDe(it.tipo))}</span>
        </li>`).join('');

    const rotuloBotao = !itens.length ? 'Escolha suas poltronas'
        : novos ? `Reservar ${itens.length === 1 ? '1 poltrona' : `${itens.length} poltronas`}` : 'Ir para o pagamento';

    return `
        <aside class="panel sticky-panel" aria-labelledby="titulo-resumo">
            <h2 class="panel-title" id="titulo-resumo">Seu pedido</h2>
            <p class="meta" style="margin:0">Até ${LIMITE_POLTRONAS} poltronas por compra. Meia-entrada exige documento na entrada.</p>
            ${itens.length ? `<ul class="order-lines">${linhas}</ul>` : '<p class="order-empty">Toque nas poltronas livres do mapa para escolher.</p>'}
            ${resta !== null && resta > 0 ? `<p class="meta">Suas reservas expiram em <span class="typed">${mmss(resta)}</span>.</p>` : ''}
            <div class="total-row"><span>Total</span><strong>${brl(total)}</strong></div>
            <div id="avisos"></div>
            <button type="button" class="btn btn-primary btn-block" id="btn-reservar" ${!itens.length ? 'disabled' : ''}>${rotuloBotao}</button>
        </aside>`;
}

function renderResumo() {
    const antigo = document.querySelector('.seat-layout aside');
    const avisos = antigo?.querySelector('#avisos')?.innerHTML || '';
    const temp = document.createElement('div');
    temp.innerHTML = resumo();
    antigo.replaceWith(temp.firstElementChild);
    if (avisos) document.getElementById('avisos').innerHTML = avisos;
    document.getElementById('btn-reservar').addEventListener('click', reservar);
}

function aviso(html) {
    const el = document.getElementById('avisos');
    if (el) el.innerHTML = html;
}

function alternar(rot) {
    if (enviando) return;
    const item = selecao.get(rot);
    if (item?.reservaId) {
        aviso(notice(`A poltrona ${rot} já está reservada para você. Ela será liberada se o pagamento não for feito em 10 minutos.`, { tipo: 'info' }));
        return;
    }
    if (item) {
        selecao.delete(rot);
    } else {
        if (selecao.size >= LIMITE_POLTRONAS) {
            aviso(notice(`O limite é de ${LIMITE_POLTRONAS} poltronas por compra.`, { tipo: 'info' }));
            return;
        }
        selecao.set(rot, { tipo: 'INTEIRA' });
    }
    aviso('');
    atualizarPoltronas();
    renderResumo();
}

function salvarPedido() {
    const itens = [...selecao.entries()].filter(([, it]) => it.reservaId).map(([rot, it]) => ({
        rotulo: rot, assentoId: assentoId(sala.id, rot), tipo: it.tipo, valor: it.valor, reservaId: it.reservaId, expiraEm: it.expiraEm
    }));
    if (!itens.length) { Pedido.limpar(); return; }
    Pedido.salvar({
        sessaoId: sessao.id, filmeId: filme.id, filmeTitulo: filme.titulo, classificacao: filme.classificacao,
        salaNome: sala.nome, inicio: sessao.inicio, itens
    });
}

async function reservar() {
    if (enviando || !selecao.size) return;
    enviando = true;
    const btn = document.getElementById('btn-reservar');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Reservando…';
    aviso('');

    const recusadas = [];
    let erro = null;
    for (const [rot, it] of selecao) {
        if (it.reservaId) continue;
        const valor = valorDe(it.tipo);
        try {
            const r = await Api.reservar({ sessaoId: sessao.id, assentoId: assentoId(sala.id, rot), clienteId: clienteId(), valor });
            Object.assign(it, { reservaId: r.id, expiraEm: r.expiraEm, valor: Number(r.valor) });
        } catch (e) {
            if (e.status === 409) { recusadas.push(rot); ocupadas.set(rot, 'OCUPADA'); }
            else { erro = e; break; }
        }
    }
    recusadas.forEach((rot) => selecao.delete(rot));
    salvarPedido();
    enviando = false;

    if (!erro && !recusadas.length) { location.href = '/pedido.html'; return; }

    try { ocupadas = await carregarOcupadas(); } catch (_) { /* mantem marcacoes do 409 */ }
    atualizarPoltronas();
    renderResumo();
    const reservadas = [...selecao.values()].filter((i) => i.reservaId).length;
    if (recusadas.length) {
        const lista = recusadas.join(', ');
        const msg = `${recusadas.length === 1 ? `A poltrona ${lista} já está ocupada` : `As poltronas ${lista} já estão ocupadas`} e foi marcada no mapa.`
            + (reservadas ? ` Escolha outra no mapa ou siga para o pagamento com ${reservadas === 1 ? 'a poltrona já reservada' : `as ${reservadas} já reservadas`}.` : ' Escolha outra no mapa.');
        aviso(notice(msg));
    } else if (erro) {
        aviso(notice(`Não foi possível reservar. ${esc(erro.message)}`));
    }
}

async function iniciar() {
    if (!sessaoId) { renderErro('Nenhuma sessão foi informada no endereço.'); return; }
    let ocupadosApi;
    try {
        sessao = await Api.sessao(sessaoId);
        [filme, sala, ocupadosApi] = await Promise.all([
            Api.filme(sessao.filmeId),
            Api.sala(sessao.salaId),
            Api.assentosOcupados(sessao.id)
        ]);
    } catch (e) {
        renderErro(e.status === 404 ? 'Esta sessão não existe mais.' : `Não foi possível carregar a sessão. ${esc(e.message)}`);
        return;
    }
    document.title = `Cine Noir · ${filme.titulo} · Poltronas`;
    document.getElementById('reel-sessao').href = `/filme.html?id=${filme.id}`;

    if (new Date(sessao.inicio).getTime() <= Date.now()) {
        renderErro('Esta sessão já começou. Escolha outro horário.', `<a class="btn btn-small" href="/filme.html?id=${filme.id}">Ver horários</a>`);
        return;
    }

    const outro = await carregarPedidoDaSessao();
    ocupadas = mapearAssentosOcupados(sala.id, sala.capacidade, ocupadosApi);

    if (outro) {
        elConteudo.innerHTML = cabecalho() + notice(
            `Você tem um pedido em andamento para <strong>${esc(outro.filmeTitulo)}</strong>. Pague ou deixe expirar antes de começar outro.`,
            { tipo: 'info', acoes: '<a class="btn btn-primary btn-small" href="/pedido.html">Continuar pagamento</a>' }
        );
        return;
    }

    elConteudo.innerHTML = `${cabecalho()}<div class="seat-layout">${mapa()}<aside></aside></div>`;
    renderResumo();
    atualizarPoltronas();
    const aud = document.querySelector('.auditorium');
    aud.scrollLeft = (aud.scrollWidth - aud.clientWidth) / 2; // salas largas: comeca pelo centro

    document.querySelector('.seat-grid').addEventListener('click', (e) => {
        const btn = e.target.closest('.seat');
        if (btn && !btn.disabled) alternar(btn.dataset.rotulo);
    });
    document.querySelector('.seat-layout').addEventListener('click', (e) => {
        const tipo = e.target.closest('[data-tipo]');
        if (tipo && !tipo.disabled) {
            const it = selecao.get(tipo.dataset.rot);
            if (it && !it.reservaId) { it.tipo = tipo.dataset.tipo; renderResumo(); }
            return;
        }
        const rem = e.target.closest('[data-remover]');
        if (rem) alternar(rem.dataset.remover);
    });

    window.addEventListener('pageshow', (e) => { if (e.persisted) sincronizarOcupacao(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizarOcupacao(); });
    setInterval(() => { if (!document.hidden) sincronizarOcupacao(); }, 10000);
}

iniciar();
