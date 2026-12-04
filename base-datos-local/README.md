# Base de datos local

PostgreSQL para desarrollar en el equipo sin Supabase, usando [PGlite](https://pglite.dev): PostgreSQL compilado a WebAssembly que se instala con `npm install` y no necesita permisos de administrador.

| Puerto | Esquema | Lo usa |
|---|---|---|
| `127.0.0.1:55431` | `authentication` | srv-autenticacion |
| `127.0.0.1:55432` | `personal_management` | srv-gestion |

```powershell
npm install        # solo la primera vez
npm start          # inicia las dos bases (Ctrl+C para detener)
npm run reiniciar  # borra los datos y vuelve a los datos de ejemplo
```

En cada arranque se ejecutan los scripts de `../parametrization`; no borran ni duplican datos. Los datos se guardan en `datos/`.

Esta carpeta es solo para trabajar en local y no forma parte de la entrega: el despliegue usa Supabase.
