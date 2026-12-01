import {
    Api, api, esc, brl, hora, duracao, rotuloDia, badgeClassificacao, posterHtml, infoPoster, notice, toast
} from './core.js';
import { POSTERS, SALAS_DEMO } from './posters.js';

const $ = (s) => document.querySelector(s);
let filmes = [];
let salas = [];

// ---------------------------------------------------------------- Abas

const abas = [...document.querySelectorAll('.admin-tabs [role="tab"]')];
function abrirAba(aba) {
    abas.forEach((a) => {
        const sel = a === aba;
        a.setAttribute('aria-selected', sel);
        a.tabIndex = sel ? 0 : -1;
        document.getElementById(a.getAttribute('aria-controls')).hidden = !sel;
    });
    try { sessionStorage.setItem('cine.admin.aba', aba.id); } catch (_) { /* ignora */ }
}
abas.forEach((a, i) => {
    a.addEventListener('click', () => abrirAba(a));
    a.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { const p = abas[(i + d + abas.length) % abas.length]; p.focus(); abrirAba(p); }
    });
});

// ---------------------------------------------------------------- Formularios

function mensagemErro(e) {
    if (e.status === 400) return 'Confira os campos: algum valor está vazio ou fora do permitido.';
    if (e.status === 422) return esc(e.message);
    if (e.status === 409 || (e.status === 500 && /constraint|duplicate|unique/i.test(e.message))) return 'Já existe um cadastro com esse nome.';
    if (e.status === 500) return 'O servidor recusou o cadastro. Se for uma sala, verifique se o nome já existe.';
    return esc(e.message);
}

function ligarForm(form, montar, enviar, depois) {
    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const msg = form.querySelector('.form-msg');
        msg.innerHTML = '';
        form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
        form.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
        let faltando = false;
        form.querySelectorAll('[required]').forEach((el) => {
            if (!el.value.trim()) { faltando = true; el.classList.add('is-invalid'); el.parentElement.querySelector('.field-error').textContent = 'Obrigatório.'; }
        });
        if (faltando) return;
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        try {
            const criado = await enviar(montar(new FormData(form)));
            await depois(criado);
            form.reset();
            toast('Cadastro salvo.');
        } catch (e) {
            msg.innerHTML = notice(mensagemErro(e));
        } finally {
            btn.disabled = false;
        }
    });
}

// ---------------------------------------------------------------- Filmes

function renderFilmes() {
    $('#lista-filmes').innerHTML = filmes.length ? filmes.map((f) => `
        <tr>
            <td><div class="thumb">${posterHtml(f)}</div></td>
            <td><strong>${esc(f.titulo)}</strong></td>
            <td>${badgeClassificacao(f.classificacao)}</td>
            <td class="num">${duracao(f.duracaoMinutos)}</td>
            <td class="num"><a class="link-quiet" href="/filme.html?id=${f.id}">Horários</a></td>
        </tr>`).join('') : '<tr><td colspan="5" class="meta">Nenhum filme. Use a aba Programação de demonstração para começar.</td></tr>';

    const opts = filmes.map((f) => `<option value="${f.id}">${esc(f.titulo)}</option>`).join('');
    const filtroAtual = $('#x-filtro').value;
    $('#x-filme').innerHTML = opts || '<option value="">Cadastre um filme antes</option>';
    $('#x-filtro').innerHTML = opts || '<option value="">Nenhum filme</option>';
    if (filtroAtual && filmes.some((f) => f.id === filtroAtual)) $('#x-filtro').value = filtroAtual;
}

$('#titulos-sugeridos').innerHTML = POSTERS.map((p) => `<option value="${esc(p.titulo)}">`).join('');
$('#f-titulo').addEventListener('change', (e) => {
    const p = infoPoster(e.target.value);
    if (p) { $('#f-duracao').value = p.duracao; $('#f-class').value = p.classificacao; }
});

ligarForm($('#form-filme'),
    (fd) => ({ titulo: fd.get('titulo').trim(), duracaoMinutos: Number(fd.get('duracaoMinutos')), classificacao: fd.get('classificacao') }),
    (dados) => api('/api/v1/filmes', { method: 'POST', body: dados }),
    async () => { filmes = await Api.filmes(); renderFilmes(); renderSessoes(); });

// ---------------------------------------------------------------- Salas

function renderSalas() {
    $('#lista-salas').innerHTML = salas.length ? salas.map((s) => `<tr><td><strong>${esc(s.nome)}</strong></td><td class="num">${s.capacidade}</td></tr>`).join('')
        : '<tr><td colspan="2" class="meta">Nenhuma sala cadastrada.</td></tr>';
    $('#x-sala').innerHTML = salas.map((s) => `<option value="${s.id}">${esc(s.nome)} · ${s.capacidade} lugares</option>`).join('') || '<option value="">Cadastre uma sala antes</option>';
}

ligarForm($('#form-sala'),
    (fd) => ({ nome: fd.get('nome').trim(), capacidade: Number(fd.get('capacidade')) }),
    (dados) => api('/api/v1/salas', { method: 'POST', body: dados }),
    async () => { salas = await Api.salas(); renderSalas(); });

// ---------------------------------------------------------------- Sessoes

async function renderSessoes() {
    const filmeId = $('#x-filtro').value;
    const corpo = $('#lista-sessoes');
    if (!filmeId) { corpo.innerHTML = '<tr><td colspan="6" class="meta">Escolha um filme.</td></tr>'; return; }
    corpo.innerHTML = '<tr><td colspan="6" class="meta">Carregando…</td></tr>';
    try {
        const lista = (await Api.sessoesDoFilme(filmeId)).sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
        const nomeSala = (id) => salas.find((s) => s.id === id)?.nome || '—';
        corpo.innerHTML = lista.length ? lista.map((s) => {
            const passou = new Date(s.inicio) < new Date();
            return `<tr${passou ? ' style="opacity:.5"' : ''}>
                <td>${esc(rotuloDia(s.inicio).titulo)} <span class="meta">${rotuloDia(s.inicio).sub}</span></td>
                <td class="typed">${hora(s.inicio)}</td><td class="typed">${hora(s.fim)}</td>
                <td>${esc(nomeSala(s.salaId))}</td><td class="num">${brl(s.precoBase)}</td>
                <td class="num">${passou ? '<span class="meta">Encerrada</span>' : `<a class="link-quiet" href="/sessao.html?id=${s.id}">Poltronas</a>`}</td></tr>`;
        }).join('') : '<tr><td colspan="6" class="meta">Nenhuma sessão programada para este filme.</td></tr>';
    } catch (e) {
        corpo.innerHTML = `<tr><td colspan="6">${notice(esc(e.message))}</td></tr>`;
    }
}
$('#x-filtro').addEventListener('change', renderSessoes);

ligarForm($('#form-sessao'),
    (fd) => ({ filmeId: fd.get('filmeId'), salaId: fd.get('salaId'), inicio: new Date(fd.get('inicio')).toISOString(), precoBase: Number(fd.get('precoBase')) }),
    (dados) => api('/api/v1/sessoes', { method: 'POST', body: dados }),
    async (criada) => { $('#x-filtro').value = criada.filmeId; await renderSessoes(); $('#x-preco').value = '32.00'; });

// ---------------------------------------------------------------- Programacao de demonstracao

$('#demo-filmes').innerHTML = POSTERS.map((p) => `
    <div class="bill-item">${posterHtml({ titulo: p.titulo })}
    <div class="bill-meta">${badgeClassificacao(p.classificacao)}<span>${duracao(p.duracao)}</span></div></div>`).join('');

const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function grade(filmesDemo, salasDemo) {
    const sessoes = [];
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    for (let d = 0; d < 7; d++) {
        salasDemo.forEach((sala, k) => {
            const inicio = new Date(hoje); inicio.setDate(hoje.getDate() + d); inicio.setHours(13, k * 20, 0, 0);
            const limite = new Date(inicio); limite.setHours(22, 0, 0, 0); // ultima sessao comeca ate 22h
            let slot = 0;
            while (inicio <= limite) {
                const filme = filmesDemo[(d + k * 2 + slot) % filmesDemo.length];
                const noturna = inicio.getHours() >= 17;
                const preco = (noturna ? 34 : 28) + (k === 0 ? 6 : 0);
                if (inicio.getTime() > Date.now() + 15 * 60 * 1000) {
                    sessoes.push({ filmeId: filme.id, salaId: sala.id, inicio: inicio.toISOString(), precoBase: preco, _sala: sala.nome });
                }
                const prox = new Date(inicio.getTime() + (filme.duracaoMinutos + 25) * 60 * 1000);
                prox.setMinutes(Math.ceil(prox.getMinutes() / 10) * 10, 0, 0);
                inicio.setTime(prox.getTime());
                slot += 1;
            }
        });
    }
    return sessoes;
}

$('#btn-seed').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    const log = $('#seed-log');
    const escrever = (t) => { log.hidden = false; log.textContent += `${t}\n`; log.scrollTop = log.scrollHeight; };
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Carregando…';
    log.textContent = '';
    try {
        filmes = await Api.filmes();
        const filmesDemo = [];
        for (const p of POSTERS) {
            let f = filmes.find((x) => norm(x.titulo) === norm(p.titulo));
            if (f) escrever(`= filme já existe: ${p.titulo}`);
            else {
                f = await api('/api/v1/filmes', { method: 'POST', body: { titulo: p.titulo, duracaoMinutos: p.duracao, classificacao: p.classificacao } });
                escrever(`+ filme: ${p.titulo}`);
            }
            filmesDemo.push(f);
        }

        salas = await Api.salas();
        const salasDemo = [];
        for (const s of SALAS_DEMO) {
            let sala = salas.find((x) => norm(x.nome) === norm(s.nome));
            if (sala) escrever(`= sala já existe: ${s.nome}`);
            else { sala = await api('/api/v1/salas', { method: 'POST', body: s }); escrever(`+ sala: ${s.nome} (${s.capacidade} lugares)`); }
            salasDemo.push(sala);
        }

        const plano = grade(filmesDemo, salasDemo);
        escrever(`… programando ${plano.length} sessões`);
        let criadas = 0, existentes = 0, falhas = 0;
        // Uma fila por sala: salas diferentes rodam em paralelo, a mesma sala em sequencia.
        await Promise.all(salasDemo.map(async (sala) => {
            for (const s of plano.filter((x) => x.salaId === sala.id)) {
                const { _sala, ...corpo } = s;
                try { await api('/api/v1/sessoes', { method: 'POST', body: corpo }); criadas += 1; }
                catch (e) { if (e.status === 422) existentes += 1; else { falhas += 1; escrever(`! ${_sala} ${hora(s.inicio)}: ${e.message}`); } }
            }
        }));
        escrever(`+ ${criadas} sessões criadas · ${existentes} já ocupavam o horário${falhas ? ` · ${falhas} falharam` : ''}`);
        escrever('Pronto. Abra o cartaz para comprar.');
        filmes = await Api.filmes(); salas = await Api.salas();
        renderFilmes(); renderSalas(); renderSessoes();
        toast('Programação carregada.');
    } catch (e) {
        escrever(`! erro: ${e.message}`);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Carregar programação';
    }
});

// ---------------------------------------------------------------- Inicio

(async function iniciar() {
    try {
        [filmes, salas] = await Promise.all([Api.filmes(), Api.salas()]);
    } catch (e) {
        document.querySelector('main .wrap').insertAdjacentHTML('beforeend', notice(`Não foi possível falar com a API. ${esc(e.message)}`));
    }
    renderSalas();
    renderFilmes();
    renderSessoes();
    const salva = (() => { try { return sessionStorage.getItem('cine.admin.aba'); } catch (_) { return null; } })();
    const inicial = document.getElementById(salva) || (!filmes.length ? document.getElementById('tab-demo') : null);
    if (inicial) abrirAba(inicial);
})();
