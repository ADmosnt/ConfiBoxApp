import type { Flow, Change } from "./flow";
import Dexie, { type Table } from "dexie";
import {
  apply,
  initialGroups,
  type Action,
  type Group,
  type Load,
} from "./domain";
export const shared =
  typeof document !== "undefined" &&
  !!document.querySelector("meta[name=shared]");
export type Snapshot = {
  flow?: Flow;
  serverFlow?: Flow;
  conflicts?: number;
  id: string;
  groups: Group[];
  confirmedHeads?: Record<string, string>;
  decisions?: boolean;
  resolving?: string[];
  review?: string[];
  heads?: Record<string, string>;
  remote?: number;
  confirmed?: Group[];
  sourceChanged?: boolean;
  lastSync?: number;
  seq: number;
  updated: number;
  undo?: { key: string; previous: number | null };
};
export type Operation = {
  flow?: Change;
  operationId: string;
  id: string;
  seq: number;
  baseRevision: number;
  actor: string;
  device: string;
  key: string;
  count: number | null;
  kind: "flow" | "count" | "report" | "undo";
  decision?: import("./decision").Decision;
  resolvedBy?: string;
  status: "resolved" | "rejected" | "pending" | "acked" | "conflict" | "error";
  loadId: string;
  intent?:
    | "flow"
    | "resolve"
    | "increment"
    | "decrement"
    | "set"
    | "complete"
    | "undo"
    | "report";
  parent?: string;
  sourceVersion?: number;
  error?: string;
  revision: number;
  reportRef?: string;
  ack?: number;
  at: number;
};
export const scope = {
  warehouse: shared ? "shared3" : "demo",
  actor: "operario-demo",
};
export const db = new Dexie("confiApp-local-v1");
db.version(1).stores({ loads: "id", operations: "operationId,&[id+seq]" });
export type Download = { id: string; source: Load; downloaded: number };
export type Receipt = {
  operationId: string;
  id: string;
  seq: number;
  revision: number;
  accepted: boolean;
};
db.version(2)
  .stores({
    downloads: "id",
    meta: "key",
    operations: "operationId,&[id+seq],[id+status]",
    receipts: "operationId,&[id+seq]",
  })
  .upgrade(async (tx) => {
    await tx
      .table("operations")
      .toCollection()
      .modify((o: Operation) => {
        o.loadId = JSON.parse(o.id)[2];
        o.revision = o.baseRevision + o.seq - 1;
        if (o.kind === "report") o.reportRef = o.key;
      });
  });
export const downloads: Table<Download, string> = db.table("downloads");
export const meta: Table<{ key: string; value: string }, string> =
  db.table("meta");
export const receipts: Table<Receipt, string> = db.table("receipts");
export const loads: Table<Snapshot, string> = db.table("loads");
export const operations: Table<Operation, string> = db.table("operations");
export function identity(l: Load, s = scope) {
  return JSON.stringify([s.warehouse, s.actor, l.id, l.revision]);
}
export function openLoad(l: Load, available = true) {
  return db.transaction("rw", loads, downloads, meta, async () => {
    const id = identity(l);
    const existing = await loads.get(id);
    const copy = await downloads.get(id);
    if (!existing && !available)
      throw Error(
        "Carga no descargada. Conéctate y abre la carga para guardarla en este dispositivo.",
      );
    if (!(await meta.get("device")))
      await meta.add({ key: "device", value: crypto.randomUUID() });
    if (!copy && available)
      await downloads.add({ id, source: l, downloaded: Date.now() });
    if (existing) return;
    if (copy) throw Error("Falta el progreso local. Revisión necesaria.");
    const groups = initialGroups(l);
    if (!groups.length) throw Error("Carga vacía");
    await loads.add({ id, groups, seq: 0, updated: Date.now() });
  });
}
export function save(
  l: Load,
  key: string,
  a: Action,
  expectedSeq: number,
  expectedRemote?: number,
) {
  return db.transaction("rw", loads, operations, meta, async () => {
    const id = identity(l),
      state = await loads.get(id);
    if (
      !state ||
      (state.flow && state.flow.phase !== "dispatch") ||
      state.seq !== expectedSeq ||
      (shared && state.remote !== expectedRemote)
    )
      throw Error("La carga cambió. Recarga y verifica el conteo.");
    if (
      state.resolving?.includes(
        state.groups.find((g) => g.key === key)?.product ?? "",
      )
    )
      throw Error("Espera la confirmación del servidor");
    const previous = state.groups.find((x) => x.key === key)?.count ?? null;
    if (
      shared &&
      (await operations
        .where("[id+status]")
        .equals([id, "pending"])
        .filter((o) => o.flow?.type === "dispatch")
        .count())
    )
      throw Error("Despacho en confirmación");
    if (a === "undo" && state.undo?.key !== key)
      throw Error("No hay cambio para deshacer");
    const g = apply(
      state.groups,
      key,
      a === "undo" ? { value: state.undo!.previous ?? 0 } : a,
    );
    if (a === "undo") g.count = state.undo!.previous;
    state.undo = a === "undo" || g.report ? undefined : { key, previous };
    const device = (await meta.get("device"))!.value;
    const operationId = crypto.randomUUID();
    const parent = state.heads?.[g.product] ?? "root";
    if (shared) {
      state.heads ??= {};
      state.heads[g.product] = operationId;
    }
    state.seq++;
    state.updated = Date.now();
    await loads.put(state);
    await operations.add({
      operationId,
      parent,
      sourceVersion: l.revision,
      intent: g.report
        ? "report"
        : a === 1
          ? "increment"
          : a === -1
            ? "decrement"
            : a === "complete"
              ? "complete"
              : a === "undo"
                ? "undo"
                : "set",
      id,
      seq: state.seq,
      baseRevision: l.revision,
      actor: shared ? "Demo " + device.slice(0, 6) : scope.actor,
      device,
      loadId: l.id,
      revision: shared ? (state.remote ?? 0) : l.revision + state.seq - 1,
      reportRef: g.report ? key : undefined,
      key,
      count: g.count,
      kind: a === "undo" ? "undo" : g.report ? "report" : "count",
      status: "pending",
      at: state.updated,
    });
    return state;
  });
}
