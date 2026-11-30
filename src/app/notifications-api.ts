import { gql, type ApolloClient } from '@apollo/client'

export type NotificationType = 'PRESUPUESTO_UMBRAL' | 'VENCIMIENTO_PROXIMO' | 'PAGO_VENCIDO'
export interface NotificationItem {
  id: string; type: NotificationType; createdAt: string; readAt: string | null
  budget: { budgetId: string; period: string; warningPercentage: number } | null
  commitment: { commitmentId: string; dueDate: string; commitmentType: 'COBRO' | 'PAGO' } | null
}
export interface NotificationRule { type: NotificationType; enabled: boolean; version: string; updatedAt: string | null; warningPercentage: number | null; daysAhead: number | null }
export interface NotificationPage { items: NotificationItem[]; nextCursor: string | null }

export const notificationLabels: Record<NotificationType, string> = {
  PRESUPUESTO_UMBRAL: 'Umbral de presupuesto',
  VENCIMIENTO_PROXIMO: 'Vencimiento próximo',
  PAGO_VENCIDO: 'Pago vencido',
}

export function notificationDescription(item: NotificationItem) {
  if (item.budget) return `Tu presupuesto de ${item.budget.period} alcanzó el ${item.budget.warningPercentage} % de su límite.`
  if (item.commitment) return `${item.commitment.commitmentType === 'PAGO' ? 'Pago' : 'Cobro'} con vencimiento el ${item.commitment.dueDate}.`
  return notificationLabels[item.type]
}

const fields = 'id type createdAt readAt budget { budgetId period warningPercentage } commitment { commitmentId dueDate commitmentType }'
const ruleFields = 'type enabled version updatedAt warningPercentage daysAhead'
const PAGE = gql`query Notifications($cursor: String, $unreadOnly: Boolean!) { notifications(pageSize: 10, cursor: $cursor, unreadOnly: $unreadOnly) { items { ${fields} } nextCursor } unreadNotificationCount }`
const RULES = gql`query NotificationRules { notificationRules { ${ruleFields} } }`
const READ = gql`mutation ReadNotification($id: ID!) { markNotificationRead(id: $id) { ${fields} } }`
const UPDATE = gql`mutation NotificationRule($input: UpdateNotificationRuleInput!) { updateNotificationRule(input: $input) { ${ruleFields} } }`

export function createNotificationsApi(client: ApolloClient) {
  return {
    async page(unreadOnly: boolean, cursor?: string | null) {
      const { data } = await client.query<{ notifications: NotificationPage; unreadNotificationCount: string }>({ query: PAGE, variables: { unreadOnly, cursor }, fetchPolicy: 'no-cache' })
      if (!data) throw new Error('Respuesta incompleta')
      return { page: data.notifications, unread: data.unreadNotificationCount }
    },
    async rules() {
      const { data } = await client.query<{ notificationRules: NotificationRule[] }>({ query: RULES, fetchPolicy: 'no-cache' })
      if (!data) throw new Error('Respuesta incompleta')
      return data.notificationRules
    },
    async read(id: string) {
      const { data } = await client.mutate<{ markNotificationRead: NotificationItem }>({ mutation: READ, variables: { id }, fetchPolicy: 'no-cache' })
      if (!data) throw new Error('Respuesta incompleta')
      return data.markNotificationRead
    },
    async update(value: NotificationRule) {
      const input = { type: value.type, enabled: value.enabled, expectedVersion: value.version,
        ...(value.type === 'PRESUPUESTO_UMBRAL' ? { warningPercentage: value.warningPercentage } : {}),
        ...(value.type === 'VENCIMIENTO_PROXIMO' ? { daysAhead: value.daysAhead } : {}) }
      const { data } = await client.mutate<{ updateNotificationRule: NotificationRule }>({ mutation: UPDATE, variables: { input }, fetchPolicy: 'no-cache' })
      if (!data) throw new Error('Respuesta incompleta')
      return data.updateNotificationRule
    },
  }
}
