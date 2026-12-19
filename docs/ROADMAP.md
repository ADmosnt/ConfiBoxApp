# Fases y puertas de salida
0. Inicializar repositorio, stack, fixtures ficticios, esquema de dominio y decisiones documentadas. Build/lint/typecheck reproducibles.
1. Despacho local: agrupación, desglose, conteo, novedades, fotos persistentes y bloqueo; pruebas unitarias y recuperación tras recarga.
2. Cierre local por documento: saldo, motivos, devoluciones y validaciones; pruebas de trazabilidad.
3. PWA y sincronización simulada: shell offline, cola durable, acuses, conflictos, pruebas de fallos y dos dispositivos reales contra simulador compartido.
4. UX y aceptación con almacenistas: móvil, accesibilidad, cargas grandes, pruebas manuales sin producción.
5. Integración únicamente tras autorización: contrato documentado, autenticación segura, staging, garantías de idempotencia/versiones, reglas de negocio, auditoría y plan de reversión. Si faltan garantías, no activar escrituras reales.

Cada fase entrega código, pruebas, instrucciones y limitaciones. No ejecutar fase 5 automáticamente. Priorizar integridad antes de estética.
