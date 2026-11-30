import { defaultPreferences, type UserPreferences } from '@/features/settings/preferences-model'
import type { UserPreferences as IdentityPreferences } from './auth-api'

export function integrationPreferences(identity: IdentityPreferences): UserPreferences {
  return {
    ...defaultPreferences,
    regional: { ...defaultPreferences.regional, timeZone: identity.timeZone },
    detection: {
      ...defaultPreferences.detection,
      maximumAmount: Number(identity.microExpenseMaximumAmount),
      minimumCount: identity.microExpenseMinimumCount,
    },
    assistant: { enabled: false },
  }
}
