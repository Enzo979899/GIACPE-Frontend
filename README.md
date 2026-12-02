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
