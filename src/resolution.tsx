import { useState } from "react";
import { contribution, result, type Decision } from "./decision";
import type { Load } from "./domain";
import { decide } from "./shared";
import type { Operation, Snapshot } from "./store";
export function casesFor(state: Snapshot | undefined, items: Operation[]) {
  if (!state || state.sourceChanged) return [];
  return state.groups.flatMap((g) => {
    const rows = items.filter(
      (o) => o.key === g.key && o.status === "conflict",
    );
    if (!rows.length) return [];
    const locked = state.groups.some(
      (x) => x.product === g.product && x.report,
    );
    const waiting = items.some(
      (o) =>
        o.key === g.key && (o.status === "pending" || o.status === "error"),
    );
    return [
      {
        key: g.key,
        title: g.name + " · " + g.uom.toLowerCase(),
        expected: g.expected,
        local: g.count,
        server: state.confirmed?.find((x) => x.key === g.key)?.count ?? null,
        parent: state.confirmedHeads?.[g.product] ?? "root",
        ids: rows.map((o) => o.operationId),
        delta: contribution(rows),
        blocked:
          locked || rows.some((o) => o.reportRef)
            ? "Hay una novedad. El conteo sigue bloqueado."
            : !state.decisions
              ? "Actualiza la conexión con el servidor para decidir."
              : state.resolving?.includes(g.product)
                ? "Decisión en espera de confirmación."
                : waiting
                  ? "Espera a que se envíen los cambios recientes."
                  : "",
      },
    ];
  });
}
type Case = ReturnType<typeof casesFor>[number];
export function Resolution({
  load,
  item: c,
  tell,
}: {
  load: Load;
  item: Case;
  tell: (s: string) => void;
}) {
  const [choice, select] = useState<Decision["choice"]>(),
    [input, write] = useState(""),
    [sending, start] = useState(false);
  const add = (c.server ?? 0) + (c.delta ?? 0);
  const why =
    c.delta === null
      ? "Hay correcciones sin un aporte calculable."
      : c.delta <= 0
        ? "No hay un aporte neto positivo."
        : add > c.expected
          ? "La suma supera lo esperado."
          : "";
  const value =
    choice === "recount" && /^\d+$/.test(input) ? Number(input) : null;
  const valid =
    choice && (choice !== "recount" || (value !== null && value <= c.expected));
  const total = valid
    ? result(choice, c.server, c.delta, value, c.expected)
    : null;
  const display = (n: number | null) => n ?? "Sin contar";
  return (
    <div className="resolution">
      <h3>{c.title}</h3>
      <div className="row">
        <small>
          Este dispositivo <b>{display(c.local)}</b>
        </small>
        <small>
          Servidor <b>{display(c.server)}</b>
        </small>
        <small>
          Meta <b>{c.expected}</b>
        </small>
      </div>
      {c.blocked ? (
        <p>{c.blocked}</p>
      ) : (
        <>
          <button
            disabled={sending || !!why}
            aria-pressed={choice === "add"}
            onClick={() => select("add")}
          >
            Sumar mi aporte {why ? "" : " (+" + c.delta + ")"}
          </button>
          {why && <small>{why}</small>}
          <button
            disabled={sending}
            aria-pressed={choice === "keep"}
            onClick={() => select("keep")}
          >
            Conservar el conteo del servidor
          </button>
          <button
            disabled={sending}
            aria-pressed={choice === "recount"}
            onClick={() => select("recount")}
          >
            Hacer un reconteo físico
          </button>
          {choice === "recount" && (
            <label>
              Total físico de la carga para esta presentación
              <input
                inputMode="numeric"
                disabled={sending}
                placeholder={"De 0 a " + c.expected}
                value={input}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}
          {choice === "add" && (
            <p className="amber">
              Confirma solo si tu aporte corresponde a mercancía que nadie más
              contó.
            </p>
          )}
          {choice === "keep" && (
            <p>
              Tu aporte quedará en el historial sin modificar el total del
              servidor.
            </p>
          )}
          {choice && (
            <button
              className="solid"
              disabled={!valid || sending}
              onClick={async () => {
                if (!valid) return;
                start(true);
                try {
                  tell(
                    await decide(
                      load,
                      c.key,
                      c.parent,
                      { choice, ids: c.ids },
                      total,
                    ),
                  );
                } catch (e) {
                  tell(String(e));
                } finally {
                  start(false);
                }
              }}
            >
              {sending
                ? "Guardando…"
                : valid
                  ? "Confirmar total · " + display(total)
                  : "Introduce un entero de 0 a " + c.expected}
            </button>
          )}
        </>
      )}
    </div>
  );
}
