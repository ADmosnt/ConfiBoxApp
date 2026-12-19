# Fase 2 · Operación sin conexión

El encargo adelanta la PWA y la sincronización simulada. Cierre queda pendiente. El catálogo es ficticio, el adaptador se ejecuta en el dispositivo y Odoo conserva la autoridad comercial. No hay credenciales, transporte remoto ni confirmación de despacho.

## Auditoría y migración

Antes de los cambios, Dexie guardaba loads y operations en confiApp-local-v1. Cada transacción comprobaba la secuencia y conservaba el cambio junto con una operación pendiente. Las pulsaciones se serializaban en la pestaña. Una segunda pestaña con una revisión anterior debía recargar. El dispositivo tenía una etiqueta compartida. No había acuses, descarga independiente ni precarga del sitio.

Se mantiene el nombre de la base y se pasa del esquema 1 al 2 mediante una actualización transaccional. Se enriquecen las operaciones antiguas con carga, revisión esperada y referencia al reporte cuando procede. Se preservan UUID, actor, identidad histórica de dispositivo, conteos, deshacer, bloqueos y fotos. Una instantánea anterior puede abrirse sin red. Su copia de origen y fecha se registran al volver a abrirla con conexión. No se inventa una fecha histórica. No abrir clientes antiguos durante la migración.

## Esquema local

| Tabla | Clave y contenido |
|---|---|
| downloads | id compuesto de almacén, operador, carga y revisión. Copia del ejemplo y hora local de descarga inicial |
| loads | Mismo id. Grupos operativos, secuencia, fecha y último valor reversible |
| operations | operationId UUID, índice único por id y secuencia, índice por id y estado. Historial y cola lógica de entradas sin acuse |
| receipts | UUID único y posición única por carga. Registro privado del simulador para reintentos idempotentes |
| meta | Identificador aleatorio de instalación por origen y perfil |

Las líneas de origen conservan producto, nombre, unidad, factor, cantidad, factura, línea de factura y despacho. Cada grupo enlaza sus líneas y distingue cero de sin contar. El reporte contiene motivo, nota y un Blob opcional de hasta 5 MiB. La operación conserva una referencia al grupo bloqueado, sin duplicar la imagen. Los faltantes no se distribuyen. Deshacer es una nueva operación compensatoria y un reporte invalida el deshacer.

## Flujo de operaciones

```mermaid
flowchart TD
  A[Abrir carga] --> B{Instantánea local}
  B -->|Sí| D[Despacho]
  B -->|No| C{Simulador disponible}
  C -->|Sí| E[Guardar copia y grupos validados]
  E --> D
  C -->|No| F[Carga no descargada]
  D --> G[Validar cantidad, bloqueo y secuencia]
  G --> H[Transacción de instantánea y operación]
  H -->|Error| I[Revertir y avisar]
  H -->|Commit| J[Guardado local pendiente]
  J --> K[Sincronización manual por carga]
  K --> L[Adaptador simulado e idempotencia]
  L --> M{Acuse válido}
  M -->|Sí| N[Marcar historial sin cambiar conteo]
  M -->|Error| J
  M -->|Conflicto| O[Detener lote y solicitar revisión]
```

## Contrato preliminar

- Cada operación incluye operationId, device, actor, loadId, id de ámbito, key del grupo, kind (count, report o undo), count absoluto o nulo, reportRef opcional, at en milisegundos, seq, baseRevision, revision y status. En la simulación cada operación aceptada avanza una revisión. La revisión esperada equivale a baseRevision + seq − 1.
- El operador abre la nube y elige un escenario. El indicador de red es una señal del navegador. La disponibilidad simulada comprueba además el modo y el acceso al almacén de acuses. La descarga es local desde fixtures incluidos, sin pedir documentos a un servidor.
- Web Locks coordina un consumidor por ámbito cuando está disponible. Sin esa API, las transacciones e índices únicos del simulador deduplican dentro del mismo perfil. El envío toma un lote ordenado, las nuevas escrituras esperan al siguiente envío. Un reintento usa los mismos UUID. La simulación conserva acuses por UUID incluso cuando se pierde la respuesta.
- Se acepta únicamente un acuse con operationId, id y seq coincidentes, accepted verdadero y revision igual a la esperada más uno. Las respuestas se correlacionan por UUID y se aplican en orden. Se conserva el historial acked. Ante un acuse ausente o antiguo se detiene el lote en error. Un rechazo por versión deja conflict y bloquea nuevos envíos. Ninguna respuesta modifica loads.
- La latencia simulada es de 1,8 s. También hay desconexión, orden inverso, duplicados, error temporal, versión antigua, conflicto y acuse perdido. El reintento es manual. El simulador registra la aceptación, sin mover inventario ni copiar fotografías fuera del dispositivo.

## Instalación y recuperación

Seguir README. El build genera dist/sw.js con hash del contenido. Precarga HTML, JS, CSS, fuentes, iconos y manifiesto. Solo la navegación de raíz sirve la portada como alternativa. El worker ignora peticiones externas, API y recursos desconocidos. Una versión nueva espera al cierre de las ventanas anteriores. Al activar elimina exclusivamente cachés antiguas con prefijo propio. IndexedDB queda intacta.

Esperar el aviso de precarga y abrir cada carga necesaria antes de salir. Comprobar su fecha desde la nube. Esperar el guardado local antes de salir o actualizar. Los eventos aún en memoria pueden perderse si se interrumpe la escritura. Volver a abrir con el mismo origen y perfil. El navegador decide si concede navigator.storage.persist(). Cuota agotada, borrado manual, navegación privada, expulsión y pérdida del dispositivo pueden impedir el acceso o eliminar datos. No hay copia externa. El simulador tampoco sirve de respaldo.

## Informe y límites

Las pruebas usan solo datos ficticios. Vitest cubre cálculo, atomicidad, fallo de cuota inyectado, migración, errores, conflictos y reintentos. Playwright cubre los flujos anteriores y C-180 en Edge con perfil persistente. La prueba compara instantáneas e historial serializados, comprueba imagen y bloqueo, y cambia la versión del worker en un servidor local de prueba. Para guardar las capturas define OFFLINE_SHOTS antes de npm run e2e.

No se ensayaron reinicio físico, instalación Android ni dos teléfonos independientes. Faltan un protocolo remoto autorizado, autenticación, política de evidencias, resolución administrativa de conflictos y pruebas de actualización con cambios reales del catálogo. La identidad local no acredita un usuario real.

### Resultados de la ejecución final

Pasaron lint, typecheck, build, 15 pruebas Vitest y 10 Playwright. Edge abrió C-180 previamente descargada sin red y rechazó C-105 sin descargar. Se realizaron 100 incrementos de 0 a 100 de 124 y un reporte con PNG. Tras cerrar el proceso y volver a abrirlo sin red, persistían 101 operaciones, los datos de conteo, la foto de 192 px y el bloqueo. La actualización cambió la caché sin cambiar el historial. Tras el error temporal y los acuses invertidos se recuperó el lote. Una operación más con respuesta duplicada dejó exactamente 102 operaciones y 102 recibos. Se comprobaron también latencia y conflicto. Los recursos ausentes JS, CSS y API no recibieron la portada sin red.

Durante la validación la unidad C indicó falta de espacio al escribir capturas. La ejecución final usó D para el perfil temporal y las capturas. Conviene liberar espacio antes de probar el guardado en el perfil personal.
