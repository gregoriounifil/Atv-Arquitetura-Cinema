import {
    Api, esc, hora, duracao, chaveDia, rotuloDia, dataLonga, badgeClassificacao, posterHtml, infoPoster,
    notice, bannerPedido
} from './core.js';

const elFilmes = document.getElementById('filmes');
const elDestaque = document.getElementById('destaque');
const elSemana = document.getElementById('semana');

function semanaAtual() {
    const ini = new Date();
    const fim = new Date(); fim.setDate(ini.getDate() + 6);
    const f = (d, m) => d.toLocaleDateString('pt-BR', m ? { day: 'numeric', month: 'long' } : { day: 'numeric' });
    const mesmoMes = ini.getMonth() === fim.getMonth();
    return `Programação de ${mesmoMes ? f(ini) : f(ini, true)} a ${f(fim, true)}`;
}

function proximasDoDia(sessoes) {
    if (!sessoes.length) return { dia: null, lista: [] };
    const dia = chaveDia(sessoes[0].inicio);
    return { dia: sessoes[0].inicio, lista: sessoes.filter((s) => chaveDia(s.inicio) === dia) };
}

function chipsHorario(sessoes, max = 4) {
    const { dia, lista } = proximasDoDia(sessoes);
    if (!dia) return '<p class="meta">Sem sessões programadas.</p>';
    const r = rotuloDia(dia);
    const chips = lista.slice(0, max).map((s) =>
        `<a class="time-chip" href="/sessao.html?id=${s.id}" aria-label="Sessão ${r.titulo} às ${hora(s.inicio)}">${hora(s.inicio)}</a>`
    ).join('');
    const extra = lista.length > max ? `<span class="meta">+${lista.length - max}</span>` : '';
    return `<p class="meta" style="margin:0">${r.titulo}</p><div class="times">${chips}${extra}</div>`;
}

function renderDestaque(item, sala) {
    const { filme, sessoes } = item;
    const s = sessoes[0];
    const info = infoPoster(filme.titulo);
    elDestaque.innerHTML = `
        <div class="feature-film">
            <a class="poster-link" href="/filme.html?id=${filme.id}" aria-label="Ver horários de ${esc(filme.titulo)}">${posterHtml(filme, { lit: true, eager: true })}</a>
            <div class="feature-film-info">
                <p class="meta" style="margin:0">Próxima sessão</p>
                <h2 class="display display-s">${esc(filme.titulo)}</h2>
                <div class="bill-meta">${badgeClassificacao(filme.classificacao)}<span>${duracao(filme.duracaoMinutos)}</span></div>
                ${info?.sinopse ? `<p class="meta feature-sinopse" style="margin:0">${esc(info.sinopse)}</p>` : ''}
                <p class="typed" style="margin:6px 0 4px">${dataLonga(s.inicio)}${sala ? ` · ${esc(sala.nome)}` : ''}</p>
            </div>
            <div class="feature-actions">
                <a class="btn btn-primary btn-mobile-block" href="/sessao.html?id=${s.id}">Escolher poltronas</a>
                <a class="link-quiet" href="/filme.html?id=${filme.id}">Outros horários</a>
            </div>
        </div>`;
}

function renderSemDestaque(temFilmes) {
    elDestaque.innerHTML = `<div class="empty">
        <p>${temFilmes ? 'Nenhuma sessão programada para os próximos dias.' : 'Ainda não há filmes no catálogo.'}</p>
        <a class="btn" href="/admin.html">${temFilmes ? 'Programar sessões' : 'Carregar programação'}</a></div>`;
}

function renderLista(itens) {
    if (!itens.length) {
        elFilmes.innerHTML = '<div class="empty" style="grid-column:1/-1"><p>O cartaz está vazio. Cadastre filmes e sessões no painel de administração.</p><a class="btn" href="/admin.html">Abrir administração</a></div>';
        return;
    }
    elFilmes.innerHTML = itens.map(({ filme, sessoes }) => `
        <article class="bill-item">
            <a class="poster-link" href="/filme.html?id=${filme.id}">
                ${posterHtml(filme)}
                <h3>${esc(filme.titulo)}</h3>
            </a>
            <div class="bill-meta">${badgeClassificacao(filme.classificacao)}<span>${duracao(filme.duracaoMinutos)}</span></div>
            ${chipsHorario(sessoes)}
        </article>`).join('');
}

async function iniciar() {
    elSemana.textContent = semanaAtual();
    bannerPedido(document.getElementById('resume'));
    try {
        const filmes = await Api.filmes();
        const agora = Date.now();
        const itens = await Promise.all(filmes.map(async (filme) => {
            let sessoes = [];
            try { sessoes = await Api.sessoesDoFilme(filme.id); } catch (_) { sessoes = []; }
            sessoes = sessoes.filter((s) => new Date(s.inicio).getTime() > agora)
                .sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
            return { filme, sessoes };
        }));
        // Filmes com sessao primeiro, pela sessao mais proxima; depois os sem sessao.
        itens.sort((a, b) => {
            if (!a.sessoes.length || !b.sessoes.length) return b.sessoes.length - a.sessoes.length;
            return new Date(a.sessoes[0].inicio) - new Date(b.sessoes[0].inicio);
        });
        renderLista(itens);
        const destaque = itens.find((i) => i.sessoes.length);
        if (destaque) {
            let sala = null;
            try { sala = await Api.sala(destaque.sessoes[0].salaId); } catch (_) { /* opcional */ }
            renderDestaque(destaque, sala);
        } else {
            renderSemDestaque(filmes.length > 0);
        }
    } catch (e) {
        elDestaque.innerHTML = '';
        elFilmes.innerHTML = `<div style="grid-column:1/-1">${notice(`Não foi possível carregar o cartaz. ${esc(e.message)}`, { acoes: '<button class="btn btn-small" onclick="location.reload()">Tentar de novo</button>' })}</div>`;
    } finally {
        elFilmes.removeAttribute('aria-busy');
    }
}

iniciar();
