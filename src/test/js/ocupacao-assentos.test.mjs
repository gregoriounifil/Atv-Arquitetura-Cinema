import test from 'node:test';
import assert from 'node:assert/strict';
import { assentoId, mapearAssentosOcupados } from '../../main/resources/static/js/cine/core.js';

const SALA_ID = '11111111-2222-3333-4444-555555555555';
const OUTRA_SALA_ID = '99999999-8888-7777-6666-555555555555';

test('mapeia assentos PENDENTE e CONFIRMADA retornados pela API para seus rotulos na sala', () => {
    const idA1 = assentoId(SALA_ID, 'A1');
    const idB5 = assentoId(SALA_ID, 'B5');

    const ocupados = mapearAssentosOcupados(SALA_ID, 60, [
        { assentoId: idA1, status: 'CONFIRMADA' },
        { assentoId: idB5.toUpperCase(), status: 'PENDENTE' }
    ]);

    assert.equal(ocupados.size, 2);
    assert.equal(ocupados.get('A1'), 'CONFIRMADA');
    assert.equal(ocupados.get('B5'), 'PENDENTE');
    assert.equal(ocupados.has('A2'), false);
});

test('ignora assentos de outra sala ou lista vazia sem falhar', () => {
    const idOutraSala = assentoId(OUTRA_SALA_ID, 'A1');

    assert.equal(mapearAssentosOcupados(SALA_ID, 60, [{ assentoId: idOutraSala, status: 'CONFIRMADA' }]).size, 0);
    assert.equal(mapearAssentosOcupados(SALA_ID, 60, []).size, 0);
    assert.equal(mapearAssentosOcupados(SALA_ID, 60, null).size, 0);
});
