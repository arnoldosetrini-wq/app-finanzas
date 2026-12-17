// Configuración de las pruebas de pantalla (Playwright). Corren en un celular de 390 px de ancho.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/pantalla',
  timeout: 30000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8080',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    // En Windows usa Microsoft Edge, que ya está instalado. En GitHub usa Chromium.
    channel: process.env.CI ? undefined : 'msedge',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'node tests/pantalla/servidor.js',
    url: 'http://localhost:8080/index.html',
    reuseExistingServer: !process.env.CI
  }
});
