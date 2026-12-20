# confiApp 3.1 · Validación física en red privada

**Estado pendiente en ambos Android.** La primera comprobación desde el PC encontró el puerto en escucha, pero Windows rechazó la conexión a su propia IP privada (EACCES en Node y error 7 en curl). Una VPN está activa. No se ha determinado la causa. No se cambió ningún firewall, VPN o almacén de confianza.

## Preparar el PC

1. Mantén el PC encendido y conectado al router. El PC usa Ethernet 2, dirección 192.168.68.53/22. Su adaptador Wi-Fi está desconectado. Los teléfonos deben usar el Wi-Fi privado de ese router, sin aislamiento de clientes ni red de invitados. No expongas el puerto a internet. Cualquier equipo permitido en esa subred podría leer o modificar los datos de prueba.
2. Abre PowerShell y ejecuta lo siguiente con Node 22.23.1, Git para Windows y las dependencias del proyecto instaladas.

```powershell
Set-Location C:\Users\thess\Desktop\ConfiApp
npm run build
npm run check:lan
npm run shared:lan
```

La comprobación emplea una base de ensayo, no la de la jornada. Si falla por EACCES, el resultado sigue pendiente. Puedes iniciar el servidor para comprobar desde el teléfono si al menos aparece la pantalla de certificado. No ignores las advertencias. Si hay espera agotada o rechazo, detente antes de instalar nada. Comprueba la dirección en consola y pide al administrador revisar el acceso local de la VPN, el aislamiento Wi-Fi y TCP 4180 entre los teléfonos y esa IP. No desactives protecciones ni abras puertos públicos. Si aparece un aviso de Windows, solicita autorización antes de permitir acceso. Como alternativa, el modo anterior npm run shared y el procedimiento USB de FASE_3.md siguen disponibles. La alternativa no valida Wi-Fi.

3. Deja abierta la ventana del servidor. Ctrl+C lo detiene. Si existen varias interfaces físicas privadas con puerta de enlace, selecciona la correcta en PowerShell con `$env:LAN_IP="192.168.68.53"`. La aplicación restringe la escucha a una interfaz física privada, admite solo su subred y comprueba el Host. Usa una IP estable. Una IP distinta cambia el certificado y el almacenamiento del navegador. No cambies de origen con trabajo pendiente.
4. La URL preparada es https://192.168.68.53:4180/. El QR acceso.svg y el certificado público confiApp.crt están en `%LOCALAPPDATA%\confiApp-lan\192.168.68.53`. Puedes pegar la ruta en el Explorador. El QR solo contiene la dirección. Si cambia la IP usa la nueva carpeta que indique la consola. El generador QR depende del módulo incluido en npm de este equipo. La URL funciona también escrita a mano.

## Configurar cada teléfono

1. Primero verifica que ambos teléfonos alcanzan el servidor. Si Chrome muestra que el certificado no es de confianza, detente en esa pantalla. Si hay un error de red, resuelve la red primero.
2. Instalar una CA cambia la confianza del teléfono. Solo si el responsable autoriza expresamente la instalación en cada dispositivo de pruebas, conecta por USB, selecciona Transferencia de archivos y copia **únicamente confiApp.crt** a Descargas. No copies claves ni la carpeta completa. No instales una CA recibida desde una página sin verificar.
3. En Ajustes busca «Instalar un certificado». En Android puede estar en Seguridad y privacidad → Más ajustes de seguridad → Cifrado y credenciales → Instalar un certificado → Certificado de CA. Selecciona el archivo copiado y confirma con el bloqueo del teléfono solo si la CA está autorizada. Puede variar por fabricante. Si el equipo es administrado o no permite CA de usuario, pide asistencia. [Guía de Google](https://support.google.com/pixelphone/answer/2844832?hl=es).
4. Comprueba el nombre confiApp LAN 192.168.68.53 y, cuando el sistema lo permita, la huella SHA-256 del certificado frente a la que muestra el PC. La preparada es F1:4A:42:BD:4C:89:34:E9:36:9D:B0:1D:9D:D7:62:81:CD:93:A6:F1:BE:ED:93:19:C0:C1:B8:37:17:31:2D:EF. El certificado de servidor dura 59 días. Si vence, coordina la renovación antes de continuar. No borres datos ni certificados de terceros.
5. Abre Chrome normal, vuelve a escanear el QR y comprueba que ya no haya advertencias TLS. En Inicio espera la precarga y «Disponible sin red». Menú ⋮ → Añadir a pantalla de inicio → Instalar. Abre la aplicación y entra en C-104. Toca la nube, escribe Almacenista 1 en A y Almacenista 2 en B y pulsa Guardar alias. Son etiquetas locales, no credenciales. En Diagnóstico comprueba Service Worker activo, Web Locks disponible e IndexedDB operativa. Si falta alguno no des por válido el entorno.
6. Al terminar detén el servidor. Con autorización del responsable retira exclusivamente esta CA de prueba desde Credenciales de confianza → Usuario. Conserva la base y los datos de la aplicación.

## Cómo registrar resultados

Usa exclusivamente mercancía y fotos ficticias. En cada prueba anota hora, modelo, versión Android/Chrome, valores iniciales y finales, pendientes, duración y resultado en la columna Observado. Marca aprobada solo si se cumple el criterio. Usa grupos sin novedades y con margen, cambiando de producto si hace falta. Espera el guardado local antes de cerrar. Espera hasta tres ciclos de cinco segundos en primer plano para la propagación normal. Si ya existe un conflicto, registra su situación inicial y compara por grupo. Conviene dejar P10 y P11 para el final.

| ID | Procedimiento | Esperado | Observado | Aprobación |
|---|---|---|---|---|
| P01 | Abrir C-104 en A y B y guardar alias distintos. | Ambos ven los dos alias. | Pendiente | Dos identificadores diferentes y presencia mutua. |
| P02 | Instalar en ambos y abrir desde el icono. | Ventana independiente con origen HTTPS. | Pendiente | Ambos abren sin alerta y con worker activo. |
| P03 | A suma arroz y B aceite al mismo tiempo. | Ambos reciben los dos cambios. | Pendiente | Cada total sube una vez y los acuses coinciden. |
| P04 | En C-180 elegir AL-103 con margen de 100, anotar inicio y pulsar + cien veces. | Incremento de 100. | Pendiente | A y B coinciden con inicio + 100 tras recargar. |
| P05 | Quitar Wi-Fi y datos móviles de A. A y B cuentan grupos diferentes. | A guarda localmente y B sigue conectado. | Pendiente | A muestra pendientes y B recibe acuse. |
| P06 | Restaurar Wi-Fi en A y pulsar sincronizar dos veces. | Se reúnen los cambios de P05. | Pendiente | Sin duplicados ni pendientes nuevos. |
| P07 | A sin red suma tres, espera guardado y cierra desde recientes. Reabrir sin red. | Persisten cantidad y cola. | Pendiente | Valores idénticos antes y después. |
| P08 | Reiniciar A aún sin red y abrir desde el icono. | Shell y progreso disponibles. | Pendiente | Mismo total y pendientes de P07. |
| P09 | Bloquear A cinco minutos durante un conteo. Desbloquear y reconectar. | El progreso sobrevive. | Pendiente | Sin retroceso y una confirmación por operación. |
| P10 | Ambos con la misma base. A sin red suma uno y B suma uno al mismo producto. Esperar acuse B y reconectar A. | Conflicto conservado. | Pendiente | A muestra Requiere revisión, sin sumar ambos a ciegas. |
| P11 | A sin red, en otro producto parcial, reporta daño con foto ficticia. Cerrar y reabrir. | Se conservan nota, foto y bloqueo. | Pendiente | Imagen visible y controles bloqueados. |
| P12 | Reconectar A y abrir el producto de P11 en B. | Llega el reporte. | Pendiente | B ve foto y bloqueo en todas sus presentaciones. |
| P13 | Detener servidor, sumar dos en A y reiniciar con el mismo comando y archivo. | Se reintenta al volver. | Pendiente | B recibe exactamente dos incrementos. |
| P14 | Trabajar 45 minutos en C-180. Alternar filtros y cortes de 10 minutos. Exportar al inicio y fin. | Interacción estable. | Pendiente | Totales auditados y sin operaciones desaparecidas. |
| P15 | Tras cada cinco pulsaciones cambiar compacta y detallada. Recargar. | Se preservan cantidades y preferencia. | Pendiente | Ambas vistas coinciden para cada grupo. |
| P16 | Con pendientes iniciar el modo pausa indicado abajo. Recargar, esperar actualización, cerrar todas las ventanas y reabrir antes de reanudar. | Cambia la caché, permanece IndexedDB. | Pendiente | Mismos conteos, evidencias y cola antes de reconectar. |
| P17 | Alternar cinco cortes de red de 30 segundos con una operación por corte. | Reintentos automáticos. | Pendiente | Cinco cambios exactos y ningún duplicado. |
| P18 | Con modo pausa usar un perfil de prueba nuevo, esperar precarga en Inicio, desconectar y abrir C-105. | Aviso de carga no descargada. | Pendiente | No se inventa una carga vacía ni se permite contar. |
| P19 | Mantener Wi-Fi y detener solo el servidor. Esperar un ciclo. | Red detectada, servidor inaccesible. | Pendiente | No muestra sincronización confirmada para nuevos cambios. |
| P20 | Con B en un grupo distinto, A sube de 2 a 3 junto al inicio de un intercambio, corta la red y vuelve a abrir. | El 3 local sigue visible mientras se confirma. | Pendiente | Sin vuelta al 2 y convergencia tras reconectar. Si no coincidió con una respuesta en vuelo, repetir. |

Para P16 y P18 usa una ventana PowerShell del proyecto. Detén el servidor con Ctrl+C. Ejecuta `$env:LAN_DRILL="pause"` y después `npm run shared:lan`. Se sirve la aplicación con otra versión de caché y se suspende la API. Para reanudar, Ctrl+C, `$env:LAN_DRILL=$null` y `npm run shared:lan`. No borres datos para recrear P18. Si no hay perfil nuevo, deja la prueba pendiente.

## Medición e informe automatizado

En la nube abre Diagnóstico de desarrollo y exporta el JSON antes de cada cierre y después de reconectar. No incluye dispositivo, alias, URL, fotos, notas, tokens ni contenido de operaciones. El identificador y alias solo se muestran en pantalla. El navegador a veces no informa si la red es Wi-Fi y entonces se indica Con red. El servidor se evalúa por el intercambio real.

Los contadores se reinician con cada recarga. El último guardado mide desde la acción hasta el commit, incluida la espera en cola. La vista se aproxima con dos cuadros de animación. La propagación se estima desde el último commit remoto al recibir la instantánea, usando el reloj del servidor más medio viaje de red. No incluye la espera de A antes del envío. Para extremo a extremo graba ambos equipos juntos y mide desde el toque hasta el cambio en B. Los bytes son tamaños de JSON y de imágenes codificadas, sin cabeceras ni TLS. La frecuencia es media de sesión tras diez segundos. Los cortes miden desde fallo observado hasta respuesta correcta con la app ejecutándose. No extrapolar a suspensión o reinicio.

Punto de recuperación Git d6c9300. Windows con Node 22.23.1 y Edge. Pasaron lint, typecheck, build, 15 pruebas Vitest y 12 Playwright, incluyendo dos perfiles independientes y conflictos. El chequeo npm run check:lan -- --check-local verificó la cadena con la CA local y el nombre IP, con transporte por loopback. Edge aislado usó la clave pública fijada para esa prueba. Se verificaron recarga del alias, diagnóstico sin datos identificativos, Web Locks, IndexedDB, worker y reapertura offline. Persistencia no concedida en ese perfil. npm run check:lan por IP real falló con EACCES. OpenSSL validó el certificado y su IP. No se instaló la CA en Windows ni en Android. No hay pruebas físicas aprobadas ni conexión a producción.

### Primera observación física de P10

El responsable confirmó que al permitir LAN en Windscribe pudo abrir la aplicación desde los teléfonos, todavía con advertencia de confianza HTTPS. En C-180 los cambios sucesivos se propagaron y dos aportes concurrentes al aceite AL-100 produjeron conflicto en A. Los cambios posteriores del servidor siguieron llegando al panel. La consulta periódica cambiaba la etiqueta cada cinco segundos y daba la impresión de recarga. Se separaron las operaciones por enviar de las retenidas por conflicto, se estabilizó el indicador y se añadió respuesta al botón manual. Playwright verificó que la consulta conserva el aviso. Falta repetir en los teléfonos con HTTPS confiable. No se ha elegido un total ni aplicado una política de resolución.

### Decisiones del almacenista ante un conflicto de conteo

Desde la nube del dispositivo afectado se elige por producto y presentación. Sumar mi aporte toma únicamente los incrementos menos decrementos en conflicto. El resultado debe ser positivo y caber en la meta. Las correcciones absolutas, completar y deshacer no constituyen aportes sumables. Confirmar solo después de comprobar que la mercancía es distinta. Conservar el conteo del servidor archiva la discrepancia sin alterar el total. Hacer un reconteo físico sustituye el total por un entero de cero a la meta. Un cambio de origen o una novedad bloqueada requiere revisión aparte.

Cada decisión pasa por la cola local. Mientras está en tránsito se impiden nuevas ediciones del producto. El servidor comprueba dispositivo, carga, versión, presentación, predecesor y lista exacta de operaciones en conflicto. SQLite registra el acuse y el vínculo único de cada operación en resolutions sin borrar los originales. Un cambio de predecesor obliga a decidir nuevamente. Tras un corte esperar la confirmación antes de continuar. No se permite deshacer una decisión mediante el botón de compensación de conteos.

Prueba adicional para P10: partir de 2, sumar uno en A sin red y otro en B conectado, reconectar A. Si son bultos distintos, confirmar +1 debe mostrar 4 en ambos. Si era el mismo, conservar debe mostrar 3. Para reconteo, introducir el total físico de esa presentación y comprobarlo en ambos. Repetir en grupos diferentes. Pendiente de validación física. El servidor y los teléfonos deben tener la versión actualizada en el mismo origen.
