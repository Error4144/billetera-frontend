import { expect, test } from '@playwright/test'

test('la demo abre una ruta avanzada y conserva el alta local', async ({ page }) => {
  const graphql: string[] = []
  page.on('request', request => { if (new URL(request.url()).pathname === '/graphql') graphql.push(request.url()) })
  await page.goto('/#presupuestos')
  const menu = page.getByRole('navigation', { name: 'Navegación principal' })
  await expect(menu.getByRole('button', { name: 'Presupuestos', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(menu.getByRole('button', { name: 'Metas de ahorro' })).toBeVisible()
  await expect(menu.getByRole('button', { name: 'Salud financiera' })).toBeVisible()
  await page.getByRole('button', { name: 'Registrar movimiento', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Registrar movimiento' }).getByRole('button', { name: 'Transferencia' })).toBeEnabled()
  expect(graphql).toEqual([])
})
