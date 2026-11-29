export const integrationSections = {
  dashboard: { label: 'Dashboard', availability: 'pending' },
  movimientos: { label: 'Movimientos', availability: 'pending' },
  asistente: { label: 'Asistente financiero', availability: 'pending' },
  notificaciones: { label: 'Notificaciones', availability: 'ready' },
  'mi-cuenta': { label: 'Mi cuenta', availability: 'ready' },
} as const

export type IntegrationSection = keyof typeof integrationSections

export function resolveIntegrationSection({ pathname, hash }: Pick<Location, 'pathname' | 'hash'>): IntegrationSection | null {
  const section = pathname === '/' ? hash.slice(1).split('?')[0] || 'mi-cuenta' : pathname.replace(/^\/|\/$/g, '')
  return Object.hasOwn(integrationSections, section) ? section as IntegrationSection : null
}
