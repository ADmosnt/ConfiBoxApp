# Requisitos
## Confirmados por el usuario
- Despacho: listar cargas pendientes, consolidar productos repetidos, separar bultos y unidades, contar y mostrar desglose desplegable por factura con cantidades asignadas.
- Novedades al final del conteo: falta de bulto, producto dañado, producto equivocado; observaciones, foto y botón reportar. Bloquear producto reportado. Informar cantidad disponible/faltante; no repartir faltantes entre facturas automáticamente.
- Cierre: listar cargas que regresan, revisar por factura, registrar devolución o merma con producto, cantidad, motivo, observaciones y evidencia según reglas vigentes.
- Persistir progreso al perder conexión o reiniciar; soportar varios dispositivos sin corromper conteos.
## Propuestas
Buscador por código/nombre, filtros pendientes/completos/reportados, progreso, estado de sincronización, asignación temporal de producto a operario, historial y confirmación explícita. Foto y nota no se asumirán obligatorias hasta validar política. Escaneo de barras queda opcional.
## Pendientes
Reglas de desbloqueo, fracciones, sobreconteo, fotos obligatorias, permisos, relación factura-picking, reporte agregado, estados de transición y política de cierre con novedades pendientes. No cerrar carga vacía salvo excepción autorizada.
