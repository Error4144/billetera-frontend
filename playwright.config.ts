import { defineConfig } from '@playwright/test'

const integrationTests = /integration-mvp\.spec\.ts$/
const servers = [
  { mode: 'demo', port: 4174 },
  { mode: 'integration', port: 4175 },
] as const
const address = (port: number) => `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests',
  workers: 1,
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1440, height: 960 },
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'demo', testIgnore: integrationTests, use: { baseURL: address(servers[0].port) } },
    { name: 'integration', testMatch: integrationTests, use: { baseURL: address(servers[1].port) } },
  ],
  webServer: servers.map(({ mode, port }) => ({
    command: `node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`,
    env: { VITE_DATA_MODE: mode },
    url: address(port),
  })),
})
