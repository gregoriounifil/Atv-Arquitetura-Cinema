// Cine Noir — utilitarios compartilhados pelo front (sem build, ES modules).
// Toda comunicacao com o backend usa as APIs REST ja existentes em /api/v1.

import { POSTERS } from './posters.js';

export const LIMITE_POLTRONAS = 6;
export const FATOR_MEIA = 0.5;

const CLASSIFICACAO = {
    LIVRE: { sigla: 'L', nome: 'Livre' },
    DEZ_ANOS: { sigla: '10', nome: 'Não recomendado para menores de 10 anos' },
    DOZE_ANOS: { sigla: '12', nome: 'Não recomendado para menores de 12 anos' },
    QUATORZE_ANOS: { sigla: '14', nome: 'Não recomendado para menores de 14 anos' },
    DEZESSEIS_ANOS: { sigla: '16', nome: 'Não recomendado para menores de 16 anos' },
    DEZOITO_ANOS: { sigla: '18', nome: 'Não recomendado para menores de 18 anos' }
};

// ---------------------------------------------------------------- HTTP

export class ApiError extends Error {
    constructor(status, body) {
        super(body?.detail || body?.message || `Erro ${status}`);
        this.status = status;
        this.body = body || {};
    }
}

export async function api(path, { method = 'GET', body } = {}) {
    let resp;
    try {
        resp = await fetch(path, {
            method,
            headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
            body: body ? JSON.stringify(body) : undefined
        });
    } catch (_) {
        throw new ApiError(0, { detail: 'Sem conexão com o servidor. Verifique se a aplicação está rodando.' });
    }
    const texto = await resp.text();
    let dados = null;
    if (texto) {
        try { dados = JSON.parse(texto); } catch (_) { dados = { detail: texto }; }
    }
    if (!resp.ok) throw new ApiError(resp.status, dados);
    return dados;
}

const cache = new Map();
export function cached(path) {
    if (!cache.has(path)) {
        cache.set(path, api(path).catch((e) => { cache.delete(path); throw e; }));
    }
    return cache.get(path);
}

export const Api = {
    filmes: () => api('/api/v1/filmes'),
    filme: (id) => cached(`/api/v1/filmes/${id}`),
    salas: () => api('/api/v1/salas'),
    sala: (id) => cached(`/api/v1/salas/${id}`),
    sessao: (id) => api(`/api/v1/sessoes/${id}`),
    sessoesDoFilme: (filmeId) => api(`/api/v1/sessoes?filmeId=${encodeURIComponent(filmeId)}`),
    reservar: (dados) => api('/api/v1/reservas', { method: 'POST', body: dados }),
    reserva: (id) => api(`/api/v1/reservas/${id}`),
    assentosOcupados: (sessaoId) => api(`/api/v1/reservas/sessoes/${sessaoId}/assentos-ocupados`),
    pagamentoDaReserva: (reservaId) => api(`/api/v1/pagamentos/reserva/${reservaId}`),
    pagamento: (id) => api(`/api/v1/pagamentos/${id}`),
    processar: (id, dados) => api(`/api/v1/pagamentos/${id}/processar`, { method: 'POST', body: dados }),
    simularExpiracao: (id) => api(`/pagamentos/sandbox/${id}/simular-expiracao`, { method: 'POST' })
};

// ---------------------------------------------------------------- Formatacao

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (v) => moeda.format(Number(v) || 0);

export const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function chaveDia(data) {
    const d = new Date(data);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function rotuloDia(data) {
    const d = new Date(data);
    const hoje = new Date();
    const amanha = new Date(); amanha.setDate(hoje.getDate() + 1);
    const curto = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    if (chaveDia(d) === chaveDia(hoje)) return { titulo: 'Hoje', sub: curto };
    if (chaveDia(d) === chaveDia(amanha)) return { titulo: 'Amanhã', sub: curto };
    const sem = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    return { titulo: `${sem} ${d.getDate()}`, sub: curto };
}

export function dataLonga(iso) {
    const d = new Date(iso);
    const r = rotuloDia(d);
    const dia = ['Hoje', 'Amanhã'].includes(r.titulo)
        ? r.titulo
        : d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return `${dia} · ${hora(iso)}`;
}

export const duracao = (min) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;

export function mmss(segundos) {
    const s = Math.max(0, Math.floor(segundos));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function classificacao(valor) {
    return CLASSIFICACAO[valor] || { sigla: '?', nome: valor };
}

export function badgeClassificacao(valor) {
    const c = classificacao(valor);
    return `<span class="rating" data-r="${esc(valor)}" title="${esc(c.nome)}" aria-label="Classificação: ${esc(c.nome)}">${esc(c.sigla)}</span>`;
}

export function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------------------------------------------------------- Posteres

function normalizar(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function infoPoster(titulo) {
    const alvo = normalizar(titulo);
    return POSTERS.find((p) => [p.titulo, ...(p.aliases || [])].some((t) => normalizar(t) === alvo)) || null;
}

export function posterHtml(filme, { lit = false, eager = false } = {}) {
    const info = infoPoster(filme.titulo);
    if (info) {
        return `<div class="poster${lit ? ' is-lit' : ''}"><img src="/img/posters/${esc(info.arquivo)}" alt="Pôster de ${esc(filme.titulo)}" ${eager ? '' : 'loading="lazy"'} width="260" height="390"></div>`;
    }
    return `<div class="poster" role="img" aria-label="${esc(filme.titulo)}"><div class="title-card"><strong>${esc(filme.titulo)}</strong></div></div>`;
}

// ---------------------------------------------------------------- Cliente anonimo e pedido

const K_CLIENTE = 'cine.clienteId';
const K_PEDIDO = 'cine.pedido';

function ler(chave, padrao) {
    try { const v = localStorage.getItem(chave); return v ? JSON.parse(v) : padrao; } catch (_) { return padrao; }
}
function gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (_) { /* navegacao privada */ }
}

let clienteMemoria = null;
export function clienteId() {
    let id = ler(K_CLIENTE, null);
    if (!id) {
        id = clienteMemoria || uuidAleatorio();
        clienteMemoria = id;
        gravar(K_CLIENTE, id);
    }
    return id;
}

export const Pedido = {
    atual: () => ler(K_PEDIDO, null),
    salvar: (p) => gravar(K_PEDIDO, p),
    limpar: () => { try { localStorage.removeItem(K_PEDIDO); } catch (_) { /* ignora */ } }
};

// ---------------------------------------------------------------- Identificadores

export function uuidAleatorio() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    return formatarUuid(b);
}

function formatarUuid(bytes) {
    const h = [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// UUID deterministico por (sala, poltrona): todos os clientes geram o mesmo id para
// a mesma poltrona, e o indice unico parcial do banco barra a reserva dupla.
export function assentoId(salaId, rotulo) {
    const s = `${salaId}|${rotulo}`;
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < s.length; i++) {
        const k = s.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    const bytes = new Uint8Array(16);
    [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1].forEach((n, i) => new DataView(bytes.buffer).setUint32(i * 4, n >>> 0));
    bytes[6] = (bytes[6] & 0x0f) | 0x50; // versao 5 (baseado em nome)
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return formatarUuid(bytes);
}

// Layout de poltronas derivado da capacidade da sala (o catalogo so guarda a capacidade).
export function layoutSala(capacidade) {
    const colunas = capacidade <= 70 ? 10 : capacidade <= 140 ? 14 : 18;
    const fileiras = [];
    let restante = capacidade;
    let i = 0;
    while (restante > 0) {
        const n = Math.min(colunas, restante);
        const letra = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');
        fileiras.push({ letra, poltronas: Array.from({ length: n }, (_, j) => `${letra}${j + 1}`), corredor: Math.ceil(n / 2) });
        restante -= n;
        i += 1;
    }
    return fileiras;
}

// Converte os UUIDs de assentos ocupados retornados pela API nos rotulos (A1, B2...) da sala.
export function mapearAssentosOcupados(salaId, capacidade, ocupadosApi) {
    const porId = new Map();
    for (const item of ocupadosApi || []) {
        const id = typeof item === 'string' ? item : item?.assentoId;
        if (!id) continue;
        porId.set(String(id).toLowerCase(), typeof item === 'string' ? 'OCUPADA' : (item.status || 'OCUPADA'));
    }
    const ocupados = new Map();
    if (!porId.size) return ocupados;
    for (const fileira of layoutSala(capacidade)) {
        for (const rotulo of fileira.poltronas) {
            const status = porId.get(assentoId(salaId, rotulo));
            if (status) ocupados.set(rotulo, status);
        }
    }
    return ocupados;
}

// ---------------------------------------------------------------- UI

export const params = () => new URLSearchParams(location.search);

export function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) {
        el = document.createElement('div');
        el.className = 'toast';
        el.setAttribute('role', 'status');
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('is-on'), 3200);
}

export const ICON_ALERTA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3 2 21h20L12 3z"/><path d="M12 10v5M12 18v.01"/></svg>';
export const ICON_INFO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>';

export function notice(msg, { tipo = 'error', acoes = '' } = {}) {
    return `<div class="notice ${tipo === 'error' ? 'is-error' : tipo === 'ok' ? 'is-ok' : ''}" role="${tipo === 'error' ? 'alert' : 'status'}">
        ${tipo === 'error' ? ICON_ALERTA : ICON_INFO}<div><p>${msg}</p>${acoes ? `<div class="notice-actions">${acoes}</div>` : ''}</div></div>`;
}

export function segundosRestantesPedido(pedido) {
    const exp = (pedido?.itens || []).map((i) => i.expiraEm).filter(Boolean).map((e) => new Date(e).getTime());
    if (!exp.length) return null;
    return Math.floor((Math.min(...exp) - Date.now()) / 1000);
}

// Banner "pedido em andamento" (usado no cartaz e na pagina do filme)
export function bannerPedido(container) {
    const p = Pedido.atual();
    const resta = segundosRestantesPedido(p);
    if (!p || !p.itens?.some((i) => i.reservaId) || resta === null || resta <= 0) return;
    const n = p.itens.filter((i) => i.reservaId).length;
    container.innerHTML = `<div class="resume-banner">
        <p><strong>${p.filmeTitulo ? esc(p.filmeTitulo) + ' · ' : ''}${n} ${n === 1 ? 'poltrona reservada' : 'poltronas reservadas'}.</strong>
        <span class="meta"> Restam <span class="typed" data-resume-timer>${mmss(resta)}</span> para pagar.</span></p>
        <a class="btn btn-primary btn-small" href="/pedido.html">Continuar pagamento</a></div>`;
    const t = container.querySelector('[data-resume-timer]');
    const iv = setInterval(() => {
        const r = segundosRestantesPedido(Pedido.atual());
        if (r === null || r <= 0) { container.innerHTML = ''; clearInterval(iv); return; }
        t.textContent = mmss(r);
    }, 1000);
}
