const demoPages = ['dashboard', 'movimientos', 'cuentas', 'presupuestos', 'compromisos', 'hormiga', 'metas', 'salud', 'asistente', 'configuracion'] as const
const integrationPages = ['dashboard', 'movimientos', 'cuentas', 'mi-cuenta', 'notificaciones', 'asistente'] as const

export type DashboardMode = 'demo' | 'integration'
export type ApplicationPage = typeof demoPages[number] | typeof integrationPages[number]
export type IdentityPage = Extract<ApplicationPage, 'mi-cuenta' | 'notificaciones'>

export function isDashboardPage(page: string, mode: DashboardMode): page is ApplicationPage {
  const pages: readonly string[] = mode === 'integration' ? integrationPages : demoPages
  return pages.includes(page)
}

export function dashboardRoute({ hash, pathname, search }: Pick<Location, 'hash' | 'pathname' | 'search'>, mode: DashboardMode) {
  const path = pathname.slice(1)
  const route = hash.slice(1) || (isDashboardPage(path, mode) ? path + search : '')
  if (mode === 'demo') return route
  return isDashboardPage(route.split('?', 1)[0], mode) ? route : 'dashboard'
}
