# Despacho local · fases 0 y 1

## Alcance y archivos

- Git local, package.json y lockfile, TypeScript, Vite, ESLint y Playwright configuran desarrollo y pruebas. React usa CSS móvil sin bibliotecas adicionales de estado o estilos.
- src/mock.ts ofrece dos cargas ficticias pendientes con revisión fija. Cada línea contiene una asignación explícita a factura, línea de factura y despacho. Este modelo de prueba no establece el vínculo real de Odoo. Si una línea corresponde a varias facturas se necesitará un mapa de asignaciones validado antes de admitirla.
- src/domain.ts consolida por código estable de producto, presentación y factor exacto. Conserva líneas y cantidades originales. Admite enteros seguros positivos en origen y cero explícito en conteo. Rechaza cargas vacías al abrir, factores desconocidos, desbordamientos, líneas duplicadas y orígenes incompletos. No deduce conversiones del nombre. El faltante queda agregado por presentación y corresponde a facturación decidir su distribución.
- src/store.ts usa Dexie e IndexedDB. Almacén, actor, carga y revisión delimitan el progreso. El dispositivo y actor son etiquetas de demostración. Una transacción comprueba secuencia, actualiza la instantánea y agrega una operación pendiente con UUID. La foto se guarda una vez dentro del reporte vinculado por carga y grupo. Las lecturas iniciales no sustituyen progreso existente. Una pestaña desactualizada debe recargar antes de escribir. No hay actualización en vivo.
- src/main.tsx, src/style.css e index.html implementan el selector de cargas, búsqueda, progreso, desglose, conteo y novedades. Las pulsaciones se procesan en orden. Esperar a que termine el guardado antes de salir. Un fallo cancela las pulsaciones aún en memoria y muestra un aviso. El navegador puede eliminar datos locales.
- src/domain.test.ts y tests/dispatch.spec.ts cubren dominio, repositorio y navegador.

## Resultados locales

Pasaron lint, typecheck, build, seis pruebas Vitest y dos Playwright en Edge con ventana móvil. Vitest usa IndexedDB simulada y una excepción de cuota inyectada. Incluye 5 + 5, 29 unidades base, revisión obsoleta, límites, aislamiento por clave, bloqueo y reapertura. Playwright prueba pulsaciones rápidas, desglose, reporte sin red con recuperación tras restablecer red y recargar, y rechazo de otra pestaña desactualizada. No se midió cuota real ni se probaron teléfonos independientes.

## Decisiones provisionales y preguntas

- ¿Qué fracciones, pasos y excesos se autorizan? Se bloquean fracciones y sobreconteos.
- ¿Quién desbloquea y qué ocurre con las demás presentaciones? El reporte de una diferencia bloquea todo el producto en esa carga. Conviene contar todas sus presentaciones antes de reportar. No hay desbloqueo ni envío. Falta definir daños o equivocaciones con cantidad exacta.
- ¿Cuándo se exige evidencia y cuánto tiempo se conserva? Nota y foto opcionales solo para la demostración. Una foto por reporte, máximo 5 MiB, filtro por tipo MIME JPEG, PNG o WebP. No hay validación profunda del archivo.
- Antes del cierre se necesitan relaciones verificables de factura, despacho y saldo, motivos autorizados y reglas para novedades pendientes. No se implementaron devoluciones ni movimientos de inventario.
- La fase 3 debe cubrir arranque sin red, consumo de operaciones, reintentos, acuses, conflictos y dispositivos independientes. Hoy la página ya abierta funciona localmente. El registro pendiente no transmite datos ni acredita despacho. No se ejecutaron las pruebas de fases posteriores.
