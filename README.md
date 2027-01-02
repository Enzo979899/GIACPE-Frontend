# Guardian IA · GIACPE — Frontend

Aplicación web de **Guardian IA**, una plataforma de apoyo a la gestión de alertas e incidencias mediante análisis de vídeo por inteligencia artificial y supervisión humana.

Este repositorio proporciona la consola de operaciones y administración. La aplicación consume la API REST del backend y presenta la información y las acciones disponibles para cada usuario. Las reglas de negocio, la autorización y la persistencia corresponden al servidor.

> Estado: MVP en desarrollo. Documentación inicial, pendiente de completar a medida que se consolide el despliegue.

## Repositorios del proyecto

| Componente | Repositorio | Responsabilidad |
| --- | --- | --- |
| Backend | [GIACPE](https://github.com/Enzo979899/GIACPE) | API, dominio, seguridad, datos e integración |
| Frontend (este repositorio) | [GIACPE-Frontend](https://github.com/Enzo979899/GIACPE-Frontend) | Consola web de operaciones |
| IA | [GIACPE-IA](https://github.com/Enzo979899/GIACPE-IA) | Análisis de vídeo y entrega de detecciones |

## Alcance del MVP

- Inicio, restauración y cierre de sesión; navegación según los roles del servidor.
- Atención activa, filtros, prioridades, planos y actividad por cámara.
- Administración de usuarios y efectivos, planos y cámaras.
- Revisión de alertas con evidencias, historial, confirmación y descarte.
- Gestión, asignación, seguimiento y resolución de incidencias.
- Informes humanos pendientes, informes automáticos de IA y archivo de casos.
- Notificaciones internas y lectura de evidencias multimedia.
- Envío de vídeos MP4 para análisis y consulta del estado y resultado de los trabajos.

En **Recinto → Planos**, el administrador puede cargar imágenes PNG o JPEG de hasta 10 MB y 25 megapíxeles. Los planos se crean sin publicar. Una cámara solo puede tener posición en un plano, aunque esté desactivado. Para retirar posiciones o archivar un plano hay que desactivarlo. Antes de archivarlo también hay que retirar o cambiar las asignaciones de efectivos. Al recuperarlo conserva las posiciones.

El editor ofrece cámaras sin asignar para vincularlas y permite crear una cámara en el centro del plano. Para editar una posición, se pulsa su marcador y se mueve con el puntero o con porcentajes. Retirar una posición conserva la cámara y la deja disponible. Eliminar una cámara es irreversible y requiere que esté inactiva, sin seguimiento ni dependencias activas. Los registros históricos se consultan por identificador.

El administrador y el gestor pueden consultar planos y cámaras y gestionar asignaciones. **Ver efectivos** abre `/asignaciones?plano={id}`. La asignación se realiza en **Efectivos**. Un efectivo puede tener un único plano, publicado o sin publicar, o quedar sin asignación.

El historial de análisis muestra el vídeo original con los recuadros de los detectores cuando están disponibles. El menú flotante de cámara permite consultar su actividad y enviar un MP4 para análisis si la cámara está activa y la sesión tiene permiso de administrador global.

El contrato de referencia es GIACPE `dev` (`46a06af`). La consola consulta `GET /api/plans?activeOnly=true`. La administración usa `/api/plans` y las asignaciones usan `/api/users/{id}/plan`. La creación en `POST /api/plans/{id}/cameras` devuelve al editor únicamente el identificador de destino y las coordenadas normalizadas. La eliminación definitiva usa `DELETE /api/cameras/{id}`.

La interfaz es adaptable a escritorio y móvil. Los roles del backend son `GLOBAL_ADMIN`, `MANAGER` y `FIELD_OFFICER`. Los controles visibles según rol no sustituyen las verificaciones de autorización del servidor.

## Tecnologías

- React 19, TypeScript y React Router.
- Vite 8, Tailwind CSS 4 y Axios.
- Node.js 26 (versión utilizada por el Dockerfile), npm.
- Vitest, Playwright y Oxlint.
- Docker y Nginx sin privilegios para servir la aplicación en producción.

## Estructura

```text
src/
├── features/
│   ├── auth/            # Sesión y autenticación
│   ├── console/         # Navegación y consola
│   ├── operations/      # Atención activa
│   ├── cameras/         # Cámaras y recinto
│   ├── users/           # Usuarios y efectivos
│   ├── review/          # Revisión de alertas
│   ├── incidents/       # Gestión de incidencias e informes
│   ├── evidence/        # Evidencias
│   ├── notifications/   # Notificaciones internas
│   ├── archive/         # Archivo de casos
│   └── video-analysis/  # Trabajos de IA
├── shared/              # Cliente HTTP, componentes y utilidades
├── App.tsx
└── main.tsx             # Composición de la aplicación
e2e/                     # Playwright y ciclo con backend real
nginx/                   # Configuración de proxy para producción
```

La organización por funcionalidades separa componentes, puertos y adaptadores HTTP. El cliente HTTP compartido usa la sesión de Spring y adjunta el token CSRF en las operaciones de escritura.

## Arranque en local

### Requisitos

Git, Node.js 26, npm y el backend GIACPE en ejecución en el puerto `8080` (para trabajar con datos reales). Docker es necesario para la imagen de producción y las pruebas integrales con backend real.

```bash
git clone https://github.com/Enzo979899/GIACPE-Frontend.git
cd GIACPE-Frontend
# Para trabajar sobre la rama de desarrollo:
git switch dev
npm ci
npm run dev
```

Abre <http://127.0.0.1:5173>. Vite reenvía `/api` y `/activate` a Spring, por defecto en `http://127.0.0.1:8080`.

Si el backend escucha en otra dirección, configura `GIACPE_BACKEND_URL` en el entorno antes de arrancar Vite.

**macOS / Linux**

```bash
GIACPE_BACKEND_URL=http://127.0.0.1:8080 npm run dev
```

**Windows (PowerShell)**

```powershell
$env:GIACPE_BACKEND_URL = "http://127.0.0.1:8080"
npm run dev
```

Para iniciar sesión se necesita una cuenta activa. Consulta la [provisión del primer administrador](https://github.com/Enzo979899/GIACPE/blob/dev/docs/primer-administrador-global.md) del backend.

## Pruebas y compilación

```bash
npm ci
npm run lint
npm test
npm run build
```

La compilación valida TypeScript y genera los archivos estáticos en `dist/`.

### Pruebas de navegador

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright inicia Vite en el puerto `5174` en modo `mocked-e2e`. Las pruebas habituales simulan las respuestas de la API, incluido el inicio de sesión; no necesitan un backend real ni credenciales de producción.

```bash
npx playwright install firefox webkit
npm run test:cross
npm run test:mobile
npm run test:coverage
```

Las pruebas cruzadas utilizan Firefox y WebKit; las móviles emulan Android e iOS. `test:coverage` verifica la relación entre historias y escenarios de prueba, no es un porcentaje de cobertura de código.

### Ciclo integrado con backend real

```bash
npm run test:cycle
```

Este escenario requiere Java 21, Docker, Chromium instalado y el backend en una carpeta hermana llamada `GIACPE`, con el commit que se quiere probar seleccionado y las dependencias de Maven ya descargadas (la compilación se ejecuta en modo offline). También requiere las imágenes `postgres:17-alpine` y `axllent/mailpit:latest` disponibles localmente:

```bash
docker pull postgres:17-alpine
docker pull axllent/mailpit:latest
```

El runner crea instancias desechables de PostgreSQL y Mailpit y utiliza credenciales generadas para las pruebas. No ejecutarlo contra una base de producción.

## Despliegue mediante Docker

El Dockerfile de la raíz compila los recursos con Node.js y los sirve mediante Nginx sin privilegios.

```bash
docker build -t giacpe-frontend:local .
```

| Configuración | Valor / uso |
| --- | --- |
| Puerto interno | `8080` |
| Salud | `GET /healthz` |
| `GIACPE_BACKEND_URL` | URL interna de Spring; por defecto `http://giacpe-backend:8080` |

En el despliegue, asigna `GIACPE_BACKEND_URL` en el entorno del contenedor Nginx y conecta el frontend y el backend a una red Docker compartida. No uses `localhost` como destino para Spring cuando ambos se ejecutan en contenedores distintos.

Nginx sirve las rutas de React (fallback a `index.html`) y reenvía `/api`, `/activate`, Swagger y OpenAPI al backend. Swagger sigue exigiendo autorización de administrador global. El navegador trabaja con el mismo origen; el frontend no necesita exponer una URL privada del backend ni incluir secretos en el bundle.

El menú de cámara del plano y el historial de análisis comparten el reproductor del MP4 original con recuadros Canvas. Durante el trabajo se suscribe a los eventos SSE de progreso por sesión y recupera las detecciones persistidas. Puede ocultar la capa para reproducir el original completo. Despliega el frontend después del backend con V44/V45 y del worker de IA que publica los lotes progresivos.

La interfaz presenta las categorías y prioridades en español (por ejemplo, `GUN` se muestra como «Arma»). Los códigos de la API se mantienen para filtrar y guardar datos. Los informes antiguos se adaptan al mostrarlos; los informes nuevos del worker ya llegan con un formato español unificado.

```text
Navegador → proxy inverso HTTPS → Nginx (Frontend, 8080)
                                        ├─ SPA de React
                                        └─ /api, /activate → Spring (8080)
```

### Pendientes para producción

- **Subida de vídeos:** Nginx acepta solicitudes de hasta 1025 MB y transmite la carga a Spring sin almacenarla completa en su directorio temporal. El proxy exterior también debe admitir ese tamaño y mantener una conexión de subida de hasta 600 segundos.
- Validar cabeceras del proxy, HTTPS, cookies de sesión, CSRF, activación por correo y privacidad de servicios internos.
- Comprobar `/healthz` y realizar una prueba de inicio de sesión y acceso a la API; la salud estática de Nginx no garantiza que Spring esté disponible.
- Definir el workflow de GitHub para lint, pruebas, compilación y despliegue de una imagen versionada desde `main`.

No almacenar contraseñas, tokens de ingestión, claves de servicios o datos reales en el código, variables públicas de Vite ni imágenes de contenedor.

## Flujo de trabajo

- `feature/*`: desarrollo de funcionalidades y correcciones.
- `dev`: integración y validación del MVP.
- `main`: versiones estables destinadas a despliegue.

Los cambios se integran mediante pull requests. La automatización de producción está pendiente de definición.
