import { isIsoDate } from '../lib/calendar.ts'

export type AssistantQuestion = { type: 'balance' } | { type: 'summary'; from: string; to: string }

export function summaryDateError(from: string, to: string, today: string) {
  if (!isIsoDate(from) || !isIsoDate(to)) return 'Elige una fecha inicial y una final válidas.'
  if (from > to) return 'La fecha inicial debe ser anterior o igual a la final.'
  if (to > today) return 'La fecha final debe ser hoy o anterior.'
  return ''
}
