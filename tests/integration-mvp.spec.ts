import { expect, test, type Page } from '@playwright/test'

const fixtureAccount = {
  profile: { id: 'test-user', email: 'mvp@example.test', displayName: 'Cuenta de prueba', version: '1', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z' },
  preferences: { currency: 'CLP', timeZone: 'America/Santiago', microExpenseMaximumAmount: '3000', microExpenseMinimumCount: 3, version: '1', updatedAt: '2026-11-01T12:00:00Z' },
}
const sessionCookie = 'mvp_test_session=authorized'
const cookieAttributes = '; Path=/; HttpOnly; SameSite=Lax'
const notification = { id: 'test-alert', type: 'PAGO_VENCIDO', createdAt: '2026-11-01T12:00:00Z', readAt: null, budget: null, commitment: null }

async function mockBff(page: Page, existingSession?: string) {
  if (existingSession) await page.context().addCookies([{ name: 'mvp_test_session', value: 'authorized', url: existingSession, httpOnly: true, sameSite: 'Lax' }])
  const operations: string[] = []
  let profile = fixtureAccount.profile
  let preferences = fixtureAccount.preferences
  let unread = true
  let unavailable = false
  let registered = Boolean(existingSession)

  await page.route('**/graphql', async route => {
    const request = route.request()
    const { operationName, variables } = request.postDataJSON()
    operations.push(operationName)
    expect(request.headers()['x-billetera-request']).toBe('1')
    const signedIn = (await request.headerValue('cookie'))?.includes(sessionCookie) ?? false
    const reply = (data: unknown, cookie?: string) => route.fulfill({ json: { data }, headers: cookie ? { 'set-cookie': cookie + cookieAttributes } : undefined })

    if (operationName === 'Identity') return reply({ viewer: signedIn ? profile : null, userPreferences: signedIn ? preferences : null })
    if (operationName === 'Register') {
      registered = true
      profile = { ...profile, email: variables.email, displayName: variables.displayName }
      return reply({ registerUser: { profile, preferences } })
    }
    if (operationName === 'Login') {
      expect(registered).toBe(true)
      expect(variables.email).toBe(profile.email)
      return reply({ login: { profile, preferences } }, sessionCookie)
    }
    if (operationName === 'Logout') return reply({ logout: true }, 'mvp_test_session=; Max-Age=0')
    if (!signedIn) return route.fulfill({ json: { errors: [{ message: 'Sesión caducada', extensions: { code: 'UNAUTHENTICATED' } }] } })

    if (operationName === 'Profile') {
      profile = { ...profile, displayName: variables.displayName, version: '2' }
      return reply({ updateUserProfile: profile })
    }
    if (operationName === 'Preferences') {
      preferences = { ...preferences, microExpenseMinimumCount: variables.microExpenseMinimumCount, version: '2' }
      return reply({ updateUserPreferences: preferences })
    }
    if (operationName === 'Notifications') {
      if (unavailable) return route.fulfill({ status: 503 })
      const items = variables.unreadOnly && !unread ? [] : [{ ...notification, readAt: unread ? null : notification.createdAt }]
      return reply({ notifications: { items, nextCursor: null }, unreadNotificationCount: unread ? '1' : '0' })
    }
    if (operationName === 'NotificationRules') return reply({ notificationRules: [] })
    if (operationName === 'ReadNotification') {
      expect(variables.id).toBe(notification.id)
      unread = false
      return reply({ markNotificationRead: { ...notification, readAt: notification.createdAt } })
    }
    throw new Error('Operación GraphQL fuera de los contratos existentes: ' + operationName)
  })

  return { operations, setUnavailable(value: boolean) { unavailable = value } }
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' })

test('conserva registro, sesión HttpOnly, perfil, preferencias, notificaciones y logout', async ({ page }) => {
  const bff = await mockBff(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Registrarme' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill(fixtureAccount.profile.displayName)
  await page.getByLabel('Correo electrónico').fill(fixtureAccount.profile.email)
  await page.getByLabel('Contraseña').fill('contraseña solo para pruebas')
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page.getByText('Cuenta creada. Inicia sesión para continuar.')).toBeVisible()
  expect(await page.context().cookies()).toHaveLength(0)
  await page.getByLabel('Contraseña').fill('contraseña solo para pruebas')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Mi cuenta', level: 1 })).toBeVisible()
  expect(await page.context().cookies()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'mvp_test_session', httpOnly: true })]))
  expect(await page.evaluate(() => document.cookie)).not.toContain('mvp_test_session')

  await page.getByLabel('Nombre del perfil').fill('Nombre actualizado')
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect(page.getByText('Perfil guardado.')).toBeVisible()
  await page.getByLabel('Frecuencia mínima mensual').fill('5')
  await page.getByRole('button', { name: 'Guardar preferencias' }).click()
  await expect(page.getByText('Preferencias guardadas.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Nombre del perfil')).toHaveValue('Nombre actualizado')
  await expect(page.getByLabel('Frecuencia mínima mensual')).toHaveValue('5')

  await menu(page).getByRole('button', { name: 'Notificaciones' }).click()
  await expect(page.getByText('Sin leer: 1')).toBeVisible()
  await page.getByRole('button', { name: 'Marcar como leída' }).click()
  await expect(page.getByText('Sin leer: 0')).toBeVisible()
  await page.getByLabel('Solo no leídas').check()
  await expect(page.getByText('No tienes notificaciones sin leer.')).toBeVisible()

  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  await expect(menu(page)).toHaveCount(0)
  expect(await page.context().cookies()).toHaveLength(0)
  expect(bff.operations).toEqual(expect.arrayContaining(['Register', 'Login', 'Profile', 'Preferences', 'Notifications', 'NotificationRules', 'ReadNotification', 'Logout']))
})

test('restringe el menú y las rutas directas, incluido el menú móvil', async ({ page, baseURL }) => {
  await mockBff(page, baseURL!)
  await page.goto('/')
  await expect(menu(page).getByRole('button')).toHaveText(['Dashboard', 'Movimientos', 'Asistente financiero', 'Notificaciones', 'Mi cuenta'])
  await menu(page).getByRole('button', { name: 'Dashboard' }).click()
  await expect(page).toHaveURL(/#dashboard$/)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Mi cuenta', level: 1 })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()

  await page.goto('/presupuestos#dashboard')
  await expect(page.getByRole('heading', { name: 'Sección no disponible', level: 1 })).toBeVisible()
  await page.goto('/#metas')
  await expect(page.getByText('Esta ruta no está habilitada en el modo de integración.')).toBeVisible()
  await page.getByRole('button', { name: 'Volver a Mi cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Mi cuenta', level: 1 })).toBeVisible()

  await page.setViewportSize({ width: 390, height: 840 })
  await page.getByRole('button', { name: 'Abrir menú' }).click()
  await expect(menu(page).getByRole('button')).toHaveText(['Dashboard', 'Movimientos', 'Asistente financiero', 'Notificaciones', 'Mi cuenta'])
  await menu(page).getByRole('button', { name: 'Movimientos' }).click()
  await expect(page.getByRole('heading', { name: 'Movimientos', level: 1 })).toBeVisible()
})

test('finanzas pendientes dejan los montos en blanco y bloquean el alta', async ({ page, baseURL }) => {
  const bff = await mockBff(page, baseURL!)
  await page.goto('/dashboard')
  await expect(page.getByLabel('Monto no disponible')).toHaveCount(3)
  await expect(page.getByText('Integración pendiente con el servicio de Transacciones.')).toBeVisible()
  await expect(page.getByText(/\$\d|Camila Rojas|Datos de demostración|Saldo proyectado/)).toHaveCount(0)
  await menu(page).getByRole('button', { name: 'Movimientos' }).click()
  await expect(page.getByRole('button', { name: 'Registrar movimiento' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Historial de movimientos' })).toBeVisible()
  await expect(page.getByText('Aún no tienes movimientos.')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Exportar CSV' })).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(bff.operations).toEqual(['Identity'])
})

test('asistente valida fechas y bloquea consultas y consentimiento sin servidor', async ({ page, baseURL }) => {
  const bff = await mockBff(page, baseURL!)
  await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'))
  await page.goto('/asistente')
  await expect(page.getByText(/^Datos simulados\./)).toBeVisible()
  const question = page.getByRole('combobox', { name: 'Consulta', exact: true })
  await expect(question).toHaveValue('balance')
  await expect(page.getByRole('button', { name: 'Consultar', exact: true })).toBeDisabled()
  await question.selectOption('summary')
  await page.getByLabel('Fecha inicial').fill('2026-11-20')
  await page.getByLabel('Fecha final').fill('2026-11-10')
  await expect(page.getByRole('alert')).toHaveText('La fecha inicial debe ser anterior o igual a la final.')
  await page.getByLabel('Fecha final').fill('2026-11-25')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Consultar', exact: true })).toBeDisabled()
  const form = page.locator('form')
  await expect(form.locator('input')).toHaveCount(2)
  await expect(form.locator('input[type="date"]')).toHaveCount(2)
  await expect(form.locator('textarea, [contenteditable]')).toHaveCount(0)
  await form.dispatchEvent('submit', { cancelable: true })
  await page.getByRole('button', { name: 'Privacidad y autorización' }).click()
  const consent = page.getByRole('dialog', { name: 'Autorización de IA externa' })
  await expect(consent.getByText(/Autorización desactivada/)).toBeVisible()
  await expect(consent.getByRole('button', { name: 'Autorizar uso de IA' })).toBeDisabled()
  expect(bff.operations).toEqual(['Identity'])
})

test('una caída de notificaciones muestra un error y permite reintentar', async ({ page, baseURL }) => {
  const bff = await mockBff(page, baseURL!)
  bff.setUnavailable(true)
  await page.goto('/notificaciones')
  await expect(page.getByRole('alert')).toContainText('No se pudo conectar con el servicio.')
  await expect(page.getByText(/Sin leer:|Todavía no tienes notificaciones|Datos de demostración/)).toHaveCount(0)
  bff.setUnavailable(false)
  await page.getByRole('button', { name: 'Actualizar notificaciones' }).click()
  await expect(page.getByText('Sin leer: 1')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
