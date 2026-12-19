# Contrato observado (no verificado para integración)
Las capturas muestran una API JSON autenticada con Bearer. No se incluyen host, credenciales ni identificadores reales. Rutas observadas, únicamente como referencia documental:

| Método | Ruta relativa | Uso |
|---|---|---|
| POST | /api/auth/pin | Inicio de sesión |
| GET | /api/dashboard/badges | Indicadores |
| GET | /api/loads?state=in_preparation | Despacho pendiente |
| GET | /api/loads?state=receiving_truck | Recepción/cierre |
| GET | /api/loads/{id} | Detalle |
| POST | /api/loads/{id}/count-line | Conteo de línea |
| GET | /api/loads/meta/return-reasons | Motivos |

Campos observados: carga id, name, state, route, routeCode, vehicleId, vehicleName, plate, model, date, products, groups.bultos, groups.unidades, pickings, productsByPicking. Línea: id, source, productId, productName, qty, quantityBase, uom, uomId, expectedQty, countedQty, group, isLoaded, reported, reportType, pickingIds, pickingId, returnQty, hasReturn, returnProcessed. Picking: id, name, state, partner, origin. Respuesta observada de conteo: success, countedQty, expectedQty, picked. No se dispone del payload exacto ni garantías de concurrencia. Motivos observados: desecho, devolucion_proveedor, reintegro_inventario. REA identifica tipos missing, damaged, wrong para novedades. No asumir que picking/origin equivale a factura. No inventar endpoints de confirmación o devolución.

Diseñar contrato propio simulado: listar cargas, leer snapshot versionado, aplicar operación con operationId y baseRevision, consultar acuse, reportar conflicto y obtener motivos. El adaptador real permanece deshabilitado hasta aprobación, documentación de contratos, pruebas en staging y revisión de autenticación. La integración agregada requiere soporte explícito para faltantes sin asignar; si no existe, escalar a facturación/backend.
