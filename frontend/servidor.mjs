// Servidor del frontend: entrega los archivos de public/ y el archivo /config.js con las
// direcciones de los tres microservicios. No usa dependencias (solo Node).
//
//   node servidor.mjs            -> http://localhost:4000
//
// Variables de entorno (opcionales):
//   PORT          puerto del frontend (por defecto 4000)
//   AUTH_URL      srv-autenticacion (por defecto http://localhost:3001)
//   GESTION_URL   srv-gestion       (por defecto http://localhost:3000)
//   REPORTES_URL  srv-reportes      (por defecto http://localhost:3002)

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const carpetaPublica = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'public');
const puerto = Number(process.env.PORT) || 4000;

function leerUrl(variable, porDefecto) {
  const valor = (process.env[variable] || porDefecto).trim().replace(/\/+$/, '');
  try {
    const url = new URL(valor);
    if (!/^https?:$/.test(url.protocol)) throw new Error();
    return valor;
  } catch {
    console.error(`La variable ${variable} no es una dirección válida: "${valor}". Use por ejemplo http://localhost:3001`);
    process.exit(1);
  }
}

const config = Object.freeze({
  authUrl: leerUrl('AUTH_URL', 'http://localhost:3001'),
  gestionUrl: leerUrl('GESTION_URL', 'http://localhost:3000'),
  reportesUrl: leerUrl('REPORTES_URL', 'http://localhost:3002')
});

const origenesApi = [...new Set(Object.values(config).map((url) => new URL(url).origin))].join(' ');

// La página solo puede ejecutar sus propios scripts y conectarse a los tres servicios
const encabezadosSeguridad = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data:",
    `connect-src 'self' ${origenesApi}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'"
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  // El código de Google/Facebook llega en la URL: no se envía a otros sitios
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache'
};

const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

function responder(res, estado, cuerpo, tipo, esHead) {
  res.writeHead(estado, { ...encabezadosSeguridad, 'Content-Type': tipo, 'Content-Length': Buffer.byteLength(cuerpo) });
  res.end(esHead ? undefined : cuerpo);
}

async function archivoExiste(ruta) {
  try {
    return (await stat(ruta)).isFile();
  } catch {
    return false;
  }
}

const servidor = createServer(async (req, res) => {
  const esHead = req.method === 'HEAD';
  if (req.method !== 'GET' && !esHead) {
    res.setHeader('Allow', 'GET, HEAD');
    return responder(res, 405, 'Método no permitido', 'text/plain; charset=utf-8', esHead);
  }

  let ruta;
  try {
    ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return responder(res, 400, 'Dirección inválida', 'text/plain; charset=utf-8', esHead);
  }

  if (ruta === '/config.js') {
    return responder(res, 200, `window.CONFIG = Object.freeze(${JSON.stringify(config)});\n`, tipos['.js'], esHead);
  }

  // Nunca se sale de public/ (protección contra rutas con ../)
  let archivo = path.resolve(carpetaPublica, '.' + (ruta.endsWith('/') ? ruta + 'index.html' : ruta));
  if (archivo !== carpetaPublica && !archivo.startsWith(carpetaPublica + path.sep)) {
    return responder(res, 404, 'No encontrado', 'text/plain; charset=utf-8', esHead);
  }
  if (!(await archivoExiste(archivo))) {
    // Rutas sin extensión vuelven a la página principal
    if (path.extname(archivo)) return responder(res, 404, 'No encontrado', 'text/plain; charset=utf-8', esHead);
    archivo = path.join(carpetaPublica, 'index.html');
  }

  try {
    const contenido = await readFile(archivo);
    res.writeHead(200, {
      ...encabezadosSeguridad,
      'Content-Type': tipos[path.extname(archivo).toLowerCase()] || 'application/octet-stream',
      'Content-Length': contenido.length
    });
    res.end(esHead ? undefined : contenido);
  } catch (error) {
    console.error('No se pudo leer', archivo, error.message);
    responder(res, 500, 'Error del servidor', 'text/plain; charset=utf-8', esHead);
  }
});

servidor.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`El puerto ${puerto} ya está en uso. Cierre el otro programa o use otro puerto (PORT=4001).`);
  } else {
    console.error('No se pudo iniciar el frontend:', error.message);
  }
  process.exit(1);
});

console.log('Iniciando frontend...');
servidor.listen(puerto, () => {
  console.log(`Frontend listo en http://localhost:${puerto}`);
  console.log(`  srv-autenticacion: ${config.authUrl}`);
  console.log(`  srv-gestion:       ${config.gestionUrl}`);
  console.log(`  srv-reportes:      ${config.reportesUrl}`);
});

for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(senal, () => {
    servidor.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}
