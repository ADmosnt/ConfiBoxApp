# confiApp · Fase 3 · Desarrollo compartido

## Arranque y recuperación

Antes de instalar o probar, C tenía 27,26 GB disponibles. Git estaba inicializado sin commits. El commit local 70a8c8f conserva el código previo. Se puede consultar con `git show 70a8c8f`. Para recuperar una copia separada usar `git worktree add --detach ../ConfiApp-fase2 70a8c8f`. El punto de recuperación no incluye bases del navegador ni SQLite. No abrir el código antiguo sobre el origen compartido.

Con Node 22.23.1 en la carpeta del proyecto, ejecutar npm ci solo si faltan dependencias, npm run build y npm run shared. Abrir http://127.0.0.1:4180 en dos perfiles separados. El servidor sirve dist y la API del mismo origen. Se limita a loopback. PORT y DB_FILE permiten cambiar puerto y archivo SQLite. Detener con Ctrl+C. Volver a ejecutar con la misma base y puerto. Mantener fuera de Git los archivos SQLite y sus auxiliares. No usar npm run dev o preview para ensayar colaboración, ya que corresponden al laboratorio aislado.

Se eligió TypeScript para compartir validaciones de dominio y Node por el entorno existente. node:sqlite permite transacciones locales, índices únicos y persistencia sin dependencias adicionales. En esta versión de Node su API es experimental. DatabaseSync bloquea el hilo mientras trabaja. El diseño se limita a una instancia de desarrollo con pocas cargas ficticias. Ninguna conexión empresarial. Los identificadores Demo son etiquetas de prueba, sin autenticación ni permisos reales. El catálogo autorizado para todos en esta demostración contiene C-104, C-105 y C-180.

## Diagrama

```mermaid
flowchart TD
 A[Dispositivo A] --> IA[IndexedDB A]
 B[Dispositivo B] --> IB[IndexedDB B]
 IA <-->|Operaciones y copia confirmada| S[Node y TypeScript]
 IB <-->|Operaciones y copia confirmada| S
 S --> V[Validar origen, intención y predecesor]
 V --> T[Transacción SQLite]
 T --> H[Historial, evidencia y acuse]
 T --> O[Estado autorizado de desarrollo]
 T --> C[Conflicto conservado]
 H --> S
```

## Auditoría y migración

En fase 2 el acuse se generaba en el mismo navegador. Se suponía una única secuencia y se calculaba la revisión a partir de la posición local. Dos dispositivos pueden generar el mismo número, incluso con cantidades diferentes. Tampoco se puede inferir si un total antiguo procede de sumar o de corregir.

El puerto de desarrollo compartido usa un origen independiente, una marca en el HTML y el ámbito shared3. La base local conserva el esquema Dexie 2 con campos opcionales incorporados al documento. Los datos anteriores permanecen en su perfil, host y puerto originales. No se convierten las operaciones antiguas en incrementos ni se importan sus acuses de simulador. Antes de incorporar trabajo previo se debe revisar y conciliar físicamente con autorización. No se automatizó la transferencia. Para ver la fase 2 servir el build con npm run preview en el puerto original, sin cambiar de perfil.

## Esquema y contrato de desarrollo

| SQLite | Contenido |
|---|---|
| sources | Clave id y version. JSON original con líneas, cantidades, factores, facturas y despachos |
| state | Una fila por carga. Documento activo, grupos, revisión global y último UUID aceptado por producto |
| events | UUID único, solicitud original con autor, dispositivo y evidencia si existe, acuse inmutable y valor anterior para compensar |
| people | Dispositivo y carga, alias, código voluntario y hora de servidor. La presencia caduca visualmente a los 20 segundos |

En IndexedDB, meta identifica la instalación. downloads conserva documentos por versión. loads mantiene proyección visible, confirmed, remote, heads, undo y lastSync. operations conserva historial y cola. receipts se reserva al laboratorio anterior. localStorage solo guarda la preferencia visual. Web Locks ordena los intercambios por carga del mismo origen. Las transacciones Dexie conservan el cambio y la operación de forma atómica.

POST /dev/exchange recibe loadId, device, actor, active, product y ops. Un lote vacío consulta la instantánea y la presencia. Se consulta al abrir, al recuperar red, cada cinco segundos mientras se ejecuta la página y mediante el panel. El navegador puede suspender temporizadores. Se requiere Web Locks en contexto seguro. No hay envío garantizado con la aplicación cerrada.

| Campo | Significado |
|---|---|
| seq | Secuencia de la instalación y carga. Solo orden local |
| revision | Revisión de estado emitida por el servidor. Avanza una vez por operación aceptada |
| sourceVersion | Versión del documento original, independiente del conteo |
| operationId | UUID conservado en reintentos |
| parent | UUID de la operación anterior del producto, o root. Permite encadenar pulsaciones offline y detectar ramas concurrentes |
| key | Producto, unidad y factor dentro de la carga |
| intent | increment, decrement, set, complete, report o undo |
| count | Resultado local de referencia. Solo set fija libremente un entero válido. undo verifica el valor previo |
| report | Motivo, nota y fotografía opcional de prueba |

Se envían hasta cien operaciones y se corta el lote tras un reporte. La API devuelve source, groups, heads, revision, people y receipts. Cada acuse indica operationId, loadId, device, seq, sourceVersion, revision, accepted, error, photoStored y at. El servidor usa BEGIN IMMEDIATE. Una repetición idéntica devuelve el acuse persistido. La reutilización de UUID con datos distintos se rechaza. El envío de respuesta sigue al commit. Sin respuesta válida la operación queda recuperable. El cliente verifica los campos de correlación y exige photoStored para confirmar una evidencia. Las fotos son Blob locales y datos codificados dentro del JSON transaccional de prueba. No se escriben en logs. Las consultas transfieren instantáneas completas, incluidas fotos. Falta separar binarios, limitar retención y medir consumo para cargas reales.

## Conflictos y colaboración experimental

- Productos distintos tienen predecesores independientes. El avance global de una carga no invalida una modificación de otro producto.
- Un mismo producto protege todas sus presentaciones. Si dos dispositivos parten del mismo predecesor, solo se acepta la primera operación válida. Se conserva la segunda como aportación en conflicto, incluso si coinciden ambos totales. No se deduce que la mercancía sea distinta. Las acciones posteriores que dependan de la rama rechazada no se dan por confirmadas.
- Una novedad aceptada bloquea el producto. Los conteos posteriores o reportes sobre una revisión antigua quedan en conflicto. El panel enseña el primer conflicto, valor local y confirmado. El historial conserva el resto. No hay desbloqueo administrativo.
- La proyección parte de los grupos confirmados y superpone resultados locales pendientes o en conflicto, incluida la evidencia local. Los reintentos conservan la intención original. Una compensación exige mismo autor de dispositivo, grupo, predecesor y cantidad anterior.
- Para ensayar un cambio de cantidades, utilizar una base de pruebas independiente desde el inicio. Reiniciar esa instancia con DEMO_SOURCE_V2=1. Se añade una segunda versión de C-104 con una unidad de presentación adicional en la primera línea. La versión nueva se conserva aparte. No se recalcula ni sustituye la preparación anterior. El cambio persiste en esa base y necesita revisión. No usar esta opción sobre una jornada a conservar.
- El selector voluntario publica un producto por dispositivo mientras la página está activa. No concede exclusividad. Es posible buscar productos distintos, declarar el mismo producto desde dos zonas o que una persona busque y otra registre. El alias identifica la instalación, no a una persona autenticada. La asignación temporal se pierde al recargar.
- Pendiente de aprobación decidir si se admitirán zonas verificadas, identificadores únicos de bulto o doble verificación, quién puede resolver discrepancias y cómo trasladar conteos ante cambios de origen. Hasta entonces no hay suma automática de aportaciones simultáneas ambiguas ni reparto de faltantes.

## Pruebas y capturas

En PowerShell, usar npm run lint, npm run typecheck, npm test, npm run build y npm run e2e. Para Edge establecer $env:BROWSER_CHANNEL="msedge". Para guardar las capturas establecer $env:SHOTS con la carpeta de salida. Las pruebas usan bases aisladas de pruebas y procesos de Node independientes.

Resultado en Windows y Edge de escritorio: 15 pruebas Vitest y 12 Playwright aprobadas. Dos contextos con almacenamiento separado recibieron C-104, contaron productos distintos, trabajaron con una desconexión, intercambiaron resultados y detectaron un choque de incrementos. Se interrumpió la respuesta después del commit de un reporte, se reinició Node y el segundo perfil recibió el PNG y el bloqueo. La prueba de protocolo verificó repetición de UUID, asignaciones absolutas incompatibles, completar, compensar, reportar, rechazar cambios bloqueados y cambiar de versión. La regresión de actualización del worker se ejecutó en la modalidad aislada con C-180 y 101 operaciones pendientes. No se efectuó una actualización conjunta de servidor y cliente con dispositivos físicos ni una desconexión de varias horas.

## Dos Android físicos pendientes

1. En un equipo de pruebas con Android Platform Tools, iniciar el servidor y conectar por USB dos teléfonos autorizados para depuración. Identificarlos con `adb devices`.
2. Por cada serial ejecutar `adb -s SERIAL reverse tcp:4180 tcp:4180`. Abrir http://127.0.0.1:4180 en Chrome de cada teléfono. La conexión USB evita exponer el servidor en la LAN.
3. Verificar alias distintos, esperar la precarga y la etiqueta Disponible sin red. Abrir C-104 y comprobar presencia. Elegir productos diferentes y verificar propagación. Probar también selección voluntaria del mismo producto y un único registrador.
4. Desconectar el cable de A para interrumpir el túnel. El modo avión por sí solo puede dejar activo USB. Contar sin servidor, esperar guardado local, cerrar y reabrir. En B registrar otro producto. Reconectar A y volver a crear el túnel. Comprobar cantidades y ausencia de duplicados.
5. Repetir con el mismo producto, verificar el conflicto y conservar datos para revisión. Probar una foto ficticia en otro producto y reiniciar el servidor. Al terminar retirar el túnel mediante `adb -s SERIAL reverse --remove tcp:4180` y desactivar la depuración.

La cuota, expulsión o borrado del almacenamiento pueden eliminar trabajo aún no transmitido. No usar con inventario ni documentos reales. Cierre sigue pendiente.
