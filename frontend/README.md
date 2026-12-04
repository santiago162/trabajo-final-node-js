# Frontend de Gestión de Personal

Interfaz web que usa los tres microservicios (ramas `srv-autenticacion`, `srv-gestion` y `srv-reportes`). La documentación general del proyecto está en el README de la rama `main`.

| Pantalla | Servicio | Qué hace |
|---|---|---|
| Acceso | srv-autenticacion | Iniciar sesión, crear cuenta, verificar el código del correo y entrar con Google o Facebook |
| Personas | srv-gestion | Lista de personas, ficha con teléfonos y redes sociales, agregar, editar y eliminar |
| Redes sociales | srv-gestion | Catálogo de redes que se pueden asignar a las personas |
| Mi cuenta | srv-autenticacion | Datos de la cuenta con la que se inició sesión |
| Descargar reporte PDF | srv-reportes | Descarga `reporte_personas_AAAA-MM-DD.pdf` |

Está hecha con HTML, CSS y JavaScript sin librerías ni compilación: no hay que ejecutar `npm install`. `servidor.mjs` solo usa Node (20.12 o superior).

## Cómo iniciarla

Con los tres servicios ya encendidos:

```powershell
npm start
```

Abra http://localhost:4000.

## Configuración

`servidor.mjs` entrega el archivo `/config.js` con las direcciones de los servicios. Se cambian con variables de entorno:

| Variable | Por defecto |
|---|---|
| `PORT` | `4000` |
| `AUTH_URL` | `http://localhost:3001` |
| `GESTION_URL` | `http://localhost:3000` |
| `REPORTES_URL` | `http://localhost:3002` |

## Google y Facebook

Después de aceptar en Google o Facebook, srv-autenticacion envía a la persona a `APP_REDIRECT_URL` con un código de un solo uso. El frontend lo cambia por el token (`POST /api/auth/oauth/token`) sin que la persona haga nada. Para eso, en `srv-autenticacion/.env`:

```
APP_REDIRECT_URL=http://localhost:4000/
```

Las direcciones de retorno configuradas en Google Cloud y en Meta no cambian: siguen siendo las de srv-autenticacion (`/api/auth/google/callback` y `/api/auth/facebook/callback`).

## Seguridad

- El token se guarda en `sessionStorage`: se borra al cerrar la pestaña y la sesión se cierra sola cuando el token vence o cuando un servicio responde 401.
- Todo el contenido se arma con `textContent`, nunca con `innerHTML`, así que ningún dato guardado puede ejecutar código en la página.
- `servidor.mjs` envía una política de seguridad de contenido (CSP): la página solo ejecuta sus propios scripts y solo se conecta a los tres servicios.
- `Referrer-Policy: no-referrer`, para que el código que llega en la URL no se envíe a otros sitios.

## Despliegue (opcional)

En Render se puede publicar como **Web Service** con el comando `node servidor.mjs` y las variables `AUTH_URL`, `GESTION_URL` y `REPORTES_URL` con las direcciones `https://...onrender.com`. Después:

- En srv-autenticacion, `APP_REDIRECT_URL` pasa a ser la dirección del frontend.
- En los tres servicios, `CORS_ORIGINS` debe incluir la dirección del frontend (o `*`).
