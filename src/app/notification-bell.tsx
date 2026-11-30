import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ApolloClient } from '@apollo/client'
import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { identityError, sessionExpired } from './auth-api'
import { createNotificationsApi, notificationDescription, notificationLabels } from './notifications-api'

export default function NotificationBell({ client, hidden, onExpired, onInbox }: {
  client: ApolloClient; hidden: boolean; onExpired: () => void; onInbox: () => void
}) {
  const api = useMemo(() => createNotificationsApi(client), [client])
  const [inbox, setInbox] = useState<Awaited<ReturnType<typeof api.page>> | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const sequence = useRef(0)
  const nextRequest = useCallback(() => ++sequence.current, [])
  const writeInProgress = useRef(false)
  const fail = useCallback((failure: unknown) => {
    if (sessionExpired(failure)) onExpired()
    else setError(identityError(failure))
  }, [onExpired])
  const refresh = useCallback(async () => {
    if (writeInProgress.current) return
    const request = nextRequest()
    try {
      const result = await api.page(false)
      if (request === sequence.current) { setInbox(result); setError('') }
    } catch (failure) {
      if (request === sequence.current) fail(failure)
    }
  }, [api, fail, nextRequest])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 15_000)
    const focus = () => { void refresh() }
    window.addEventListener('focus', focus)
    return () => {
      nextRequest()
      window.clearInterval(timer)
      window.removeEventListener('focus', focus)
    }
  }, [nextRequest, refresh])

  async function read(id: string) {
    if (writeInProgress.current) return
    writeInProgress.current = true
    setSaving(true)
    setError('')
    const request = nextRequest()
    try {
      const item = await api.read(id)
      if (request !== sequence.current) return
      setInbox(current => current && { ...current, page: { ...current.page, items: current.page.items.map(row => row.id === id ? item : row) } })
      writeInProgress.current = false
      await refresh()
    } catch (failure) {
      if (request === sequence.current) fail(failure)
    } finally {
      writeInProgress.current = false
      setSaving(false)
    }
  }

  const unread = inbox?.unread ?? '0'
  const hasUnread = unread !== '0'
  return <Popover onOpenChange={open => { if (open) void refresh() }}>
    <PopoverTrigger asChild>
      <Button variant="outline" size="icon" className="relative bg-background" aria-label={hasUnread ? `Notificaciones (${unread} sin leer)` : 'Notificaciones'}>
        <Bell aria-hidden="true" />
        {hasUnread && <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{unread}</span>}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" aria-label="Bandeja de notificaciones" className="w-82">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="panel-heading">Notificaciones</h2>
        <PopoverClose asChild><Button size="sm" variant="muted" onClick={onInbox}>Ver todas</Button></PopoverClose>
      </div>
      {inbox && <p className="mb-2 text-xs text-muted-foreground" aria-live="polite">Sin leer: {unread}</p>}
      {error && <div role="alert" className="mb-2 text-sm">{error} <Button size="sm" variant="ghost" onClick={() => { void refresh() }}>Reintentar</Button></div>}
      {!inbox && !error && <p role="status" className="text-sm">Cargando notificaciones…</p>}
      {inbox?.page.items.length === 0 && <p className="text-sm text-muted-foreground">No tienes avisos pendientes.</p>}
      <ul className="max-h-80 space-y-2 overflow-y-auto" aria-label="Avisos recientes">
        {inbox?.page.items.map(item => <li key={item.id} className="rounded-lg border p-2.5">
          <h3 className="text-sm font-semibold">{notificationLabels[item.type]}</h3>
          {!hidden && <p className="text-xs text-muted-foreground">{notificationDescription(item)}</p>}
          {item.readAt ? <p className="mt-1 text-xs text-muted-foreground">Leída</p> :
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => { void read(item.id) }}>Marcar como leída</Button>}
        </li>)}
      </ul>
    </PopoverContent>
  </Popover>
}
