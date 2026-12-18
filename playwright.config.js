// Configuración de las pruebas de pantalla (Playwright). Corren en un celular de 390 px de ancho.
const { defineConfig } = require('@playwright/test');

// Puerto poco usado: el 8080 lo suelen ocupar otros programas (por ejemplo AutoCAD).
const PUERTO = Number(process.env.PUERTO) || 5181;

module.exports = defineConfig({
  testDir: 'tests/pantalla',
  timeout: 30000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:' + PUERTO,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    // En Windows usa Microsoft Edge, que ya está instalado. En GitHub usa Chromium.
    channel: process.env.CI ? undefined : 'msedge',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'node tests/pantalla/servidor.js',
    url: 'http://localhost:' + PUERTO + '/index.html',
    reuseExistingServer: !process.env.CI
  }
});
