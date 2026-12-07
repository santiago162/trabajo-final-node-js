# Gestión de Personal: backend con microservicios

Backend en Node.js y Express para administrar el personal de una organización: personas, teléfonos y perfiles en redes sociales. Se consume desde una app en React Native.

- **Ingreso:** antes de ver cualquier dato, cada usuario inicia sesión con su **correo verificado** (EmailJS), con **Google** o con **Facebook** (OAuth 2.0, flujo Authorization Code).
- **Reporte:** se puede descargar en **PDF**.

Son tres microservicios independientes, cada uno en su propia rama y con su propio despliegue. Comparten `JWT_SECRET`: autenticación firma el token y los otros dos lo verifican por su cuenta.

> **El código de cada microservicio está en su rama, no en `main`:**
>
> | Rama | Contenido |
> |---|---|
> | [`srv-autenticacion`](https://github.com/santiago162/trabajo-final-node-js/tree/srv-autenticacion) | Registro, verificación con EmailJS, login con correo, Google y Facebook, y JWT |
> | [`srv-gestion`](https://github.com/santiago162/trabajo-final-node-js/tree/srv-gestion) | CRUD de personas, teléfonos, redes sociales y perfiles sociales |
> | [`srv-reportes`](https://github.com/santiago162/trabajo-final-node-js/tree/srv-reportes) | Reporte de personas en PDF con `pdfkit` |
> | `main` (esta rama) | Documentación, SQL, Postman, evidencias y el cliente web `frontend/` |
>
> Para verlas en GitHub, use el selector de ramas o los enlaces de la tabla.

## Contenido

1. [Arquitectura](#1-arquitectura)
2. [Ramas, plataformas y direcciones](#2-ramas-plataformas-y-direcciones)
3. [Instalación local](#3-instalación-local)
4. [Base de datos en Supabase](#4-base-de-datos-en-supabase)
5. [Variables de entorno](#5-variables-de-entorno)
6. [Configuración de Google, Facebook y EmailJS](#6-configuración-de-google-facebook-y-emailjs)
7. [Despliegue en Render](#7-despliegue-en-render)
8. [Endpoints](#8-endpoints)
9. [Patrones de diseño](#9-patrones-de-diseño)
10. [Paquete para el PDF](#10-paquete-para-el-pdf)
11. [Validaciones, encapsulamiento y errores](#11-validaciones-encapsulamiento-y-errores)
12. [Postman, evidencias y reporte de ejemplo](#12-postman-evidencias-y-reporte-de-ejemplo)

---

## 1. Arquitectura

```mermaid
flowchart LR
    APP["App React Native<br/>o Postman"]

    subgraph AUTH["srv-autenticacion · 3001"]
      A1["Registro, verificación,<br/>login, OAuth 2.0"]
      A2["Firma el JWT (HS256)"]
    end
    subgraph GES["srv-gestion · 3000"]
      G1["Personas, teléfonos,<br/>redes y perfiles"]
      G2["Verifica el JWT"]
    end
    subgraph REP["srv-reportes · 3002"]
      R1["PDF con pdfkit"]
      R2["Verifica el JWT"]
    end

    DBA[("Supabase<br/>esquema authentication")]
    DBG[("Supabase<br/>esquema personal_management")]
    EXT["Google · Facebook · EmailJS"]

    APP -- "HTTPS + JWT" --> AUTH
    APP -- "HTTPS + JWT" --> GES
    APP -- "HTTPS + JWT" --> REP
    AUTH --> DBA
    AUTH -- HTTPS --> EXT
    GES --> DBG
    REP -- "HTTPS (reenvía el JWT)<br/>GET /api/usuarios" --> GES
```

| Microservicio | Rama | Puerto local | Datos | Responsabilidad |
|---|---|---|---|---|
| Autenticación | `srv-autenticacion` | 3001 | Esquema `authentication` | Registro, verificación del correo, inicio de sesión (correo, Google, Facebook) y emisión del JWT |
| Gestión de personal | `srv-gestion` | 3000 | Esquema `personal_management` | CRUD de personas, teléfonos, redes sociales y perfiles sociales |
| Reportes | `srv-reportes` | 3002 | Sin base propia | PDF con los datos que entrega gestión por HTTPS |

### Reglas de arquitectura

- Ningún servicio consulta las tablas de otro. Reportes pide los datos a gestión por HTTPS y reenvía el token de quien solicita el PDF.
- Cada servicio se organiza por capas: `routes → middleware → controllers → services → models` (más `repositories` para el SQL).
- Cada servicio protegido verifica el JWT por sí mismo y responde 401 si falta, es falso o expiró.
- No se usa Supabase Auth: Supabase es solo la base de datos PostgreSQL.

### Flujo de OAuth 2.0 (Google y Facebook)

```mermaid
sequenceDiagram
    participant App as App / navegador
    participant Auth as srv-autenticacion
    participant P as Google / Facebook
    App->>Auth: GET /api/auth/google
    Auth->>Auth: genera state aleatorio y guarda su hash (10 min)
    Auth-->>App: 302 a la pantalla de consentimiento (con state)
    App->>P: la persona inicia sesión y acepta
    P-->>App: 302 a /api/auth/google/callback?code&state
    App->>Auth: callback
    Auth->>Auth: valida y consume el state (un solo uso)
    Auth->>P: cambia el code por tokens (con el client secret)
    Auth->>P: pide el perfil (correo, nombre)
    Auth->>Auth: crea la cuenta o vincula la identidad por correo
    Auth-->>App: 302 a APP_REDIRECT_URL?codigo=… (un solo uso, 5 min)
    App->>Auth: POST /api/auth/oauth/token { codigo }
    Auth-->>App: 200 { token } (el JWT nunca viaja en la URL)
```

Si la persona cancela, el `state` no es válido o el proveedor no entrega un correo, el callback redirige a `APP_REDIRECT_URL?error=…&mensaje=…` con un mensaje claro.

---

## 2. Ramas, plataformas y direcciones

| Rama | Contenido | Plataforma | Dirección pública |
|---|---|---|---|
| `main` | README, `parametrization/` (SQL), `postman/`, `docs/`, el cliente web `frontend/` y herramientas para trabajar en local (`base-datos-local/`, `configuracion-local/`, `.vscode/`, `INICIO-RAPIDO.md`) | No se despliega | — |
| `srv-autenticacion` | Solo el microservicio de autenticación | Render | `https://REEMPLAZAR-srv-autenticacion.onrender.com` |
| `srv-gestion` | Solo el microservicio de gestión de personal | Render | `https://REEMPLAZAR-srv-gestion.onrender.com` |
| `srv-reportes` | Solo el microservicio de reportes | Render | `https://REEMPLAZAR-srv-reportes.onrender.com` |

> Reemplace las direcciones por las que asigne Render al desplegar. `GET /` en cada una confirma que el servicio está activo.

- En cada rama de servicio, `package.json` está en la raíz, junto a `.env.example`, `.gitignore`, `README.md` y `src/`.
- Las ramas de servicio no se fusionan entre sí ni con `main`.

---

## 3. Instalación local

Requisitos: **Node.js 20.12 o superior** (se usa `process.loadEnvFile()` para leer `.env`), Git y un proyecto de Supabase con los esquemas creados (sección 4).

```bash
git clone https://github.com/santiago162/trabajo-final-node-js.git gestion-personal-backend
cd gestion-personal-backend               # rama main: documentación, SQL y Postman

# Cada servicio en su propia carpeta, desde su rama
git worktree add srv-autenticacion srv-autenticacion
git worktree add srv-gestion srv-gestion
git worktree add srv-reportes srv-reportes
```

> Cada carpeta `srv-*` es un *worktree*: muestra el contenido de su rama y sus commits van a esa rama. Por eso `main` las ignora en su `.gitignore`: el código de los servicios no se guarda en `main`, sino en sus ramas. También puede clonar cada rama por separado: `git clone -b srv-gestion --single-branch https://github.com/santiago162/trabajo-final-node-js.git srv-gestion`.

En cada servicio:

```bash
cd srv-autenticacion
cp .env.example .env      # complete los valores (sección 5)
npm install
npm run dev               # se reinicia al guardar cambios; o npm start
```

Arranque los tres servicios, cada uno en su propia terminal:

| Servicio | Comando | Comprobación |
|---|---|---|
| srv-autenticacion | `npm run dev` en `srv-autenticacion/` | `http://localhost:3001/` |
| srv-gestion | `npm run dev` en `srv-gestion/` | `http://localhost:3000/` |
| srv-reportes | `npm run dev` en `srv-reportes/` (con `GESTION_URL=http://localhost:3000`) | `http://localhost:3002/` |

Opciones útiles en desarrollo:

- **Correo sin EmailJS:** `EMAIL_PROVEEDOR=consola` en `srv-autenticacion` escribe el código y el enlace de verificación en la terminal en vez de enviarlos. Con `NODE_ENV=production` siempre se usa EmailJS.
- **OAuth en local:** Google acepta `http://localhost:3001/api/auth/google/callback` como dirección de retorno. Facebook exige HTTPS: use un túnel (por ejemplo `cloudflared tunnel --url http://localhost:3001`) y ponga esa dirección en `PUBLIC_URL`.

---

## 4. Base de datos en Supabase

Basta un proyecto con dos esquemas. Cada servicio usa solo el suyo y no se crea nada en `public`, porque Supabase lo expone por su Data API.

| Script (rama `main`) | Esquema | Tablas | Lo usa |
|---|---|---|---|
| `parametrization/01_authentication.sql` | `authentication` | `CUENTA`, `IDENTIDAD_PROVEEDOR`, `VERIFICACION_CORREO`, `OAUTH_ESTADO`, `CODIGO_INTERCAMBIO` | srv-autenticacion |
| `parametrization/02_personal_management.sql` | `personal_management` | `USUARIO`, `TELEFONO`, `RED_SOCIAL`, `PERFIL_SOCIAL` | srv-gestion |

### Pasos

1. Cree el proyecto en [supabase.com](https://supabase.com) y guarde la contraseña de la base de datos.
2. En **SQL Editor**, ejecute `01_authentication.sql` y luego `02_personal_management.sql`.
   - Se pueden ejecutar varias veces: no borran ni duplican datos.
   - Incluyen datos de ejemplo ficticios (correos `@ejemplo.com`).
3. En **Connect**, copie los datos del **Session pooler**:
   - Host: `aws-0-<region>.pooler.supabase.com`
   - Puerto: `5432`
   - Usuario: `postgres.<ref-del-proyecto>`

   La conexión directa del plan gratuito solo usa IPv6 y Render no la alcanza.
4. Esos valores van en `DB_HOST`, `DB_PORT`, `DB_USER` y `DB_PASSWORD` de srv-autenticacion y srv-gestion, con `DB_SSL=true`. También puede usar una sola `DATABASE_URL`.

### Cambios respecto al modelo de las clases 10 y 11 (MySQL)

- Identificadores con `GENERATED BY DEFAULT AS IDENTITY`.
- `INSERT … RETURNING`.
- Código `23505` traducido a 409. Código `23503` traducido a 400 al insertar o actualizar y a 409 al borrar.
- `url_perfil` y `url` ampliadas a `VARCHAR(255)`.
- `CHECK` para el tipo de teléfono, el estado y los indicadores 0/1.
- Índice único sin distinguir mayúsculas para el nombre de la red social.

---

## 5. Variables de entorno

Cada rama trae su `.env.example` sin valores secretos. En local se copian a `.env`, que nunca se sube porque está en `.gitignore`; en Render se crean en **Environment**. **`JWT_SECRET` debe ser idéntico en los tres servicios.** Para generar uno:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### srv-autenticacion

| Variable | Ejemplo / valor | Descripción |
|---|---|---|
| `PORT` | `3001` | Render la asigna sola |
| `NODE_ENV` | `production` | En producción el correo siempre sale por EmailJS y los logs se escriben en JSON |
| `PUBLIC_URL` | `https://…-srv-autenticacion.onrender.com` | Dirección pública del servicio. En Render es opcional: se toma de `RENDER_EXTERNAL_URL`. Con ella se arman las direcciones de retorno de OAuth y el enlace de verificación |
| `CORS_ORIGINS` | `*` | Orígenes permitidos, separados por coma |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_POOL_MAX` | Pooler de Supabase | Conexión a PostgreSQL (o `DATABASE_URL`) |
| `JWT_SECRET` | 48 bytes aleatorios | Firma del JWT (mínimo 32 caracteres) |
| `JWT_EXPIRES_IN` | `1h` | Duración del token (`15m`, `1h`, `1d`…) |
| `EMAIL_PROVEEDOR` | `emailjs` | `emailjs` o `consola` (solo desarrollo) |
| `APP_NOMBRE` | `Gestión de Personal` | Nombre que aparece en el correo |
| `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` | Panel de EmailJS | Envío del correo de verificación |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud Console | OAuth con Google |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | Meta for Developers | OAuth con Facebook |
| `FACEBOOK_GRAPH_VERSION` | `v23.0` | Versión de la Graph API |
| `APP_REDIRECT_URL` | `<PUBLIC_URL>/api/auth/oauth/resultado` | A dónde vuelve el navegador con el código de un solo uso. En la revisión con la app: el enlace profundo (`miapp://auth`) |
| `OAUTH_TIMEOUT_MS` | `10000` | Espera máxima de las llamadas a Google y Facebook |

### srv-gestion

| Variable | Ejemplo / valor | Descripción |
|---|---|---|
| `PORT`, `NODE_ENV`, `CORS_ORIGINS` | `3000`, `production`, `*` | Igual que arriba |
| `ZONA_HORARIA` | `America/Bogota` | Día de referencia para calcular la edad y validar que la fecha de nacimiento no sea futura |
| `DB_*` o `DATABASE_URL` | Pooler de Supabase | Conexión a PostgreSQL |
| `JWT_SECRET` | El mismo de autenticación | Verificación del token |

### srv-reportes

| Variable | Ejemplo / valor | Descripción |
|---|---|---|
| `PORT`, `NODE_ENV`, `CORS_ORIGINS` | `3002`, `production`, `*` | Igual que arriba |
| `ZONA_HORARIA` | `America/Bogota` | Fecha y hora de generación y fecha del nombre del archivo |
| `JWT_SECRET` | El mismo de autenticación | Verificación del token |
| `GESTION_URL` | `https://…-srv-gestion.onrender.com` | Dirección pública de srv-gestion, sin `/` final |
| `GESTION_TIMEOUT_MS` | `70000` | Espera máxima por intento. Render gratuito tarda cerca de un minuto en despertar un servicio |
| `GESTION_REINTENTOS` | `2` | Reintentos ante caída de red o error 5xx |
| `GESTION_ESPERA_REINTENTO_MS` | `1500` | Espera inicial entre reintentos; se duplica en cada uno |

---

## 6. Configuración de Google, Facebook y EmailJS

Sustituya `<AUTH>` por la dirección pública de srv-autenticacion, por ejemplo `https://mi-srv-autenticacion.onrender.com`.

### Google (Google Cloud Console)

1. Cree un proyecto y abra **APIs y servicios → Pantalla de consentimiento de OAuth** (Google Auth Platform):
   - Tipo **Externo**, con el nombre de la app y su correo.
   - Alcances: `openid`, `.../auth/userinfo.email` y `.../auth/userinfo.profile`.
   - Mientras la app esté **en prueba**, agregue en **Usuarios de prueba** los correos que van a ingresar.
2. En **Credenciales → Crear credenciales → ID de cliente de OAuth**, elija tipo **Aplicación web**.
3. En **URI de redireccionamiento autorizados** agregue `<AUTH>/api/auth/google/callback` (y `http://localhost:3001/api/auth/google/callback` para local).
4. Copie el ID de cliente en `GOOGLE_CLIENT_ID` y el secreto en `GOOGLE_CLIENT_SECRET`.

El servicio pide solo `openid email profile` y rechaza las cuentas cuyo correo Google no marque como verificado.

### Facebook (Meta for Developers)

1. En [developers.facebook.com](https://developers.facebook.com), cree una app con el caso de uso **Autenticar y solicitar datos a los usuarios con el inicio de sesión con Facebook**.
2. En **Inicio de sesión con Facebook → Configuración**, agregue en **URI de redireccionamiento de OAuth válidos** la dirección `<AUTH>/api/auth/facebook/callback`. Deje activados **Inicio de sesión con OAuth del cliente** e **Inicio de sesión con OAuth web**.
3. En **Permisos**, verifique que estén `email` y `public_profile`.
4. En **Configuración de la app → Básica**, copie el **Identificador de la app** en `FACEBOOK_APP_ID` y la **Clave secreta** en `FACEBOOK_APP_SECRET`. En ese mismo panel complete la URL de la política de privacidad, que Meta exige.
5. En modo desarrollo solo pueden ingresar las cuentas con un rol en la app. Agréguelas en **Roles de la app → Roles** (evaluadores).

Las llamadas a la Graph API llevan `appsecret_proof`. Si la persona no concede el permiso de correo, o su cuenta no tiene uno, el servicio responde con un error claro (`sin_correo`), y el siguiente intento vuelve a pedir el permiso (`auth_type=rerequest`).

### EmailJS

1. En [emailjs.com](https://www.emailjs.com), vaya a **Email Services → Add New Service**, conecte un correo (por ejemplo Gmail) y copie el **Service ID** en `EMAILJS_SERVICE_ID`.
2. En **Email Templates → Create New Template**, configure:
   - **To Email:** `{{to_email}}`
   - **Subject:** `Verifique su correo en {{app_nombre}}`
   - **Content**, por ejemplo:

     ```
     Hola {{to_name}}:

     Su código de verificación es: {{codigo}}
     Vence en {{minutos_codigo}} minutos y admite 5 intentos.

     También puede verificar su cuenta con este enlace (válido por {{horas_enlace}} horas):
     {{enlace}}

     Si no creó una cuenta en {{app_nombre}}, ignore este mensaje.
     ```
   - Copie el **Template ID** en `EMAILJS_TEMPLATE_ID`.
3. En **Account → General**, copie la **Public Key** en `EMAILJS_PUBLIC_KEY` y la **Private Key** en `EMAILJS_PRIVATE_KEY`.
4. En **Account → Security**, active **Allow EmailJS API for non-browser applications**. Viene desactivado, y sin esto el backend no puede enviar.

| Variable de la plantilla | Contenido |
|---|---|
| `{{to_email}}` | Correo del destinatario |
| `{{to_name}}` | Nombre registrado |
| `{{codigo}}` | Código de 6 dígitos (15 minutos, 5 intentos, un solo uso) |
| `{{enlace}}` | Enlace de verificación (24 horas, un solo uso) |
| `{{minutos_codigo}}`, `{{horas_enlace}}` | Vigencias |
| `{{app_nombre}}` | Valor de `APP_NOMBRE` |

El plan gratuito permite 200 envíos al mes y 1 por segundo. Pruebe enviando a un correo distinto del suyo.

---

## 7. Despliegue en Render

Se crea **un Web Service por microservicio**, en este orden:

1. **srv-autenticacion**, para conocer su dirección y registrarla en Google y Facebook.
2. **srv-gestion**.
3. **srv-reportes**, con `GESTION_URL` apuntando a gestión.

### Pasos para cada servicio

1. **New → Web Service** y conecte el repositorio de GitHub.
2. **Branch:** la rama del servicio (`srv-autenticacion`, `srv-gestion` o `srv-reportes`). Deje **Root Directory** vacío: `package.json` está en la raíz de la rama.
3. Configure el servicio:
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
4. En **Environment**, cree las variables de la sección 5 con sus propias credenciales y el mismo `JWT_SECRET` en los tres. `PORT` no hace falta: Render la asigna.
5. (Opcional) En **Settings → Health Check Path**, ponga `/salud`. En autenticación y gestión comprueba la base de datos; en reportes, que gestión responda.
6. Abra la dirección pública: `GET /` debe responder `{"servicio":"…","mensaje":"Servicio … activo",…}`.

### Después de desplegar autenticación

- Registre `<AUTH>/api/auth/google/callback` en Google y `<AUTH>/api/auth/facebook/callback` en Facebook.
- Defina `APP_REDIRECT_URL=<AUTH>/api/auth/oauth/resultado`.

### Tenga en cuenta en la nube

- **Suspensión:** los servicios gratuitos se suspenden tras 15 minutos sin tráfico y tardan cerca de un minuto en volver. Reportes espera hasta 70 s por intento y reintenta ante caídas. Antes de una revisión, abra las tres direcciones para despertarlos.
- **Memoria:** el servicio puede reiniciarse en cualquier momento. Por eso el `state` de OAuth, los códigos de un solo uso y los intentos de verificación se guardan en la base de datos, nunca en memoria.
- **Archivos:** el PDF se arma en memoria y se envía directamente. No se guarda en disco.
- **Supabase:** pausa los proyectos gratuitos tras una semana sin actividad. Revise que el proyecto esté activo antes de la revisión.
- **Revisión con la app:** cambie `APP_REDIRECT_URL` al enlace profundo de la app (por ejemplo `miapp://auth`). El servicio le agrega `?codigo=…` o `?error=…&mensaje=…`.

> **Vercel:** el código lee `VERCEL_PROJECT_PRODUCTION_URL` como dirección pública. Si usa Vercel, cree un proyecto por rama (**Settings → Environments → Production → Branch Tracking**), use el pooler en modo **transaction** (puerto 6543) y entregue el dominio de producción. La guía y las pruebas de este repositorio se hicieron pensando en Render.

---

## 8. Endpoints

Las respuestas son JSON, salvo el PDF y las redirecciones de OAuth. La sesión viaja en el encabezado `Authorization: Bearer <token>`, sin cookies. Los errores de los tres servicios tienen el mismo formato:

```json
{ "error": "Los datos enviados no son válidos", "detalles": [{ "campo": "correo", "mensaje": "El campo correo no tiene un formato de correo válido" }] }
```

### srv-autenticacion (`/api/auth`)

| Método | Ruta | Entrada | Respuestas |
|---|---|---|---|
| GET | `/` | — | 200, servicio activo |
| GET | `/salud` | — | 200 si la base responde, 503 si no |
| POST | `/api/auth/registro` | `correo`, `password`, `nombre` | 201 y envío de la verificación · 400 · 409 correo existente |
| POST | `/api/auth/verificar` | `correo`, `codigo` | 200 · 400 inválido, usado, vencido o sin intentos |
| GET | `/api/auth/verificar?token=` | `token` del enlace | 200 (página HTML en el navegador, JSON en otro cliente) · 400 |
| POST | `/api/auth/reenviar-verificacion` | `correo` | 200 (anula la verificación anterior) · 429 antes de 60 s · 502/503 si falla el envío |
| POST | `/api/auth/login` | `correo`, `password` | 200 `{ token, tipo, expiraEn, cuenta }` · 401 (mismo mensaje para correo inexistente o clave errada) · 403 sin verificar |
| GET | `/api/auth/google` | — | 302 a Google con `state` |
| GET | `/api/auth/google/callback` | `code`, `state` | 302 a `APP_REDIRECT_URL?codigo=` o `?error=&mensaje=` |
| GET | `/api/auth/facebook` | — | 302 a Facebook con `state` |
| GET | `/api/auth/facebook/callback` | `code`, `state` | 302 a `APP_REDIRECT_URL?codigo=` o `?error=&mensaje=` |
| POST | `/api/auth/oauth/token` | `codigo` | 200 `{ token, … }` · 401 inválido, usado o vencido |
| GET | `/api/auth/oauth/resultado` | `codigo` (query) | 200, muestra el código para probar sin la app (JSON si se pide JSON) |
| GET | `/api/auth/perfil` | Token | 200 cuenta sin datos sensibles · 401 |

### srv-gestion (todas las rutas de `/api` exigen token)

| Método | Ruta | Cuerpo | Respuestas |
|---|---|---|---|
| GET | `/api/usuarios` | — | 200, personas activas con teléfonos y perfiles |
| GET | `/api/usuarios/:id` | — | 200 con teléfonos y perfiles · 404 |
| POST | `/api/usuarios` | `primerNombre`, `segundoNombre`, `primerApellido`, `segundoApellido`, `fechaNacimiento` (AAAA-MM-DD), `ciudadDomicilio` | 201 · 400 |
| PUT | `/api/usuarios/:id` | Campos a cambiar | 200 · 400 · 404 |
| DELETE | `/api/usuarios/:id` | — | 200 borrado lógico (`estado = 0`) · 404 |
| GET | `/api/telefonos` | — | 200 |
| GET | `/api/telefonos/usuario/:usuarioId` | — | 200 · 404 |
| POST | `/api/telefonos` | `numeroTelefono`, `tipoTelefono` (Celular, Fijo, Trabajo, Otro), `usuarioId`, `activo` | 201 · 400 |
| PUT | `/api/telefonos/:id` | Campos a cambiar | 200 · 400 · 404 |
| DELETE | `/api/telefonos/:id` | — | 200 · 404 |
| GET | `/api/redes-sociales` | — | 200 |
| POST | `/api/redes-sociales` | `nombre`, `url` | 201 · 400 · 409 nombre repetido |
| PUT | `/api/redes-sociales/:id` | Campos a cambiar | 200 · 400 · 404 · 409 |
| DELETE | `/api/redes-sociales/:id` | — | 200 · 404 · 409 si tiene perfiles |
| GET | `/api/perfiles-sociales` | — | 200 |
| GET | `/api/perfiles-sociales/usuario/:usuarioId` | — | 200 · 404 |
| POST | `/api/perfiles-sociales` | `redSocialId`, `usuarioId`, `urlPerfil` | 201 · 400 · 409 perfil duplicado |
| PUT | `/api/perfiles-sociales/:redSocialId/:usuarioId` | `urlPerfil` | 200 · 400 · 404 |
| DELETE | `/api/perfiles-sociales/:redSocialId/:usuarioId` | — | 200 · 404 |

`GET /` confirma que el servicio está activo y `GET /salud` comprueba la base de datos.

### srv-reportes

| Método | Ruta | Protección | Respuestas |
|---|---|---|---|
| GET | `/api/reportes/personas` | Token | 200 PDF (`Content-Type: application/pdf`, `Content-Disposition: attachment; filename="reporte_personas_AAAA-MM-DD.pdf"`) · 401 · 502/503 en JSON si gestión falla |
| GET | `/` | — | 200, servicio activo |
| GET | `/salud` | — | 200 si gestión responde, 503 si no |

---

## 9. Patrones de diseño

Todos están implementados en el proyecto y participan en el funcionamiento real del servicio. Ninguno es un ejemplo aislado ni algo que ya trae una librería.

| Patrón | Servicio y archivo | Problema que resuelve | Justificación |
|---|---|---|---|
| **Strategy** | srv-autenticacion · `src/strategies/EstrategiaIngreso.js`, `CorreoEstrategia.js`, `GoogleEstrategia.js`, `FacebookEstrategia.js` | Hay tres formas de ingresar con pasos muy distintos: comparar la contraseña con su hash, o intercambiar un código con Google o con Facebook. Todas deben terminar en la misma cuenta y en el mismo JWT. | `AuthService` y `OAuthService` llaman `estrategia.autenticar()` sin un `if` por proveedor. Agregar otro proveedor es crear una clase nueva sin tocar los servicios (abierto/cerrado). |
| **Factory Method** | srv-autenticacion · `src/strategies/fabricaEstrategias.js`<br>srv-reportes · `src/reports/fabricaReportes.js` | Cada estrategia se construye con dependencias distintas: repositorios, credenciales, adaptador, tiempo de espera. Algo parecido pasa con cada tipo de reporte. | Quien necesita la estrategia o el generador solo pide su tipo (`crear('google')`, `crear('personas')`). La fábrica concentra cómo se construye, valida el tipo y evita repetir esa lógica en los servicios. |
| **Adapter** | srv-autenticacion · `src/adapters/perfilesProveedor.js` (`GooglePerfilAdapter`, `FacebookPerfilAdapter`) → `src/models/PerfilExterno.js` | Google entrega `sub`, `email`, `email_verified` y `name`. Facebook entrega `id`, `email` y `name`, y puede omitir el correo. | Ambos se convierten al mismo `PerfilExterno`, que además valida que haya un correo verificado. La vinculación de cuentas trabaja con una sola forma de perfil, sin importar el proveedor. |
| **Repository** | srv-autenticacion · `src/repositories/*.js`<br>srv-gestion · `src/repositories/*.js` | El SQL mezclado en servicios o controladores es difícil de revisar y de proteger. | Todo el SQL, siempre con parámetros `$1, $2…`, vive en los repositorios, que devuelven modelos del dominio. Servicios y controladores no ven SQL. |
| **Observer** | srv-autenticacion · `src/events/EventBus.js`, `src/events/suscriptores.js` (emisores: `AuthService`, `VerificacionService`) | Registrar una cuenta dispara el envío del correo, y ese envío puede fallar. El registro no debe depender del proveedor de correo ni caerse con él. | `AuthService` publica `cuenta registrada`. El suscriptor de correo envía la verificación por EmailJS y el de auditoría registra el evento. Si el envío falla, la cuenta queda creada, se informa y se puede pedir el reenvío. |
| **Singleton** | Los tres servicios · `src/utils/logger.js`<br>srv-autenticacion y srv-gestion · `src/config/database.js` | Varias instancias del pool agotarían las conexiones del pooler de Supabase. Varios registradores producirían formatos distintos. | Un único pool (`Database.obtener()`) y un único logger por proceso, con constructor protegido. El detalle técnico de los errores se registra en un solo lugar y nunca llega al cliente. |
| **Chain of Responsibility** | srv-gestion · `src/validations/Eslabon.js`, `src/validations/eslabones.js` (usados en `TelefonoService`, `PerfilSocialService`, `RedSocialService`) | Antes de crear un teléfono o un perfil hay que comprobar varias reglas en orden (la persona existe y está activa, la red existe, no hay un perfil duplicado), y cada una responde con su propio código (400, 404 o 409). | Cada regla es un eslabón reutilizable y `crearCadena()` las arma por operación. La cadena se detiene en el primer fallo. Agregar una regla no modifica las demás. |
| **Decorator** | srv-reportes · `src/decorators/clienteGestionDecoradores.js` (`ConReintentos`, `ConMedicionDeTiempo`), compuestos en `src/contenedor.js` | Render suspende los servicios gratuitos, así que la llamada a gestión puede fallar mientras despierta. Además conviene medir cuánto tarda. | Se envuelve el `GestionHttpCliente` sin modificarlo: los reintentos con espera creciente (solo para caídas de red y errores 5xx) y la medición del tiempo son capas que se pueden quitar o reordenar. |
| **Facade** | srv-reportes · `src/services/ReporteFacade.js` | Generar el reporte implica llamar a gestión con reintentos, adaptar los datos, ordenarlos y dibujar el PDF. | El controlador solo llama `generarReportePersonas()`, que consulta, organiza y dibuja, y devuelve el archivo completo o un error. Nunca entrega un PDF a medias. |
| **Template Method** (adicional) | srv-autenticacion · `src/strategies/OAuthEstrategia.js` | Google y Facebook siguen los mismos pasos (cambiar el código por tokens, pedir el perfil, adaptarlo y vincular la cuenta) con detalles distintos. | `autenticar()` fija el orden de los pasos y cada subclase define `urlAutorizacion()`, `intercambiarCodigo()` y `obtenerPerfil()`. |

---

## 10. Paquete para el PDF

| | |
|---|---|
| Paquete | **[pdfkit](https://www.npmjs.com/package/pdfkit)** `^0.21.0` |
| Instalación | `npm install pdfkit` (en la rama `srv-reportes`) |
| Declaración | `dependencies` del `package.json` de `srv-reportes`, para que Render lo instale al desplegar |
| Uso | `srv-reportes/src/reports/ReportePersonasPdf.js` |

Se eligió pdfkit por estas razones:

- Funciona en Node puro, sin navegador ni binarios del sistema (puppeteer sí los necesita), y por eso se despliega sin configuración extra.
- Sus fuentes estándar muestran tildes y eñes.
- Ajusta los textos largos a un ancho dado, lo que evita cortes y superposiciones.
- Con `bufferPages` permite volver a cada página al final para escribir "Página X de Y".

### Contenido del PDF

- **Encabezado:** título, fecha y hora de generación (America/Bogota), correo de la cuenta que lo pidió y total de personas.
- **Por persona:** nombre completo, fecha de nacimiento, edad y ciudad.
- **Teléfonos:** tabla con número, tipo y estado (Sí/No); "Sin registros" si no tiene.
- **Perfiles sociales:** tabla con la red y la dirección; "Sin registros" si no tiene.
- **Sin personas:** si no hay personas activas, el PDF lo indica.
- **Paginación:** las tablas que cruzan de página repiten su título y su encabezado, y cada página lleva "Página X de Y".

---

## 11. Validaciones, encapsulamiento y errores

### Validación de datos

Todo dato se valida en el servidor y la respuesta 400 indica qué campo falla (`detalles: [{ campo, mensaje }]`).

| Dato | Regla |
|---|---|
| Correo | Formato válido; se guarda sin espacios y en minúsculas |
| Contraseña | Mínimo 8 caracteres, con mayúscula, minúscula y número (máximo 128) |
| Textos | Obligatorios cuando corresponde y sin superar el tamaño de la columna |
| Fecha de nacimiento | `AAAA-MM-DD`, fecha real (no 30 de febrero), no futura y desde 1900 |
| Teléfono | De 7 a 15 dígitos, con `+` inicial opcional; tipo dentro de Celular, Fijo, Trabajo u Otro |
| Direcciones web | Deben empezar por `http://` o `https://` |
| Identificadores | Enteros positivos (en la ruta y en el cuerpo) |
| Campos de control | `edad`, `estado`, `verificada` y similares se ignoran si los envía el cliente |

### Encapsulamiento

- Las clases del dominio (`Cuenta`, `Usuario`, `Telefono`, `RedSocial`, `PerfilSocial`, `PersonaReporte`, servicios y repositorios) usan campos privados `#` y getters o setters que validan.
- El hash de la contraseña no tiene getter. Solo existe `coincideContrasena()`.
- Las respuestas nunca incluyen contraseñas, hashes, códigos ni secretos.
- Los controladores no contienen SQL y los modelos no conocen `req` ni `res`.

### Seguridad

| Elemento | Cómo se protege |
|---|---|
| Contraseñas | `crypto.scrypt` con sal aleatoria |
| Códigos de verificación, enlaces, `state` y códigos de intercambio | Se generan con `crypto.randomInt` y `crypto.randomBytes` y se guardan como HMAC-SHA256; se comparan con `timingSafeEqual` |
| Uso de los códigos | Un solo uso, con vencimiento y con consumo atómico en la base de datos |
| JWT | HS256, con emisor y vencimiento |
| Encabezados HTTP | `helmet` y CORS configurable |

### Gestión de errores

- `try/catch` en cada operación que puede fallar: base de datos, correo, proveedores OAuth, llamadas entre servicios y generación del PDF.
- Cada servicio tiene un manejador central (`src/middleware/errores.js`) que traduce los errores a 400, 401, 403, 404, 409, 429, 500, 502 o 503.
- La traza y el SQL solo se escriben en el log del servidor; nunca viajan en la respuesta.
- `unhandledRejection` y `uncaughtException` se registran sin detener el servicio.

---

## 12. Postman, evidencias y reporte de ejemplo

### Postman (`postman/`)

| Archivo | Contenido |
|---|---|
| `gestion_personal.postman_collection.json` | 60 peticiones con pruebas automáticas, en tres carpetas (Autenticación, Gestión y Reportes). Cubren casos correctos y de error: 400, 401, 403, 404 y 409 |
| `despliegue.postman_environment.json` | Direcciones desplegadas: reemplace `REEMPLAZAR-…` por las reales |
| `local.postman_environment.json` | `http://localhost:3001`, `:3000` y `:3002` |

Variables de la colección:

- `auth_url`, `gestion_url` y `reportes_url`: direcciones de los servicios.
- `token`: se guarda solo al ejecutar **Iniciar sesión con correo** o **Canjear código OAuth**.
- `correo_prueba` y `password_prueba`: complételas en Postman. No exporte la colección con ellas guardadas.
- `correo_registro`, `codigo_verificacion` y `codigo_oauth`: para los pasos que dependen del correo o del navegador.

Para ejecutarla:

1. Importe la colección y el entorno.
2. Complete `correo_prueba` y `password_prueba`.
3. Ejecute **1. Autenticación → Inicio de sesión con correo**.
4. Ejecute las carpetas 2 y 3. También puede usar el **Collection Runner**.

Los pasos que necesitan el código del correo o el del navegador (OAuth) se completan a mano.

### Evidencias y reporte

- `docs/evidencias/`: capturas del funcionamiento desplegado (la lista está en `docs/evidencias/README.md`).
- `docs/reporte_ejemplo.pdf`: PDF generado por el sistema.

**La cuenta de prueba (correo y contraseña) se entrega al instructor por un medio privado. No está en el repositorio.**
