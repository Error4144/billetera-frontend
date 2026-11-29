import { useState, type FormEvent } from 'react'
import { ShieldCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { AssistantConsentDialog } from '@/features/assistant/assistant-consent'
import type { FinancialAnalysisConsent } from '@/features/assistant/assistant-model'
import { dateInZone } from '@/lib/calendar'
import { summaryDateError, type AssistantQuestion } from './integration-assistant-model'

type AssistantRun = { status: 'idle' | 'loading' } | { status: 'error'; message: string } | { status: 'ready'; answer: string; providerLabel?: string }
type AssistantService = {
  consent: FinancialAnalysisConsent['preference']
  savingConsent: boolean
  consentError?: string
  onConsent: (preference: 'allowed' | 'revoked') => void
  run: AssistantRun
  onAsk: (question: AssistantQuestion) => void
}

export function IntegrationAssistant({ timeZone, service }: { timeZone: string; service?: AssistantService }) {
  const [type, setType] = useState<AssistantQuestion['type']>('balance')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [consentOpen, setConsentOpen] = useState(false)
  const today = dateInZone(new Date(), timeZone)
  const dateError = type === 'summary' ? summaryDateError(from, to, today) : ''
  const authorized = service?.consent === 'allowed'
  const result = authorized ? service.run : undefined
  const busy = result?.status === 'loading'
  const canAsk = authorized && !service.savingConsent && !busy && !dateError

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!canAsk) return
    service.onAsk(type === 'balance' ? { type } : { type, from, to })
  }

  return <section className="panel max-w-3xl space-y-4 p-5 sm:p-6" aria-labelledby="integration-assistant-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="integration-assistant-title" className="panel-heading flex items-center gap-2.5"><Sparkles className="size-[18px] text-primary" aria-hidden="true" />Consulta financiera</h2>
        <p className="mt-1 text-sm text-muted-foreground">Datos simulados. Las consultas de esta sección usarán datos de ejemplo.</p>
      </div>
      <Button variant="outline" onClick={() => setConsentOpen(true)}><ShieldCheck aria-hidden="true" />Privacidad y autorización</Button>
    </div>
    {service ? !authorized && <p role="status" className="text-sm text-muted-foreground">La autorización de IA externa está desactivada.</p>
      : <p role="status" className="text-sm text-muted-foreground">Integración pendiente con el asistente. La autorización de IA externa está desactivada.</p>}
    <form className="space-y-4" onSubmit={submit} aria-busy={busy}>
      <Field label="Consulta">{id => <Select id={id} value={type} disabled={busy} onChange={event => setType(event.target.value === 'summary' ? 'summary' : 'balance')}>
        <option value="balance">Saldo disponible</option>
        <option value="summary">Resumen financiero por período</option>
      </Select>}</Field>
      {type === 'summary' && <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Fecha inicial">{id => <Input id={id} type="date" max={to || today} value={from} onChange={event => setFrom(event.target.value)} required disabled={busy} />}</Field>
        <Field label="Fecha final" error={from && to ? dateError : undefined}>{(id, attributes) => <Input id={id} type="date" min={from || undefined} max={today} value={to} onChange={event => setTo(event.target.value)} required disabled={busy} {...attributes} />}</Field>
      </div>}
      <Button type="submit" disabled={!canAsk}>Consultar</Button>
    </form>
    {busy && <p role="status">Consultando al asistente…</p>}
    {result?.status === 'error' && <p role="alert" className="text-sm text-danger">{result.message}</p>}
    {result?.status === 'ready' && <div className="space-y-2 rounded-xl border p-4" aria-live="polite">
      <h3 className="font-semibold">Respuesta</h3>
      <p className="text-sm whitespace-pre-wrap wrap-anywhere">{result.answer}</p>
      <p className="text-xs text-muted-foreground">Datos simulados{result.providerLabel && ` · ${result.providerLabel}`}</p>
    </div>}
    {consentOpen && <AssistantConsentDialog description="Autoriza el procesamiento de datos simulados por el proveedor de IA." onClose={() => setConsentOpen(false)}>
      <p className="mt-3 text-sm text-muted-foreground">{service ? authorized ? 'Autorización concedida.' : 'Autorización desactivada.' : 'Autorización desactivada. La confirmación estará disponible cuando el servidor pueda guardar y validar tu decisión.'}</p>
      {service?.consentError && <p role="alert" className="mt-2 text-sm text-danger">{service.consentError}</p>}
      <Button className="mt-4" disabled={!service || service.savingConsent} onClick={() => service?.onConsent(authorized ? 'revoked' : 'allowed')}>
        <ShieldCheck aria-hidden="true" />{authorized ? 'Revocar autorización' : 'Autorizar uso de IA'}
      </Button>
    </AssistantConsentDialog>}
  </section>
}
