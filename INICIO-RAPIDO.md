# Gestión de Personal: proyecto completo

Esta carpeta tiene todo el proyecto junto y listo para usar en este computador.

> **Contiene tus claves** (archivos `.env` con Google, Facebook, EmailJS y JWT). No la compartas, no la subas a GitHub ni a la plataforma del SENA. Para entregar, usa el repositorio de GitHub.

## Qué hay aquí

| Carpeta | Qué es | Rama en GitHub |
|---|---|---|
| `srv-autenticacion` | Microservicio de cuentas, correo, Google, Facebook y JWT (puerto 3001) | `srv-autenticacion` |
| `srv-gestion` | Microservicio de personas, teléfonos y redes sociales (puerto 3000) | `srv-gestion` |
| `srv-reportes` | Microservicio del reporte PDF (puerto 3002) | `srv-reportes` |
| `frontend` | Interfaz web (puerto 4000) | `frontend` |
| `parametrization` | Scripts SQL de las dos bases de datos | `main` |
| `postman` | Colección y entornos de Postman | `main` |
| `docs` | Evidencias y reporte de ejemplo | `main` |
| `README.md` | Documentación general del proyecto | `main` |
| `base-datos-local` | PostgreSQL local para trabajar sin Supabase (puertos 55431 y 55432) | Solo local |
| `configuracion-local` | Asistente para llenar las claves del `.env` | Solo local |
| `.vscode` | Tareas de VS Code (Iniciar todo, Frontend, etc.) | Solo local |

Las dependencias (`node_modules`) ya están instaladas.

## Cómo iniciarlo

1. Abre esta carpeta en VS Code:

   ```powershell
   code "C:\Users\santi\OneDrive\Escritorio\Sena\Cuarto trimestre\NODE JS mauricio\trabajo final\Gestion-de-Personal-completo"
   ```

2. Presiona `Ctrl+Shift+B` y elige **Iniciar todo**. Se abren cinco terminales: base de datos, los tres servicios y el frontend.
3. Abre http://localhost:4000 en el navegador.

Para detener todo: `Ctrl+Shift+P` → **Terminar tarea** (Terminate Task) → **Todas las tareas**.

**Sin VS Code**, en cinco terminales distintas:

```powershell
cd base-datos-local; npm start
cd srv-autenticacion; npm run dev
cd srv-gestion; npm run dev
cd srv-reportes; npm run dev
cd frontend; npm start
```

(Si PowerShell bloquea `npm`, usa `npm.cmd`.)

## Para tener en cuenta

- **No la uses al mismo tiempo que la carpeta original** (`Trabajo-final-Desarrollo-API-REST-con-microservicios`): las dos usan los mismos puertos. Detén una antes de iniciar la otra.
- **Base de datos:** la primera vez que inicias, la base local se crea con los datos de ejemplo de `parametrization`. Las cuentas y personas que creaste en la carpeta original no están aquí.
- **No es un repositorio git.** Si cambias algo y quieres subirlo a GitHub, hazlo desde la carpeta original, donde cada rama tiene su carpeta.
- Para cambiar una clave, usa la tarea **Configurar credenciales (EmailJS, Google, Facebook)**.
