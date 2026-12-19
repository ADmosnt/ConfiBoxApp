import {
  db,
  operations,
  receipts,
  loads,
  type Receipt,
  type Operation,
} from "./store";
export const modes = [
  "Normal",
  "Sin conexión",
  "Latencia alta",
  "Desordenadas",
  "Duplicadas",
  "Error temporal",
  "Versión antigua",
  "Conflicto",
  "Acuse perdido",
] as const;
export type Mode = (typeof modes)[number];
export class Simulator {
  constructor(
    public mode: Mode,
    private online = () => true,
  ) {}
  async probe() {
    if (!this.online() || this.mode === "Sin conexión") return false;
    try {
      await receipts.count();
      return true;
    } catch {
      return false;
    }
  }
  async send(batch: Operation[]) {
    if (!(await this.probe())) throw Error("Simulador sin conexión");
    if (this.mode === "Latencia alta")
      await new Promise((r) => setTimeout(r, 1800));
    if (!(await this.probe()) || this.mode === "Error temporal")
      throw Error("Error temporal");
    const replies = await db.transaction("rw", receipts, loads, async () => {
      const result: Receipt[] = [];
      for (const o of batch) {
        const known = await receipts.get(o.operationId);
        if (known) {
          result.push(known);
          continue;
        }
        const prior =
          o.seq === 1
            ? undefined
            : await receipts
                .where("[id+seq]")
                .equals([o.id, o.seq - 1])
                .first();
        const revision = prior?.revision ?? o.baseRevision;
        const conflict =
          this.mode === "Conflicto" ||
          revision !== o.revision ||
          !!(await receipts.where("[id+seq]").equals([o.id, o.seq]).first());
        const ack = {
          operationId: o.operationId,
          id: o.id,
          seq: o.seq,
          revision: revision + 1,
          accepted: !conflict,
        };
        if (conflict) {
          result.push(ack);
          break;
        }
        if (o.kind === "report") {
          const report = (await loads.get(o.id))?.groups.find(
            (g) => g.key === o.reportRef,
          )?.report;
          if (!report) throw Error("Reporte local ausente");
        }
        await receipts.add(ack);
        result.push(ack);
      }
      return result;
    });
    if (this.mode === "Acuse perdido") throw Error("Sin acuse");
    if (this.mode === "Versión antigua")
      return replies.map((r) => ({ ...r, revision: r.revision - 1 }));
    if (this.mode === "Desordenadas") return replies.reverse();
    if (this.mode === "Duplicadas") return [...replies, ...replies];
    return replies;
  }
}
export function historyFor(id: string) {
  return operations
    .where("[id+seq]")
    .between([id, 0], [id, Number.MAX_SAFE_INTEGER], true, true)
    .toArray();
}
export async function synchronize(id: string, backend: Simulator) {
  async function run() {
    const batch = (await historyFor(id)).filter((o) => o.status !== "acked");
    if (!batch.length || batch.some((o) => o.status === "conflict")) return;
    let replies: Receipt[] = [];
    try {
      replies = await backend.send(batch);
    } catch {
      /* Sin acuse válido se conserva el lote. */
    }
    await db.transaction("rw", operations, async () => {
      const answers = new Map(replies.map((r) => [r.operationId, r]));
      for (const item of batch) {
        const current = await operations.get(item.operationId);
        if (!current || current.status === "conflict") break;
        if (current.status === "acked") continue;
        const r = answers.get(item.operationId);
        if (
          !r ||
          r.id !== id ||
          r.seq !== item.seq ||
          r.revision !== item.revision + 1 ||
          r.accepted !== true
        ) {
          await operations.update(item.operationId, {
            status:
              r?.id === id && r.seq === item.seq && r.accepted === false
                ? "conflict"
                : "error",
          });
          break;
        }
        await operations.update(item.operationId, {
          status: "acked",
          ack: r.revision,
        });
      }
    });
  }
  if (globalThis.navigator?.locks)
    return navigator.locks.request("confiapp:" + id, run);
  return run();
}
