import assert from 'node:assert/strict'
import { test } from 'node:test'
import { summaryDateError } from '../src/app/integration-assistant-model.ts'
import { integrationSections, resolveIntegrationSection } from '../src/app/integration-navigation.ts'

test('el menú de integración enumera solo el MVP y distingue lo conectado de lo pendiente', () => {
  assert.deepEqual(Object.keys(integrationSections), ['dashboard', 'movimientos', 'asistente', 'notificaciones', 'mi-cuenta'])
  assert.deepEqual(Object.entries(integrationSections).filter(([, entry]) => entry.availability === 'ready').map(([id]) => id), ['notificaciones', 'mi-cuenta'])
  assert.equal(resolveIntegrationSection({ pathname: '/', hash: '' }), 'mi-cuenta')
  for (const section of Object.keys(integrationSections)) {
    assert.equal(resolveIntegrationSection({ pathname: '/' + section, hash: '' }), section)
    assert.equal(resolveIntegrationSection({ pathname: '/', hash: '#' + section + '?detalle=1' }), section)
  }
})

test('las rutas excluidas no se habilitan por otro hash o por segmentos anidados', () => {
  for (const section of ['cuentas', 'presupuestos', 'compromisos', 'hormiga', 'metas', 'salud', 'configuracion', 'constructor']) {
    assert.equal(resolveIntegrationSection({ pathname: '/' + section, hash: '#dashboard' }), null)
    assert.equal(resolveIntegrationSection({ pathname: '/', hash: '#' + section }), null)
  }
  assert.equal(resolveIntegrationSection({ pathname: '/movimientos/editar', hash: '' }), null)
})

test('el resumen acepta un período inclusivo y rechaza fechas inexistentes, invertidas o futuras', () => {
  const today = '2028-02-29'
  assert.equal(summaryDateError(today, today, today), '')
  assert.equal(summaryDateError('2028-02-01', today, today), '')
  assert.match(summaryDateError('', today, today), /válidas/)
  assert.match(summaryDateError('2028-02-30', today, today), /válidas/)
  assert.match(summaryDateError(today, '2028-02-01', today), /anterior o igual/)
  assert.match(summaryDateError(today, '2028-03-01', today), /hoy o anterior/)
})
