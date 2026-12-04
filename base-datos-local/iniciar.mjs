// PostgreSQL local para desarrollo (PGlite: PostgreSQL compilado a WebAssembly, sin instalar nada).
// Crea dos bases, una por microservicio, igual que los dos esquemas de Supabase:
//   127.0.0.1:55431  esquema authentication       -> srv-autenticacion
//   127.0.0.1:55432  esquema personal_management  -> srv-gestion
// Los datos se guardan en ./datos y se conservan entre arranques. Los scripts de
// ../parametrization se ejecutan en cada arranque: no borran ni duplican datos.
// "npm run reiniciar" borra ./datos y vuelve a empezar con los datos de ejemplo.
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const carpetaDatos = path.resolve(process.env.DATOS_DIR || path.join(aqui, 'datos'));
const carpetaScripts = path.resolve(aqui, '..', 'parametrization');

const BASES = [
  { nombre: 'authentication', puerto: 55431, script: '01_authentication.sql', servicio: 'srv-autenticacion' },
  { nombre: 'personal_management', puerto: 55432, script: '02_personal_management.sql', servicio: 'srv-gestion' }
];

if (process.argv.includes('--borrar')) {
  fs.rmSync(carpetaDatos, { recursive: true, force: true });
  console.log(`Datos borrados: ${carpetaDatos}`);
}

console.log('Iniciando base de datos local...');
const abiertas = [];
try {
  for (const base of BASES) {
    const dir = path.join(carpetaDatos, base.nombre);
    fs.mkdirSync(dir, { recursive: true });
    const db = await PGlite.create({ dataDir: dir });
    await db.exec(fs.readFileSync(path.join(carpetaScripts, base.script), 'utf8'));
    const servidor = new PGLiteSocketServer({ db, port: base.puerto, host: '127.0.0.1', maxConnections: 20 });
    await servidor.start();
    abiertas.push({ db, servidor });
    console.log(`  ${base.nombre.padEnd(20)} 127.0.0.1:${base.puerto}  (${base.servicio})`);
  }
} catch (error) {
  console.error('No se pudo iniciar la base de datos local:', error.message);
  if (error.code === 'EADDRINUSE') console.error('El puerto ya está en uso: ¿ya hay otra base local abierta?');
  process.exit(1);
}
console.log(`Base de datos local lista. Datos en ${carpetaDatos}. Ctrl+C para detenerla.`);

let cerrando = false;
async function cerrar() {
  if (cerrando) return;
  cerrando = true;
  console.log('Cerrando la base de datos local...');
  for (const { db, servidor } of abiertas) {
    await servidor.stop().catch(() => {});
    await db.close().catch(() => {});
  }
  process.exit(0);
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
process.on('SIGHUP', cerrar);
