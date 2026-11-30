import { gql, type ApolloClient, type DocumentNode } from '@apollo/client'
import { CombinedGraphQLErrors } from '@apollo/client/errors'
import { createMovementWriter } from './movement-intent.ts'
import type { AdjustmentDraft, FinancialRepository } from '@/features/accounts/account-data'
import type { Account, AccountAdjustment, FinancialRecords, Movement } from '@/features/dashboard/model'
import type { Category } from '@/features/categories/category-model'
import type { Budget } from '@/features/budgets/budget-model'
import type { FinancialCommitment } from '@/features/commitments/commitment-model'
import type { SavingsGoal, SavingsReservationOperation } from '@/features/savings/savings-model'
import type { MicroExpenseClassification } from '@/features/micro-expenses/micro-expense-model'

// Repositorio financiero real: lee y escribe en ms-transacciones a través del BFF.
// Implementa la misma interfaz que el repositorio de demostración, así que todas
// las pantallas funcionan sin cambios. Montos y versiones viajan como texto exacto.

type Text = string | null
interface RawCategory { id: string; name: string; type: Category['type']; icon: Category['icon']; color: string; description: string; status: Category['status']; builtIn: boolean; inUse: boolean; createdAt: Text; version: string }
interface RawAccount { id: string; name: string; type: Account['type']; icon: Account['icon']; color: string; description: string; initialBalance: string; currency: string; openedOn: string; createdAt: Text; status: Account['status']; version: string }
interface RawMovement { id: string; type: Movement['type']; accountId: string; amount: string; date: string; description: string; categoryId: Text; destinationId: Text; classification: Text; commitmentId: Text; version: string }
interface RawAdjustment { id: string; accountId: string; date: string; reason: string; previousBalance: string; actualBalance: string; difference: string }
interface RawBudget { id: string; categoryId: string; period: Budget['period']; limit: string; warningThreshold: number; description: string; version: string }
interface RawCommitment { id: string; type: FinancialCommitment['type']; name: string; amount: string; accountId: string; categoryId: string; dueDate: string; originalDueDate: Text; notes: string; status: FinancialCommitment['status']; createdAt: Text; effectiveDate: Text; confirmedAt: Text; movementId: Text; cancelledAt: Text; version: string }
interface RawGoal { id: string; name: string; description: string; target: string; targetDate: string; monthlyPlan: Text; template: SavingsGoal['template']; icon: SavingsGoal['icon']; color: string; status: SavingsGoal['status']; createdOn: string; createdAt: Text; reachedOn: Text; closedOn: Text; version: string }
interface RawReservation { id: string; goalId: string; accountId: string; type: SavingsReservationOperation['type']; date: string; amount: string; description: string; recordedAt: Text }
export interface RawFinancialRecords {
  categories: RawCategory[]; accounts: RawAccount[]; movements: RawMovement[]; adjustments: RawAdjustment[]
  budgets: RawBudget[]; commitments: RawCommitment[]; savingsGoals: RawGoal[]; reservations: RawReservation[]
}

const RECORDS = gql`query FinancialRecords { financialRecords {
  categories { id name type icon color description status builtIn inUse createdAt version }
  accounts { id name type icon color description initialBalance currency openedOn createdAt status version }
  movements { id type accountId amount date description categoryId destinationId classification commitmentId version }
  adjustments { id accountId date reason previousBalance actualBalance difference }
  budgets { id categoryId period limit warningThreshold description version }
  commitments { id type name amount accountId categoryId dueDate originalDueDate notes status createdAt effectiveDate confirmedAt movementId cancelledAt version }
  savingsGoals { id name description target targetDate monthlyPlan template icon color status createdOn createdAt reachedOn closedOn version }
  reservations { id goalId accountId type date amount description recordedAt }
} }`

const MUTATIONS = {
  saveCategory: gql`mutation SaveCategory($input: FinanceCategoryInput!, $id: ID, $expectedVersion: String) { saveCategory(input: $input, id: $id, expectedVersion: $expectedVersion) }`,
  changeCategory: gql`mutation ChangeCategory($id: ID!, $action: String!, $expectedVersion: String!) { changeCategory(id: $id, action: $action, expectedVersion: $expectedVersion) }`,
  saveMovement: gql`mutation SaveMovement($input: FinanceMovementInput!, $id: ID, $expectedVersion: String, $idempotencyKey: ID) { saveMovement(input: $input, id: $id, expectedVersion: $expectedVersion, idempotencyKey: $idempotencyKey) }`,
  removeMovement: gql`mutation RemoveMovement($id: ID!, $expectedVersion: String!) { removeMovement(id: $id, expectedVersion: $expectedVersion) }`,
  classifyExpenses: gql`mutation ClassifyExpenses($ids: [ID!]!, $classification: String!) { classifyExpenses(ids: $ids, classification: $classification) }`,
  saveAccount: gql`mutation SaveAccount($input: FinanceAccountInput!, $id: ID, $expectedVersion: String) { saveAccount(input: $input, id: $id, expectedVersion: $expectedVersion) }`,
  setAccountStatus: gql`mutation SetAccountStatus($id: ID!, $status: String!, $expectedVersion: String!) { setAccountStatus(id: $id, status: $status, expectedVersion: $expectedVersion) }`,
  removeAccount: gql`mutation RemoveAccount($id: ID!, $expectedVersion: String!) { removeAccount(id: $id, expectedVersion: $expectedVersion) }`,
  adjustAccount: gql`mutation AdjustAccount($input: FinanceAdjustmentInput!, $idempotencyKey: ID) { adjustAccount(input: $input, idempotencyKey: $idempotencyKey) }`,
  saveBudget: gql`mutation SaveBudget($input: FinanceBudgetInput!, $id: ID, $expectedVersion: String) { saveBudget(input: $input, id: $id, expectedVersion: $expectedVersion) }`,
  removeBudget: gql`mutation RemoveBudget($id: ID!, $expectedVersion: String!) { removeBudget(id: $id, expectedVersion: $expectedVersion) }`,
  duplicateBudgets: gql`mutation DuplicateBudgets($ids: [ID!]!, $period: String!, $idempotencyKey: ID) { duplicateBudgets(ids: $ids, period: $period, idempotencyKey: $idempotencyKey) }`,
  saveCommitment: gql`mutation SaveCommitment($input: FinanceCommitmentInput!, $id: ID, $expectedVersion: String) { saveCommitment(input: $input, id: $id, expectedVersion: $expectedVersion) }`,
  confirmCommitment: gql`mutation ConfirmCommitment($id: ID!, $effectiveDate: String!, $expectedVersion: String!, $idempotencyKey: ID) { confirmCommitment(id: $id, effectiveDate: $effectiveDate, expectedVersion: $expectedVersion, idempotencyKey: $idempotencyKey) }`,
  cancelCommitment: gql`mutation CancelCommitment($id: ID!, $expectedVersion: String!) { cancelCommitment(id: $id, expectedVersion: $expectedVersion) }`,
  saveSavingsGoal: gql`mutation SaveSavingsGoal($input: FinanceSavingsGoalInput!, $id: ID, $expectedVersion: String, $initialAccountId: ID, $initialAmount: String, $idempotencyKey: ID) { saveSavingsGoal(input: $input, id: $id, expectedVersion: $expectedVersion, initialAccountId: $initialAccountId, initialAmount: $initialAmount, idempotencyKey: $idempotencyKey) }`,
  recordReservation: gql`mutation RecordReservation($type: String!, $input: FinanceReservationInput!, $idempotencyKey: ID) { recordReservation(type: $type, input: $input, idempotencyKey: $idempotencyKey) }`,
  changeSavingsGoalStatus: gql`mutation ChangeSavingsGoalStatus($id: ID!, $action: String!, $expectedVersion: String!) { changeSavingsGoalStatus(id: $id, action: $action, expectedVersion: $expectedVersion) }`,
}

const localDate = (iso: string, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(iso))
const maxExactClp = BigInt(Number.MAX_SAFE_INTEGER)

// Convierte la respuesta del BFF a los tipos que usan las pantallas.
export function toFinancialRecords(raw: RawFinancialRecords, userId: string, timeZone = 'America/Santiago'): FinancialRecords {
  let magnitude = 0n
  function num(value: string, contributes = true) {
    if (typeof value !== 'string' || !/^-?(0|[1-9][0-9]*)$/.test(value)) {
      throw new Error('El historial contiene un monto que no es un entero CLP válido.')
    }
    const amount = BigInt(value)
    const absolute = amount < 0n ? -amount : amount
    if (contributes) magnitude += absolute
    // Dashboard reducers use numbers. Bound additive subtotals before exposing the snapshot.
    if (absolute > maxExactClp || magnitude > maxExactClp) {
      throw new Error('El historial excede el rango de cálculo exacto de la interfaz. No se calcularon saldos.')
    }
    return Number(amount)
  }
  const categories: Category[] = raw.categories.map(c => ({
    id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color, description: c.description, status: c.status,
    builtIn: c.builtIn, ...(c.createdAt ? { createdAt: c.createdAt } : {}),
  }))
  const accounts: Account[] = raw.accounts.map(a => ({
    id: a.id, name: a.name, type: a.type, icon: a.icon, color: a.color, description: a.description, initialBalance: num(a.initialBalance),
    currency: 'CLP', openedOn: a.openedOn, createdAt: a.createdAt ?? '', status: a.status,
  }))
  const movements: Movement[] = raw.movements.map((x): Movement => {
    const base = { id: x.id, accountId: x.accountId, amount: num(x.amount), date: x.date, description: x.description, ...(x.commitmentId ? { commitmentId: x.commitmentId } : {}) }
    if (x.type === 'transferencia') return { ...base, type: 'transferencia', destinationId: x.destinationId ?? '' }
    if (x.type === 'ingreso') return { ...base, type: 'ingreso', categoryId: x.categoryId ?? '' }
    return { ...base, type: 'gasto', categoryId: x.categoryId ?? '', classification: (x.classification ?? 'automatica') as MicroExpenseClassification }
  })
  const adjustments: AccountAdjustment[] = raw.adjustments.map(a => ({
    id: a.id, accountId: a.accountId, date: a.date, reason: a.reason,
    previousBalance: num(a.previousBalance, false), actualBalance: num(a.actualBalance, false), difference: num(a.difference),
  }))
  const budgets: Budget[] = raw.budgets.map(b => ({
    id: b.id, categoryId: b.categoryId, period: b.period, limit: num(b.limit), warningThreshold: b.warningThreshold, description: b.description,
  }))
  const commitments: FinancialCommitment[] = raw.commitments.map((c): FinancialCommitment => {
    const base = {
      id: c.id, userId, currency: 'CLP' as const, createdAt: c.createdAt ?? '', type: c.type, name: c.name, amount: num(c.amount),
      accountId: c.accountId, categoryId: c.categoryId, dueDate: c.dueDate, notes: c.notes, ...(c.originalDueDate ? { originalDueDate: c.originalDueDate } : {}),
    }
    if (c.status === 'confirmado') return { ...base, status: 'confirmado', confirmedAt: c.confirmedAt ?? '', movementId: c.movementId ?? '', effectiveDate: c.effectiveDate ?? '' }
    if (c.status === 'cancelado') return { ...base, status: 'cancelado', cancelledAt: c.cancelledAt ?? '', cancelledOn: c.cancelledAt ? localDate(c.cancelledAt, timeZone) : '' }
    return { ...base, status: 'pendiente' }
  })
  const savingsGoals: SavingsGoal[] = raw.savingsGoals.map(g => ({
    id: g.id, userId, name: g.name, description: g.description, target: num(g.target), targetDate: g.targetDate,
    monthlyPlan: g.monthlyPlan ? num(g.monthlyPlan) : null, template: g.template, icon: g.icon, color: g.color, currency: 'CLP',
    status: g.status, createdOn: g.createdOn, createdAt: g.createdAt ?? '',
    ...(g.reachedOn ? { reachedOn: g.reachedOn } : {}), ...(g.closedOn ? { closedOn: g.closedOn } : {}),
  }))
  const reservations: SavingsReservationOperation[] = raw.reservations.map(o => ({
    id: o.id, goalId: o.goalId, accountId: o.accountId, type: o.type, date: o.date, amount: num(o.amount),
    description: o.description, recordedAt: o.recordedAt ?? '',
  }))
  const usedAccountIds = new Set<string>([
    ...movements.flatMap(x => x.type === 'transferencia' ? [x.accountId, x.destinationId] : [x.accountId]),
    ...adjustments.map(a => a.accountId), ...reservations.map(o => o.accountId), ...commitments.map(c => c.accountId),
  ])
  const usedCategoryIds = new Set<string>(raw.categories.filter(c => c.inUse).map(c => c.id))
  return { categories, usedCategoryIds, accounts, movements, adjustments, budgets, commitments, savingsGoals, reservations, usedAccountIds }
}

// Primer mensaje del BFF como Error normal, para que los formularios lo muestren tal cual.
function readable(error: unknown) {
  if (CombinedGraphQLErrors.is(error) && error.errors[0]?.message) return new Error(error.errors[0].message)
  return error instanceof Error ? error : new Error('La operación falló. Intenta nuevamente.')
}

export function createFinanceRepository(client: ApolloClient, userId: string, timeZone?: string, onSessionExpired?: () => void): FinancialRepository {
  // Versión vigente de cada registro, para que el servidor detecte ediciones simultáneas.
  const versions = new Map<string, string>()
  function notifyExpired(error: unknown) {
    if (CombinedGraphQLErrors.is(error) && error.errors.some(item => item.extensions?.code === 'UNAUTHENTICATED')) {
      onSessionExpired?.()
    }
  }
  const versionOf = (id: string) => {
    const value = versions.get(id)
    if (!value) throw new Error('Los datos cambiaron. Vuelve a abrir la pantalla e inténtalo de nuevo.')
    return value
  }

  async function list(): Promise<FinancialRecords> {
    try {
      const { data } = await client.query<{ financialRecords: RawFinancialRecords }>({ query: RECORDS, fetchPolicy: 'no-cache' })
      if (!data?.financialRecords) throw new Error('Respuesta incompleta')
      const raw = data.financialRecords
      versions.clear()
      for (const item of [...raw.categories, ...raw.accounts, ...raw.movements, ...raw.budgets, ...raw.commitments, ...raw.savingsGoals]) {
        versions.set(item.id, item.version)
      }
      return toFinancialRecords(raw, userId, timeZone)
    } catch (error) {
      notifyExpired(error)
      throw readable(error)
    }
  }

  async function change(mutation: DocumentNode, variables: Record<string, unknown>) {
    try {
      await client.mutate({ mutation, variables, fetchPolicy: 'no-cache' })
    } catch (error) {
      notifyExpired(error)
      throw readable(error)
    }
    return list()
  }
  const key = () => crypto.randomUUID()
  const edit = (id?: string) => (id ? { id, expectedVersion: versionOf(id) } : {})
  const movementWriter = createMovementWriter(
    async (input, idempotencyKey) => {
      const result = await client.mutate<{ saveMovement: boolean }>({ mutation: MUTATIONS.saveMovement, variables: { input, idempotencyKey }, fetchPolicy: 'no-cache' })
      if (result.data?.saveMovement !== true) throw new Error('Respuesta de escritura incompleta.')
    }, list,
    error => {
      notifyExpired(error)
      if (!CombinedGraphQLErrors.is(error)) return undefined
      const rejected = new Set(['BAD_USER_INPUT', 'FAILED_PRECONDITION', 'CONFLICT', 'IDEMPOTENCY_CONFLICT', 'IDEMPOTENCY_LEGACY_KEY', 'UNAUTHENTICATED', 'FORBIDDEN', 'NOT_FOUND'])
      return error.errors.length > 0 && error.errors.every(e => rejected.has(String(e.extensions?.code))) ? error.errors[0].message : undefined
    },
  )

  return {
    list,
    saveCategory: async (draft, id) => change(MUTATIONS.saveCategory, {
      input: { name: draft.name, type: draft.type, icon: draft.icon, color: draft.color, description: draft.description }, ...edit(id) }),
    changeCategory: async (id, action) => change(MUTATIONS.changeCategory, { id, action, expectedVersion: versionOf(id) }),
    saveMovement: async (draft, id) => {
      const input = {
        type: draft.type, accountId: draft.accountId, amount: String(draft.amount), date: draft.date, description: draft.description,
        categoryId: draft.type === 'transferencia' ? null : draft.categoryId, destinationId: draft.type === 'transferencia' ? draft.destinationId : null,
        classification: draft.type === 'gasto' ? draft.classification : null,
      }
      return id ? change(MUTATIONS.saveMovement, { input, ...edit(id) }) : movementWriter.save(input)
    },
    removeMovement: async id => change(MUTATIONS.removeMovement, { id, expectedVersion: versionOf(id) }),
    classifyExpenses: async (ids, classification) => change(MUTATIONS.classifyExpenses, { ids, classification }),
    saveAccount: async (draft, id) => change(MUTATIONS.saveAccount, {
      input: { name: draft.name, type: draft.type, icon: draft.icon, color: draft.color, description: draft.description, initialBalance: String(draft.initialBalance) }, ...edit(id) }),
    setAccountStatus: async (id, status) => change(MUTATIONS.setAccountStatus, { id, status, expectedVersion: versionOf(id) }),
    removeAccount: async id => change(MUTATIONS.removeAccount, { id, expectedVersion: versionOf(id) }),
    adjustAccount: async (draft: AdjustmentDraft) => change(MUTATIONS.adjustAccount, {
      input: { accountId: draft.accountId, date: draft.date, actualBalance: String(draft.actualBalance), previousBalance: String(draft.previousBalance), reason: draft.reason },
      idempotencyKey: key() }),
    saveBudget: async (draft, id) => change(MUTATIONS.saveBudget, {
      input: { categoryId: draft.categoryId, period: draft.period, limit: String(draft.limit), warningThreshold: draft.warningThreshold, description: draft.description }, ...edit(id) }),
    removeBudget: async id => change(MUTATIONS.removeBudget, { id, expectedVersion: versionOf(id) }),
    duplicateBudgets: async (ids, period) => change(MUTATIONS.duplicateBudgets, { ids, period, idempotencyKey: key() }),
    saveCommitment: async (draft, id) => change(MUTATIONS.saveCommitment, {
      input: { type: draft.type, name: draft.name, amount: String(draft.amount), accountId: draft.accountId, categoryId: draft.categoryId, dueDate: draft.dueDate, notes: draft.notes }, ...edit(id) }),
    confirmCommitment: async (id, draft) => change(MUTATIONS.confirmCommitment, { id, effectiveDate: draft.effectiveDate, expectedVersion: versionOf(id), idempotencyKey: key() }),
    cancelCommitment: async id => change(MUTATIONS.cancelCommitment, { id, expectedVersion: versionOf(id) }),
    saveGoal: async (draft, id, initial) => change(MUTATIONS.saveSavingsGoal, {
      input: {
        name: draft.name, description: draft.description, target: String(draft.target), targetDate: draft.targetDate,
        monthlyPlan: draft.monthlyPlan == null ? null : String(draft.monthlyPlan), template: draft.template, icon: draft.icon, color: draft.color,
      },
      ...edit(id),
      ...(id ? {} : { idempotencyKey: key(), ...(initial && initial.amount > 0 ? { initialAccountId: initial.accountId, initialAmount: String(initial.amount) } : {}) }),
    }),
    recordReservation: async (type, draft) => change(MUTATIONS.recordReservation, {
      type, input: { goalId: draft.goalId, accountId: draft.accountId, date: draft.date, amount: String(draft.amount), description: draft.description },
      idempotencyKey: key() }),
    changeGoalStatus: async (id, action) => change(MUTATIONS.changeSavingsGoalStatus, { id, action, expectedVersion: versionOf(id) }),
  }
}
