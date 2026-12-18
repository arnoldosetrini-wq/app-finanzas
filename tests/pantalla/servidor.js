// Servidor estático mínimo para las pruebas de pantalla. No tiene dependencias.
// Sirve la carpeta del proyecto en http://localhost:5181 (o el de PUERTO). El modo sin conexión
// necesita http o https, por eso las pruebas no abren los archivos directamente.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..', '..');
const PUERTO = Number(process.env.PUERTO) || 5181;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const archivo = path.normalize(path.join(RAIZ, rel));
  if (!archivo.startsWith(RAIZ)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(archivo, (err, datos) => {
    if (err) {
      res.writeHead(404);
      return res.end('No encontrado');
    }
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(datos);
  });
});

servidor.listen(PUERTO, () => {
  console.log('Sirviendo ' + RAIZ + ' en http://localhost:' + PUERTO);
});
