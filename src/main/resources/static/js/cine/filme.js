import {
    Api, esc, hora, duracao, chaveDia, rotuloDia, badgeClassificacao, classificacao, posterHtml, infoPoster,
    notice, brl, params, bannerPedido, FATOR_MEIA
} from './core.js';

const elConteudo = document.getElementById('conteudo');
const filmeId = params().get('id');

function renderErro(msg) {
    elConteudo.innerHTML = `<div style="margin-top:40px">${notice(msg, { acoes: '<a class="btn btn-small" href="/index.html">Voltar ao cartaz</a>' })}</div>`;
}

async function iniciar() {
    bannerPedido(document.getElementById('resume'));
    if (!filmeId) { renderErro('Nenhum filme foi informado no endereço.'); return; }

    let filme, sessoes;
    try {
        [filme, sessoes] = await Promise.all([Api.filme(filmeId), Api.sessoesDoFilme(filmeId)]);
    } catch (e) {
        renderErro(e.status === 404 ? 'Este filme não está mais no catálogo.' : `Não foi possível carregar o filme. ${esc(e.message)}`);
        return;
    }
    document.title = `Cine Noir · ${filme.titulo}`;

    const agora = Date.now();
    sessoes = sessoes.filter((s) => new Date(s.inicio).getTime() > agora)
        .sort((a, b) => new Date(a.inicio) - new Date(b.inicio));

    const salas = new Map();
    await Promise.all([...new Set(sessoes.map((s) => s.salaId))].map(async (id) => {
        try { salas.set(id, await Api.sala(id)); } catch (_) { salas.set(id, { nome: 'Sala', capacidade: 0 }); }
    }));

    const dias = [...new Map(sessoes.map((s) => [chaveDia(s.inicio), s.inicio])).values()];
    const info = infoPoster(filme.titulo);

    elConteudo.innerHTML = `
        <div class="film-hero">
            ${posterHtml(filme, { lit: true, eager: true })}
            <div>
                <h1 class="display display-l">${esc(filme.titulo)}</h1>
                <div class="film-facts">
                    ${badgeClassificacao(filme.classificacao)}
                    <span>${esc(classificacao(filme.classificacao).nome)}</span>
                    <span class="sep" aria-hidden="true"></span>
                    <span>${duracao(filme.duracaoMinutos)}</span>
                </div>
                ${info?.sinopse ? `<p class="lede">${esc(info.sinopse)}</p>` : ''}

                <h2 class="sr-only">Horários</h2>
                ${dias.length ? `
                <div class="day-tabs" role="tablist" aria-label="Dias com sessão">
                    ${dias.map((d, i) => {
                        const r = rotuloDia(d);
                        return `<button role="tab" id="tab-${i}" aria-controls="painel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-dia="${chaveDia(d)}"><b>${esc(r.titulo)}</b><small>${r.sub}</small></button>`;
                    }).join('')}
                </div>
                <div id="painel" role="tabpanel" aria-labelledby="tab-0" class="room-list"></div>`
                : `<div class="empty" style="margin-top:40px"><p>Este filme não tem sessões programadas nos próximos dias.</p><a class="btn" href="/index.html">Ver outros filmes</a></div>`}
            </div>
        </div>`;

    if (!dias.length) return;

    const painel = document.getElementById('painel');
    const abas = [...document.querySelectorAll('.day-tabs [role="tab"]')];

    function mostrarDia(chave, aba) {
        abas.forEach((b) => { const sel = b === aba; b.setAttribute('aria-selected', sel); b.tabIndex = sel ? 0 : -1; });
        painel.setAttribute('aria-labelledby', aba.id);
        const doDia = sessoes.filter((s) => chaveDia(s.inicio) === chave);
        const porSala = new Map();
        doDia.forEach((s) => { if (!porSala.has(s.salaId)) porSala.set(s.salaId, []); porSala.get(s.salaId).push(s); });
        painel.innerHTML = [...porSala.entries()]
            .sort(([a], [b]) => (salas.get(a)?.nome || '').localeCompare(salas.get(b)?.nome || ''))
            .map(([salaId, lista]) => {
                const sala = salas.get(salaId);
                const preco = lista[0].precoBase;
                return `<div class="room-row">
                    <div><h3>${esc(sala?.nome || 'Sala')}</h3>
                    <span class="meta">${sala?.capacidade ? `${sala.capacidade} lugares · ` : ''}Inteira ${brl(preco)} · Meia ${brl(preco * FATOR_MEIA)}</span></div>
                    <div class="times">${lista.map((s) => `<a class="time-chip" href="/sessao.html?id=${s.id}">${hora(s.inicio)}${Number(s.precoBase) !== Number(preco) ? `<small>${brl(s.precoBase)}</small>` : ''}</a>`).join('')}</div>
                </div>`;
            }).join('');
    }

    abas.forEach((aba, i) => {
        aba.addEventListener('click', () => mostrarDia(aba.dataset.dia, aba));
        aba.addEventListener('keydown', (e) => {
            const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!dir) return;
            const prox = abas[(i + dir + abas.length) % abas.length];
            prox.focus(); prox.click();
        });
    });
    mostrarDia(abas[0].dataset.dia, abas[0]);
}

iniciar();
