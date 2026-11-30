// Memory only: no financial payload or credential is persisted in the browser.
export type MovementWriteState = 'preparing' | 'sending' | 'confirmed' | 'uncertain' | 'rejected' | 'refresh-pending' | 'completed'

export class MovementWriteError extends Error {
  readonly state: 'uncertain' | 'rejected' | 'refresh-pending'
  constructor(message: string, state: 'uncertain' | 'rejected' | 'refresh-pending') {
    super(message)
    this.name = 'MovementWriteError'
    this.state = state
  }
}

export function createMovementWriter<T>(
  write: (input: Record<string, unknown>, key: string) => Promise<unknown>,
  read: () => Promise<T>,
  rejection: (error: unknown) => string | undefined,
  newKey: () => string = () => crypto.randomUUID(),
) {
  let state: MovementWriteState = 'preparing'
  let pending: { input: Record<string, unknown>; canonical: string; key: string; confirmed: boolean } | undefined
  let busy = false
  return {
    get state() { return state },
    async save(input: Record<string, unknown>): Promise<T> {
      if (busy) throw new MovementWriteError('La operación ya se está enviando.', 'uncertain')
      const canonical = JSON.stringify(input)
      if (pending && canonical !== pending.canonical) {
        throw new MovementWriteError('Resuelve la operación pendiente antes de cambiar su contenido.', pending.confirmed ? 'refresh-pending' : 'uncertain')
      }
      pending ??= { input: structuredClone(input), canonical, key: newKey(), confirmed: false }
      const intent = pending
      const wasUncertain = state === 'uncertain'
      busy = true
      try {
        if (!intent.confirmed) {
          state = 'sending'
          try { await write(intent.input, intent.key) } catch (error) {
            const reason = rejection(error)
            if (reason && !wasUncertain) {
              state = 'rejected'
              pending = undefined
              throw new MovementWriteError(reason, 'rejected')
            }
            state = 'uncertain'
            throw new MovementWriteError('No se pudo confirmar el resultado. Reintenta la misma operación para verificarla; no registres otra.', 'uncertain')
          }
          intent.confirmed = true
          state = 'confirmed'
        }
        try {
          const result = await read()
          state = 'completed'
          pending = undefined
          return result
        } catch {
          state = 'refresh-pending'
          throw new MovementWriteError('Movimiento guardado. La actualización de datos está pendiente.', 'refresh-pending')
        }
      } finally { busy = false }
    },
  }
}
