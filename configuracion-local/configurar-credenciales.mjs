// Asistente para completar las credenciales de srv-autenticacion/.env (EmailJS, Google y
// Facebook). Usted pega cada valor: los secretos se ocultan con asteriscos y nunca se
// muestran en pantalla. Enter sin escribir nada conserva el valor actual.
// Uso: node configurar-credenciales.mjs [--archivo ruta/al/.env]
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const indice = process.argv.indexOf('--archivo');
const archivo = path.resolve(indice > 0 ? process.argv[indice + 1] : path.join(aqui, '..', 'srv-autenticacion', '.env'));

const advertir = (condicion, mensaje) => (condicion ? null : mensaje);
const GRUPOS = [
  {
    titulo: 'EmailJS (correo de verificación)',
    donde: 'https://dashboard.emailjs.com',
    campos: [
      { clave: 'EMAILJS_SERVICE_ID', nombre: 'Service ID', ayuda: 'Email Services > su servicio', validar: (v) => advertir(/^[\w-]{3,}$/.test(v), 'Suele verse como service_xxxxxxx') },
      { clave: 'EMAILJS_TEMPLATE_ID', nombre: 'Template ID', ayuda: 'Email Templates > su plantilla > Settings', validar: (v) => advertir(/^[\w-]{3,}$/.test(v), 'Suele verse como template_xxxxxxx') },
      { clave: 'EMAILJS_PUBLIC_KEY', nombre: 'Public Key', ayuda: 'Account > General > API keys', validar: (v) => advertir(/^[\w-]{8,}$/.test(v), 'La Public Key tiene letras, números, - o _') },
      { clave: 'EMAILJS_PRIVATE_KEY', nombre: 'Private Key', ayuda: 'Account > General > API keys', secreto: true, validar: (v) => advertir(/^[\w-]{8,}$/.test(v), 'La Private Key tiene letras, números, - o _') }
    ]
  },
  {
    titulo: 'Google (OAuth 2.0)',
    donde: 'https://console.cloud.google.com/apis/credentials',
    campos: [
      { clave: 'GOOGLE_CLIENT_ID', nombre: 'ID de cliente', ayuda: 'Credenciales > ID de cliente de OAuth (aplicación web)', validar: (v) => advertir(v.endsWith('.apps.googleusercontent.com'), 'Debe terminar en .apps.googleusercontent.com') },
      { clave: 'GOOGLE_CLIENT_SECRET', nombre: 'Secreto del cliente', ayuda: 'Mismo cliente OAuth', secreto: true, validar: (v) => advertir(/^GOCSPX-[\w-]+$/.test(v), 'Los secretos de Google suelen empezar por GOCSPX-') }
    ]
  },
  {
    titulo: 'Facebook (OAuth 2.0)',
    donde: 'https://developers.facebook.com/apps',
    campos: [
      { clave: 'FACEBOOK_APP_ID', nombre: 'Identificador de la app', ayuda: 'Configuración de la app > Básica', validar: (v) => advertir(/^\d{8,20}$/.test(v), 'El identificador de la app son solo números') },
      { clave: 'FACEBOOK_APP_SECRET', nombre: 'Clave secreta de la app', ayuda: 'Configuración de la app > Básica > Mostrar', secreto: true, validar: (v) => advertir(/^[a-f0-9]{32}$/i.test(v), 'La clave secreta tiene 32 caracteres (0-9, a-f)') }
    ]
  }
];

// ------------------------------------------------------------------ lectura del teclado
let lineas;
function leerLineaSinTerminal(texto) {
  process.stdout.write(texto);
  lineas ??= readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
  return lineas.next().then(({ value, done }) => {
    process.stdout.write('\n');
    return done ? '' : value;
  });
}

function preguntar(texto, { secreto = false } = {}) {
  if (!process.stdin.isTTY) return leerLineaSinTerminal(texto).then((v) => v.trim());
  return new Promise((resolver) => {
    process.stdout.write(texto);
    let valor = '';
    process.stdin.setRawMode(true);
    process.stdin.setEncoding('utf8');
    process.stdin.resume();
    const alEscribir = (trozo) => {
      for (const c of trozo) {
        if (c === '\r' || c === '\n') return terminar();
        if (c === '\u0003') {
          process.stdin.setRawMode(false);
          process.stdout.write('\nCancelado: no se guardó ningún cambio.\n');
          process.exit(1);
        }
        if (c === '\u007f' || c === '\b') {
          if (valor.length) {
            valor = valor.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (c === '\u001b') break; // flechas y otras teclas especiales: se ignoran
        if (c < ' ') continue;
        valor += c;
        process.stdout.write(secreto ? '*' : c);
      }
    };
    const terminar = () => {
      process.stdin.off('data', alEscribir);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
      resolver(valor.trim());
    };
    process.stdin.on('data', alEscribir);
  });
}

// ------------------------------------------------------------------ archivo .env
if (!fs.existsSync(archivo)) {
  console.error(`No existe ${archivo}. Copie .env.example como .env en srv-autenticacion.`);
  process.exit(1);
}
let texto = fs.readFileSync(archivo, 'utf8');
const leer = (clave) => texto.match(new RegExp(`^${clave}=(.*)$`, 'm'))?.[1].trim() ?? '';
const escribir = (clave, valor) => {
  const re = new RegExp(`^${clave}=.*$`, 'm');
  texto = re.test(texto) ? texto.replace(re, () => `${clave}=${valor}`) : `${texto.trimEnd()}\n${clave}=${valor}\n`;
};
const mostrar = (campo, valor) => (!valor ? 'vacío' : campo.secreto ? `configurado (${valor.length} caracteres)` : valor);

console.log('\nCredenciales de srv-autenticacion');
console.log(`Archivo: ${archivo}`);
console.log('Pegue cada valor y presione Enter. Enter sin escribir nada conserva el valor actual.');
console.log('Los secretos se muestran como asteriscos. Ctrl+C cancela sin guardar.\n');

let cambios = 0;
for (const grupo of GRUPOS) {
  console.log(`=== ${grupo.titulo}  ·  ${grupo.donde}`);
  for (const campo of grupo.campos) {
    const actual = leer(campo.clave);
    console.log(`  ${campo.nombre} (${campo.ayuda}) · actual: ${mostrar(campo, actual)}`);
    for (;;) {
      const valor = (await preguntar(`  ${campo.clave}: `, { secreto: campo.secreto })).replace(/^["']|["']$/g, '');
      if (!valor) break;
      if (/\s/.test(valor)) {
        console.log('  ! El valor no puede tener espacios. Escríbalo de nuevo.');
        continue;
      }
      const aviso = campo.validar(valor);
      if (aviso) {
        const respuesta = await preguntar(`  ! ${aviso}. ¿Guardarlo igual? (s = sí, Enter = escribirlo de nuevo): `);
        if (respuesta.toLowerCase() !== 's') continue;
      }
      if (valor !== actual) {
        escribir(campo.clave, valor);
        cambios += 1;
      }
      break;
    }
  }
  console.log('');
}

// EmailJS solo se activa cuando están los cuatro datos; si no, el código sale en la terminal
const emailjsCompleto = GRUPOS[0].campos.every((c) => leer(c.clave));
const proveedorAnterior = leer('EMAIL_PROVEEDOR');
escribir('EMAIL_PROVEEDOR', emailjsCompleto ? 'emailjs' : 'consola');
if (leer('EMAIL_PROVEEDOR') !== proveedorAnterior) cambios += 1;

if (cambios) fs.writeFileSync(archivo, texto);

const urlPublica = (leer('PUBLIC_URL') || 'http://localhost:3001').replace(/\/+$/, '');
const estado = (claves) => (claves.every((c) => leer(c)) ? 'LISTO' : 'falta');
console.log(cambios ? `Se guardaron los cambios en ${archivo}` : 'No hubo cambios.');
console.log('\nEstado:');
console.log(`  EmailJS   ${estado(GRUPOS[0].campos.map((c) => c.clave))}  (correo: ${leer('EMAIL_PROVEEDOR')})`);
console.log(`  Google    ${estado(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'])}`);
console.log(`  Facebook  ${estado(['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET'])}`);
console.log('\nDirecciones de retorno que debe registrar en cada proveedor:');
console.log(`  Google:   ${urlPublica}/api/auth/google/callback`);
console.log(`  Facebook: ${urlPublica}/api/auth/facebook/callback`);
console.log('\nsrv-autenticacion se reinicia solo al guardar el .env si está corriendo con la tarea "Iniciar todo".');
