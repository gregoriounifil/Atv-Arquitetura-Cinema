// Checkout do pedido: varias poltronas, um unico formulario.
// O backend cria uma cobranca por reserva; aqui o cliente paga uma vez e o front
// processa as cobrancas em sequencia com os mesmos dados.

import {
    Api, esc, brl, dataLonga, hora, mmss, notice, Pedido, badgeClassificacao, ICON_INFO
} from './core.js';

const elConteudo = document.getElementById('conteudo');
const K_INGRESSO = 'cine.ultimoIngresso';
const JANELA = 600;

let pedido = Pedido.atual();
let pagamentos = []; // [{ item, pg }]
let metodo = 'CARTAO_CREDITO';
let processando = false;
let timer = null;
let sync = null;

// ---------------------------------------------------------------- Carregamento

async function aguardarCobranca(reservaId) {
    // A cobranca nasce do AssentoReservadoEvent; em geral ja existe, mas damos uma margem.
    for (let i = 0; i < 12; i++) {
        try { return await Api.pagamentoDaReserva(reservaId); } catch (e) {
            if (e.status !== 404) throw e;
            await new Promise((r) => setTimeout(r, 500));
        }
    }
    return null;
}

async function iniciar() {
    if (!pedido || !pedido.itens?.some((i) => i.reservaId)) {
        const ultimo = lerIngresso();
        if (ultimo) { renderIngresso(ultimo); return; }
        elConteudo.innerHTML = `<div class="empty" style="margin-top:40px"><p>Nenhum pedido em andamento. Escolha um filme e suas poltronas para começar.</p><a class="btn btn-primary" href="/index.html">Ver filmes em cartaz</a></div>`;
        return;
    }
    document.getElementById('reel-sessao').href = `/filme.html?id=${pedido.filmeId}`;
    document.getElementById('reel-poltronas').href = `/sessao.html?id=${pedido.sessaoId}`;

    try {
        const itens = pedido.itens.filter((i) => i.reservaId);
        const res = await Promise.all(itens.map(async (item) => ({ item, pg: await aguardarCobranca(item.reservaId) })));
        const semCobranca = res.filter((r) => !r.pg);
        pagamentos = res.filter((r) => r.pg);
        if (!pagamentos.length) {
            elConteudo.innerHTML = `<div style="margin-top:40px">${notice('A cobrança ainda não foi gerada pelo módulo de pagamentos. Aguarde alguns segundos e tente de novo.', { acoes: '<button class="btn btn-small" onclick="location.reload()">Tentar de novo</button>' })}</div>`;
            return;
        }
        if (semCobranca.length) console.warn('Reservas sem cobrança:', semCobranca.map((r) => r.item.reservaId));
    } catch (e) {
        elConteudo.innerHTML = `<div style="margin-top:40px">${notice(`Não foi possível carregar o pagamento. ${esc(e.message)}`, { acoes: '<button class="btn btn-small" onclick="location.reload()">Tentar de novo</button>' })}</div>`;
        return;
    }
    decidir();
}

const pendentes = () => pagamentos.filter((p) => p.pg.status === 'AGUARDANDO_PAGAMENTO');

function decidir() {
    if (pendentes().length) { renderCheckout(); return; }
    finalizar();
}

// ---------------------------------------------------------------- Checkout

function resumoLateral() {
    const total = pagamentos.reduce((a, p) => a + Number(p.pg.valor), 0);
    const linhas = pagamentos.slice().sort((a, b) => a.item.rotulo.localeCompare(b.item.rotulo, 'pt-BR', { numeric: true })).map(({ item, pg }) => `
        <li class="order-line">
            <span class="seat-tag">${esc(item.rotulo)}</span>
            <span class="meta">${item.tipo === 'MEIA' ? 'Meia-entrada' : 'Inteira'}</span>
            <span class="price">${brl(pg.valor)}</span>
        </li>`).join('');
    return `
        <aside class="sticky-panel">
            <div class="panel">
                <h2 class="panel-title">${esc(pedido.filmeTitulo)}</h2>
                <p class="typed" style="margin:8px 0 0">${dataLonga(pedido.inicio)}</p>
                <p class="meta" style="margin:2px 0 0">${esc(pedido.salaNome)}</p>
                <ul class="order-lines">${linhas}</ul>
                <div class="total-row" style="margin:0"><span>Total</span><strong>${brl(total)}</strong></div>
            </div>
            <div class="panel">
                <div class="leader" id="leader">
                    <div class="leader-dial" aria-hidden="true"><b id="leader-num">10</b></div>
                    <div class="leader-text"><span class="meta">Tempo para pagar</span><strong id="leader-tempo">--:--</strong></div>
                </div>
                <ol class="pay-progress" id="progresso" aria-label="Cobranças do pedido">
                    ${pagamentos.map(({ item, pg }) => `<li data-pg="${pg.id}" data-status="${pg.status}"><span>Poltrona ${esc(item.rotulo)}</span><span class="st">${rotuloStatus(pg.status)}</span></li>`).join('')}
                </ol>
                <details class="demo-tools">
                    <summary>Ferramentas de demonstração</summary>
                    <p class="meta" style="margin:0 0 10px">Avança o relógio do servidor e expira as cobranças, liberando as poltronas.</p>
                    <button type="button" class="btn btn-small btn-block" id="btn-expirar">Simular fim do prazo</button>
                </details>
                <div class="trace">pedido: ${pagamentos.map((p) => esc(p.pg.id.slice(0, 8))).join(' · ')}</div>
            </div>
        </aside>`;
}

function rotuloStatus(s) {
    return { AGUARDANDO_PAGAMENTO: 'Aguardando', APROVADO: 'Aprovado', RECUSADO: 'Recusado', EXPIRADO: 'Expirado' }[s] || s;
}

function codigoPix() {
    const total = pagamentos.reduce((a, p) => a + Number(p.pg.valor), 0).toFixed(2);
    const suf = pagamentos[0].pg.id.replace(/-/g, '').slice(0, 12).toUpperCase();
    return `00020126580014BR.GOV.BCB.PIX0136cine-noir-${suf}52040000530398654${String(total.length).padStart(2, '0')}${total}5802BR5909CINE_NOIR6009SAO_PAULO6304${suf.slice(0, 4)}`;
}

function renderCheckout() {
    const n = pagamentos.length;
    elConteudo.innerHTML = `
        <div class="section-head" style="margin-top:36px">
            <h1 class="display display-l">Pagamento</h1>
            <p class="meta">${n === 1 ? '1 ingresso' : `${n} ingressos`} · um só pagamento</p>
        </div>
        <div class="checkout">
            <section class="panel" aria-labelledby="titulo-metodo">
                <h2 class="panel-title" id="titulo-metodo">Como você quer pagar?</h2>
                <div id="erro-global"></div>
                <div class="method-tabs" role="tablist" aria-label="Forma de pagamento">
                    <button type="button" role="tab" class="method-tab active" aria-selected="true" data-method="CARTAO_CREDITO"><span class="method-tab-title">Crédito</span><span class="method-tab-desc">Aprovação na hora</span></button>
                    <button type="button" role="tab" class="method-tab" aria-selected="false" data-method="CARTAO_DEBITO"><span class="method-tab-title">Débito</span><span class="method-tab-desc">Direto da conta</span></button>
                    <button type="button" role="tab" class="method-tab" aria-selected="false" data-method="PIX"><span class="method-tab-title">Pix</span><span class="method-tab-desc">QR Code</span></button>
                </div>

                <div id="painel-cartao">
                    <div class="test-cards">
                        <span>Cartões de teste:</span>
                        <button type="button" class="chip-btn" data-preset="4111 1111 1111 4242">final 4242 · aprova</button>
                        <button type="button" class="chip-btn" data-preset="5500 0000 0000 0000">final 0000 · recusa</button>
                        <button type="button" class="chip-btn" data-preset="4000 0000 0000 9999">final 9999 · demora</button>
                    </div>
                    <form id="form-cartao" novalidate>
                        <div class="form-grid">
                            <div class="field full">
                                <label for="numeroCartao">Número do cartão</label>
                                <input id="numeroCartao" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="19">
                                <span class="field-error" id="erro-numeroCartao"></span>
                            </div>
                            <div class="field full">
                                <label for="nomeTitular">Nome impresso no cartão</label>
                                <input id="nomeTitular" autocomplete="cc-name" placeholder="Como está no cartão">
                                <span class="field-error" id="erro-nomeTitular"></span>
                            </div>
                            <div class="field">
                                <label for="validade">Validade (MM/AAAA)</label>
                                <input id="validade" inputmode="numeric" autocomplete="cc-exp" placeholder="12/2030" maxlength="7">
                                <span class="field-error" id="erro-validade"></span>
                            </div>
                            <div class="field">
                                <label for="cvv">CVV</label>
                                <input id="cvv" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4">
                                <span class="field-error" id="erro-cvv"></span>
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary btn-block" id="btn-pagar" style="margin-top:8px">Pagar ${brl(pagamentos.reduce((a, p) => a + Number(p.pg.valor), 0))}</button>
                    </form>
                </div>

                <div id="painel-pix" hidden>
                    <div class="pix-box">
                        <div class="pix-qr">${qrSvg()}</div>
                        <p style="margin:0">Escaneie o QR Code ou copie o código. Neste ambiente de demonstração, confirme abaixo depois de copiar.</p>
                        <div class="pix-copy">
                            <input class="input" id="pix-codigo" readonly value="${codigoPix()}" aria-label="Código Pix copia e cola">
                            <button type="button" class="btn btn-small" id="btn-copiar">Copiar</button>
                        </div>
                    </div>
                    <button type="button" class="btn btn-primary btn-block" id="btn-pix">Confirmar pagamento Pix</button>
                </div>
            </section>
            ${resumoLateral()}
        </div>`;
    ligarFormulario();
    iniciarRelogio();
}

function qrSvg() {
    // QR ilustrativo (nao decodificavel) desenhado a partir do id do pagamento.
    const seed = pagamentos[0].pg.id.replace(/-/g, '');
    let bits = '';
    for (const c of seed) bits += parseInt(c, 16).toString(2).padStart(4, '0');
    const n = 25; let rects = '';
    const finder = (x, y) => `<path d="M${x},${y}h7v7h-7z M${x + 1},${y + 1}v5h5v-5z M${x + 2},${y + 2}h3v3h-3z" fill-rule="evenodd"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const inFinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
        if (!inFinder && bits[(x * 7 + y * 13) % bits.length] === '1') rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    return `<svg width="150" height="150" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR Code Pix ilustrativo"><g fill="#0b0b0a">${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}${rects}</g></svg>`;
}

function ligarFormulario() {
    const abas = document.querySelectorAll('.method-tab');
    abas.forEach((b) => b.addEventListener('click', () => {
        metodo = b.dataset.method;
        abas.forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', x === b); });
        document.getElementById('painel-cartao').hidden = metodo === 'PIX';
        document.getElementById('painel-pix').hidden = metodo !== 'PIX';
        limparErros();
    }));

    const num = document.getElementById('numeroCartao');
    const val = document.getElementById('validade');
    const cvv = document.getElementById('cvv');
    const nome = document.getElementById('nomeTitular');
    num.addEventListener('input', () => { num.value = num.value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '); });
    val.addEventListener('input', () => { const d = val.value.replace(/\D/g, '').slice(0, 6); val.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; });
    cvv.addEventListener('input', () => { cvv.value = cvv.value.replace(/\D/g, '').slice(0, 4); });
    nome.addEventListener('input', () => { nome.value = nome.value.toUpperCase(); });

    document.querySelectorAll('[data-preset]').forEach((chip) => chip.addEventListener('click', () => {
        num.value = chip.dataset.preset; nome.value = 'MARIA S SOUZA'; val.value = '12/2030'; cvv.value = '123';
        limparErros();
    }));

    document.getElementById('form-cartao').addEventListener('submit', (e) => { e.preventDefault(); pagar(); });
    document.getElementById('btn-pix').addEventListener('click', pagar);
    document.getElementById('btn-copiar').addEventListener('click', async (e) => {
        const input = document.getElementById('pix-codigo');
        try { await navigator.clipboard.writeText(input.value); e.target.textContent = 'Copiado'; setTimeout(() => { e.target.textContent = 'Copiar'; }, 1800); }
        catch (_) { input.select(); }
    });
    document.getElementById('btn-expirar').addEventListener('click', simularExpiracao);
}

function limparErros() {
    document.getElementById('erro-global').innerHTML = '';
    document.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
    document.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
}

function setCarregando(ativo, texto) {
    processando = ativo;
    ['btn-pagar', 'btn-pix', 'btn-expirar'].forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = ativo; });
    const alvo = document.getElementById(metodo === 'PIX' ? 'btn-pix' : 'btn-pagar');
    if (!alvo) return;
    if (ativo) { alvo.dataset.txt = alvo.textContent; alvo.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${texto}`; }
    else if (alvo.dataset.txt) alvo.textContent = alvo.dataset.txt;
}

function marcarProgresso(pgId, status) {
    const li = document.querySelector(`#progresso [data-pg="${pgId}"]`);
    if (li) { li.dataset.status = status; li.querySelector('.st').textContent = rotuloStatus(status); }
}

function payload() {
    if (metodo === 'PIX') return { metodoPagamento: 'PIX', numeroCartao: null, nomeTitular: null, validade: null, cvv: null };
    return {
        metodoPagamento: metodo,
        numeroCartao: document.getElementById('numeroCartao').value,
        nomeTitular: document.getElementById('nomeTitular').value,
        validade: document.getElementById('validade').value,
        cvv: document.getElementById('cvv').value
    };
}

async function pagar() {
    if (processando) return;
    limparErros();
    const dados = payload();
    const fila = pendentes();
    setCarregando(true, metodo === 'PIX' ? 'Confirmando Pix…' : `Processando ${fila.length > 1 ? `1 de ${fila.length}` : ''}…`);

    for (let i = 0; i < fila.length; i++) {
        const p = fila[i];
        const alvo = document.getElementById(metodo === 'PIX' ? 'btn-pix' : 'btn-pagar');
        if (alvo && fila.length > 1) alvo.innerHTML = `<span class="spinner" aria-hidden="true"></span> Processando ${i + 1} de ${fila.length}…`;
        try {
            p.pg = await Api.processar(p.pg.id, dados);
            marcarProgresso(p.pg.id, p.pg.status);
        } catch (e) {
            if (e.status === 400) {
                const amigavel = { numeroCartao: 'Informe o número do cartão.', nomeTitular: 'Informe o nome como está no cartão.', validade: 'Informe a validade.', cvv: 'Informe o código de segurança.' };
                Object.entries(e.body.erros || {}).forEach(([campo, msg]) => {
                    document.getElementById(campo)?.classList.add('is-invalid');
                    const el = document.getElementById(`erro-${campo}`); if (el) el.textContent = amigavel[campo] || msg;
                });
                document.getElementById('erro-global').innerHTML = notice('Faltam dados do cartão. Confira os campos destacados.');
                setCarregando(false);
                return;
            }
            if (e.status === 422) { p.pg = { ...p.pg, status: 'EXPIRADO', motivoRecusa: e.message }; marcarProgresso(p.pg.id, 'EXPIRADO'); continue; }
            if (e.status === 409) { try { p.pg = await Api.pagamento(p.pg.id); } catch (_) { /* mantem */ } marcarProgresso(p.pg.id, p.pg.status); continue; }
            document.getElementById('erro-global').innerHTML = notice(`Não foi possível concluir o pagamento. ${esc(e.message)}`);
            setCarregando(false);
            return;
        }
    }
    setCarregando(false);
    finalizar();
}

async function simularExpiracao() {
    if (processando) return;
    setCarregando(true, 'Expirando…');
    try {
        for (const p of pendentes()) { p.pg = await Api.simularExpiracao(p.pg.id); }
        finalizar();
    } catch (e) {
        setCarregando(false);
        document.getElementById('erro-global').innerHTML = notice(`A simulação só funciona fora do perfil de produção. ${esc(e.message)}`);
    }
}

// ---------------------------------------------------------------- Relogio estilo film leader

function iniciarRelogio() {
    const leader = document.getElementById('leader');
    const num = document.getElementById('leader-num');
    const tempo = document.getElementById('leader-tempo');
    let resta = Math.min(...pendentes().map((p) => p.pg.segundosRestantesParaExpirar ?? 0));

    const pintar = () => {
        leader.style.setProperty('--p', Math.max(0, Math.min(1, resta / JANELA)).toFixed(4));
        num.textContent = Math.max(0, Math.ceil(resta / 60));
        tempo.textContent = mmss(resta);
        leader.classList.toggle('is-warning', resta <= 120 && resta > 0);
        leader.classList.toggle('is-over', resta <= 0);
    };
    pintar();
    clearInterval(timer); clearInterval(sync);
    timer = setInterval(() => {
        if (resta > 0) { resta -= 1; pintar(); } else { sincronizar(); }
    }, 1000);
    sync = setInterval(sincronizar, 5000);

    async function sincronizar() {
        if (processando) return;
        try {
            for (const p of pendentes()) p.pg = await Api.pagamento(p.pg.id);
            if (!pendentes().length) { finalizar(); return; }
            resta = Math.min(...pendentes().map((p) => p.pg.segundosRestantesParaExpirar ?? 0));
            pintar();
        } catch (_) { /* falha transitoria */ }
    }
}

// ---------------------------------------------------------------- Desfecho

function lerIngresso() {
    try { return JSON.parse(localStorage.getItem(K_INGRESSO)); } catch (_) { return null; }
}

function finalizar() {
    clearInterval(timer); clearInterval(sync);
    const aprovados = pagamentos.filter((p) => p.pg.status === 'APROVADO');
    const falhos = pagamentos.filter((p) => p.pg.status !== 'APROVADO');
    Pedido.limpar();

    if (aprovados.length) {
        const ingresso = {
            filmeTitulo: pedido.filmeTitulo, classificacao: pedido.classificacao, salaNome: pedido.salaNome, inicio: pedido.inicio,
            itens: aprovados.map((p) => ({ rotulo: p.item.rotulo, tipo: p.item.tipo, valor: Number(p.pg.valor) })),
            codigo: aprovados[0].pg.codigoTransacaoGateway, metodo: aprovados[0].pg.metodoPagamento,
            total: aprovados.reduce((a, p) => a + Number(p.pg.valor), 0)
        };
        try { localStorage.setItem(K_INGRESSO, JSON.stringify(ingresso)); } catch (_) { /* ignora */ }
        renderIngresso(ingresso, falhos);
        return;
    }
    renderFalha(falhos);
}

function renderFalha(falhos) {
    const expirou = falhos.every((p) => p.pg.status === 'EXPIRADO');
    const motivo = falhos.find((p) => p.pg.motivoRecusa)?.pg.motivoRecusa;
    elConteudo.innerHTML = `
        <section class="result" style="margin-top:48px">
            <h1 class="display display-l">${expirou ? 'O tempo acabou' : 'Pagamento recusado'}</h1>
            <p class="lede">${expirou
                ? 'Os 10 minutos para pagar terminaram e as poltronas voltaram para a sessão. Nenhum valor foi cobrado.'
                : 'A operadora não autorizou a cobrança e as poltronas foram liberadas. Tente de novo com outro cartão ou pelo Pix.'}</p>
            ${motivo && !expirou ? `<p class="typed meta" style="margin-top:14px">Motivo informado: ${esc(motivo)}</p>` : ''}
            <div class="feature-actions" style="margin-top:28px">
                <a class="btn btn-primary" href="/sessao.html?id=${pedido.sessaoId}">Escolher poltronas de novo</a>
                <a class="link-quiet" href="/index.html">Voltar ao cartaz</a>
            </div>
        </section>`;
}

function renderIngresso(ing, falhos = []) {
    const seats = ing.itens.map((i) => i.rotulo).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    const inteiras = ing.itens.filter((i) => i.tipo !== 'MEIA').length;
    const meias = ing.itens.length - inteiras;
    const tipos = [inteiras && `${inteiras} inteira${inteiras > 1 ? 's' : ''}`, meias && `${meias} meia${meias > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
    const reel = document.querySelector('.reel li[aria-current="step"]');
    if (reel) { reel.removeAttribute('aria-current'); reel.classList.add('done'); }

    elConteudo.innerHTML = `
        <section class="result" style="margin-top:48px">
            <h1 class="display display-l">Bom filme</h1>
            <p class="lede">Pagamento aprovado. Apresente este ingresso na entrada da sala.</p>
            ${falhos.length ? notice(`${falhos.length === 1 ? 'Uma cobrança não foi aprovada' : `${falhos.length} cobranças não foram aprovadas`} e ${falhos.length === 1 ? 'a poltrona foi liberada' : 'as poltronas foram liberadas'}: ${falhos.map((p) => esc(p.item.rotulo)).join(', ')}.`, { tipo: 'info' }) : ''}

            <article class="ticket" id="ingresso" aria-label="Ingresso">
                <div class="ticket-main">
                    <div class="ticket-house">Cine Noir · Ingresso</div>
                    <h2 class="ticket-title">${esc(ing.filmeTitulo)}</h2>
                    <dl class="ticket-grid">
                        <div><dt>Data</dt><dd>${new Date(ing.inicio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</dd></div>
                        <div><dt>Horário</dt><dd>${hora(ing.inicio)}</dd></div>
                        <div><dt>Sala</dt><dd>${esc(ing.salaNome)}</dd></div>
                        <div><dt>Poltronas</dt><dd class="ticket-seats">${seats.join(' ')}</dd></div>
                        <div><dt>Ingressos</dt><dd>${tipos}</dd></div>
                        <div><dt>Total</dt><dd>${brl(ing.total)}</dd></div>
                    </dl>
                </div>
                <div class="ticket-stub">
                    <div class="admit">Admite<br>${ing.itens.length}</div>
                    <div class="barcode" aria-hidden="true"></div>
                    <div class="code">${esc(ing.codigo || '')}</div>
                </div>
            </article>

            <div class="feature-actions">
                <button type="button" class="btn" id="btn-destacar">Destacar canhoto</button>
                <a class="btn btn-primary" href="/index.html">Comprar outro ingresso</a>
            </div>
            <p class="meta" style="margin-top:18px;display:flex;gap:8px;align-items:center">${ICON_INFO} As reservas foram confirmadas pelo evento de pagamento aprovado.</p>
        </section>`;
    const t = document.getElementById('ingresso');
    document.getElementById('btn-destacar').addEventListener('click', (e) => {
        const on = t.classList.toggle('is-torn');
        e.currentTarget.textContent = on ? 'Juntar canhoto' : 'Destacar canhoto';
    });
}

iniciar();
