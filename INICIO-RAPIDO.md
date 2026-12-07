# Gestión de Personal: inicio rápido en local

Cómo levantar todo el proyecto en un computador: base de datos local, los tres microservicios y el frontend. La documentación completa está en el [README](README.md).

> **Las claves van solo en los `.env`** de cada carpeta `srv-*` (Google, Facebook, EmailJS y JWT). Git los ignora: nunca se suben a GitHub.

## Qué hay aquí

| Carpeta | Qué es | Dónde está en GitHub |
|---|---|---|
| `srv-autenticacion` | Microservicio de cuentas, correo, Google, Facebook y JWT (puerto 3001) | Rama `srv-autenticacion` |
| `srv-gestion` | Microservicio de personas, teléfonos y redes sociales (puerto 3000) | Rama `srv-gestion` |
| `srv-reportes` | Microservicio del reporte PDF (puerto 3002) | Rama `srv-reportes` |
| `frontend` | Interfaz web (puerto 4000) | Rama `main` |
| `parametrization` | Scripts SQL de las dos bases de datos | Rama `main` |
| `postman` | Colección y entornos de Postman | Rama `main` |
| `docs` | Evidencias y reporte de ejemplo | Rama `main` |
| `base-datos-local` | PostgreSQL local para trabajar sin Supabase (puertos 55431 y 55432) | Rama `main` |
| `configuracion-local` | Asistente para llenar las claves del `.env` | Rama `main` |
| `.vscode` | Tareas de VS Code (Iniciar todo, Frontend, etc.) | Rama `main` |

Las carpetas `srv-*` son *worktrees*: cada una muestra su rama, y lo que se confirma allí (`git commit`) va a esa rama.

## Preparar un clon nuevo

```powershell
git clone https://github.com/santiago162/trabajo-final-node-js.git gestion-personal
cd gestion-personal
git worktree add srv-autenticacion srv-autenticacion
git worktree add srv-gestion srv-gestion
git worktree add srv-reportes srv-reportes
```

Luego, en cada carpeta (`srv-autenticacion`, `srv-gestion`, `srv-reportes`, `frontend` y `base-datos-local`), ejecuta `npm install`. En cada `srv-*`, copia `.env.example` como `.env` y completa los valores (o usa la tarea **Configurar credenciales** de VS Code).

## Cómo iniciarlo

1. Abre la carpeta del proyecto en VS Code (`code .` desde ella).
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

- **Puertos:** se usan 3000, 3001, 3002, 4000, 55431 y 55432. Si otra copia del proyecto está corriendo, detenla antes de iniciar esta.
- **Base de datos:** la primera vez que inicias, la base local se crea con los datos de ejemplo de `parametrization`. Sus archivos quedan en `base-datos-local/datos/`, que no se sube a GitHub.
- Para cambiar una clave, usa la tarea **Configurar credenciales (EmailJS, Google, Facebook)**.
