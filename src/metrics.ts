export const version = "3.1.0";
const started = performance.now();
export const stats = {
  solicitudes: 0,
  fallos: 0,
  bytesEnviados: 0,
  bytesRecibidos: 0,
  ultimaRespuesta: 0,
  bytesFotosSubidas: 0,
  bytesFotosRecibidas: 0,
  escrituras: 0,
  ultimoGuardadoMs: 0,
  ultimaVistaMs: 0,
  propagacionEstimadaMs: null as number | null,
  interrupcionMaximaMs: 0,
};
let outage = 0;
export function recordNetwork(ok: boolean) {
  if (!ok) {
    stats.fallos++;
    outage ||= performance.now();
  } else if (outage) {
    stats.interrupcionMaximaMs = Math.max(
      stats.interrupcionMaximaMs,
      Math.round(performance.now() - outage),
    );
    outage = 0;
  }
}
export function measures() {
  const elapsed = performance.now() - started;
  return {
    ...stats,
    segundosSesion: Math.round(elapsed / 1000),
    solicitudesPorMinuto:
      elapsed < 10000
        ? null
        : Math.round((stats.solicitudes * 60000) / Math.max(1, elapsed)),
    interrupcionActualMs: outage ? Math.round(performance.now() - outage) : 0,
  };
}
export function alias(device: string) {
  return (
    localStorage.getItem("confiApp.alias") ||
    "Almacenista " + device.slice(0, 4).toUpperCase()
  );
}

export function networkLabel() {
  if (!navigator.onLine) return "Sin red";
  const type = (navigator as Navigator & { connection?: { type?: string } })
    .connection?.type;
  return type === "wifi"
    ? "Wi-Fi"
    : type === "cellular"
      ? "Datos móviles"
      : type === "ethernet"
        ? "Ethernet"
        : "Con red";
}
