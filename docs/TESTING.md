# Pruebas obligatorias (simuladas)
| Caso | Resultado |
|---|---|
| Dos líneas mismo producto/UOM 5+5 | Un grupo 10, desglose intacto |
| 2 bultos de 12 + 5 unidades | 29 base, presentaciones separadas |
| Factor desconocido | Error explícito, sin escritura |
| Conteo 2→3 y lectura antigua 2 | Mantener 3 pendiente |
| Pulsaciones rápidas + y - | Sin pérdidas ni desorden |
| Dos reenvíos fallidos y reinicio | Cola intacta, aplicación única al acuse |
| 202 sintético | No eliminar ni confirmar |
| Dos dispositivos misma revisión | Conflicto visible |
| Reporte con foto y reinicio offline | Foto y bloqueo recuperados |
| Faltante agregado | No asignar arbitrariamente a factura |
| Devolución sin origen inequívoco | Bloquear |
| Devolver más que saldo acumulado | Rechazar |
| Cierre con dependencia pendiente | Sin éxito definitivo |
| Carga vacía | Bloquear salvo regla autorizada |
| Cuota agotada | Aviso, sin falso guardado |
| Abrir módulo no visitado offline tras precarga | Shell disponible; datos solo si descargados |
| Sesión distinta | Sin fuga de datos locales |

Vitest para dominio/cola; Playwright para UI, recarga y offline; pruebas de integración del simulador con dos clientes independientes. Inyectar latencia, duplicados, pérdida de acuse, respuestas antiguas y conflictos. Registrar resultados reales, no declarar pruebas ejecutadas si no lo fueron.
