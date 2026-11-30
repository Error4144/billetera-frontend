import { dateInZone } from '@/lib/calendar'

let financialTimeZone = 'America/Santiago'
export let today = dateInZone(new Date(), financialTimeZone)

export function refreshFinancialDate(timeZone = financialTimeZone) {
  financialTimeZone = timeZone
  today = dateInZone(new Date(), financialTimeZone)
  return today
}

export function monthAt(offset: number) {
  const instant = new Date(`${today.slice(0, 7)}-01T12:00:00Z`)
  instant.setUTCMonth(instant.getUTCMonth() + offset)
  return instant.toISOString().slice(0, 7)
}
