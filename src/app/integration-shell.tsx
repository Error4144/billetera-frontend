import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { ArrowLeftRight, Bell, LayoutGrid, Settings, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MobileNavigation, NavigationSidebar } from '@/features/dashboard/navigation'
import { IntegrationAssistant } from './integration-assistant'
import { IntegrationDashboard, IntegrationMovements } from './integration-finance'
import { integrationSections, resolveIntegrationSection, type IntegrationSection } from './integration-navigation'

const icons = { dashboard: LayoutGrid, movimientos: ArrowLeftRight, asistente: Sparkles, notificaciones: Bell, 'mi-cuenta': Settings }
const ids = Object.keys(integrationSections) as IntegrationSection[]
const groups = [{ title: 'Principal', items: ids.map(id => ({ id, label: integrationSections[id].label, icon: icons[id] })) }]
const pendingFinance = { status: 'pending' } as const

type IntegrationShellProps = {
  account: ReactNode
  notifications: ReactNode
  logout: ReactNode
  feedback: ReactNode
  timeZone: string
  services?: {
    dashboard?: ComponentProps<typeof IntegrationDashboard>['state']
    movements?: ComponentProps<typeof IntegrationMovements>['state']
    assistant?: ComponentProps<typeof IntegrationAssistant>['service']
  }
}

function SectionContent({ section, account, notifications, timeZone, services }: Pick<IntegrationShellProps, 'account' | 'notifications' | 'timeZone' | 'services'> & { section: IntegrationSection }) {
  const ready = integrationSections[section].availability === 'ready'
  switch (section) {
    case 'dashboard': return <IntegrationDashboard state={(ready && services?.dashboard) || pendingFinance} />
    case 'movimientos': return <IntegrationMovements state={(ready && services?.movements) || pendingFinance} />
    case 'asistente': return <IntegrationAssistant timeZone={timeZone} service={ready ? services?.assistant : undefined} />
    case 'mi-cuenta': return ready ? account : <p role="status">Mi cuenta no está disponible.</p>
    case 'notificaciones': return ready ? notifications : <p role="status">Notificaciones no está disponible.</p>
  }
}

export function IntegrationShell({ account, notifications, logout, feedback, timeZone, services }: IntegrationShellProps) {
  const [section, setSection] = useState(() => resolveIntegrationSection(window.location))

  useEffect(() => {
    function syncLocation() { setSection(resolveIntegrationSection(window.location)) }
    window.addEventListener('popstate', syncLocation)
    window.addEventListener('hashchange', syncLocation)
    return () => {
      window.removeEventListener('popstate', syncLocation)
      window.removeEventListener('hashchange', syncLocation)
    }
  }, [])

  function navigate(next: IntegrationSection) {
    if (section === next) return
    window.history.pushState(null, '', '/#' + next)
    setSection(next)
  }

  const navigation = { active: section, onNavigate: navigate, groups }
  return <div className="wallet-layout">
    <NavigationSidebar {...navigation} />
    <div className="min-w-0 lg:ml-[var(--sidebar-width)]">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-[73px] max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-7 2xl:px-9">
          <div className="flex min-w-0 items-center gap-2">
            <MobileNavigation {...navigation} />
            <h1 id="integration-title" className="font-display text-base font-extrabold tracking-[-0.02em] sm:text-lg">
              {section ? integrationSections[section].label : 'Sección no disponible'}
            </h1>
          </div>
          {logout}
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-7 2xl:px-9" aria-labelledby="integration-title">
        {feedback}
        {section
          ? <SectionContent section={section} account={account} notifications={notifications} timeZone={timeZone} services={services} />
          : <section className="panel space-y-3 p-5">
            <p role="status" className="text-sm text-muted-foreground">Esta ruta no está habilitada en el modo de integración.</p>
            <Button variant="outline" onClick={() => navigate('mi-cuenta')}>Volver a Mi cuenta</Button>
          </section>}
      </main>
    </div>
  </div>
}
