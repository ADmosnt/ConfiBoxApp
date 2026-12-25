# confiApp

**Despacho y cierre de cargas desde el teléfono, incluso cuando se pierde la conexión.**

confiApp ayuda al equipo de almacén a comprobar qué mercancía sale en cada camión y registrar qué regresa. Si un producto aparece en varias facturas, el equipo puede contarlo de una sola vez durante el despacho y consultar de dónde sale el total. Al registrar una devolución, elige la factura exacta para mantener la trazabilidad.

> La versión actual funciona con cargas ficticias y un servidor de desarrollo. Los cambios se guardan y se comparten entre dispositivos. Los alias son identificadores de prueba. La aplicación todavía no se conecta a Odoo ni genera movimientos reales de inventario.

| Inicio | Despacho | Cierre |
| :---: | :---: | :---: |
| <img src="docs/capturas/inicio.png" alt="Resumen de rutas y cargas disponibles sin red" width="260"> | <img src="docs/capturas/conteo.png" alt="Conteo de bultos por producto y acceso a sus facturas" width="260"> | <img src="docs/capturas/facturas.png" alt="Tres bultos devueltos de diez, con desglose por factura" width="260"> |

## De la preparación al cierre

### 1. Elegir la carga

En **Inicio**, elige una carga en preparación o entra en las rutas por cerrar. Las tarjetas muestran el vehículo, la ruta y el avance. Antes de trabajar sin conexión, abre la aplicación con red y comprueba que la carga figure como **Disponible sin red**.

### 2. Contar la mercancía y confirmar el despacho

En **Despacho**, los bultos y las unidades sueltas se cuentan por separado. Busca por nombre o código, cambia entre vista compacta y detallada, ordena los productos u oculta los completos. El progreso general permanece visible al desplazarte.

- Pulsa **+** o **−** para ajustar el conteo. Toca la cantidad para introducir un entero o usa el doble visto para marcar el total esperado.
- Despliega **Facturas** para consultar las cantidades originales. El contador no permite fracciones ni cantidades superiores a la meta.
- Si te equivocas, puedes deshacer el último cambio de conteo disponible. Ante un faltante, daño o producto equivocado, registra una novedad con observaciones y una foto opcional.

**Confirmar despacho** muestra los pendientes y las novedades. Cada producto debe estar completo o tener una novedad reportada. Cuando el servidor confirma el despacho, los conteos quedan bloqueados y la carga pasa a **Cierre**. Las novedades se conservan sin descontar mercancía ni crear devoluciones automáticamente.

### 3. Registrar solo lo que regresa

En **Cierre**, se considera entregada la mercancía que no se devuelve. Si todo se entregó, basta con revisar el resumen y confirmar. Si algo regresa, busca el producto o filtra por factura, cliente, pedido o referencia de despacho.

**Ejemplo.** En la carga C-201 hay diez bultos de arroz de seis unidades, cinco en cada factura. Si el cliente de F-301 devuelve tres bultos, pulsa **Devolver**, elige F-301 y registra tres. El contador muestra **3 / 10**, la barra conserva el **70 %** y quedan 42 unidades base sin devolver. F-302 conserva sus cinco bultos.

| Elegir la factura | Registrar la devolución | Revisar el cierre |
| :---: | :---: | :---: |
| <img src="docs/capturas/selector.png" alt="Búsqueda de factura por pedido" width="250"> | <img src="docs/capturas/devolucion.png" alt="Cantidad, equivalencia, motivo y foto de una devolución" width="250"> | <img src="docs/capturas/resumen.png" alt="Resumen por motivo antes de confirmar el cierre" width="250"> |

Se admiten varias devoluciones sobre una línea sin superar su cantidad original. Cada registro lleva un motivo de **desecho o merma**, **devolución a proveedor** o **reintegro a inventario bueno**. Se pueden adjuntar fotos al registro o al cierre general. Antes de cerrar es posible editar o anular devoluciones conservando el historial.

Tras la confirmación del servidor, la carga pasa a **Completadas**. Allí se puede consultar el detalle, las evidencias y quién confirmó cada transición.

## Trabajo en equipo y sin conexión

Los cambios se guardan en el navegador mediante IndexedDB y se envían al servidor SQLite al recuperar la conexión. Cada operación tiene un identificador único para que un reintento no duplique el trabajo. Pulsa el indicador de sincronización para revisar los pendientes.

Si dos dispositivos modifican el mismo conteo, el almacenista puede conservar el valor del servidor, hacer un reconteo físico o sumar su aporte cuando se pueda calcular y corresponda a mercancía distinta. Las devoluciones concurrentes sobre una misma línea requieren [revisión explícita](docs/capturas/conflicto.png).

**Antes de confirmar**, comprueba que todos los dispositivos hayan sincronizado. El servidor desconoce los cambios que siguen en un teléfono desconectado. Las operaciones pendientes y los conflictos conocidos bloquean la confirmación definitiva. Una solicitud en cola queda pendiente hasta recibir el acuse del servidor.

### Actualizar la aplicación

En **Inicio**, toca el título **confiApp** para [ver la versión y buscar actualizaciones](docs/capturas/actualizaciones.png). Con conexión al servidor, selecciona **Buscar actualizaciones** y después **Actualizar ahora**. Guarda los formularios abiertos antes de continuar. Usa el mismo navegador, perfil y dirección para conservar el acceso a los datos locales.

## Probar el proyecto

Si todavía no tienes el proyecto, descarga el código y entra en la carpeta.

```sh
git clone https://github.com/ADmosnt/ConfiBoxApp.git
cd ConfiBoxApp
```

### Con Docker Compose

Necesitas Docker con contenedores Linux y el complemento Compose. Desde la raíz del proyecto, ejecuta

```sh
docker compose up -d --build --wait
```

Abre [confiApp en el puerto 4181](http://127.0.0.1:4181/). La imagen compila la interfaz e incluye el servidor compartido y SQLite. Puedes probar Despacho y Cierre con dos perfiles del navegador sin instalar Node.js en el equipo.

Si Docker está instalado en **Debian dentro de WSL**, desde PowerShell en la carpeta del proyecto utiliza `wsl -d Debian -- docker compose up -d --build --wait`. Puedes añadir ese mismo prefijo a los demás comandos de Docker.

| Acción | Comando |
| --- | --- |
| Ver el estado del servicio | `docker compose ps` |
| Consultar los registros | `docker compose logs --tail 50 confiapp` |
| Detener y conservar los datos | `docker compose down` |
| Volver a iniciar o aplicar cambios de código | `docker compose up -d --build --wait` |

El volumen `datos` conserva la base SQLite en `/data/confiapp.sqlite` al recrear el contenedor. **Evita `docker compose down -v` si quieres conservar los datos.** La instalación comienza con datos ficticios independientes de las bases del equipo. Mantén el mismo nombre de proyecto de Compose para reutilizar el volumen.

El puerto solo está publicado en esta computadora. Si está ocupado, configura `CONFIAPP_PORT=4182` en un archivo `.env` en la raíz antes de arrancar. Cambiar el puerto cambia el almacenamiento del navegador. Sincroniza primero cualquier operación pendiente. Para teléfonos, utiliza la modalidad HTTPS de red privada descrita más abajo.

### Con Node.js

Con Node.js 22.23.1 y npm instalados, ejecuta

```sh
npm ci
npm run build
npm run shared
```

Abre [confiApp en esta computadora](http://127.0.0.1:4180/). Para simular dos dispositivos, utiliza dos perfiles distintos del navegador. La base de desarrollo se conserva al reiniciar el servidor.

### Cargas de prueba

| Carga de ejemplo | Qué probar en una base nueva |
| --- | --- |
| C-104 y C-105 | Conteos, facturas compartidas, novedades y confirmación de despacho |
| C-180 | Búsqueda y filtros con 80 productos y 18 facturas |
| C-201 | Cierre sin devoluciones o registro desde cero |
| C-202 | Devoluciones parciales y completas con distintos motivos |
| C-280 | Cierre de una carga grande |
| C-299 | Historial de una carga completada |

### Teléfonos en la red privada

Para probar en teléfonos con **Windows como servidor**, instala las dependencias con `npm ci`, compila con `npm run build` y ejecuta `npm run shared:lan` con el puerto 4180 libre. Requiere Git para Windows con OpenSSL y una red privada. Utiliza la dirección HTTPS indicada en la consola y un certificado de desarrollo de confianza autorizado para tus dispositivos. El modo LAN emplea una base independiente. Reserva este servidor para una red de pruebas.

El modo `npm run dev` abre el simulador local de despacho. Para probar la colaboración y el cierre utiliza el servidor compartido.

## Desarrollo y pruebas

La interfaz utiliza React, TypeScript, Vite, Inter y Lucide. El Service Worker permite abrir la aplicación sin red. Dexie gestiona IndexedDB y el servidor Node.js valida las operaciones en SQLite.

```sh
npm run lint
npm run typecheck
npm test
npm run e2e
```

La suite de Playwright compila la aplicación y requiere Chromium (`npx playwright install chromium`) o Microsoft Edge instalado (`$env:BROWSER_CHANNEL="msedge"` en PowerShell). Incluye pruebas de recarga sin red, actualización, colaboración entre perfiles, conflictos, despacho y cierre.
