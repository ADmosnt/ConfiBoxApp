# confiApp 4.0.1 · Despacho, cierre y devoluciones

## Actualización del teléfono y tarjetas de cierre

Guarda primero los formularios. En el mismo perfil de Chrome y la misma dirección HTTPS del servidor, abre `/actualizar.html` y pulsa **Actualizar ahora**. La página se entrega desde el servidor, fuera de la caché de la aplicación. Si estabas usando otra pestaña o la aplicación instalada, vuelve a abrirla tras la actualización. No borres el almacenamiento del sitio. Desde la versión 4.0.1 también puedes buscar actualizaciones en Inicio. Al recuperar red o volver a primer plano se comprueba si hay una versión disponible.

La tarjeta muestra devuelto / original por presentación. La barra empieza llena y representa la proporción sin devolver. En Facturas se muestran las unidades base sin devolver. Al desplegar se ve la devolución de cada línea con su cliente y despacho. El botón Devolver mantiene la selección de factura y motivo. Editar y anular recalculan el indicador sin cambiar cantidades originales.

Se ensayó la activación con otra pestaña abierta y se comprobó que los 101 cambios pendientes y la evidencia permanecían en IndexedDB. En C-201, devolver tres de diez bultos dejó la barra al 70 % y la anulación la devolvió al 100 %. [Vista a 360 px](fase4/10-parcial-360.png) · [Facturas a 390 px](fase4/09-facturas.png)

El punto de recuperación anterior a la implementación es `0430a3f`. Git guarda el código. Los archivos SQLite e IndexedDB quedan fuera de ese punto de recuperación. Las pruebas automáticas usaron bases independientes. No hay conexión a Odoo, AWS ni producción, movimientos de inventario, autenticación definitiva ni reapertura administrativa.

## Cómo probar en dos teléfonos

Desde PowerShell con Node 22.23.1 y las dependencias del proyecto, detén cualquier instancia anterior del servidor antes de arrancar la nueva.

```powershell
Set-Location C:\Users\thess\Desktop\ConfiApp
npm run build
npm run shared:lan
```

1. Abre en ambos teléfonos la URL HTTPS impresa por el servidor en la red privada ya configurada. Conserva el mismo origen, perfil y datos del sitio. Si hay una actualización del sitio, sincroniza los cambios previos y actualiza ambos clientes. Consulta la [guía de red local](FASE_3_1.md) si cambia la IP o el certificado.
2. En Diagnóstico de desarrollo comprueba la versión 4.0.1, el servidor, Service Worker, Web Locks, IndexedDB y persistencia. Espera la descarga inicial. El alias sirve para identificar al operario en la prueba.
3. Abre Cierre y busca C-201. En A desconecta la red, pulsa Devolver sobre Arroz blanco, elige la factura F-301, registra dos bultos y un motivo. Adjunta una imagen ficticia. Guarda y vuelve a abrir sin red. Deben quedar dos bultos devueltos y tres disponibles en esa línea.
4. Reconecta y comprueba el resultado en B. Para ensayar una colisión, deja B sin red y edita en ambos la misma devolución con cantidades distintas. Sincroniza A primero y luego B. En B revisa la propuesta y el servidor. Aplica el cambio solo si representa mercancía distinta o una corrección válida. También puedes conservar el servidor y archivar el intento.
5. Prueba una anulación. Comprueba el saldo y el historial en los dos dispositivos. Coordina el fin del trabajo y comprueba que ambos estén al día antes de cerrar. Tras la confirmación, la carga queda en Completadas y solo admite consulta.
6. Para ensayar despacho, usa una carga pendiente de prueba. Completa los productos o reporta sus novedades, sincroniza y confirma el resumen. La carga pasa directamente a Cierre. La novedad se conserva en Novedades de despacho.

Elige una base de ensayo si necesitas repetir cierres. En la PC, `npm run shared` sirve http://127.0.0.1:4180 y usa development.sqlite. La LAN usa lan.sqlite. El laboratorio Vite aislado conserva el simulador de despacho. El flujo definitivo requiere el servidor compartido y una descarga inicial. No borres el almacenamiento del navegador para actualizar.

## Escenarios nuevos en una base recién inicializada

| Carga | Estado y uso |
| --- | --- |
| C-201 | Pendiente de cierre sin devoluciones. Dos facturas con arroz repetido y aceite en bultos y unidades. |
| C-202 | Tres devoluciones de arroz. F-301 tiene 3 de 5 bultos por dos motivos. F-302 tiene 5 de 5. Hay una imagen simulada con el icono de la aplicación. |
| C-280 | 80 referencias y 18 facturas para probar la navegación. Datos independientes de C-180. |
| C-299 | Completada con historial de ejemplo. |

C-104, C-105 y C-180 conservan sus identificadores y datos. Las muestras se crean solo si faltan. Al reiniciar, una carga ya cerrada permanece cerrada.

## Arquitectura y migración

- `src/flow.ts` comparte validaciones entre navegador y servidor. La secuencia interna es `dispatch → close → done`. Cada transición registra hora del servidor, alias e identificador de dispositivo. Las fechas se presentan en la zona horaria del navegador.
- En el despacho se guarda una copia de la composición de origen, con ruta, fecha, vehículo, placa, líneas, factura, cliente, pedido, despacho, referencia, presentación, factor y cantidad. Los datos ausentes de cliente, pedido y placa se completan con referencias ficticias. Los conteos y novedades quedan separados de las devoluciones.
- `src/store.ts` y `src/shared.ts` amplían los objetos de IndexedDB sin cambiar claves ni índices. La operación y el estado local se escriben en la misma transacción Dexie. Cada operación tiene UUID y secuencia. Se mantienen la copia confirmada y la vista con modificaciones locales. Al actualizar, las propuestas pendientes se vuelven a aplicar sobre la copia recibida.
- `server/dev.ts` conserva las tablas SQLite. El JSON de estado admite un campo opcional `flow`. Los estados antiguos sin ese campo empiezan en despacho. No hay reinicio ni sustitución de las bases. Los eventos conservan solicitudes, acuses y vínculos de resolución.
- El servidor valida origen, fase, revisión, conflictos y saldos en una transacción `BEGIN IMMEDIATE`. Repetir una operación idéntica devuelve el acuse anterior. Reutilizar el UUID con otro contenido se rechaza. Se evita retransmitir el bloque de cierre cuando el cliente ya tiene esa revisión. El sondeo se realiza cada cinco segundos y al recuperar red.
- Una devolución mantiene su UUID y el identificador de la línea original. Cada línea conserva la última operación aceptada. Líneas distintas pueden sincronizarse independientemente. Una escritura concurrente sobre la misma línea requiere revisión incluso si queda saldo. La propuesta rechazada se conserva. Su dispositivo de origen puede archivarla o volver a presentarla con validación actualizada. El historial conserva las ediciones y anulaciones.
- Las imágenes opcionales se guardan en la operación y el estado como datos base64. Se reutilizan la cola, los acuses y la consulta de fotografías de despacho. Límite de 5 MiB en conjunto por devolución y por archivo general, en JPEG, PNG o WebP. El historial puede duplicar imágenes entre versiones. Faltan mediciones de cuota y rendimiento con jornadas de muchas fotos.

## Criterios operativos

El resumen cuenta referencias distintas. Un producto contado tiene al menos una presentación registrada. Completo exige todas sus presentaciones exactas. Una novedad reportada cubre el producto conforme al bloqueo del despacho. Los incompletos sin novedad bloquean la transición. El despacho congela los conteos y conserva cantidades originales sin descontar faltantes ni crear devoluciones.

En cierre se supone entregado lo que no se devuelve. Una devolución siempre corresponde a una línea de factura elegida explícitamente si hay varias. Los filtros y la agrupación visual no distribuyen cantidades. Se admiten registros múltiples con motivo obligatorio. La suma activa debe caber en la cantidad original. Al editar se excluye del saldo el registro que se sustituye. Anular libera saldo y conserva el registro.

Solo se aceptan enteros positivos. Dos bultos de doce equivalen a veinticuatro unidades base. Tres unidades sueltas equivalen a tres. No se abre automáticamente un bulto. Los totales se agrupan por producto y motivo. Merma, devolución a proveedor y reintegro son clasificaciones locales.

La confirmación se bloquea con operaciones locales pendientes o conflictos conocidos. Sin red y sin trabajo previo pendiente se admite dejar la solicitud en cola. El estado definitivo solo cambia al recibir la validación del servidor. Si cambió la revisión hay que revisar nuevamente. Si quedan devoluciones por enviar, sincronízalas primero y vuelve a confirmar.

El servidor desconoce el trabajo todavía aislado en otro dispositivo. Un conteo tardío no altera el despacho y se puede archivar tras revisión. Una devolución recibida después del cierre queda rechazada y visible en el dispositivo de origen sin reabrir la carga. Coordina los equipos antes de confirmar. El cierre sin devoluciones solo requiere revisar el resumen y confirmar.

## Verificación

```powershell
npm run lint
npm run typecheck
npm run build
npm test
$env:BROWSER_CHANNEL="msedge"
npm run e2e -- --workers=4
npm run check:lan -- --check-local
```

ESLint, TypeScript y compilación correctos. Vitest pasó 29 pruebas en cuatro archivos. Playwright pasó 13 pruebas en Edge. La suite incluye los ensayos previos y el recorrido de cierre en dos perfiles de 390 × 844 y 360 × 800. Para regenerar capturas define la variable CLOSE_SHOTS con una carpeta de destino antes de ejecutar Playwright.

Se comprobaron despacho con novedad, preservación de líneas, cierre sin incidencias, filtros por factura, saldos parciales y completos, motivos, conversiones, cantidades inválidas, edición, anulación, fotos sin conexión, recarga, concurrencia, detección de duplicados, rechazo de conteo tardío, archivo explícito, reenvío de cierre con acuse idéntico, solo lectura y rechazo de devoluciones posteriores.

La verificación HTTPS en loopback utilizó otra base temporal. Funcionaron Service Worker, Web Locks e IndexedDB. El perfil automatizado indicó persistencia no concedida. Los datos sobrevivieron a las recargas ensayadas, pero el navegador puede desalojarlos si hay presión de almacenamiento. Falta validar esta fase en Android físico, con cámara, cuota real, red privada e interrupciones prolongadas.

## Capturas del ensayo

[Despacho](fase4/01-despacho.png) · [Listado](fase4/02-cargas.png) · [Detalle](fase4/03-detalle.png) · [Facturas](fase4/04-facturas.png)

[Devolución sin red](fase4/05-devolucion.png) · [Conflicto](fase4/06-conflicto.png) · [Confirmación](fase4/07-resumen.png) · [Historial](fase4/08-historial.png)

## Pendiente de acordar con Odoo

Confirmar los identificadores y versiones de líneas, relaciones factura–pedido–despacho, tratamiento de faltantes, factores y redondeos, devolución de bultos abiertos, reglas para motivos repetidos, trazabilidad de lotes y destinos de inventario. Definir permisos, evidencias obligatorias, conservación de imágenes y procedimiento para excepciones tardías. No se han definido contratos remotos ni ejecutado movimientos.
