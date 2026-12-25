/// <reference types="vite/client" />
import { networkLabel, version as appVersion } from "./metrics";

import { casesFor, Resolution } from "./resolution";
import { Diagnostics } from "./diagnostics";

import { useRef, useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { Cloud, RefreshCw } from "lucide-react";
import { assignment, exchange, status } from "./shared";
import { shared, loads, downloads, identity } from "./store";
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
      const update = () => {
        if (navigator.onLine && !document.hidden)
          void reg.update().catch(() => {});
      };
      window.addEventListener("online", update);
      document.addEventListener("visibilitychange", update);
      reg.addEventListener("updatefound", () =>
        reg.installing?.addEventListener("statechange", notify),
      );
    })
    .catch(() => window.dispatchEvent(new Event("cache-error")));
}
export function CacheNotice({ writing }: { writing: boolean }) {
  const [msg, set] = useState("");
  useEffect(() => {
    const waiting = () =>
      set("Actualización lista. Guarda los cambios antes de continuar.");
    const failed = () =>
      set("No se completó la precarga. Vuelve a abrir con conexión.");
    if (navigator.serviceWorker)
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg?.waiting) waiting();
        })
        .catch(failed);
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
  return msg &&
    (!shared ||
      !location.hash ||
      msg.startsWith("Actualización") ||
      msg.startsWith("No ")) ? (
    <div>
      <p>{msg}</p>
      {!writing && (msg.startsWith("Actualización") || !location.hash) && (
        <a className="updateLink" href={"/actualizar.html" + location.hash}>
          {msg.startsWith("Actualización")
            ? "Actualizar confiApp"
            : "Buscar actualizaciones"}{" "}
          · v{appVersion}
        </a>
      )}
    </div>
  ) : null;
}
export function Status({ load, seq }: { load: Load; seq: number }) {
  const id = identity(load);
  const panel = useRef<HTMLDialogElement>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh((n) => n + 1);
    window.addEventListener("shared-status", update);
    return () => window.removeEventListener("shared-status", update);
  }, []);
  const server = status.get(id);
  const [feedback, respond] = useState("");
  const [extra, update] = useState({
    cases: [] as ReturnType<typeof casesFor>,
    last: 0,
    details: "",
    products: [] as string[],
  });

  const [mode, choose] = useState<Mode>("Normal"),
    [reachable, set] = useState(false),
    [busy, start] = useState(false),
    [failure, fail] = useState(false);
  const [info, show] = useState({
    count: 0,
    conflicts: 0,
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
      const state = await loads.get(id);
      const conflict = items.find((x) => !x.flow && x.status === "conflict");
      const target = state?.groups.find((g) => g.key === conflict?.key);
      const confirmed = state?.confirmed?.find((g) => g.key === conflict?.key);
      update({
        cases: shared
          ? casesFor(
              state,
              items.filter((o) => !o.flow),
            )
          : [],
        last: state?.lastSync ?? 0,
        products: [...new Set(state?.groups.map((g) => g.product))],
        details: state?.sourceChanged
          ? "Cambió la versión de origen. Se conservan ambas copias."
          : conflict
            ? conflict.error +
              " · " +
              target?.name +
              " · Este dispositivo " +
              (target?.count ?? "—") +
              " · Servidor " +
              (confirmed?.count ?? "—")
            : "",
      });
      return {
        conflicts:
          items.filter((o) => o.status === "conflict").length +
          Number(!!state?.sourceChanged),
        count: items.filter(
          (o) => o.status === "pending" || o.status === "error",
        ).length,
        error: items.some((o) => o.status === "error"),
        conflict:
          !!state?.sourceChanged || items.some((o) => o.status === "conflict"),
        date: (await downloads.get(id))?.downloaded ?? 0,
        seq: items.at(-1)?.seq ?? 0,
      };
    }).subscribe({ next: show, error: () => fail(true) });
    return () => sub.unsubscribe();
  }, [id]);
  const label =
    shared && server?.problem && !info.conflict
      ? "Sin conexión al servidor"
      : busy && !info.conflict
        ? "Sincronizando…"
        : info.conflict
          ? "Conflicto pendiente de resolución"
          : failure || info.error || (server?.problem && navigator.onLine)
            ? "Error de sincronización"
            : info.count
              ? info.count === 1
                ? "1 cambio pendiente"
                : info.count + " cambios pendientes"
              : info.seq !== seq
                ? "Verificando historial"
                : seq
                  ? shared
                    ? "Sincronizado · Desarrollo"
                    : "Sincronizado con el backend simulado"
                  : "Sin pendientes";
  return (
    <div className="sync">
      <button
        onClick={() => {
          respond("");
          panel.current?.showModal();
        }}
        className={
          failure || info.error || info.conflict || server?.problem
            ? "danger"
            : info.count
              ? "amber"
              : "green"
        }
      >
        <Cloud />
        {label}
      </button>
      {shared && !!server?.people.length && (
        <small>
          {server.people
            .map(
              (p) =>
                (p.actor.startsWith("Demo ") ? "Almacenista" : p.actor) +
                (p.product ? " · " + p.product : ""),
            )
            .join(", ")}
        </small>
      )}
      <dialog ref={panel} aria-label="Sincronización">
        <div className="row">
          <h2>Sincronización</h2>
          <button onClick={() => panel.current?.close()}>Cerrar panel</button>
        </div>
        <p>
          {networkLabel()} ·{" "}
          {shared
            ? "Servidor de desarrollo " +
              (server?.problem
                ? "no disponible"
                : server?.actor
                  ? "disponible"
                  : "en consulta")
            : "Simulador local"}
        </p>
        <b>{label}</b>
        <p>
          Por enviar · {info.count}{" "}
          {info.conflicts > 0 && <> · En conflicto · {info.conflicts}</>}
        </p>
        <small>
          Último acuse ·{" "}
          {extra.last
            ? new Date(extra.last).toLocaleString("es")
            : "Sin confirmar"}
        </small>
        <small>
          {info.date
            ? "Última descarga válida · " +
              new Date(info.date).toLocaleString("es")
            : "Sin fecha de descarga registrada"}
        </small>
        {shared ? (
          <>
            <p className="danger">
              {(!extra.cases.length && extra.details) ||
                (server?.problem
                  ? "Revisa la red o el servidor. Tus cambios guardados siguen en este dispositivo."
                  : "")}
            </p>
            {extra.cases.map((c) => (
              <Resolution
                key={JSON.stringify([c.key, c.parent, c.ids, c.blocked])}
                item={c}
                load={load}
                tell={respond}
              />
            ))}
            <button
              className="wide solid"
              disabled={busy}
              onClick={async () => {
                start(true);
                respond("");
                try {
                  await exchange(load);
                  respond(
                    "Consulta completada a las " +
                      new Date().toLocaleTimeString("es"),
                  );
                } catch {
                  respond(
                    "No se pudo consultar el servidor. Vuelve a intentarlo.",
                  );
                } finally {
                  start(false);
                }
              }}
            >
              <RefreshCw />
              {busy
                ? "Consultando…"
                : info.conflict && !info.count
                  ? "Actualizar datos del servidor"
                  : "Sincronizar ahora"}
            </button>
            {feedback && <small aria-live="polite">{feedback}</small>}
            <Diagnostics
              load={load}
              count={info.count}
              conflicts={info.conflicts}
              last={extra.last}
              available={
                server?.problem
                  ? "No disponible"
                  : server?.actor
                    ? "Disponible"
                    : "En consulta"
              }
            />
            <label>
              Colaboración experimental
              <select
                aria-label="Asignación voluntaria"
                value={assignment.get(id) ?? ""}
                onChange={(e) => {
                  assignment.set(id, e.target.value);
                  exchange(load).catch(() => {});
                }}
              >
                <option value="">Sin asignación</option>
                {extra.products.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <small>
              Asignación voluntaria, sin exclusividad. No implica que dos
              aportes sean distintos.
            </small>
          </>
        ) : (
          <details>
            <summary>Desarrollo · Simulador</summary>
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
                !reachable ||
                busy ||
                !info.count ||
                info.conflict ||
                seq !== info.seq
              }
              onClick={async () => {
                start(true);
                fail(false);
                try {
                  await synchronize(
                    id,
                    new Simulator(mode, () => navigator.onLine),
                  );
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
          </details>
        )}
        {!shared && info.conflict && (
          <p>Requiere revisión manual. El conteo local se conserva.</p>
        )}
        {info.seq > seq && (
          <p>Otra pestaña modificó la carga. Recarga para revisar.</p>
        )}
      </dialog>
    </div>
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
          ? shared
            ? "Reporte compartido"
            : "Reporte de ejemplo"
          : status === "acked"
            ? shared
              ? "Reporte sincronizado · Desarrollo"
              : "Reporte sincronizado · Simulador"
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
