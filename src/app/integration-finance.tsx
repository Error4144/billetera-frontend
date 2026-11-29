import { useState, type ComponentProps } from 'react'
import { ArrowDownLeft, ArrowUpRight, ReceiptText, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CategoryContext } from '@/features/categories/category-context'
import type { Category } from '@/features/categories/category-model'
import { MovementEntryDialog } from '@/features/dashboard/movement-dialog'
import type { Account, Movement } from '@/features/dashboard/model'
import { RegisterButton } from '@/features/dashboard/navigation'
import { SummaryCard } from '@/features/dashboard/summary-card'
import { TransactionHistory } from '@/features/movements/transaction-history'

type FinanceIssue = { status: 'pending' | 'loading' } | { status: 'error' | 'unavailable'; retry?: () => void }
type FinanceData<T> = FinanceIssue | { status: 'ready'; data: T }

type FinancialSummary = { availableBalance: bigint; income: bigint; expense: bigint }
type MovementHistory = {
  items: Exclude<Movement, { type: 'transferencia' }>[]
  accounts: Account[]
  categories: Category[]
  loadMore?: () => void
  registration?: Pick<ComponentProps<typeof MovementEntryDialog>, 'asOf' | 'validate' | 'onSave'>
}

const issueMessages = {
  pending: 'Integración pendiente con el servicio de Transacciones.',
  loading: 'Cargando datos financieros…',
  error: 'No se pudieron consultar los datos financieros.',
  unavailable: 'El servicio de Transacciones no está disponible temporalmente.',
}
const noClassifications = new Set<string>()

function FinanceStatus({ state }: { state: FinanceIssue }) {
  const failed = state.status === 'error' || state.status === 'unavailable'
  return <div className="space-y-3 p-5 text-sm text-muted-foreground">
    <p role={failed ? 'alert' : 'status'}>{issueMessages[state.status]}</p>
    {'retry' in state && state.retry && <Button variant="outline" onClick={state.retry}>Reintentar</Button>}
  </div>
}

export function IntegrationDashboard({ state }: { state: FinanceData<FinancialSummary> }) {
  const summary = state.status === 'ready' ? state.data : null
  return <div className="space-y-4">
    <section className="grid gap-3.5 sm:grid-cols-3" aria-label="Resumen financiero" aria-busy={state.status === 'loading'}>
      <SummaryCard title="Saldo disponible" amount={summary?.availableBalance ?? null} icon={Wallet} color="bg-primary/12 text-emerald-300" hidden={false} />
      <SummaryCard title="Ingresos del período" amount={summary?.income ?? null} icon={ArrowDownLeft} color="bg-primary/12 text-emerald-300" hidden={false} />
      <SummaryCard title="Gastos del período" amount={summary?.expense ?? null} icon={ArrowUpRight} color="bg-amber-400/12 text-amber-300" hidden={false} />
    </section>
    {state.status !== 'ready' && <div className="panel"><FinanceStatus state={state} /></div>}
  </div>
}

export function IntegrationMovements({ state }: { state: FinanceData<MovementHistory> }) {
  const [open, setOpen] = useState(false)
  const history = state.status === 'ready' ? state.data : null
  const registration = history?.registration
  const canRegister = Boolean(registration && history?.accounts.some(account => account.status === 'activa') && history.categories.some(category => category.status === 'activa'))

  return <section className="panel" aria-labelledby="integration-history-title" aria-busy={state.status === 'loading'}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
      <h2 id="integration-history-title" className="panel-heading flex items-center gap-2.5"><ReceiptText className="size-[18px] text-primary" aria-hidden="true" />Historial de movimientos</h2>
      <RegisterButton disabled={!canRegister} onClick={() => { if (canRegister) setOpen(true) }} />
    </div>
    {state.status === 'ready' ? <CategoryContext.Provider value={state.data.categories}>
      {state.data.items.length ? <TransactionHistory items={state.data.items} accounts={state.data.accounts} detected={noClassifications} hidden={false} showClassification={false} />
        : <p className="p-5 text-sm text-muted-foreground" role="status">Aún no tienes movimientos.</p>}
      {state.data.loadMore && <div className="p-5"><Button variant="outline" onClick={state.data.loadMore}>Cargar más movimientos</Button></div>}
      {registration && canRegister && <MovementEntryDialog {...registration} accounts={state.data.accounts} basic hidden={false} record={null} open={open} onOpenChange={setOpen} />}
    </CategoryContext.Provider> : <FinanceStatus state={state} />}
  </section>
}
