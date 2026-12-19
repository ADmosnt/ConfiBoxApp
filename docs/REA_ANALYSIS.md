# Almacén · Despacho y cierre
## Informe técnico de análisis estático

**Prioridad inmediata** · Distinguir una operación guardada en el dispositivo de una confirmada. Después, proteger los conteos frente a lecturas antiguas y exigir un origen inequívoco para cada devolución.

Se analizaron únicamente los archivos locales. Sin ejecutar los paquetes, consultar producción, usar credenciales ni modificar datos. REA analizó estáticamente ocho módulos seleccionados. La revisión textual de index se limitó a transporte, cola y sincronización relevantes. No se inspeccionaron otros flujos. El grafo de REA identifica el artefacto, las referencias de abajo proceden del texto de los archivos. No se dispone del servidor, sw.js ni ConfirmDialog. Los mensajes de interfaz indican intención, no prueban el resultado remoto.

**Lectura de evidencias** · Cada referencia indica archivo y desplazamiento UTF-16 desde cero, seguido de una cadena localizable. Los riesgos son hipótesis derivadas de ramas del código. Los ejemplos y criterios de aceptación son propuestas independientes.

## 1. Estado y conteo
**Hecho** · ProductCountRow convierte a número expectedQty o qty y countedQty, con cero por defecto. Los botones envían el nuevo total en pasos de uno, con dos decimales y mínimo cero. El controlador T marca touched, recalcula isLoaded, guarda toda la carga y después envía el total de línea. Un error rechazado muestra aviso sin revertir el cambio. `progress-DBFJ49vs.js +498 · ProductCountRow` `progress-DBFJ49vs.js +1324 · Math.max(0` `DespachoDetailView-bgVRANHK.js +2206 · async function T(` `index-CPCCjIEw.js +168246 · async countLoadLine`

**Riesgo** · La tarjeta convierte tipos, pero la validación del padre usa igualdad estricta con el dato original. Con objetivo textual "2" y conteo numérico 2 podría verse OK sin poder confirmar. Con objetivo 1,5 y partida en cero, los pasos enteros no alcanzan la meta. Normalizar al ingresar, usar cantidades enteras en la unidad mínima y definir el paso por presentación. `DespachoDetailView-bgVRANHK.js +1963 · function x(t)` `progress-DBFJ49vs.js +658 · Number(n.product.expectedQty`

## 2. Frecuencia y carreras
**Hecho** · Inicio pide indicadores al montar. Las listas solicitan in_preparation y receiving_truck respectivamente. Cierre obtiene carga y luego motivos. No se ve temporizador en estas vistas. Despacho inicia un intervalo de 3 s tras la primera lectura, lo cancela al desmontar y omite nuevas consultas con el diálogo de novedad abierto. Los fallos del sondeo se silencian. `HomeView-63Qj85Sy.js +617 · getBadges` `DespachoView-D6RkofdR.js +544 · in_preparation` `CierreView-BFxwMAmW.js +508 · receiving_truck` `CierreDetailView-CnCO6XNH.js +1751 · getReturnReasons` `DespachoDetailView-bgVRANHK.js +1429 · async function S()` `DespachoDetailView-bgVRANHK.js +1655 · setInterval(S,3e3)`

**Hecho** · R empareja por id las líneas existentes. Prioriza reporte remoto, luego desbloqueo y después conteo remoto tocado si no está reportado localmente. Guarda el resultado. El desbloqueo borra tipo y notas, sin recalcular ahí isLoaded. La rutina no agrega líneas nuevas ni quita las ausentes. `DespachoDetailView-bgVRANHK.js +864 · function R(t)`

**Hipótesis alta** · Una lectura comienza con 2, el operario sube a 3 y llega una respuesta antigua con touched y 2. R puede restaurar 2 incluso en almacenamiento. Dos escrituras de totales sucesivos también pueden terminar en orden inverso. El tiempo límite de 20 s y dos reintentos GET con esperas de 800 y 1600 ms permiten solapamiento. No se observan controles de versión en R. `index-CPCCjIEw.js +165096 · ua=2e4` `index-CPCCjIEw.js +166764 · 400*2**` `DespachoDetailView-bgVRANHK.js +2365 · countLoadLine`

**Diseño** · Un sondeo en vuelo por carga. Serializar escrituras por línea, conservar revisión base y secuencia local, rechazar lecturas antiguas y resolver conflictos entre dispositivos antes de confirmar. Revalidar al aceptar el diálogo, incluyendo pendientes.

## 3. Persistencia y fotografías
**Hecho** · wh_progress_load_<id> guarda en localStorage un objeto por id de línea con conteo, touched, reporte, tipo, notas y metadatos. Una lectura fallida devuelve objeto vacío. Tras obtener la carga remota, la mezcla recupera cantidad y touched locales y combina reported con OR. No se guarda versión, usuario ni fotos en esa instantánea. La escritura no captura errores dentro de ut. `progress-DBFJ49vs.js +5165 · wh_progress_` `progress-DBFJ49vs.js +5279 · function ut(` `progress-DBFJ49vs.js +5654 · function rt(` `DespachoDetailView-bgVRANHK.js +1590 · J("load"`

**Riesgo** · Al reabrir podría reaparecer un bloqueo antiguo o un conteo de otra sesión. Una excepción de cuota antes del envío puede interrumpir T. Separar por almacén, operador, carga y versión. Archivar tras acuse y probar cuota agotada.

**Hecho** · FileReader lee cada archivo como URL de datos. base64 y preview reciben el mismo valor. Promise.all agrega el lote y splice elimina por índice. No se observa compresión, límite de bytes ni manejo de error del lector. Las fotos de novedad quedan en reportPhotos en memoria y viajan en el reporte y las diferencias. La cola puede conservar el cuerpo de una escritura fallida y el registro de errores puede contener otra copia. `PhotoCapture-BCMdWzUF.js +693 · readAsDataURL` `PhotoCapture-BCMdWzUF.js +713 · Promise.all` `PhotoCapture-BCMdWzUF.js +845 · splice` `DespachoDetailView-bgVRANHK.js +2577 · reportPhotos` `index-CPCCjIEw.js +166101 · payload:(t==null` `index-CPCCjIEw.js +166445 · await km(`

**Hipótesis** · Si se recarga antes de confirmar, el resumen local por sí solo no reconstruye los adjuntos. Podrían existir copias en cola o en el servidor. Guardar cada Blob una vez en IndexedDB, vincularlo por identificador, limitar tamaño y formato, omitir imágenes de registros y liberar al recibir acuse. Bloquear envío durante lectura y permitir reintento.

## 4. Trabajo sin conexión
**Hecho** · IndexedDB wh-offline v1 contiene queue y logs con clave id. Ante errores de red, ausencia de respuesta, timeout o 502/503/504, el interceptor encola escrituras salvo logs y resuelve con 202 sintético y pendingSync. Se conserva un identificador de solicitud. El evento online y un intervalo de 15 s con conexión disparan fa. Se registra /sw.js. No puede verificarse la caché de lecturas ni el arranque desconectado. `index-CPCCjIEw.js +163703 · wh-offline` `index-CPCCjIEw.js +165328 · 502,503,504` `index-CPCCjIEw.js +166643 · pendingSync:!0` `index-CPCCjIEw.js +166973 · function fa()` `index-CPCCjIEw.js +172770 · 15e3` `index-CPCCjIEw.js +172851 · serviceWorker.register`

**Hipótesis crítica** · fa reenvía mediante el mismo cliente. Si falla de nuevo de forma encolable, el interceptor puede volver a insertar el mismo id, resolver como pendiente y permitir que fa lo borre mediante Hm. Además getAll por id no garantiza orden temporal con UUID. Un rechazo corta el bucle y no se aprecia exclusión entre eventos e intervalo. Las confirmaciones pueden mostrar éxito local ante un 202 sintético. No hay evidencia de pérdida real ni de deduplicación remota. `index-CPCCjIEw.js +164983 · crypto.randomUUID` `index-CPCCjIEw.js +167235 · await Hm(r.id)` `DespachoDetailView-bgVRANHK.js +3606 · await f.confirmDispatch` `CierreDetailView-CnCO6XNH.js +4241 · await V.confirmClose`

**Diseño** · Guardar mutación y operación pendiente en una transacción. Un único consumidor con secuencia por carga, dependencias, reintentos espaciados y clave idempotente estable. Usar transporte de reenvío que no vuelva a encolar. Eliminar solo con acuse definitivo del negocio. Mostrar guardado local, enviando, confirmado o conflicto. No adelantar el cierre a sus dependencias.

## 5. Productos, unidades y documentos
**Hecho** · Las dos vistas separan group igual a bulto de cualquier otro valor. La tarjeta muestra bultosEq y calcula unidades aproximadas redondeando base o demanda dividida por el máximo entre 1 y esperado, multiplicada por el conteo. Cierre toma el primer número de textos de presentación para la equivalencia, salvo unidadesActivas. Muestra la conversión pero envía qty sin multiplicar. `DespachoDetailView-bgVRANHK.js +1848 · group==="bulto"` `progress-DBFJ49vs.js +2207 · quantityBase` `CierreDetailView-CnCO6XNH.js +2731 · function q(e)` `CierreDetailView-CnCO6XNH.js +3856 · returnLoadLine`

**Riesgo** · Una presentación “2 paquetes de 12” puede interpretarse como 2. El contrato remoto de qty es desconocido. Usar factor explícito, unidad de origen y cantidad base exacta. Rechazar unidades desconocidas en vez de clasificarlas automáticamente.

**Hecho** · Cierre filtra pickings done. Seleccionar una orden usa productsByPicking si existe. Sin ese mapa el filtro usa todas las órdenes terminadas incluso con una seleccionada. La búsqueda aparece con más de 15 productos y compara nombre y código o displayQty. Para devolver se elige la orden seleccionada, el primer pickingIds, la primera orden de la carga o null. `CierreDetailView-CnCO6XNH.js +2024 · productsByPicking` `CierreDetailView-CnCO6XNH.js +5942 · length>15` `CierreDetailView-CnCO6XNH.js +3699 · const s=y.value`

**Hipótesis alta** · Sin mapa, una línea de otra orden podría atribuirse a la seleccionada. No se demuestra que picking, origin o name sean facturas. Modelar por separado producto, línea de despacho, orden y línea de factura. Registrar asignaciones con cantidades y exigir elección explícita si hay varios orígenes. Validar pertenencia, estado y saldo.

## 6. Novedades, formularios y transiciones
**Hecho** · reported prevalece y deshabilita ambos botones. Sin interacción se muestra idle, con coincidencia ok y con diferencia warn. Solo warn ofrece reportar. El formulario inicia en missing, admite damaged y wrong, notas y fotos, pide confirmación y usa una bandera de envío. No se ve requisito de foto o nota. El padre bloquea y guarda antes de enviar el reporte. `progress-DBFJ49vs.js +1566 · count-reported` `progress-DBFJ49vs.js +2611 · Reportar Novedad` `progress-DBFJ49vs.js +2788 · NovedadPopup` `DespachoDetailView-bgVRANHK.js +2499 · e._reporting=!0`

**Hecho** · Despacho cuenta como resuelta cada línea reportada o tocada y exacta. El botón queda habilitado con cero líneas por la condición adicional de longitud. Al aceptar se envían fotos generales y diferencias. La interfaz anuncia Recibiendo camión. `DespachoDetailView-bgVRANHK.js +5406 · disabled:!V.value` `DespachoDetailView-bgVRANHK.js +3199 · async function j()`

**Hecho** · Devolución arranca en 1 con primer motivo disponible o reintegro_inventario. Los botones limitan entre 1 y la cantidad esperada redondeada con mínimo 1. ee comprueba cantidad positiva. Al resolver se marca hasReturn y se muestra la cantidad. Cierre pide confirmación, envía fotos y anuncia carga completada. No se ve un bloqueo explícito del botón por ausencia de órdenes terminadas. `CierreDetailView-CnCO6XNH.js +3057 · function F(e)` `CierreDetailView-CnCO6XNH.js +3497 · function ee()` `CierreDetailView-CnCO6XNH.js +8682 · Math.min(F` `CierreDetailView-CnCO6XNH.js +3979 · hasReturn=!0` `CierreDetailView-CnCO6XNH.js +7526 · Confirmar cierre`

**Diseño** · Exigir líneas válidas o excepción documentada para carga vacía. Validar saldo acumulado de devoluciones, motivo habilitado y requisitos de evidencia por tipo. Separar bloqueo provisional de resolución administrativa. Validar el estado de nuevo al confirmar y reflejar el resultado definitivo.

## 7. Pruebas de aceptación propuestas con datos ficticios
Carga L1, órdenes terminadas A y B, producto P en dos líneas distintas. A despacha 2 bultos de 12 y B despacha 5 unidades. Facturas ficticias FA y FB vinculadas explícitamente a sus respectivas líneas. Total 29 unidades. Estas relaciones son de diseño.

| Caso | Acción | Resultado exigido |
|---|---|---|
| Conteo | Marcar 1 y 2 en A, recibir lectura antigua de 1 | Mantener 2 pendiente hasta acuse |
| Dos tabletas | Enviar dos cambios sobre la misma revisión | Detectar conflicto sin sobrescritura silenciosa |
| Desconexión | Fallar dos reenvíos, reiniciar y reconectar | Conservar operación y aplicar una sola vez |
| Origen | Seleccionar B sin mapa de productos | Solo admitir las 5 unidades de B |
| Saldo | Devolver 1 bulto de A y luego intentar 2 | Quedan 12 unidades en A y 5 en B. Rechazar exceso |
| Novedad | Reportar daño con foto y recargar sin red | Recuperar adjunto y bloqueo pendiente |
| Cierre | Confirmar con devolución pendiente o carga vacía | No mostrar éxito definitivo |
| Desbloqueo | Recibir resolución posterior al reporte | Retirar bloqueo y recalcular estado sin revivir el reporte |

Pruebas propuestas, sin ejecución del sistema original. Para una primera versión independiente, implementar el modelo y la cola con un proveedor simulado que permita retrasar, duplicar y rechazar acuses. Después conectar las vistas a ese modelo.

## Trazabilidad
REA · evidencia matriz ev_d1e5c56bd6020acea3a1a3f1cfcbe5eef76c57bed76c8dfb237085052b0c945e

Archivos y SHA-256

- CierreDetailView-CnCO6XNH.js · BCD39304B0FA4ED43CC4AB85AEDB52107B5A9F8A38AC37719DB99FEFF2544367
- CierreView-BFxwMAmW.js · 5795B339D9A7D88A91B01B9423A60D5B5104D50100C4024CBAFC9C735CAFFDEC
- DespachoDetailView-bgVRANHK.js · 802C87FD8E75E853F294CE9A92F2ECB77F7D9D65B2C98A282A135504484B6815
- DespachoView-D6RkofdR.js · 96F5F3D151C533D996B3D3A00138765AB1BBED0A34C40A0F29F792950A5AB0AF
- fecha-Dr70yqQP.js · 4D09A69D870D43151E4C4D50424DB9CE40E952A2794AAB00501C32A0DF9FC814
- HomeView-63Qj85Sy.js · 36EBC53EBF713674FCF201B8F8F96A67C5DB0BEA58B2028FCF831154AB0C43E5
- index-CPCCjIEw.js · 05FDB3435C3620D816CEC3871252D23A591F3691C64FA3579FF456EDC2F3194F
- PhotoCapture-BCMdWzUF.js · D30908BC1A9C95318AF2C264023A799AE5C9DF26AD3177D9CA31951906F611D0
- progress-DBFJ49vs.js · 3FE3EEDCB0C2BFDEB99F8D684EE04086C456B1BC8ECDA6F1DFEE7E08DB770E79


## Anexo aportado posteriormente
El paquete principal público coincidió con el SHA-256 del informe; no se verificaron todos los módulos. Evidencia sw.js: ev_23addcc4f7a565fa8373c2e3d6477964c255b4e9c5d9a73f97d6ebbf5cc1e13e. Precarga portada, index.html y favicon; silencia fallo. Excluye no-GET y /api; para otros GET usa red primero y caché o index.html ante fallo. Hipótesis: un JS no cacheado puede recibir HTML. No hubo pruebas autenticadas ni cambios operativos. El informe no demuestra fallos reales ni garantías del servidor.
