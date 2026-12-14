# GIACPE-Frontend

Frontend React con TypeScript para iniciar sesión, comprobar la sesión actual
y cerrar sesión. Con el backend `dev` en marcha en el puerto 8080, ejecuta:

```bash
npm ci
npm run dev
```

Abre [GIACPE](http://127.0.0.1:5173/). Vite reenvía `/api` y `/activate` a Spring.
Puedes cambiar el destino con `GIACPE_BACKEND_URL`. Al desplegar `dist/`, conserva
esos reenvíos y sirve `index.html` para las rutas de React.

El módulo `src/features/auth` contiene el formulario y el puerto de sesión.
`src/main.tsx` conecta el adaptador de Spring con la aplicación. El cliente
Axios compartido obtiene y envía el token CSRF en las operaciones de escritura.

## Pruebas

`npm test` ejecuta las pruebas de Vitest. Comprueban la consulta de sesión,
el tratamiento de errores y el envío del token CSRF.

Para Playwright, instala Chromium una vez con `npx playwright install chromium`.
Arranca Spring con una base de datos de pruebas y una cuenta activa. Define
`E2E_EMAIL` y `E2E_PASSWORD` en la terminal o en el archivo local `.env.local` del frontend
con las credenciales de esa cuenta. Git excluye este archivo.
Si Spring usa otro puerto, exporta también `GIACPE_BACKEND_URL`. Después ejecuta
`npm run test:e2e`. Playwright arranca Vite en el puerto 5174, abre Chromium y
comprueba el inicio de sesión, la recarga, el cierre y el aviso por credenciales inválidas.

## Diseño A · Consola

La paleta se define en `@theme` de `src/styles.css` (Tailwind 4 con Vite).
Usa `bg-ink` para el fondo, `bg-surface` para paneles, `text-muted` para
texto secundario y `bg-selected` con `border-mint` para la selección.

Los componentes de `src/shared/ui` solo se ocupan de la presentación.
Cada funcionalidad conserva sus validaciones, permisos y llamadas a puertos.

- `Panel` agrupa una sección con su encabezado y contenido.
- `Field` asocia una etiqueta a un único control nativo.
- `Button` admite `primary`, `secondary` y `danger`. Usa `type="submit"`
  explícitamente para enviar un formulario.

Para probar la interfaz sin Spring, ejecuta
`npm run test:e2e -- console.spec.ts facility.spec.ts users.spec.ts`.
