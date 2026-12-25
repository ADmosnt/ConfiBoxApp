# confiApp

## Fase 4 · Despacho definitivo, cierre y devoluciones

Consulta la [guía operativa, pruebas y capturas](docs/FASE_4.md). Para probar Cierre usa `npm run build` y después `npm run shared:lan` en la red privada configurada, o `npm run shared` en la PC. Solo datos simulados. Las confirmaciones modifican de forma definitiva la base de desarrollo elegida.

## Fase 3.1 · Pruebas Android por red privada

Consulta [configuración HTTPS y protocolo P01–P20](docs/FASE_3_1.md). Usa npm run build y npm run shared:lan. Requiere Windows, Git para Windows con OpenSSL y una interfaz física privada. La modalidad LAN usa lan.sqlite y su propio origen. La validación física del nuevo flujo de cierre queda pendiente. No instales certificados sin autorización.

## Fase 3 · Servidor de desarrollo compartido

En PowerShell, desde esta carpeta con Node 22.23.1 y las dependencias instaladas, ejecuta

```powershell
npm run build
npm run shared
```

Abre http://127.0.0.1:4180 en dos perfiles de navegador independientes. Espera la descarga automática y abre C-104. Pulsa la nube para consultar la sincronización y declarar una asignación voluntaria. Solo se utilizan datos ficticios. SQLite se guarda en development.sqlite. La identidad Demo no autentica a personas.

Consulta [arquitectura, contrato, pruebas y procedimiento Android](docs/FASE_3.md). El origen nuevo mantiene separado el trabajo previo del simulador. No se importan automáticamente conteos antiguos.

## Laboratorio aislado de las fases anteriores

Prototipo web de despacho local en español. Fase 2 offline-first con simulador local. Solo datos ficticios. Odoo sigue siendo la fuente oficial. No hay cliente remoto, inicio de sesión ni confirmaciones de negocio.

## Ejecución en PowerShell

Con Node 22.23.1 y npm 11.12.1, desde la carpeta del proyecto ejecuta

```powershell
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 5173 --strictPort
```

Abre http://127.0.0.1:5173 en el mismo perfil de navegador. La base local depende del origen, incluido el puerto. En C-104 abre el desglose del arroz, cuenta cinco y recarga tras ver «Guardado local». Para probar un reporte usa solo una imagen ficticia. El bloqueo persiste. Usa un perfil temporal para repetir desde cero sin borrar datos.

Espera el aviso de disponibilidad sin red. Abre C-180 con conexión y despliega el estado de la nube para verificar la fecha de descarga. Usa la opción de instalación del navegador compatible. La misma dirección, puerto y perfil conservan los datos. No alternes localhost y 127.0.0.1 si quieres ver la misma base.

Para sincronizar manualmente, despliega la nube, elige el escenario y pulsa «Sincronizar con simulador». Los conflictos quedan bloqueados para revisión. Usa un perfil de ensayo para provocarlos. Consulta [arquitectura, migración e informe](docs/FASE_2.md). Esta fase adelanta el trabajo sin conexión del roadmap inicial. Cierre sigue pendiente.

El comando `npm run dev` se reserva para desarrollo en otro puerto sin Service Worker. Para probar la PWA usa la compilación y vista previa anteriores.

## Verificación

```powershell
npm run lint
npm run typecheck
npm test
npm run build
$env:BROWSER_CHANNEL="msedge"
npm run e2e
```

Con Edge instalado no hace falta descargar otro navegador. Para Chromium omite la variable en una consola nueva y ejecuta `npx playwright install chromium` antes de las pruebas. Playwright usa el puerto local 4173.

Consulta [decisiones, pruebas y límites](docs/FASES_0_1.md) y [roadmap](docs/ROADMAP.md). El análisis REA es evidencia histórica. No incluyas datos personales, credenciales ni capturas reales. La integración requiere autorización empresarial y validación en staging.

## Fase 1.1 · Interfaz móvil

Inicio y Despacho abren las cargas por tarjeta. El fragmento de URL conserva la carga al recargar. Usa el mismo origen y perfil que antes para conservar acceso a los datos. «Con red» indica el estado del navegador, sin consultar servidores. Cierre es una vista pendiente con cero rutas de ejemplo.

Para registrar cero abre Reportar novedad y pulsa Registrar cero. Vuelve a abrir el panel para enviar el reporte al almacenamiento local. El filtro Novedades incluye presentaciones bloqueadas del mismo producto. El progreso indica grupos exactos. El selector de archivos ofrece las opciones de cámara y galería que permita el sistema.

Inter y Lucide se empaquetan localmente. Se conservan dominio, esquema IndexedDB y adaptador. Seis pruebas Vitest y seis de Playwright pasaron en Edge de escritorio, incluidas ventanas de 360, 390, 412 y 768 px. Para guardar las ocho vistas por tamaño define $env:CAPTURES como ruta de salida antes de npm run e2e.

## Fase 1.2 · Productividad

Abre C-180 para probar 80 productos, 120 grupos y 18 facturas. Los conteos y reportes iniciales son una instantánea ficticia sin operaciones de usuario. Solo se inicializa al abrir por primera vez.

La vista compacta es la predeterminada. Detalle cambia la vista y localStorage guarda solo la preferencia por operario demo. La posición, pestaña y filtros se recuerdan durante la navegación en esta página. El orden original, por nombre o por código es independiente del conteo. Al ocultar completos o filtrar por estado pueden desaparecer filas que dejen de coincidir.

Toca el contador para introducir un entero entre cero y la meta. El doble visto completa y el triángulo abre novedades. Deshacer pide confirmación y revierte solo la última edición de la carga, incluso de cero a sin contar. Usa la secuencia vigente y añade una operación compensatoria en la misma transacción IndexedDB. No borra historial ni revierte reportes. Un reporte invalida el deshacer. La flecha está en la barra de herramientas superior.

En Edge, la altura media interior de 80 tarjetas de bultos fue de 187 frente a 447 px a 360 px y 185 frente a 442 px a 390 px. Una ráfaga de diez incrementos tardó 152 ms hasta observar el total en la última ejecución local. El tiempo incluye Playwright y depende del equipo. No es una medición en Android físico. Pasaron 8 pruebas Vitest y 9 Playwright, lint, typecheck y build. Para reproducir las cuatro capturas define $env:COMPARE como carpeta de salida antes de npm run e2e.
