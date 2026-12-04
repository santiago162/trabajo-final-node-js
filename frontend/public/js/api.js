// Cliente HTTP de los tres microservicios. Todas las llamadas pasan por pedir(), que
// agrega el token, convierte los errores {error, detalles} en ErrorApi y avisa cuando
// el token ya no sirve (401).

const config = window.CONFIG ?? {
  authUrl: 'http://localhost:3001',
  gestionUrl: 'http://localhost:3000',
  reportesUrl: 'http://localhost:3002'
};

export const servicios = Object.freeze([
  { clave: 'auth', nombre: 'Autenticación', url: config.authUrl },
  { clave: 'gestion', nombre: 'Gestión', url: config.gestionUrl },
  { clave: 'reportes', nombre: 'Reportes', url: config.reportesUrl }
]);

const nombrePorUrl = new Map(servicios.map((s) => [s.url, s.nombre]));

export class ErrorApi extends Error {
  constructor(estado, mensaje, detalles = []) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.estado = estado;
    this.detalles = Array.isArray(detalles) ? detalles : [];
  }
}

let obtenerToken = () => null;
let alNoAutorizado = () => {};

export function configurarApi(opciones) {
  obtenerToken = opciones.obtenerToken ?? obtenerToken;
  alNoAutorizado = opciones.alNoAutorizado ?? alNoAutorizado;
}

async function pedir(base, ruta, { metodo = 'GET', cuerpo, conToken = true, archivo = false } = {}) {
  const token = conToken ? obtenerToken() : null;
  const encabezados = { Accept: archivo ? 'application/pdf, application/json' : 'application/json' };
  if (cuerpo !== undefined) encabezados['Content-Type'] = 'application/json';
  if (token) encabezados.Authorization = `Bearer ${token}`;

  let respuesta;
  try {
    respuesta = await fetch(base + ruta, {
      method: metodo,
      headers: encabezados,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      cache: 'no-store'
    });
  } catch {
    throw new ErrorApi(0, `No hay conexión con el servicio de ${nombrePorUrl.get(base) ?? 'la API'}. Revise que esté encendido.`);
  }

  if (respuesta.ok) {
    if (archivo) return { contenido: await respuesta.blob(), nombre: nombreDeArchivo(respuesta) };
    if (respuesta.status === 204) return null;
    return respuesta.json();
  }

  let datos = {};
  try {
    datos = await respuesta.json();
  } catch {
    /* respuesta sin JSON */
  }
  const error = new ErrorApi(
    respuesta.status,
    datos.error || `El servicio de ${nombrePorUrl.get(base) ?? 'la API'} respondió con el error ${respuesta.status}.`,
    datos.detalles
  );
  // Un 401 con token significa que la sesión ya no es válida
  if (respuesta.status === 401 && token) alNoAutorizado(error.message);
  throw error;
}

function nombreDeArchivo(respuesta) {
  const disposicion = respuesta.headers.get('Content-Disposition') || '';
  const encontrado = /filename="?([^";]+)"?/i.exec(disposicion);
  if (encontrado) return encontrado[1];
  // El navegador no siempre deja leer ese encabezado: se arma el mismo nombre
  const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  return `reporte_personas_${fecha}.pdf`;
}

const id = (valor) => encodeURIComponent(String(valor));

export const api = {
  auth: {
    registro: (datos) => pedir(config.authUrl, '/api/auth/registro', { metodo: 'POST', cuerpo: datos, conToken: false }),
    verificar: (datos) => pedir(config.authUrl, '/api/auth/verificar', { metodo: 'POST', cuerpo: datos, conToken: false }),
    reenviar: (datos) => pedir(config.authUrl, '/api/auth/reenviar-verificacion', { metodo: 'POST', cuerpo: datos, conToken: false }),
    login: (datos) => pedir(config.authUrl, '/api/auth/login', { metodo: 'POST', cuerpo: datos, conToken: false }),
    canjear: (codigo) => pedir(config.authUrl, '/api/auth/oauth/token', { metodo: 'POST', cuerpo: { codigo }, conToken: false }),
    perfil: () => pedir(config.authUrl, '/api/auth/perfil'),
    urlProveedor: (proveedor) => `${config.authUrl}/api/auth/${proveedor}`
  },

  usuarios: {
    listar: () => pedir(config.gestionUrl, '/api/usuarios'),
    obtener: (usuarioId) => pedir(config.gestionUrl, `/api/usuarios/${id(usuarioId)}`),
    crear: (datos) => pedir(config.gestionUrl, '/api/usuarios', { metodo: 'POST', cuerpo: datos }),
    actualizar: (usuarioId, datos) => pedir(config.gestionUrl, `/api/usuarios/${id(usuarioId)}`, { metodo: 'PUT', cuerpo: datos }),
    eliminar: (usuarioId) => pedir(config.gestionUrl, `/api/usuarios/${id(usuarioId)}`, { metodo: 'DELETE' })
  },

  telefonos: {
    crear: (datos) => pedir(config.gestionUrl, '/api/telefonos', { metodo: 'POST', cuerpo: datos }),
    actualizar: (telefonoId, datos) => pedir(config.gestionUrl, `/api/telefonos/${id(telefonoId)}`, { metodo: 'PUT', cuerpo: datos }),
    eliminar: (telefonoId) => pedir(config.gestionUrl, `/api/telefonos/${id(telefonoId)}`, { metodo: 'DELETE' })
  },

  redes: {
    listar: () => pedir(config.gestionUrl, '/api/redes-sociales'),
    crear: (datos) => pedir(config.gestionUrl, '/api/redes-sociales', { metodo: 'POST', cuerpo: datos }),
    actualizar: (redId, datos) => pedir(config.gestionUrl, `/api/redes-sociales/${id(redId)}`, { metodo: 'PUT', cuerpo: datos }),
    eliminar: (redId) => pedir(config.gestionUrl, `/api/redes-sociales/${id(redId)}`, { metodo: 'DELETE' })
  },

  perfiles: {
    crear: (datos) => pedir(config.gestionUrl, '/api/perfiles-sociales', { metodo: 'POST', cuerpo: datos }),
    actualizar: (redId, usuarioId, datos) =>
      pedir(config.gestionUrl, `/api/perfiles-sociales/${id(redId)}/${id(usuarioId)}`, { metodo: 'PUT', cuerpo: datos }),
    eliminar: (redId, usuarioId) =>
      pedir(config.gestionUrl, `/api/perfiles-sociales/${id(redId)}/${id(usuarioId)}`, { metodo: 'DELETE' })
  },

  reportes: {
    personas: () => pedir(config.reportesUrl, '/api/reportes/personas', { archivo: true })
  },

  // GET /salud de un servicio: true si responde bien
  async salud(url) {
    try {
      const respuesta = await fetch(`${url}/salud`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      return respuesta.ok;
    } catch {
      return false;
    }
  }
};
