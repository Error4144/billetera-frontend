import { useCallback, useEffect, useRef, useState } from 'react'
import { gql, type ApolloClient } from '@apollo/client'
import { CombinedGraphQLErrors } from '@apollo/client/errors'
import { Button } from '@/components/ui/button'
import { identityError, sessionExpired } from './auth-api'

type Preset = 'BALANCE' | 'SUMMARY'
type Consent = { granted: boolean; version: string }
type Answer = { answer: string; provider: 'GEMINI'; simulated: boolean }
const CONSENT = gql`query AssistantConsent { assistantConsent { granted version } }`
const SET_CONSENT = gql`mutation SetAssistantConsent($granted: Boolean!, $version: String!) {
  setAssistantConsent(granted: $granted, expectedVersion: $version) { granted version }
}`
const QUERY = gql`mutation QueryAssistant($preset: AssistantPreset!) { queryAssistant(preset: $preset) { answer provider simulated } }`

export default function AssistantPanel({ client, onExpired }: { client: ApolloClient; onExpired: () => void }) {
  const [consent, setConsent] = useState<Consent | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState('')
  const revision = useRef(0)
  const nextRequest = useCallback(() => ++revision.current, [])

  useEffect(() => {
    const request = nextRequest()
    void client.query<{ assistantConsent: Consent }>({ query: CONSENT, fetchPolicy: 'no-cache' }).then(({ data }) => {
      if (revision.current !== request) return
      if (!data?.assistantConsent) throw new Error('Respuesta incompleta')
      setConsent(data.assistantConsent)
      setError('')
    }).catch(failure => {
      if (revision.current !== request) return
      if (sessionExpired(failure)) onExpired()
      else setError(identityError(failure))
    }).finally(() => { if (revision.current === request) setLoading(false) })
    return () => { nextRequest() }
  }, [client, onExpired, attempt, nextRequest])

  async function changeConsent(granted: boolean) {
    if (!consent || saving) return
    const request = nextRequest()
    setSaving(true)
    setPending(false)
    setAnswer(null)
    setError('')
    try {
      const { data } = await client.mutate<{ setAssistantConsent: Consent }>({
        mutation: SET_CONSENT, variables: { granted, version: consent.version }, fetchPolicy: 'no-cache',
      })
      if (revision.current !== request) return
      if (!data?.setAssistantConsent) throw new Error('Respuesta incompleta')
      setConsent(data.setAssistantConsent)
    } catch (failure) {
      if (revision.current !== request) return
      setConsent(null)
      if (sessionExpired(failure)) onExpired()
      else setError(identityError(failure))
    } finally { if (revision.current === request) setSaving(false) }
  }

  async function ask(preset: Preset) {
    if (!consent?.granted || pending || saving) return
    const request = nextRequest()
    setPending(true)
    setAnswer(null)
    setError('')
    try {
      const { data } = await client.mutate<{ queryAssistant: Answer }>({ mutation: QUERY, variables: { preset }, fetchPolicy: 'no-cache' })
      if (revision.current !== request) return
      if (data?.queryAssistant?.provider !== 'GEMINI' || data.queryAssistant.simulated !== true) {
        setError('El asistente devolvió una respuesta incompleta.')
        return
      }
      setAnswer(data.queryAssistant)
    } catch (failure) {
      if (revision.current !== request) return
      if (CombinedGraphQLErrors.is(failure) && failure.errors.some(item => item.extensions?.code === 'ASSISTANT_CONSENT_REQUIRED')) setConsent(null)
      if (sessionExpired(failure)) onExpired()
      else setError(identityError(failure))
    } finally { if (revision.current === request) setPending(false) }
  }

  return <main id="asistente" className="dashboard-anchor mx-auto max-w-[1600px] px-4 pt-5 pb-8 sm:px-7 sm:pt-7 2xl:px-9" aria-labelledby="assistant-title">
    <h1 id="assistant-title" tabIndex={-1} className="font-display text-2xl font-extrabold outline-none">Asistente</h1>
    <section className="panel mt-4 space-y-4 p-4" aria-label="Consultas del asistente">
      <span className="inline-block rounded-md bg-secondary px-2 py-1 text-xs font-semibold">Datos simulados</span>
      <p className="text-sm text-muted-foreground">Al autorizar el asistente, Gemini recibe la consulta elegida y cifras de ejemplo. Puedes revocar el permiso aquí en cualquier momento.</p>
      {loading && <p role="status" className="text-sm">Consultando el permiso…</p>}
      {error && <p role="alert" className="text-sm text-danger wrap-anywhere">{error}</p>}
      {!loading && !consent && <Button variant="outline" onClick={() => { setLoading(true); setError(''); setAttempt(value => value + 1) }}>Volver a consultar el permiso</Button>}
      {consent && <>
        <p role="status" className="text-sm">{consent.granted ? 'Permiso activo' : consent.version === '0' ? 'Permiso pendiente' : 'Permiso revocado'}</p>
        <Button variant="outline" disabled={saving} onClick={() => { void changeConsent(!consent.granted) }}>
          {saving ? 'Guardando…' : consent.granted ? 'Revocar permiso' : 'Autorizar Gemini'}
        </Button>
        {consent.granted && <div className="flex flex-wrap gap-2">
          <Button disabled={pending || saving} onClick={() => { void ask('BALANCE') }}>Consultar saldo</Button>
          <Button disabled={pending || saving} onClick={() => { void ask('SUMMARY') }}>Resumen financiero</Button>
        </div>}
      </>}
      {pending && <p role="status" className="text-sm">Consultando a Gemini…</p>}
      {answer && <section className="space-y-2 rounded-lg border border-border p-4" aria-label="Respuesta del asistente">
        <p className="text-sm font-semibold">Gemini · Datos simulados</p>
        <p className="text-sm wrap-anywhere">{answer.answer}</p>
      </section>}
    </section>
  </main>
}
