# GIACPE-Frontend

Frontend React con TypeScript para iniciar sesión, comprobar la sesión actual
y cerrar sesión. Con el backend `dev` en marcha en el puerto 8080, ejecuta:

```bash
npm ci
npm run dev
```

Abre [GIACPE](http://127.0.0.1:5173/). Vite reenvía `/api` y `/activate` a Spring.
Puedes cambiar el destino con `GIACPE_BACKEND_URL`. Para Dokploy, selecciona el
`Dockerfile` de la raíz y el puerto **8080**. El contenedor Nginx sirve las
rutas de React y reenvía `/api`, `/activate` y Swagger al backend. Configura
`GIACPE_BACKEND_URL=http://<servicio-backend>:8080` en ejecución y conecta
ambos servicios a la misma red privada. La ruta de salud es `/healthz`.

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

## Usuarios y recinto

El menú principal mantiene las rutas anteriores. En escritorio, el listado y el
detalle comparten pantalla; en móvil, **Volver** devuelve el foco a la fila.
En **Efectivos** puedes buscar por nombre y filtrar por planta o por **Sin planta**.
Los contadores se calculan con `GET /api/users/field-officers` y solo cambian
tras guardar correctamente. Desde una planta o plano, **Ver efectivos** abre
el listado con la planta seleccionada.

En **Usuarios**, busca por nombre o correo y filtra por rol o estado.
Usa **Invitar usuario** para generar una invitación o elige una cuenta pendiente
para renovarla. Para desactivar una cuenta seleccionada, desmarca **Cuenta habilitada**, guarda y revisa el correo
y el rol antes de confirmar la desactivación. Cancelar restaura los valores
de la cuenta. Al refrescar Atención activa, las intervenciones que hayan
perdido su responsable aparecerán como **Sin asignar**.

En **Recinto → Planos**, selecciona una planta y pulsa un marcador o su nombre
para ver el estado y la referencia de vídeo de la cámara. **Editar posiciones**
abre el editor, donde el administrador global puede crear cámaras y cambiar
su estado. Un seguimiento de detección puede impedir la desactivación.
Los gestores tienen acceso de lectura.

Pulsa **Configurar vídeo** en una cámara registrada para asociar o sustituir
la referencia de un vídeo pregrabado (hasta 255 caracteres). **Retirar vídeo**
elimina la asociación. El listado refleja la respuesta del servidor.
La configuración solo guarda la referencia y no sube archivos.

### Análisis de vídeo

Filtra los trabajos recientes por estado. **En proceso** incluye los enviados
a IA y los que ya se están analizando. Mientras haya trabajos en cola o en
proceso, se actualiza la lista automáticamente. **Nuevo análisis** permite al
administrador seleccionar una cámara activa y enviar un MP4 de hasta 1 GB.
El gestor puede consultar resultados, pero no enviar archivos.

## Atención activa

En escritorio, **Atención activa** permanece a la izquierda. A la derecha
se alternan el plano, la actividad de una cámara, el detalle del caso y la
operación en curso. En móvil, usa **Actividad**, **Plano** e **Informes**;
el botón **Secciones y sesión** reúne la navegación general y el cierre de sesión.

Los contadores del resumen son accesos rápidos que sustituyen los filtros.
**Todo** los restablece. Abre **Filtros** para combinar criterios y quita
cada uno con su botón **×**. Al volver de un caso o de Informes se conservan
los filtros de actividad.

La consola consulta el listado autorizado, el resumen y los marcadores por
cámara. Los agentes de campo solo consultan sus incidencias asignadas.
La lista muestra primero los casos de mayor prioridad y, en caso de empate,
los más antiguos. Las fechas se introducen en hora local, con inicio incluido y fin
excluido. El resumen conserva los totales globales. En el plano, la fracción
indica cuántos casos coinciden con el filtro sobre el total de la cámara.

Selecciona la planta sobre el plano y la cámara en el desplegable inferior,
o pulsa un marcador de cámara con el ratón o con Intro. El foco pasa a su
actividad. Elige una alerta o incidencia por identificador, estado y prioridad
para abrir su detalle. Se incluyen los casos de la cámara fuera del filtro.
Solo se ofrecen situaciones presentes tanto en el marcador como en el listado
autorizado. Si desaparecen de cualquiera de los dos, se cierra el detalle
abierto desde ese marcador. Desde el detalle, **Ver en plano** busca la
cámara en las plantas publicadas y **Volver al caso** recupera el detalle.

La consola vuelve a consultar los datos 15 segundos después de cada ciclo,
al recuperar la visibilidad y al pulsar Actualizar. Una advertencia identifica
la última información válida si falla una consulta. La sesión caducada
devuelve al inicio de sesión. Si se deniega el acceso a una sección, la
consola muestra un aviso. Si se rechaza la recuperación de la sesión, puedes
volver a comprobarla sin cargar las vistas protegidas.

Para comprobar el panel sin Spring, ejecuta
`npm run test:e2e -- attention.spec.ts console.spec.ts`.

## Notificaciones

En la cabecera, Notificaciones muestra cuántos avisos personales quedan pendientes.
Abrir la bandeja conserva su estado. Pulsa «Marcar como leída» para registrar
la lectura sin modificar la alerta o incidencia. La bandeja se actualiza cada
15 segundos mientras la pestaña está visible y al volver a ella. Si falla la
consulta, se indica que los datos pueden estar desactualizados.

Si el servidor incluye un destino opcional `target: { type, id, scope }`, el
aviso ofrece **Abrir caso** (ACTIVE) o **Ver en archivo** (ARCHIVED). Solo se
abre si coincide con el tipo e identificador de un caso del listado autorizado.
Los avisos sin destino siguen disponibles. Véase [contrato para backend](./PROMPT-BACKEND.md).

## Revisión de alertas

Los gestores y administradores globales pueden abrir Revisión de alertas
desde la consola o elegir Revisar alerta en el detalle operativo. La vista
muestra origen, prioridad, disponibilidad de evidencias e historial.
Las alertas archivadas son de solo lectura.

Sin evidencias, ambas decisiones requieren una justificación. Confirmar crea
una incidencia cuyo detalle se puede desplegar en la respuesta. Descartar
es definitivo. Tras aplicar la decisión se actualizan la cola, el historial
y la atención activa. Si otro operador ya decidió, se consulta el estado actual.

Ejecuta `npm run test:e2e -- attention.spec.ts` para probar ambos flujos
y el conflicto entre operadores con respuestas simuladas.

## Evidencias multimedia

En Revisión de alertas o en el detalle de una alerta o incidencia de Atención activa,
pulsa **Ver evidencias** para consultar las capturas y clips. El servidor
comprueba el acceso de nuevo al abrir cada archivo. Solo se muestra uno a la vez.
Las entradas retiradas o sin archivo conservan su fecha y no permiten abrirlo.
Usa **Actualizar evidencias** para consultar cambios o **Reintentar** si falla
la carga. La consulta no modifica la alerta ni la incidencia.

## Gestión de incidencias

En Atención activa, abre una incidencia y pulsa Gestionar incidencia.
Los gestores y administradores globales pueden activar una intervención
abierta y asignar un efectivo tanto antes como después de activarla.
El selector excluye al responsable actual.

Reasignar o retirar al responsable requiere confirmación porque cancela
cualquier solicitud de resolución pendiente. La consola actualiza la atención
activa tras la operación. Ante un conflicto vuelve a consultar la incidencia
y los efectivos. Los efectivos conservan la consulta de sus casos asignados.

## Seguimiento de incidencias

En el detalle de una incidencia de Atención activa, pulsa Ver seguimiento.
La central y el efectivo asignado pueden consultar la cronología en el orden
del servidor. Los eventos de IA muestran detección y recepción en hora local.
Se distinguen los eventos recuperados y las interrupciones de comunicación.
Pulsa Actualizar seguimiento para consultar novedades. La cronología abierta
se recarga también al gestionar la intervención o cambiar el responsable.

## Resolución de incidencias

Abre Resolución de incidencia en el detalle de Atención activa. El efectivo
responsable puede describir la intervención, indicar el motivo y confirmar
el envío cuando la incidencia está en curso y no hay una solicitud pendiente.

La central puede aprobar la solicitud o justificar su rechazo, que permite
presentar otra. El cierre excepcional exige un motivo y un permiso que el
servidor verifica al confirmar. Tanto la aprobación como el cierre excepcional
resuelven la incidencia y dejan el informe humano pendiente.

La vista identifica la solicitud pendiente por los eventos del historial.
Pulsa Actualizar solicitudes para consultar decisiones de otros usuarios.
Gestión y resolución se alternan en el mismo panel. Al volver a abrir la
resolución se consultan las solicitudes, incluida cualquier cancelación
por retirada o reasignación del responsable.

### Informe humano de una incidencia resuelta

En **Informes pendientes**, central puede seleccionar una incidencia o consultar
su UUID completo, incluso después de completar el informe. El detalle muestra
el estado documental y permite abrir el seguimiento de la misma incidencia.

Revisa el texto antes de confirmar. El informe es definitivo y conserva la
resolución y la prioridad histórica. Si el envío falla, el borrador permanece
mientras sigas en el panel. Ante un conflicto, pulsa **Actualizar informe**
para consultar la versión registrada. El servidor valida la autorización.

### Archivo de casos

En **Archivo**, central puede consultar alertas e incidencias archivadas.
Los efectivos solo ven las incidencias que les devuelve el servidor según sus permisos.
Selecciona **Ver historial** para consultar la fecha de archivo y la cronología.

Abre **Filtros** para combinar criterios y quita cada filtro con ×.
En las incidencias, alterna entre **Historial**, **Informes** y **Evidencias**.
El administrador global puede filtrar por **Disponibles para archivar**.
Pulsa **Revisar antes de archivar**, comprueba el caso y selecciona
**Confirmar archivo**. El archivo es lógico y conserva el historial y las referencias.

### Administración de planos

En **Recinto**, el administrador global puede crear una planta y cargar una
imagen PNG o JPEG de hasta 10 MB y 25 megapíxeles. La carga deja el plano
sin asignar. Selecciona la planta de destino y el plano para ver la imagen
y las posiciones registradas antes de publicar.

Para sustituir un plano, revisa las cámaras y marca la confirmación.
Las posiciones anteriores no se copian. Cambiar la selección exige repetir
la revisión. El servidor puede impedir el cambio si hay cámaras
activas en el plano actual o posiciones en conflicto con otra planta.

En **Editar posiciones**, elige un plano y una cámara. Toca la imagen
o introduce los porcentajes de X (hacia la derecha) e Y (hacia abajo) desde
la esquina superior izquierda. Con el foco en el plano, Intro centra el punto.
Comprueba el punto menta y pulsa **Guardar posición**. Cada cambio se guarda
por separado y conserva su ubicación proporcional al redimensionar la imagen.
El servidor audita los cambios y evita duplicar un elemento en planos activos.

Al volver a **Planos**, revisa de nuevo las posiciones antes de sustituir un plano.
