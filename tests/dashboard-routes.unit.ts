import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dashboardRoute, isDashboardPage } from '../src/features/dashboard/dashboard-routes.ts'

const location = (pathname: string, hash = '', search = '') => ({ pathname, hash, search })

test('integration admits the six MVP routes and preserves supported links to account and movement details', () => {
  for (const page of ['dashboard', 'movimientos', 'cuentas', 'mi-cuenta', 'notificaciones', 'asistente']) {
    assert.equal(isDashboardPage(page, 'integration'), true)
    assert.equal(dashboardRoute(location('/' + page), 'integration'), page)
  }
  assert.equal(dashboardRoute(location('/movimientos', '', '?cuenta=a1'), 'integration'), 'movimientos?cuenta=a1')
  assert.equal(dashboardRoute(location('/', '#cuentas?cuenta=a1'), 'integration'), 'cuentas?cuenta=a1')
})

test('integration blocks unavailable routes by hash or pathname', () => {
  for (const page of ['presupuestos', 'compromisos', 'hormiga', 'metas', 'salud', 'configuracion', 'desconocida']) {
    assert.equal(isDashboardPage(page, 'integration'), false)
    assert.equal(dashboardRoute(location('/' + page), 'integration'), 'dashboard')
    assert.equal(dashboardRoute(location('/cuentas', '#' + page + '?id=1'), 'integration'), 'dashboard')
  }
  assert.equal(dashboardRoute(location('/', '#asistente?informe=antiguo'), 'integration'), 'asistente?informe=antiguo')
})

test('demo preserves its pages and query parameters', () => {
  for (const page of ['presupuestos', 'compromisos', 'hormiga', 'metas', 'salud', 'configuracion', 'asistente']) {
    assert.equal(isDashboardPage(page, 'demo'), true)
    assert.equal(dashboardRoute(location('/' + page, '', '?seccion=detalle'), 'demo'), page + '?seccion=detalle')
  }
  assert.equal(isDashboardPage('notificaciones', 'demo'), false)
})
