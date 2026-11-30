import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CombinedGraphQLErrors } from '@apollo/client/errors'
import type { ApolloClient } from '@apollo/client'
import { createFinanceRepository, toFinancialRecords, type RawFinancialRecords } from '../src/app/finance-api.ts'

const user = '11111111-1111-4111-8111-111111111111'
const raw: RawFinancialRecords = {
  categories: [{ id: 'c1', name: 'Alimentación', type: 'gasto', icon: 'food', color: '#10B981', description: '', status: 'activa', builtIn: true, inUse: true, createdAt: null, version: '1' }],
  accounts: [
    { id: 'a1', name: 'Corriente', type: 'corriente', icon: 'corriente', color: '#10B981', description: '', initialBalance: '100000', currency: 'CLP', openedOn: '2026-11-01', createdAt: '2026-11-01T12:00:00.000Z', status: 'activa', version: '3' },
    { id: 'a2', name: 'Caja', type: 'efectivo', icon: 'efectivo', color: '#60A5FA', description: '', initialBalance: '0', currency: 'CLP', openedOn: '2026-11-01', createdAt: null, status: 'activa', version: '1' },
  ],
  movements: [
    { id: 'm1', type: 'gasto', accountId: 'a1', amount: '1500', date: '2026-11-02', description: 'Pan', categoryId: 'c1', destinationId: null, classification: 'necesario', commitmentId: null, version: '2' },
    { id: 'm2', type: 'transferencia', accountId: 'a1', amount: '500', date: '2026-11-02', description: '', categoryId: null, destinationId: 'a2', classification: null, commitmentId: null, version: '1' },
  ],
  adjustments: [{ id: 'j1', accountId: 'a2', date: '2026-11-03', reason: 'Conteo', previousBalance: '500', actualBalance: '450', difference: '-50' }],
  budgets: [{ id: 'b1', categoryId: 'c1', period: '2026-11', limit: '20000', warningThreshold: 80, description: '', version: '1' }],
  commitments: [{ id: 'k1', type: 'pago', name: 'Luz', amount: '3000', accountId: 'a1', categoryId: 'c1', dueDate: '2026-11-30', originalDueDate: null, notes: '', status: 'cancelado', createdAt: null, effectiveDate: null, confirmedAt: null, movementId: null, cancelledAt: '2026-11-29T02:30:00.000Z', version: '2' }],
  savingsGoals: [{ id: 'g1', name: 'Viaje', description: '', target: '50000', targetDate: '', monthlyPlan: null, template: 'viajes', icon: 'viajes', color: '#2DD4BF', status: 'en-progreso', createdOn: '2026-11-01', createdAt: null, reachedOn: null, closedOn: null, version: '1' }],
  reservations: [{ id: 'r1', goalId: 'g1', accountId: 'a1', type: 'aporte', date: '2026-11-02', amount: '10000', description: '', recordedAt: null }],
}

test('convierte la respuesta del BFF a los tipos de las pantallas', () => {
  const records = toFinancialRecords(raw, user)
  assert.equal(records.accounts[0].initialBalance, 100000)
  assert.deepEqual(records.movements[1], { id: 'm2', accountId: 'a1', amount: 500, date: '2026-11-02', description: '', type: 'transferencia', destinationId: 'a2' })
  assert.equal(records.movements[0].type === 'gasto' && records.movements[0].classification, 'necesario')
  assert.equal(records.adjustments[0].difference, -50)
  assert.equal(records.savingsGoals[0].monthlyPlan, null)
  assert.equal(records.commitments[0].userId, user)
  // Cancelado a las 02:30 UTC del 29 es todavía 28 en Chile.
  assert.equal(records.commitments[0].status === 'cancelado' && records.commitments[0].cancelledOn, '2026-11-28')
  assert.deepEqual([...records.usedAccountIds].sort(), ['a1', 'a2'])
  assert.deepEqual([...records.usedCategoryIds!], ['c1'])
})

function fakeClient(onMutate: (options: { variables: Record<string, unknown> }) => unknown = () => ({ data: { saveMovement: true } })) {
  const mutations: Array<Record<string, unknown>> = []
  const client = {
    async query() { return { data: { financialRecords: raw } } },
    async mutate(options: { variables: Record<string, unknown> }) { mutations.push(options.variables); return onMutate(options) },
  } as unknown as ApolloClient
  return { client, mutations }
}

test('las ediciones envían la versión vigente y las creaciones una clave de idempotencia', async () => {
  const { client, mutations } = fakeClient()
  const repository = createFinanceRepository(client, user)
  await repository.list()
  await repository.setAccountStatus('a1', 'archivada')
  assert.deepEqual(mutations[0], { id: 'a1', status: 'archivada', expectedVersion: '3' })
  await repository.saveMovement({ type: 'gasto', accountId: 'a1', amount: 10, date: '2026-11-04', description: '', categoryId: 'c1', classification: 'automatica' })
  const created = mutations[1] as { input: { amount: string; destinationId: unknown }; idempotencyKey: string; expectedVersion?: string }
  assert.equal(created.input.amount, '10')
  assert.equal(created.input.destinationId, null)
  assert.match(created.idempotencyKey, /^[0-9a-f-]{36}$/)
  assert.equal(created.expectedVersion, undefined)
  await repository.saveMovement({ type: 'gasto', accountId: 'a1', amount: 10, date: '2026-11-04', description: '', categoryId: 'c1', classification: 'automatica' }, 'm1')
  assert.equal((mutations[2] as { expectedVersion: string }).expectedVersion, '2')
})

test('muestra el mensaje del servidor tal cual en los formularios', async () => {
  const { client } = fakeClient(() => { throw new CombinedGraphQLErrors({ errors: [{ message: 'Saldo disponible insuficiente en la cuenta de origen.' }] }) })
  const repository = createFinanceRepository(client, user)
  await repository.list()
  await assert.rejects(() => repository.removeAccount('a2'), (error: Error) => error.message === 'Saldo disponible insuficiente en la cuenta de origen.')
  await assert.rejects(() => repository.removeAccount('desconocida'), /Los datos cambiaron/)
})

test('rechaza importes y sumas fuera del rango exacto antes de mostrar el historial', () => {
  const empty = { ...raw, accounts: [], movements: [], adjustments: [], budgets: [], commitments: [], savingsGoals: [], reservations: [] }
  const account = { ...raw.accounts[0], initialBalance: '9007199254740991' }
  assert.equal(toFinancialRecords({ ...empty, accounts: [account] }, user).accounts[0].initialBalance, Number.MAX_SAFE_INTEGER)
  assert.throws(() => toFinancialRecords({ ...empty, accounts: [{ ...account, initialBalance: '9007199254740992' }] }, user), /rango de cálculo exacto/)
  assert.throws(() => toFinancialRecords({ ...empty, accounts: [account], movements: [{ ...raw.movements[0], amount: '1' }] }, user), /rango de cálculo exacto/)
  assert.throws(() => toFinancialRecords({ ...empty, accounts: [{ ...account, initialBalance: '0.5' }] }, user), /entero CLP/)
})

test('propaga UNAUTHENTICATED en lecturas y mutaciones de finanzas sin reintentar automáticamente', async () => {
  const failure = new CombinedGraphQLErrors({ errors: [{ message: 'Sesión vencida', extensions: { code: 'UNAUTHENTICATED' } }] })
  let expired = 0
  const client = { async query() { throw failure }, async mutate() { throw failure } } as unknown as ApolloClient
  const repository = createFinanceRepository(client, user, undefined, () => { expired++ })
  await assert.rejects(repository.list(), /Sesión vencida/)
  await assert.rejects(repository.saveMovement({ type: 'ingreso', accountId: 'a1', amount: 1, date: '2026-11-04', description: '', categoryId: 'c1' }), /Sesión vencida/)
  assert.equal(expired, 2)
})
