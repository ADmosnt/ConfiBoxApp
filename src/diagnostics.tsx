import { useEffect, useState } from "react";
import { meta } from "./store";
import { alias, version, measures, networkLabel } from "./metrics";
import { exchange } from "./shared";
import type { Load } from "./domain";
export function Diagnostics({
  load,
  count,
  conflicts,
  last,
  available,
}: {
  load: Load;
  count: number;
  conflicts: number;
  last: number;
  available: string;
}) {
  const [device, set] = useState(""),
    [persistent, keep] = useState("Consultando"),
    [name, edit] = useState(""),
    [message, say] = useState("");
  useEffect(() => {
    meta.get("device").then((d) => {
      if (d) {
        set(d.value);
        edit(alias(d.value));
      }
    });
    navigator.storage
      ?.persisted?.()
      .then((v) => keep(v ? "Concedido" : "No concedido"))
      .catch(() => keep("Sin datos"));
  }, []);
  const report = () => ({
    version,
    red: networkLabel(),
    servidor: available,
    ServiceWorker: navigator.serviceWorker?.controller
      ? "Activo"
      : "Sin control",
    WebLocks: navigator.locks ? "Disponible" : "No disponible",
    IndexedDB: device ? "Operativa" : "Sin verificar",
    persistencia: persistent,
    ultimoAcuse: last ? new Date(last).toISOString() : "Sin confirmar",
    pendientes: count,
    conflictos: conflicts,
    ...measures(),
  });
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          localStorage.setItem("confiApp.alias", name.trim());
          say("Alias guardado en este dispositivo");
          exchange(load).catch(() => {});
        }}
      >
        <label>
          Alias de prueba
          <input
            maxLength={24}
            required
            value={name}
            onChange={(e) => {
              edit(e.target.value);
              say("");
            }}
          />
        </label>
        <button disabled={!device || !name.trim()}>Guardar alias</button>
        <small>{message}</small>
      </form>
      <details className="diagnosis">
        <summary>Diagnóstico de desarrollo</summary>
        <p>Dispositivo · {device}</p>
        <p>Alias · {alias(device)}</p>
        {Object.entries(report()).map(([k, v]) => (
          <small key={k}>
            {k.replace(/([a-z])([A-Z])/g, "$1 $2")} · {v ?? "Sin muestra"}
          </small>
        ))}
        <button
          onClick={() => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(
              new Blob([JSON.stringify(report(), null, 2)], {
                type: "application/json",
              }),
            );
            link.download = "confiApp-diagnostico.json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 3000);
          }}
        >
          Exportar diagnóstico
        </button>
      </details>
    </>
  );
}
