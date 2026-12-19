/// <reference types="vite/client" />
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { Cloud, RefreshCw } from "lucide-react";
import { downloads, identity } from "./store";
import type { Load } from "./domain";
import { modes, Simulator, synchronize, historyFor, type Mode } from "./sync";
export function register() {
  if (!import.meta.env.PROD || !navigator.serviceWorker) return;
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then((reg) => {
      const notify = () => {
        if (reg.waiting && navigator.serviceWorker.controller)
          window.dispatchEvent(new Event("update-ready"));
      };
      notify();
      reg.addEventListener("updatefound", () =>
        reg.installing?.addEventListener("statechange", notify),
      );
    })
    .catch(() => window.dispatchEvent(new Event("cache-error")));
}
export function CacheNotice() {
  const [msg, set] = useState("");
  useEffect(() => {
    const waiting = () =>
      set(
        "Actualización lista. Tras guardar, cierra todas las ventanas de confiApp y vuelve a abrir.",
      );
    const failed = () =>
      set("No se completó la precarga. Vuelve a abrir con conexión.");
    window.addEventListener("update-ready", waiting);
    window.addEventListener("cache-error", failed);
    if (import.meta.env.PROD && navigator.serviceWorker)
      navigator.serviceWorker.ready.then(() =>
        set(
          (prev) =>
            prev ||
            "Aplicación disponible sin red · Abre cada carga para descargarla.",
        ),
      );
    return () => {
      window.removeEventListener("update-ready", waiting);
      window.removeEventListener("cache-error", failed);
    };
  }, []);
  return msg ? <p>{msg}</p> : null;
}
export function Status({ load, seq }: { load: Load; seq: number }) {
  const id = identity(load);
  const [mode, choose] = useState<Mode>("Normal"),
    [reachable, set] = useState(false),
    [busy, start] = useState(false),
    [failure, fail] = useState(false);
  const [info, show] = useState({
    count: 0,
    error: false,
    conflict: false,
    date: 0,
    seq: -1,
  });
  useEffect(() => {
    let version = 0;
    const probe = () => {
      const token = ++version;
      new Simulator(mode, () => navigator.onLine).probe().then((value) => {
        if (token === version) set(value);
      });
    };
    probe();
    window.addEventListener("online", probe);
    window.addEventListener("offline", probe);
    return () => {
      version++;
      window.removeEventListener("online", probe);
      window.removeEventListener("offline", probe);
    };
  }, [mode]);
  useEffect(() => {
    const sub = liveQuery(async () => {
      const items = await historyFor(id);
      return {
        count: items.filter((o) => o.status !== "acked").length,
        error: items.some((o) => o.status === "error"),
        conflict: items.some((o) => o.status === "conflict"),
        date: (await downloads.get(id))?.downloaded ?? 0,
        seq: items.at(-1)?.seq ?? 0,
      };
    }).subscribe({ next: show, error: () => fail(true) });
    return () => sub.unsubscribe();
  }, [id]);
  const label = busy
    ? "Sincronizando…"
    : info.conflict
      ? "Conflicto pendiente de resolución"
      : failure || info.error
        ? "Error de sincronización"
        : info.count
          ? info.count === 1
            ? "1 cambio pendiente"
            : info.count + " cambios pendientes"
          : info.seq !== seq
            ? "Verificando historial"
            : seq
              ? "Sincronizado con el backend simulado"
              : "Sin pendientes";
  return (
    <details className="sync">
      <summary
        className={
          failure || info.error || info.conflict
            ? "danger"
            : info.count
              ? "amber"
              : "green"
        }
      >
        <Cloud />
        {label}
      </summary>
      <small>
        {info.date
          ? "Última descarga válida · " +
            new Date(info.date).toLocaleString("es")
          : "Sin fecha de descarga registrada"}
      </small>
      <p>Simulador local · {reachable ? "Disponible" : "Sin conexión"}</p>
      <label>
        Escenario simulado
        <select
          disabled={busy}
          value={mode}
          onChange={(e) => choose(e.target.value as Mode)}
        >
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <button
        className="wide solid"
        disabled={
          !reachable || busy || !info.count || info.conflict || seq !== info.seq
        }
        onClick={async () => {
          start(true);
          fail(false);
          try {
            await synchronize(id, new Simulator(mode, () => navigator.onLine));
          } catch {
            fail(true);
          } finally {
            start(false);
          }
        }}
      >
        <RefreshCw />
        Sincronizar con simulador
      </button>
      {info.conflict && (
        <p>Requiere revisión manual. El conteo local se conserva.</p>
      )}
      {info.seq > seq && (
        <p>Otra pestaña modificó la carga. Recarga para revisar.</p>
      )}
    </details>
  );
}

export function ReportStatus({
  load,
  groupKey,
  reason,
}: {
  load: Load;
  groupKey: string;
  reason: string;
}) {
  const [label, show] = useState("Reporte local");
  useEffect(() => {
    const sub = liveQuery(
      async () =>
        (await historyFor(identity(load))).find(
          (o) => o.kind === "report" && o.key === groupKey,
        )?.status,
    ).subscribe((status) =>
      show(
        !status
          ? "Reporte de ejemplo"
          : status === "acked"
            ? "Reporte sincronizado · Simulador"
            : "Reporte pendiente",
      ),
    );
    return () => sub.unsubscribe();
  }, [load, groupKey]);
  return (
    <span>
      {label} · {reason}
    </span>
  );
}
