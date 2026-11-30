import type { ApolloClient } from '@apollo/client'
import { createDemoSources, type DashboardSources } from './demo-sources'
import { createFinanceRepository } from './finance-api'
import type { Identity } from './auth-api'

// Fuentes del tablero en modo integración: los datos financieros vienen de
// ms-transacciones (vía BFF) y el perfil es el de la sesión real. Análisis con IA,
// salud financiera y avisos internos siguen calculándose en el navegador.
export function createIntegrationSources(client: ApolloClient, identity: Identity, onSessionExpired: () => void): DashboardSources {
  const base = createDemoSources()
  const profile = { id: identity.profile.id, name: identity.profile.displayName, email: identity.profile.email }
  return {
    ...base,
    // El perfil real se muestra en todo el tablero; se edita en "Mi cuenta y avisos".
    settings: {
      ...base.settings,
      profile: async () => profile,
      updateProfile: async () => { throw new Error('Edita tu nombre en "Mi cuenta y avisos".') },
    },
    financial: createFinanceRepository(client, identity.profile.id, identity.preferences.timeZone, onSessionExpired),
    settingsSnapshot: {
      ...base.settingsSnapshot,
      profile,
    },
  }
}
