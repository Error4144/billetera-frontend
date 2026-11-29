import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { ApolloClient } from '@apollo/client'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { identityError, sessionExpired } from './auth-api'
import { createNotificationsApi, type NotificationItem, type NotificationPage, type NotificationRule, type NotificationType } from './notifications-api'

const labels: Record<NotificationType, string> = { PRESUPUESTO_UMBRAL: 'Umbral de presupuesto', VENCIMIENTO_PROXIMO: 'Vencimiento próximo', PAGO_VENCIDO: 'Pago vencido' }
function description(item: NotificationItem) {
  if (item.budget) return `Tu presupuesto de ${item.budget.period} alcanzó el ${item.budget.warningPercentage} % de su límite.`
  if (item.commitment) return `${item.commitment.commitmentType === 'PAGO' ? 'Pago' : 'Cobro'} con vencimiento el ${item.commitment.dueDate}.`
  return labels[item.type]
}

export default function NotificationsPanel({ client, timeZone, onExpired }: { client: ApolloClient; timeZone: string; onExpired: () => Promise<void> }) {
  const api = useMemo(() => createNotificationsApi(client), [client])
  const [page, setPage] = useState<NotificationPage>({ items: [], nextCursor: null })
  const [unread, setUnread] = useState<string | null>(null)
  const [rules, setRules] = useState<NotificationRule[]>([])
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const sequence = useRef(0)
  const invalidate = useCallback(() => { sequence.current++ }, [])
  const fail = useCallback(async (failure: unknown) => {
    setError(identityError(failure))
    if (sessionExpired(failure)) await onExpired()
  }, [onExpired])
  const reload = useCallback(async () => {
    const current = ++sequence.current
    setBusy(true); setError('')
    try {
      const [result, configuration] = await Promise.all([api.page(unreadOnly), api.rules()])
      if (current !== sequence.current) return
      setPage(result.page); setUnread(result.unread); setRules(configuration)
    } catch (failure) { if (current === sequence.current) await fail(failure) }
    finally { if (current === sequence.current) setBusy(false) }
  }, [api, unreadOnly, fail])
  useEffect(() => {
    void reload()
    return invalidate
  }, [reload, invalidate])
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await action() } catch (failure) { await fail(failure) } finally { setBusy(false) }
  }
  return <section className="panel space-y-5 p-5 sm:p-6 md:col-span-2" aria-labelledby="notifications-title">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="notifications-title" className="text-lg font-bold">Notificaciones</h2>{unread !== null && <p className="text-sm text-muted-foreground" aria-live="polite">Sin leer: {unread}</p>}</div>
      <Button variant="outline" disabled={busy} onClick={() => { setNotice(''); void reload() }}>Actualizar notificaciones</Button>
    </header>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unreadOnly} disabled={busy} onChange={event => { setUnreadOnly(event.target.checked); setNotice('') }} />Solo no leídas</label>
    {busy && <p role="status">Cargando notificaciones…</p>}
    {error && <p role="alert" className="text-sm text-danger">{error} Vuelve a consultar con «Actualizar notificaciones».</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {!busy && !error && page.items.length === 0 && <p className="text-sm text-muted-foreground">{unreadOnly ? 'No tienes notificaciones sin leer.' : 'Todavía no tienes notificaciones.'}</p>}
    <ul className="space-y-3" aria-label="Bandeja de notificaciones">
      {page.items.map(item => <li key={item.id} className="rounded-xl border p-4" data-notification-id={item.id}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{labels[item.type]}</h3><span className="text-xs text-muted-foreground">{item.readAt ? 'Leída' : 'Sin leer'}</span></div>
        <p className="mt-1 text-sm">{description(item)}</p>
        <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(item.createdAt))}</time>
        {!item.readAt && <Button className="mt-3" variant="outline" disabled={busy} onClick={() => { void perform(async () => { await api.read(item.id); await reload(); setNotice('Notificación marcada como leída.') }) }}>Marcar como leída</Button>}
      </li>)}
    </ul>
    {page.nextCursor && <Button variant="outline" disabled={busy} onClick={() => { void perform(async () => {
      const result = await api.page(unreadOnly, page.nextCursor)
      setPage(previous => ({ items: [...new Map([...previous.items, ...result.page.items].map(item => [item.id, item])).values()], nextCursor: result.page.nextCursor })); setUnread(result.unread)
    }) }}>Cargar más notificaciones</Button>}
    <div className="space-y-4 border-t pt-5" aria-labelledby="notification-rules-title">
      <h3 id="notification-rules-title" className="font-bold">Reglas de alertas</h3>
      <p className="text-sm text-muted-foreground">Estos ajustes se aplican a las próximas alertas; los avisos anteriores se conservan.</p>
      <div className="grid gap-4 sm:grid-cols-3">{rules.map(rule => <RuleEditor key={`${rule.type}:${rule.version}`} value={rule} busy={busy} save={value => perform(async () => {
        const updated = await api.update(value); setRules(previous => previous.map(item => item.type === updated.type ? updated : item)); setNotice('Regla guardada.')
      })} />)}</div>
    </div>
  </section>
}

function RuleEditor({ value, busy, save }: { value: NotificationRule; busy: boolean; save: (rule: NotificationRule) => Promise<void> }) {
  const [enabled, setEnabled] = useState(value.enabled)
  const [parameter, setParameter] = useState(String(value.warningPercentage ?? value.daysAhead ?? ''))
  const budget = value.type === 'PRESUPUESTO_UMBRAL'
  function submit(event: FormEvent) {
    event.preventDefault()
    void save({ ...value, enabled, ...(budget ? { warningPercentage: Number(parameter) } : value.type === 'VENCIMIENTO_PROXIMO' ? { daysAhead: Number(parameter) } : {}) })
  }
  return <form onSubmit={submit} className="space-y-3 rounded-xl border p-3" aria-label={labels[value.type]}>
    <h4 className="text-sm font-semibold">{labels[value.type]}</h4>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} disabled={busy} />Activar {labels[value.type].toLowerCase()}</label>
    {value.type !== 'PAGO_VENCIDO' && <Field label={budget ? 'Porcentaje del límite' : 'Días de anticipación'}>{id => <Input id={id} type="number" min={budget ? 1 : 0} max={budget ? 100 : 30} step={1} value={parameter} required disabled={busy} onChange={event => setParameter(event.target.value)} />}</Field>}
    <Button type="submit" variant="outline" disabled={busy}>Guardar regla</Button>
  </form>
}
