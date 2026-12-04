# Evidencias

Capturas del sistema **desplegado** que pide la entrega. Antes de guardarlas, revise que no se vean secretos: claves, `JWT_SECRET`, contraseñas, tokens completos ni la cadena de conexión.

| Archivo sugerido | Qué debe mostrar |
|---|---|
| `01_render_srv-autenticacion.png` | Servicio en Render con la rama `srv-autenticacion` y su dirección pública |
| `02_render_srv-gestion.png` | Servicio en Render con la rama `srv-gestion` y su dirección pública |
| `03_render_srv-reportes.png` | Servicio en Render con la rama `srv-reportes` y su dirección pública |
| `04_servicios_activos.png` | `GET /` de los tres servicios respondiendo |
| `05_supabase_esquemas.png` | Supabase con los esquemas `authentication` y `personal_management` |
| `06_registro.png` | `POST /api/auth/registro` respondiendo 201 |
| `07_correo_verificacion.png` | Correo de verificación recibido en la bandeja (código y enlace) |
| `08_verificacion.png` | `POST /api/auth/verificar` (o el enlace) respondiendo 200 |
| `09_login_correo.png` | `POST /api/auth/login` 200, y los casos 401 y 403 |
| `10_google.png` | Pantalla de Google y página `/api/auth/oauth/resultado` con el código |
| `11_google_token.png` | `POST /api/auth/oauth/token` 200 con el código de Google |
| `12_facebook.png` | Pantalla de Facebook y página de resultado con el código |
| `13_facebook_token.png` | `POST /api/auth/oauth/token` 200 con el código de Facebook |
| `14_perfil.png` | `GET /api/auth/perfil` 200 sin datos sensibles |
| `15_personas.png` | Operación de personas (crear, listar con teléfonos y perfiles, borrado lógico) |
| `16_telefonos.png` | Operación de teléfonos |
| `17_redes_sociales.png` | Operación de redes sociales |
| `18_perfiles_sociales.png` | Operación de perfiles sociales |
| `19_errores_controlados.png` | Errores 400 (campo inválido), 401 (sin token), 404 y 409 (perfil duplicado o red con perfiles) |
| `20_reporte_descargado.png` | `GET /api/reportes/personas` 200 con los encabezados del PDF y el archivo abierto |
| `21_postman_runner.png` | Resultado del Collection Runner contra las direcciones desplegadas |
