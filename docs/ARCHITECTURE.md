# Arquitectura propuesta
React + TypeScript + Vite, Tailwind y componentes accesibles; Dexie/IndexedDB como fuente local persistente, Zustand solo para estado efímero si aporta valor, Zod para validar entradas, Workbox para shell PWA, Vitest y Playwright. Decisiones propuestas, no imposiciones.

Capas: UI → servicios de dominio → repositorio local transaccional → motor de sincronización → interfaz de adaptador → simulador (posteriormente integración autorizada). No almacenar secretos en frontend ni logs. Separar identidad de operario/dispositivo, carga y ámbito de almacén.

Modelo: Load, Product, SourceLine, Picking, InvoiceReference, Allocation, CountGroup, Incident, Return, Attachment, Operation, Revision. IDs estables. Agrupar por producto + presentación/UOM compatible; conservar cada línea y su asignación. No sumar bultos con unidades como si fueran iguales. Factor explícito hacia unidad mínima; usar enteros escalados o decimal exacto. Si falta factor o asociación, bloquear escritura. Ejemplo: 2 bultos de 12 y 5 unidades = 29 unidades base, dos grupos visibles. Dos líneas de 5 bultos compatibles = 10 bultos visibles, con desglose 5+5. No inferir asignación física del faltante.

Estados locales y remotos separados. Reporte local bloquea edición provisionalmente; resolución administrativa requiere revisión nueva. Confirmaciones finales requieren acuse de negocio y dependencias resueltas. Simulador compartido entre dispositivos debe usar servidor de prueba con revisiones e idempotencia; dos pestañas con IndexedDB no demuestran sincronización entre teléfonos.
