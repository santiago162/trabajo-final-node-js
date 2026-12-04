// Interfaz de Gestión de Personal: acceso (correo, Google, Facebook), personas con sus
// teléfonos y perfiles sociales, catálogo de redes sociales, cuenta y reporte PDF.
// Todo el contenido se arma con createElement/textContent (nunca innerHTML) para que
// ningún dato guardado pueda inyectar código en la página.

import { api, servicios, configurarApi } from './api.js';

const CLAVE_SESION = 'gestion-personal.sesion';
const TIPOS_TELEFONO = ['Celular', 'Fijo', 'Trabajo', 'Otro'];
const NOMBRES_PROVEEDOR = { correo: 'Correo y contraseña', google: 'Google', facebook: 'Facebook' };
const comparador = new Intl.Collator('es', { sensitivity: 'base' });

const estado = {
  sesion: null,
  personas: [],
  redes: [],
  busqueda: '',
  vista: 'personas',
  fichaId: null,
  temporizadorSesion: null
};

const acceso = {
  correoVerificacion: null,
  pendiente: null, // correo y contraseña en memoria para entrar justo después de verificar
  temporizadorReenvio: null
};

const estadoServicios = new Map();

/* ---------- Utilidades ---------- */

const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

function h(etiqueta, atributos = {}, ...hijos) {
  const elemento = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos ?? {})) {
    if (valor === false || valor === null || valor === undefined) continue;
    if (clave === 'clase') elemento.className = valor;
    else if (clave.startsWith('on') && typeof valor === 'function') elemento.addEventListener(clave.slice(2), valor);
    else if (valor === true) elemento.setAttribute(clave, '');
    else elemento.setAttribute(clave, String(valor));
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    elemento.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return elemento;
}

const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function hoyISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}

function formatoFecha(valor) {
  const [anio, mes, dia] = String(valor ?? '').slice(0, 10).split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : '';
}

function formatoFechaHora(valor) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' }).format(fecha);
}

function iniciales(texto1, texto2) {
  const letra = (t) => String(t ?? '').trim().charAt(0).toUpperCase();
  return (letra(texto1) + letra(texto2)) || '?';
}

const inicialesPersona = (p) => iniciales(p.primerNombre, p.primerApellido);

function inicialesNombre(nombre) {
  const partes = String(nombre ?? '').trim().split(/\s+/);
  return iniciales(partes[0], partes.length > 1 ? partes[partes.length - 1] : '');
}

const banda = (id) => `banda-${Math.abs(Number(id) || 0) % 6}`;
const edadTexto = (edad) => (edad === 1 ? '1 año' : `${edad} años`);
const esUrlWeb = (url) => /^https?:\/\//i.test(String(url ?? ''));

function enlaceExterno(url) {
  return esUrlWeb(url)
    ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url)
    : h('span', {}, url ?? '');
}

// Cierra la frase con punto para poder unir dos mensajes
const frase = (texto) => {
  const limpio = String(texto ?? '').trim();
  return /[.!?…]$/.test(limpio) ? limpio : `${limpio}.`;
};

function avisar(texto, tipo = 'info') {
  const aviso = h('div', { clase: `aviso aviso--${tipo}`, role: tipo === 'error' ? 'alert' : 'status' }, texto);
  $('#avisos').append(aviso);
  setTimeout(() => aviso.remove(), tipo === 'error' ? 8000 : 5000);
}

function ocupado(boton, activo, texto) {
  if (activo) {
    boton.dataset.textoOriginal = boton.textContent;
    boton.textContent = texto;
    boton.disabled = true;
    boton.setAttribute('aria-busy', 'true');
  } else {
    if (boton.dataset.textoOriginal) boton.textContent = boton.dataset.textoOriginal;
    boton.disabled = false;
    boton.removeAttribute('aria-busy');
  }
}

function vacio(titulo, texto, ...acciones) {
  return h('div', { clase: 'vacio' }, h('strong', {}, titulo), texto && h('p', {}, texto), ...acciones);
}

/* ---------- Validación ---------- */

const reglasContrasena = [
  [(v) => v.length >= 8, 'mínimo 8 caracteres'],
  [(v) => /[A-ZÁÉÍÓÚÑ]/.test(v), 'una mayúscula'],
  [(v) => /[a-záéíóúñ]/.test(v), 'una minúscula'],
  [(v) => /\d/.test(v), 'un número']
];

// campo: { requerido, max, patron, mensajePatron, tipo, validar }
function validar(campo, valor) {
  const vacioValor = valor === null || valor === undefined || valor === '';
  if (vacioValor) return campo.requerido ? (campo.tipo === 'select' ? 'Elija una opción.' : 'Este campo es obligatorio.') : null;
  if (typeof valor === 'string' && campo.max && valor.length > campo.max) return `Máximo ${campo.max} caracteres.`;
  if (campo.tipo === 'date' && valor > hoyISO()) return 'La fecha no puede ser posterior a hoy.';
  if (campo.tipo === 'url') {
    let valida = esUrlWeb(valor) && !/\s/.test(valor);
    try {
      valida = valida && Boolean(new URL(valor).hostname);
    } catch {
      valida = false;
    }
    if (!valida) return 'Escriba una dirección completa que empiece por https:// o http://';
  }
  if (campo.patron && !campo.patron.test(valor)) return campo.mensajePatron;
  return campo.validar ? campo.validar(valor) : null;
}

function marcarError(control, mensaje) {
  if (!control) return;
  const error = document.getElementById(`${control.id}-error`);
  if (error) error.textContent = mensaje ?? '';
  if (mensaje) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
}

// Lleva los errores del servidor ({campo, mensaje}) a cada campo; el resto, al mensaje general
function erroresDelServidor(error, controles, mostrarGeneral) {
  const sueltos = [];
  for (const detalle of error.detalles ?? []) {
    const control = controles.get(detalle.campo);
    if (control) marcarError(control, detalle.mensaje);
    else if (detalle.mensaje) sueltos.push(detalle.mensaje);
  }
  const texto = [error.message, ...sueltos.filter((m) => m !== error.message)].join(' ');
  mostrarGeneral(texto);
  const primero = [...controles.values()].find((c) => c.getAttribute('aria-invalid') === 'true');
  primero?.focus();
}

/* ---------- Sesión ---------- */

function guardarSesion(respuesta) {
  estado.sesion = { token: respuesta.token, expiraEn: respuesta.expiraEn, cuenta: respuesta.cuenta };
  sessionStorage.setItem(CLAVE_SESION, JSON.stringify(estado.sesion));
}

function cargarSesion() {
  try {
    const sesion = JSON.parse(sessionStorage.getItem(CLAVE_SESION));
    if (sesion?.token && new Date(sesion.expiraEn).getTime() > Date.now() + 5000) return sesion;
  } catch {
    /* sesión dañada */
  }
  sessionStorage.removeItem(CLAVE_SESION);
  return null;
}

function programarVencimiento() {
  clearTimeout(estado.temporizadorSesion);
  const restante = new Date(estado.sesion.expiraEn).getTime() - Date.now();
  estado.temporizadorSesion = setTimeout(
    () => cerrarSesion('La sesión venció. Inicie sesión de nuevo.'),
    Math.min(Math.max(restante, 0), 2 ** 31 - 1)
  );
}

function entrar(respuesta, mensaje) {
  guardarSesion(respuesta);
  mostrarApp();
  const nombre = String(respuesta.cuenta?.nombre ?? '').split(/\s+/)[0];
  avisar(mensaje ?? (nombre ? `Hola, ${nombre}.` : 'Sesión iniciada.'), 'exito');
}

function cerrarSesion(mensaje) {
  if (!estado.sesion) return;
  clearTimeout(estado.temporizadorSesion);
  sessionStorage.removeItem(CLAVE_SESION);
  Object.assign(estado, { sesion: null, personas: [], redes: [], busqueda: '', fichaId: null });
  for (const dialogo of $$('dialog[open]')) dialogo.close();
  $('#buscar-persona').value = '';
  mostrarAcceso();
  if (mensaje) mostrarMensajeAcceso(mensaje, 'error');
}

/* ---------- Pantalla de acceso ---------- */

function mostrarAcceso() {
  $('#pantalla-app').hidden = true;
  $('#pantalla-acceso').hidden = false;
  cambiarModo('ingresar');
}

function mostrarMensajeAcceso(texto, tipo = 'info') {
  const mensaje = $('#mensaje-acceso');
  mensaje.textContent = texto;
  mensaje.className = `mensaje mensaje--${tipo}`;
  mensaje.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  mensaje.hidden = false;
}

function ocultarMensajeAcceso() {
  $('#mensaje-acceso').hidden = true;
}

function cambiarModo(modo) {
  for (const pestana of $$('.pestanas [role="tab"]')) {
    const activa = pestana.dataset.modo === modo;
    pestana.setAttribute('aria-selected', String(activa));
    pestana.tabIndex = activa ? 0 : -1;
  }
  $('#form-ingresar').hidden = modo !== 'ingresar';
  $('#form-registrar').hidden = modo !== 'registrar';
  $('#form-verificar').hidden = modo !== 'verificar';
  $('.pestanas').hidden = modo === 'verificar';
  $('#proveedores').hidden = modo === 'verificar';
  ocultarMensajeAcceso();
  for (const control of $$('#pantalla-acceso input')) marcarError(control, null);
}

const reglasAcceso = {
  correo: { requerido: true, max: 254, patron: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, mensajePatron: 'Escriba un correo válido, por ejemplo nombre@dominio.com.' },
  nombre: { requerido: true, max: 100 },
  passwordIngreso: { requerido: true },
  passwordNueva: {
    requerido: true,
    max: 128,
    validar: (v) => {
      const faltan = reglasContrasena.filter(([cumple]) => !cumple(v)).map(([, texto]) => texto);
      return faltan.length ? `La contraseña necesita ${faltan.join(', ')}.` : null;
    }
  },
  codigo: { requerido: true, patron: /^\d{6}$/, mensajePatron: 'Escriba los 6 dígitos del código.' }
};

// Valida un formulario de acceso; devuelve los datos o null si hay errores
function leerFormularioAcceso(formulario, reglasPorCampo) {
  const datos = {};
  let primerError = null;
  for (const [nombre, regla] of Object.entries(reglasPorCampo)) {
    const control = formulario.elements[nombre];
    const valor = nombre.startsWith('password') || control.type === 'password' ? control.value : control.value.trim();
    const mensaje = validar(regla, valor);
    marcarError(control, mensaje);
    if (mensaje && !primerError) primerError = control;
    datos[nombre] = valor;
  }
  if (primerError) {
    primerError.focus();
    return null;
  }
  return datos;
}

function controlesDe(formulario) {
  return new Map([...formulario.elements].filter((c) => c.name).map((c) => [c.name, c]));
}

function mostrarVerificacion(correo, texto, tipo = 'exito') {
  acceso.correoVerificacion = correo;
  cambiarModo('verificar');
  $('#verificar-destino').textContent = correo;
  $('#verificar-codigo').value = '';
  if (texto) mostrarMensajeAcceso(texto, tipo);
  $('#verificar-codigo').focus();
}

function iniciarEsperaReenvio(segundos = 60) {
  const boton = $('#btn-reenviar');
  clearInterval(acceso.temporizadorReenvio);
  let restante = segundos;
  const pintar = () => {
    boton.disabled = restante > 0;
    boton.textContent = restante > 0 ? `Enviar otro código (${restante} s)` : 'Enviar otro código';
  };
  pintar();
  acceso.temporizadorReenvio = setInterval(() => {
    restante -= 1;
    pintar();
    if (restante <= 0) clearInterval(acceso.temporizadorReenvio);
  }, 1000);
}

function prepararAcceso() {
  // Pestañas (con flechas del teclado)
  const pestanas = $$('.pestanas [role="tab"]');
  for (const pestana of pestanas) {
    pestana.addEventListener('click', () => cambiarModo(pestana.dataset.modo));
    pestana.addEventListener('keydown', (evento) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(evento.key)) return;
      const siguiente = pestanas[(pestanas.indexOf(pestana) + 1) % pestanas.length];
      cambiarModo(siguiente.dataset.modo);
      siguiente.focus();
    });
  }

  // Iniciar sesión con correo
  $('#form-ingresar').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    ocultarMensajeAcceso();
    const datos = leerFormularioAcceso(formulario, { correo: reglasAcceso.correo, password: reglasAcceso.passwordIngreso });
    if (!datos) return;
    const boton = $('button[type="submit"]', formulario);
    ocupado(boton, true, 'Entrando…');
    try {
      const respuesta = await api.auth.login(datos);
      formulario.reset();
      entrar(respuesta);
    } catch (error) {
      if (error.estado === 403) {
        acceso.pendiente = datos;
        mostrarVerificacion(datos.correo, 'Esta cuenta aún no está verificada. Escriba el código que le enviamos al correo o pida uno nuevo.', 'info');
      } else {
        erroresDelServidor(error, controlesDe(formulario), (texto) => mostrarMensajeAcceso(texto, 'error'));
      }
    } finally {
      ocupado(boton, false);
    }
  });

  // Crear cuenta
  $('#form-registrar').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    ocultarMensajeAcceso();
    const datos = leerFormularioAcceso(formulario, {
      nombre: reglasAcceso.nombre,
      correo: reglasAcceso.correo,
      password: reglasAcceso.passwordNueva
    });
    if (!datos) return;
    const boton = $('button[type="submit"]', formulario);
    ocupado(boton, true, 'Creando cuenta…');
    try {
      const respuesta = await api.auth.registro(datos);
      acceso.pendiente = { correo: datos.correo, password: datos.password };
      formulario.reset();
      if (respuesta.correoEnviado) {
        mostrarVerificacion(datos.correo, 'Cuenta creada. Le enviamos un código de verificación al correo.');
        iniciarEsperaReenvio();
      } else {
        mostrarVerificacion(datos.correo, 'La cuenta quedó creada, pero el correo de verificación no salió. Pulse “Enviar otro código”.', 'error');
      }
    } catch (error) {
      erroresDelServidor(error, controlesDe(formulario), (texto) => mostrarMensajeAcceso(texto, 'error'));
    } finally {
      ocupado(boton, false);
    }
  });

  // Verificar el código
  $('#form-verificar').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    ocultarMensajeAcceso();
    const datos = leerFormularioAcceso(formulario, { codigo: reglasAcceso.codigo });
    if (!datos) return;
    const boton = $('button[type="submit"]', formulario);
    ocupado(boton, true, 'Verificando…');
    try {
      await api.auth.verificar({ correo: acceso.correoVerificacion, codigo: datos.codigo });
      const pendiente = acceso.pendiente;
      acceso.pendiente = null;
      if (pendiente) {
        entrar(await api.auth.login(pendiente), 'Cuenta verificada. Ya está dentro.');
      } else {
        cambiarModo('ingresar');
        $('#ingresar-correo').value = acceso.correoVerificacion;
        mostrarMensajeAcceso('Cuenta verificada. Ya puede iniciar sesión.', 'exito');
        $('#ingresar-password').focus();
      }
    } catch (error) {
      erroresDelServidor(error, controlesDe(formulario), (texto) => mostrarMensajeAcceso(texto, 'error'));
    } finally {
      ocupado(boton, false);
    }
  });

  $('#btn-reenviar').addEventListener('click', async () => {
    const boton = $('#btn-reenviar');
    ocupado(boton, true, 'Enviando…');
    try {
      const respuesta = await api.auth.reenviar({ correo: acceso.correoVerificacion });
      ocupado(boton, false);
      mostrarMensajeAcceso(respuesta.mensaje ?? 'Le enviamos un código nuevo.', 'exito');
      iniciarEsperaReenvio();
    } catch (error) {
      ocupado(boton, false);
      mostrarMensajeAcceso(error.message, 'error');
    }
  });

  $('#btn-volver').addEventListener('click', () => {
    acceso.pendiente = null;
    clearInterval(acceso.temporizadorReenvio);
    cambiarModo('ingresar');
  });

  // Google y Facebook: el navegador va a srv-autenticacion, que redirige al proveedor
  for (const [boton, proveedor, nombre] of [['#btn-google', 'google', 'Google'], ['#btn-facebook', 'facebook', 'Facebook']]) {
    const enlace = $(boton);
    enlace.href = api.auth.urlProveedor(proveedor);
    enlace.textContent = `Continuar con ${nombre}`;
    enlace.addEventListener('click', (evento) => {
      if (estadoServicios.get('auth') === 'caido') {
        evento.preventDefault();
        mostrarMensajeAcceso('El servicio de autenticación no responde. Enciéndalo e inténtelo de nuevo.', 'error');
        return;
      }
      mostrarMensajeAcceso(`Abriendo ${nombre}…`);
    });
  }
}

// Vuelta de Google/Facebook: ?codigo=... (se cambia por el token) o ?error=...&mensaje=...
async function atenderRegresoOAuth() {
  const parametros = new URLSearchParams(location.search);
  const codigo = parametros.get('codigo');
  const error = parametros.get('error');
  if (!codigo && !error) return false;
  history.replaceState(null, '', location.pathname);

  if (error) {
    mostrarAcceso();
    mostrarMensajeAcceso(parametros.get('mensaje') || 'No se pudo iniciar sesión con el proveedor.', 'error');
    return true;
  }
  try {
    entrar(await api.auth.canjear(codigo));
  } catch (fallo) {
    mostrarAcceso();
    mostrarMensajeAcceso(`${frase(fallo.message)} Vuelva a intentarlo.`, 'error');
  }
  return true;
}

/* ---------- Aplicación ---------- */

function mostrarApp() {
  $('#pantalla-acceso').hidden = true;
  $('#pantalla-app').hidden = false;
  programarVencimiento();
  cambiarVista('personas');
  cargarDatos();
}

function cambiarVista(vista) {
  estado.vista = vista;
  for (const boton of $$('.menu button')) {
    if (boton.dataset.vista === vista) boton.setAttribute('aria-current', 'page');
    else boton.removeAttribute('aria-current');
  }
  for (const nombre of ['personas', 'redes', 'cuenta']) $(`#vista-${nombre}`).hidden = nombre !== vista;
  if (vista === 'redes') renderRedes();
  if (vista === 'cuenta') renderCuenta();
}

async function cargarDatos() {
  $('#resumen-personas').textContent = '';
  $('#lista-personas').replaceChildren(h('p', { clase: 'vista__resumen' }, 'Cargando personas…'));
  try {
    const [personas, redes] = await Promise.all([api.usuarios.listar(), api.redes.listar()]);
    estado.personas = personas;
    estado.redes = redes;
    renderPersonas();
    if (estado.vista === 'redes') renderRedes();
  } catch (error) {
    if (!estado.sesion) return;
    $('#lista-personas').replaceChildren(
      vacio('No se pudieron cargar las personas.', error.message, h('button', { type: 'button', clase: 'boton', onclick: cargarDatos }, 'Reintentar'))
    );
  }
}

async function recargarPersonas() {
  estado.personas = await api.usuarios.listar();
  renderPersonas();
  if (estado.fichaId !== null) renderFicha();
}

async function refrescarPersona(id) {
  const persona = await api.usuarios.obtener(id);
  const indice = estado.personas.findIndex((p) => p.id === persona.id);
  if (indice >= 0) estado.personas[indice] = persona;
  else estado.personas.push(persona);
  renderPersonas();
  if (estado.fichaId === persona.id) renderFicha();
}

/* Personas */

function renderPersonas() {
  const lista = $('#lista-personas');
  const termino = normalizar(estado.busqueda);
  const todas = [...estado.personas].sort((a, b) => comparador.compare(a.nombreCompleto, b.nombreCompleto));
  const visibles = termino ? todas.filter((p) => normalizar(`${p.nombreCompleto} ${p.ciudadDomicilio}`).includes(termino)) : todas;

  const total = todas.length;
  $('#resumen-personas').textContent = termino
    ? `${visibles.length} de ${total} ${total === 1 ? 'persona' : 'personas'}`
    : `${total} ${total === 1 ? 'persona activa' : 'personas activas'}`;

  if (!total) {
    lista.replaceChildren(
      vacio(
        'Todavía no hay personas registradas.',
        'Agregue la primera persona para asignarle teléfonos y redes sociales.',
        h('button', { type: 'button', clase: 'boton boton--primario', onclick: nuevaPersona }, 'Agregar persona')
      )
    );
  } else if (!visibles.length) {
    lista.replaceChildren(vacio(`Ninguna persona coincide con “${estado.busqueda.trim()}”.`, 'Revise lo que escribió o borre la búsqueda para ver a todas.'));
  } else {
    lista.replaceChildren(...visibles.map(carnetPersona));
  }
}

function carnetPersona(p) {
  const dato = (etiqueta, valor) => h('div', {}, h('dt', {}, etiqueta), h('dd', {}, valor));
  return h(
    'article',
    { clase: `carnet ${banda(p.id)}` },
    h('div', { clase: 'carnet__banda', 'aria-hidden': 'true' }),
    h(
      'div',
      { clase: 'carnet__cuerpo' },
      h('div', { clase: 'monograma', 'aria-hidden': 'true' }, inicialesPersona(p)),
      h('h3', { clase: 'carnet__nombre' }, p.nombreCompleto),
      h('p', { clase: 'carnet__ciudad' }, p.ciudadDomicilio),
      h(
        'dl',
        { clase: 'carnet__datos' },
        dato('Edad', p.edad),
        dato('Teléfonos', p.telefonos?.length ?? 0),
        dato('Redes', p.perfilesSociales?.length ?? 0)
      )
    ),
    h('button', {
      type: 'button',
      clase: 'carnet__abrir',
      'aria-label': `Ver la ficha de ${p.nombreCompleto}`,
      'data-foco': `persona-${p.id}`,
      onclick: () => abrirFicha(p.id)
    })
  );
}

function camposPersona(p = {}) {
  return [
    { fila: [
      { nombre: 'primerNombre', etiqueta: 'Primer nombre', requerido: true, max: 45, valor: p.primerNombre, autocompletar: 'given-name' },
      { nombre: 'segundoNombre', etiqueta: 'Segundo nombre', max: 45, valor: p.segundoNombre }
    ] },
    { fila: [
      { nombre: 'primerApellido', etiqueta: 'Primer apellido', requerido: true, max: 45, valor: p.primerApellido, autocompletar: 'family-name' },
      { nombre: 'segundoApellido', etiqueta: 'Segundo apellido', max: 45, valor: p.segundoApellido }
    ] },
    { nombre: 'fechaNacimiento', etiqueta: 'Fecha de nacimiento', tipo: 'date', requerido: true, valor: String(p.fechaNacimiento ?? '').slice(0, 10) },
    { nombre: 'ciudadDomicilio', etiqueta: 'Ciudad donde vive', requerido: true, max: 45, valor: p.ciudadDomicilio }
  ];
}

function nuevaPersona() {
  abrirFormulario({
    titulo: 'Agregar persona',
    campos: camposPersona(),
    textoBoton: 'Guardar persona',
    alEnviar: async (datos) => {
      const creada = await api.usuarios.crear(datos);
      await recargarPersonas();
      avisar(`${creada?.nombreCompleto ?? 'La persona'} quedó registrada. Ahora puede agregarle teléfonos y redes.`, 'exito');
      return () => creada?.id && abrirFicha(creada.id);
    }
  });
}

function editarPersona(p) {
  abrirFormulario({
    titulo: 'Editar datos',
    campos: camposPersona(p),
    textoBoton: 'Guardar cambios',
    alEnviar: async (datos) => {
      await api.usuarios.actualizar(p.id, datos);
      await refrescarPersona(p.id);
      avisar('Datos guardados.', 'exito');
    }
  });
}

function eliminarPersona(p) {
  abrirConfirmacion({
    titulo: `¿Eliminar a ${p.nombreCompleto}?`,
    texto: 'Dejará de aparecer en la lista y en el reporte PDF. El registro se conserva en la base de datos marcado como eliminado.',
    textoBoton: 'Eliminar persona',
    alConfirmar: async () => {
      await api.usuarios.eliminar(p.id);
      $('#ficha').close();
      await recargarPersonas();
      avisar(`${p.nombreCompleto} se eliminó de la lista.`, 'exito');
    }
  });
}

/* Ficha de la persona */

function abrirFicha(id) {
  estado.fichaId = id;
  renderFicha();
  const ficha = $('#ficha');
  if (!ficha.open) ficha.showModal();
  $('.ficha__cerrar', ficha)?.focus();
}

function renderFicha() {
  const ficha = $('#ficha');
  const p = estado.personas.find((x) => x.id === estado.fichaId);
  if (!p) {
    if (ficha.open) ficha.close();
    return;
  }
  const foco = document.activeElement?.dataset?.foco;
  ficha.className = `ficha ${banda(p.id)}`;
  ficha.replaceChildren(
    h(
      'header',
      { clase: 'ficha__cabeza' },
      h('button', { type: 'button', clase: 'boton boton--sutil boton--chico ficha__cerrar', onclick: () => ficha.close() }, 'Cerrar'),
      h('div', { clase: 'monograma', 'aria-hidden': 'true' }, inicialesPersona(p)),
      h(
        'div',
        {},
        h('h2', { clase: 'ficha__nombre', id: 'ficha-nombre' }, p.nombreCompleto),
        h('p', { clase: 'ficha__sub' }, `${edadTexto(p.edad)}. Nació el ${formatoFecha(p.fechaNacimiento)}. Vive en ${p.ciudadDomicilio}.`)
      ),
      h(
        'div',
        { clase: 'ficha__acciones' },
        h('button', { type: 'button', clase: 'boton boton--chico', 'data-foco': 'editar-persona', onclick: () => editarPersona(p) }, 'Editar datos'),
        h('button', { type: 'button', clase: 'boton boton--sutil boton--chico', 'data-foco': 'eliminar-persona', onclick: () => eliminarPersona(p) }, 'Eliminar persona')
      )
    ),
    h('div', { clase: 'ficha__cuerpo' }, seccionTelefonos(p), seccionPerfiles(p))
  );
  if (foco) $(`[data-foco="${CSS.escape(foco)}"]`, ficha)?.focus();
}

function seccion(id, titulo, boton, filas, textoVacio) {
  return h(
    'section',
    { 'aria-labelledby': id },
    h('div', { clase: 'seccion__cabeza' }, h('h3', { id }, titulo), boton),
    h('ul', { clase: 'renglones' }, filas.length ? filas : h('li', { clase: 'renglon renglon--vacio' }, textoVacio))
  );
}

function botonChico(texto, etiqueta, foco, accion) {
  return h('button', { type: 'button', clase: 'boton boton--sutil boton--chico', 'aria-label': etiqueta, 'data-foco': foco, onclick: accion }, texto);
}

function seccionTelefonos(p) {
  const filas = (p.telefonos ?? []).map((t) =>
    h(
      'li',
      { clase: 'renglon' },
      h(
        'div',
        {},
        h('p', { clase: 'renglon__principal' }, t.numeroTelefono),
        h(
          'p',
          { clase: 'renglon__detalle' },
          h('span', { clase: 'etiqueta' }, t.tipoTelefono),
          h('span', { clase: `etiqueta ${t.activo ? 'etiqueta--activo' : 'etiqueta--inactivo'}` }, t.activo ? 'Activo' : 'Inactivo')
        )
      ),
      h(
        'div',
        { clase: 'renglon__acciones' },
        botonChico(t.activo ? 'Desactivar' : 'Activar', `${t.activo ? 'Desactivar' : 'Activar'} el teléfono ${t.numeroTelefono}`, `tel-activo-${t.id}`, () =>
          alternarTelefono(p, t)
        ),
        botonChico('Editar', `Editar el teléfono ${t.numeroTelefono}`, `tel-editar-${t.id}`, () => editarTelefono(p, t)),
        botonChico('Eliminar', `Eliminar el teléfono ${t.numeroTelefono}`, `tel-eliminar-${t.id}`, () => eliminarTelefono(p, t))
      )
    )
  );
  const boton = h('button', { type: 'button', clase: 'boton boton--chico', 'data-foco': 'agregar-telefono', onclick: () => nuevoTelefono(p) }, 'Agregar teléfono');
  return seccion('ficha-telefonos', 'Teléfonos', boton, filas, 'Sin teléfonos registrados.');
}

function nombreRed(perfil) {
  return perfil.redSocial?.nombre ?? estado.redes.find((r) => r.id === perfil.redSocialId)?.nombre ?? `Red ${perfil.redSocialId}`;
}

function seccionPerfiles(p) {
  const filas = (p.perfilesSociales ?? []).map((perfil) =>
    h(
      'li',
      { clase: 'renglon' },
      h('div', {}, h('p', { clase: 'renglon__principal' }, nombreRed(perfil)), h('p', { clase: 'renglon__detalle' }, enlaceExterno(perfil.urlPerfil))),
      h(
        'div',
        { clase: 'renglon__acciones' },
        botonChico('Editar', `Editar el perfil de ${nombreRed(perfil)}`, `perfil-editar-${perfil.redSocialId}`, () => editarPerfil(p, perfil)),
        botonChico('Eliminar', `Eliminar el perfil de ${nombreRed(perfil)}`, `perfil-eliminar-${perfil.redSocialId}`, () => eliminarPerfil(p, perfil))
      )
    )
  );
  const boton = h('button', { type: 'button', clase: 'boton boton--chico', 'data-foco': 'agregar-perfil', onclick: () => nuevoPerfil(p) }, 'Agregar red social');
  return seccion('ficha-perfiles', 'Redes sociales', boton, filas, 'Sin perfiles en redes sociales.');
}

/* Teléfonos */

function camposTelefono(t = {}) {
  return [
    {
      nombre: 'numeroTelefono',
      etiqueta: 'Número',
      requerido: true,
      tipo: 'tel',
      patron: /^\+?\d{7,15}$/,
      mensajePatron: 'Escriba entre 7 y 15 dígitos, sin espacios (puede empezar por +).',
      ayuda: 'Solo dígitos, por ejemplo 3001234567 o +573001234567.',
      valor: t.numeroTelefono
    },
    { nombre: 'tipoTelefono', etiqueta: 'Tipo', tipo: 'select', requerido: true, opciones: TIPOS_TELEFONO.map((x) => ({ valor: x, texto: x })), valor: t.tipoTelefono ?? 'Celular' },
    { nombre: 'activo', etiqueta: 'El número está activo', tipo: 'checkbox', valor: t.activo ?? true }
  ];
}

function nuevoTelefono(p) {
  abrirFormulario({
    titulo: 'Agregar teléfono',
    descripcion: `Para ${p.nombreCompleto}.`,
    campos: camposTelefono(),
    textoBoton: 'Guardar teléfono',
    alEnviar: async (datos) => {
      await api.telefonos.crear({ ...datos, usuarioId: p.id });
      await refrescarPersona(p.id);
      avisar('Teléfono agregado.', 'exito');
    }
  });
}

function editarTelefono(p, t) {
  abrirFormulario({
    titulo: 'Editar teléfono',
    descripcion: `De ${p.nombreCompleto}.`,
    campos: camposTelefono(t),
    textoBoton: 'Guardar cambios',
    alEnviar: async (datos) => {
      await api.telefonos.actualizar(t.id, datos);
      await refrescarPersona(p.id);
      avisar('Teléfono guardado.', 'exito');
    }
  });
}

async function alternarTelefono(p, t) {
  try {
    await api.telefonos.actualizar(t.id, { activo: !t.activo });
    await refrescarPersona(p.id);
    avisar(t.activo ? `El ${t.numeroTelefono} quedó inactivo.` : `El ${t.numeroTelefono} quedó activo.`, 'exito');
  } catch (error) {
    avisar(error.message, 'error');
  }
}

function eliminarTelefono(p, t) {
  abrirConfirmacion({
    titulo: '¿Eliminar este teléfono?',
    texto: `Se borrará el ${t.numeroTelefono} (${t.tipoTelefono}) de ${p.nombreCompleto}.`,
    textoBoton: 'Eliminar teléfono',
    alConfirmar: async () => {
      await api.telefonos.eliminar(t.id);
      await refrescarPersona(p.id);
      avisar('Teléfono eliminado.', 'exito');
    }
  });
}

/* Perfiles sociales */

function nuevoPerfil(p) {
  const usadas = new Set((p.perfilesSociales ?? []).map((perfil) => perfil.redSocialId));
  const disponibles = estado.redes.filter((r) => !usadas.has(r.id)).sort((a, b) => comparador.compare(a.nombre, b.nombre));
  if (!estado.redes.length) {
    avisar('Primero registre al menos una red social en la sección Redes sociales.', 'error');
    return;
  }
  if (!disponibles.length) {
    avisar(`${p.nombreCompleto} ya tiene perfil en todas las redes registradas.`, 'error');
    return;
  }
  abrirFormulario({
    titulo: 'Agregar red social',
    descripcion: `Perfil de ${p.nombreCompleto}.`,
    campos: [
      { nombre: 'redSocialId', etiqueta: 'Red social', tipo: 'select', requerido: true, numero: true, opciones: disponibles.map((r) => ({ valor: r.id, texto: r.nombre })) },
      { nombre: 'urlPerfil', etiqueta: 'Dirección del perfil', tipo: 'url', requerido: true, max: 255, ayuda: 'Por ejemplo https://www.instagram.com/usuario' }
    ],
    textoBoton: 'Guardar perfil',
    alEnviar: async (datos) => {
      await api.perfiles.crear({ ...datos, usuarioId: p.id });
      await refrescarPersona(p.id);
      avisar('Perfil agregado.', 'exito');
    }
  });
}

function editarPerfil(p, perfil) {
  abrirFormulario({
    titulo: `Editar perfil de ${nombreRed(perfil)}`,
    descripcion: `De ${p.nombreCompleto}.`,
    campos: [{ nombre: 'urlPerfil', etiqueta: 'Dirección del perfil', tipo: 'url', requerido: true, max: 255, valor: perfil.urlPerfil }],
    textoBoton: 'Guardar cambios',
    alEnviar: async (datos) => {
      await api.perfiles.actualizar(perfil.redSocialId, p.id, datos);
      await refrescarPersona(p.id);
      avisar('Perfil guardado.', 'exito');
    }
  });
}

function eliminarPerfil(p, perfil) {
  abrirConfirmacion({
    titulo: `¿Eliminar el perfil de ${nombreRed(perfil)}?`,
    texto: `Se quitará de la ficha de ${p.nombreCompleto}.`,
    textoBoton: 'Eliminar perfil',
    alConfirmar: async () => {
      await api.perfiles.eliminar(perfil.redSocialId, p.id);
      await refrescarPersona(p.id);
      avisar('Perfil eliminado.', 'exito');
    }
  });
}

/* Redes sociales (catálogo) */

async function recargarRedes() {
  estado.redes = await api.redes.listar();
  renderRedes();
}

function renderRedes() {
  const contenedor = $('#lista-redes');
  const redes = [...estado.redes].sort((a, b) => comparador.compare(a.nombre, b.nombre));
  if (!redes.length) {
    contenedor.replaceChildren(
      vacio(
        'No hay redes sociales registradas.',
        'Agregue redes como Instagram o LinkedIn para poder asignar perfiles a las personas.',
        h('button', { type: 'button', clase: 'boton boton--primario', onclick: nuevaRed }, 'Agregar red social')
      )
    );
    return;
  }
  const enUso = new Map();
  for (const persona of estado.personas) {
    for (const perfil of persona.perfilesSociales ?? []) enUso.set(perfil.redSocialId, (enUso.get(perfil.redSocialId) ?? 0) + 1);
  }
  contenedor.replaceChildren(
    h(
      'div',
      { clase: 'tabla-contenedor' },
      h(
        'table',
        { clase: 'tabla' },
        h('caption', { clase: 'oculto' }, 'Redes sociales registradas'),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Nombre'), h('th', { scope: 'col' }, 'Página'), h('th', { scope: 'col' }, 'Perfiles'), h('th', { scope: 'col' }, h('span', { clase: 'oculto' }, 'Acciones')))),
        h(
          'tbody',
          {},
          redes.map((r) =>
            h(
              'tr',
              {},
              h('td', { clase: 'tabla__nombre' }, r.nombre),
              h('td', {}, enlaceExterno(r.url)),
              h('td', {}, enUso.get(r.id) ?? 0),
              h(
                'td',
                {},
                botonChico('Editar', `Editar ${r.nombre}`, `red-editar-${r.id}`, () => editarRed(r)),
                botonChico('Eliminar', `Eliminar ${r.nombre}`, `red-eliminar-${r.id}`, () => eliminarRed(r))
              )
            )
          )
        )
      )
    )
  );
}

function camposRed(r = {}) {
  return [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, max: 45, valor: r.nombre, ayuda: 'Por ejemplo Instagram.' },
    { nombre: 'url', etiqueta: 'Página principal', tipo: 'url', requerido: true, max: 255, valor: r.url, ayuda: 'Por ejemplo https://www.instagram.com' }
  ];
}

function nuevaRed() {
  abrirFormulario({
    titulo: 'Agregar red social',
    campos: camposRed(),
    textoBoton: 'Guardar red social',
    alEnviar: async (datos) => {
      await api.redes.crear(datos);
      await recargarRedes();
      avisar(`${datos.nombre} quedó en la lista.`, 'exito');
    }
  });
}

function editarRed(r) {
  abrirFormulario({
    titulo: `Editar ${r.nombre}`,
    campos: camposRed(r),
    textoBoton: 'Guardar cambios',
    alEnviar: async (datos) => {
      await api.redes.actualizar(r.id, datos);
      await Promise.all([recargarRedes(), recargarPersonas()]);
      avisar('Red social guardada.', 'exito');
    }
  });
}

function eliminarRed(r) {
  abrirConfirmacion({
    titulo: `¿Eliminar ${r.nombre}?`,
    texto: 'Solo se puede eliminar una red que ninguna persona tenga asignada.',
    textoBoton: 'Eliminar red social',
    alConfirmar: async () => {
      await api.redes.eliminar(r.id);
      await recargarRedes();
      avisar(`${r.nombre} se eliminó de la lista.`, 'exito');
    }
  });
}

/* Mi cuenta */

async function renderCuenta() {
  const contenedor = $('#detalle-cuenta');
  contenedor.replaceChildren(h('p', { clase: 'vista__resumen' }, 'Cargando…'));
  try {
    const cuenta = await api.auth.perfil();
    const proveedores = (cuenta.proveedores ?? [])
      .map((x) => (typeof x === 'string' ? x : x?.proveedor ?? x?.nombre))
      .filter(Boolean)
      .map((x) => NOMBRES_PROVEEDOR[x] ?? x);
    const dato = (etiqueta, valor) => h('div', {}, h('dt', {}, etiqueta), h('dd', {}, valor));
    contenedor.replaceChildren(
      h(
        'article',
        { clase: 'carnet-cuenta banda-0' },
        h(
          'header',
          { clase: 'ficha__cabeza' },
          h('div', { clase: 'monograma', 'aria-hidden': 'true' }, inicialesNombre(cuenta.nombre)),
          h('div', {}, h('h3', { clase: 'ficha__nombre' }, cuenta.nombre), h('p', { clase: 'ficha__sub' }, cuenta.correo))
        ),
        h(
          'dl',
          { clase: 'datos-cuenta' },
          dato('Correo verificado', cuenta.verificada ? 'Sí' : 'No'),
          dato('Formas de ingreso', proveedores.length ? proveedores.join(', ') : 'Correo y contraseña'),
          dato('Tiene contraseña', cuenta.tieneContrasena ? 'Sí' : 'No, entra con Google o Facebook'),
          dato('Cuenta creada', formatoFechaHora(cuenta.creadaEn)),
          dato('La sesión vence', formatoFechaHora(estado.sesion?.expiraEn))
        )
      )
    );
  } catch (error) {
    if (estado.sesion) contenedor.replaceChildren(vacio('No se pudo cargar la cuenta.', error.message));
  }
}

/* Reporte PDF */

async function descargarReporte() {
  const boton = $('#btn-reporte');
  ocupado(boton, true, 'Generando PDF…');
  const aviso = setTimeout(() => avisar('El reporte puede tardar hasta un minuto si los servicios estaban dormidos.'), 6000);
  try {
    const { contenido, nombre } = await api.reportes.personas();
    const url = URL.createObjectURL(contenido);
    const enlace = h('a', { href: url, download: nombre, hidden: true });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    avisar(`Reporte descargado: ${nombre}`, 'exito');
  } catch (error) {
    if (estado.sesion) avisar(error.message, 'error');
  } finally {
    clearTimeout(aviso);
    ocupado(boton, false);
  }
}

/* ---------- Diálogos ---------- */

let alCerrarDialogo = null;

function crearCampo(campo, controles) {
  const id = `campo-${campo.nombre}`;
  const error = h('p', { clase: 'campo__error', id: `${id}-error` });
  const ayuda = campo.ayuda ? h('p', { clase: 'campo__ayuda', id: `${id}-ayuda` }, campo.ayuda) : null;
  const describe = [ayuda && `${id}-ayuda`, `${id}-error`].filter(Boolean).join(' ');
  const opcional = !campo.requerido && campo.tipo !== 'checkbox' ? h('span', { clase: 'campo__opcional' }, ' (opcional)') : null;

  if (campo.tipo === 'checkbox') {
    const control = h('input', { type: 'checkbox', id, name: campo.nombre, 'aria-describedby': describe });
    control.checked = Boolean(campo.valor);
    controles.set(campo.nombre, control);
    return h('div', { clase: 'campo campo--casilla' }, control, h('label', { for: id }, campo.etiqueta), error);
  }

  let control;
  if (campo.tipo === 'select') {
    control = h(
      'select',
      { id, name: campo.nombre, 'aria-describedby': describe, required: campo.requerido },
      campo.valor === undefined ? h('option', { value: '' }, 'Elija una opción') : null,
      campo.opciones.map((o) => h('option', { value: o.valor }, o.texto))
    );
    if (campo.valor !== undefined) control.value = String(campo.valor);
  } else {
    control = h('input', {
      id,
      name: campo.nombre,
      type: campo.tipo ?? 'text',
      maxlength: campo.max,
      max: campo.tipo === 'date' ? hoyISO() : null,
      inputmode: campo.tipo === 'tel' ? 'tel' : null,
      autocomplete: campo.autocompletar ?? 'off',
      required: campo.requerido,
      'aria-describedby': describe
    });
    control.value = campo.valor ?? '';
  }
  control.addEventListener('input', () => marcarError(control, null));
  controles.set(campo.nombre, control);
  return h('div', { clase: 'campo' }, h('label', { for: id }, campo.etiqueta, opcional), control, ayuda, error);
}

function leerValor(campo, control) {
  if (campo.tipo === 'checkbox') return control.checked;
  const valor = control.value.trim();
  if (valor === '') return campo.requerido ? '' : null;
  return campo.numero ? Number(valor) : valor;
}

// Abre un formulario en el diálogo. alEnviar puede devolver una función que se ejecuta
// después de cerrarlo (por ejemplo, abrir la ficha recién creada).
function abrirFormulario({ titulo, descripcion, campos, textoBoton, alEnviar }) {
  const dialogo = $('#dialogo');
  const controles = new Map();
  const planos = campos.flatMap((c) => c.fila ?? [c]);
  const general = h('p', { clase: 'mensaje mensaje--error', role: 'alert', hidden: true });
  const boton = h('button', { type: 'submit', clase: 'boton boton--primario' }, textoBoton);
  const nodos = campos.map((c) => (c.fila ? h('div', { clase: 'fila-doble' }, c.fila.map((x) => crearCampo(x, controles))) : crearCampo(c, controles)));

  const formulario = h(
    'form',
    { clase: 'dialogo__contenido', novalidate: true },
    h('h2', { clase: 'dialogo__titulo', id: 'dialogo-titulo' }, titulo),
    descripcion ? h('p', { clase: 'dialogo__texto' }, descripcion) : null,
    general,
    nodos,
    h('div', { clase: 'dialogo__botones' }, h('button', { type: 'button', clase: 'boton boton--sutil', onclick: () => dialogo.close() }, 'Cancelar'), boton)
  );

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    general.hidden = true;
    const datos = {};
    let primerError = null;
    for (const campo of planos) {
      const control = controles.get(campo.nombre);
      const valor = leerValor(campo, control);
      const mensaje = validar(campo, valor);
      marcarError(control, mensaje);
      if (mensaje && !primerError) primerError = control;
      datos[campo.nombre] = valor;
    }
    if (primerError) {
      primerError.focus();
      return;
    }
    ocupado(boton, true, 'Guardando…');
    try {
      const despues = await alEnviar(datos);
      cerrarDialogo(despues);
    } catch (error) {
      if (!estado.sesion) return;
      erroresDelServidor(error, controles, (texto) => {
        general.textContent = texto;
        general.hidden = false;
      });
    } finally {
      ocupado(boton, false);
    }
  });

  mostrarDialogo(formulario);
  controles.values().next().value?.focus();
}

function abrirConfirmacion({ titulo, texto, textoBoton, alConfirmar }) {
  const dialogo = $('#dialogo');
  const general = h('p', { clase: 'mensaje mensaje--error', role: 'alert', hidden: true });
  const cancelar = h('button', { type: 'button', clase: 'boton boton--sutil', onclick: () => dialogo.close() }, 'Cancelar');
  const boton = h('button', { type: 'submit', clase: 'boton boton--peligro' }, textoBoton);
  const formulario = h(
    'form',
    { clase: 'dialogo__contenido' },
    h('h2', { clase: 'dialogo__titulo', id: 'dialogo-titulo' }, titulo),
    h('p', { clase: 'dialogo__texto' }, texto),
    general,
    h('div', { clase: 'dialogo__botones' }, cancelar, boton)
  );
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    general.hidden = true;
    ocupado(boton, true, 'Eliminando…');
    try {
      await alConfirmar();
      cerrarDialogo();
    } catch (error) {
      if (!estado.sesion) return;
      general.textContent = error.message;
      general.hidden = false;
    } finally {
      ocupado(boton, false);
    }
  });
  mostrarDialogo(formulario);
  cancelar.focus();
}

function mostrarDialogo(contenido) {
  const dialogo = $('#dialogo');
  const origen = document.activeElement?.dataset?.foco ?? null;
  alCerrarDialogo = () => {
    // El botón que abrió el diálogo pudo redibujarse: se busca por su marca
    const destino = origen && $(`[data-foco="${CSS.escape(origen)}"]`);
    if (destino) destino.focus();
    else if ($('#ficha').open) $('.ficha__cerrar')?.focus();
  };
  dialogo.replaceChildren(contenido);
  dialogo.setAttribute('aria-labelledby', 'dialogo-titulo');
  if (!dialogo.open) dialogo.showModal();
}

function cerrarDialogo(despues) {
  $('#dialogo').close();
  if (typeof despues === 'function') despues();
}

/* ---------- Estado de los servicios ---------- */

function renderServicios() {
  const textos = { ok: 'funcionando', caido: 'sin respuesta', revisando: 'revisando' };
  for (const lista of $$('[data-servicios]')) {
    lista.replaceChildren(
      ...servicios.map((s) => {
        const valor = estadoServicios.get(s.clave) ?? 'revisando';
        return h(
          'li',
          { 'data-estado': valor, title: `${s.nombre} (${s.url}): ${textos[valor]}` },
          h('span', { clase: 'servicios__luz', 'aria-hidden': 'true' }),
          s.nombre,
          h('span', { clase: 'oculto' }, `: ${textos[valor]}`)
        );
      })
    );
  }
}

async function revisarServicios() {
  await Promise.all(
    servicios.map(async (s) => {
      estadoServicios.set(s.clave, (await api.salud(s.url)) ? 'ok' : 'caido');
    })
  );
  renderServicios();
}

function vigilarServicios() {
  renderServicios();
  revisarServicios();
  setInterval(() => {
    if (document.visibilityState === 'visible') revisarServicios();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') revisarServicios();
  });
}

/* ---------- Inicio ---------- */

function prepararApp() {
  for (const boton of $$('.menu button')) boton.addEventListener('click', () => cambiarVista(boton.dataset.vista));
  $('#btn-salir').addEventListener('click', () => cerrarSesion());
  $('#btn-reporte').addEventListener('click', descargarReporte);
  $('#btn-nueva-persona').addEventListener('click', nuevaPersona);
  $('#btn-nueva-red').addEventListener('click', nuevaRed);
  $('#buscar-persona').addEventListener('input', (evento) => {
    estado.busqueda = evento.target.value;
    renderPersonas();
  });

  const ficha = $('#ficha');
  ficha.addEventListener('close', () => {
    const id = estado.fichaId;
    estado.fichaId = null;
    $(`[data-foco="persona-${id}"]`)?.focus();
  });
  // Clic fuera del panel lo cierra
  ficha.addEventListener('click', (evento) => {
    if (evento.target !== ficha) return;
    const r = ficha.getBoundingClientRect();
    const fuera = evento.clientX < r.left || evento.clientX > r.right || evento.clientY < r.top || evento.clientY > r.bottom;
    if (fuera) ficha.close();
  });

  $('#dialogo').addEventListener('close', () => {
    const accion = alCerrarDialogo;
    alCerrarDialogo = null;
    accion?.();
  });
}

async function iniciar() {
  configurarApi({
    obtenerToken: () => estado.sesion?.token,
    alNoAutorizado: (mensaje) => cerrarSesion(/inicie sesión/i.test(mensaje) ? frase(mensaje) : `${frase(mensaje)} Inicie sesión de nuevo.`)
  });
  prepararAcceso();
  prepararApp();
  vigilarServicios();
  $('#cargando').hidden = true;

  if (await atenderRegresoOAuth()) return;

  const sesion = cargarSesion();
  if (sesion) {
    estado.sesion = sesion;
    mostrarApp();
  } else {
    mostrarAcceso();
  }
}

iniciar();
