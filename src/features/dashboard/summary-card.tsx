import { TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { cn, formatMoney } from '@/lib/utils'

const percentFormat = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 })

export function SummaryCard({ title, amount, icon: Icon, color, hidden, change = null, comparison, invert = false }: {
  title: string; amount: number | bigint | null; icon: LucideIcon; color: string; hidden: boolean;
  change?: number | null; comparison?: string; invert?: boolean;
}) {
  const favorable = change !== null && (invert ? change < 0 : change > 0)
  const Trend = change !== null && change < 0 ? TrendingDown : TrendingUp
  const trendColor = change === 0 ? 'bg-accent text-muted-foreground' : favorable ? 'bg-primary/12 text-emerald-300' : 'bg-danger/10 text-red-300'
  return <article className="panel p-4 sm:p-[18px]">
    <div className="flex items-center gap-2.5">
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', color)}><Icon className="size-[17px]" aria-hidden="true" /></span>
      <h2 className="text-[13px] leading-tight font-semibold text-muted-foreground">{title}</h2>
    </div>
    <p className={cn('money mt-3 leading-tight wrap-anywhere', amount !== null && (amount >= 1_000_000_000 || amount <= -1_000_000_000) ? 'text-lg' : 'text-[clamp(1.375rem,2.1vw,1.875rem)]')} aria-label={amount === null ? 'Monto no disponible' : hidden ? 'Monto oculto' : undefined}>
      {amount === null ? '—' : formatMoney(amount, hidden)}
    </p>
    {(change !== null || comparison) && <div className="mt-2.5 flex min-h-[21px] flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
      {change !== null && <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold tabular-nums', trendColor)}>
        <Trend className="size-3" aria-hidden="true" />{change > 0 ? '+' : ''}{percentFormat.format(change)}%
      </span>}
      {comparison && <span>{comparison}</span>}
    </div>}
  </article>
}
