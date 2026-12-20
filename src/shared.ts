import { alias, stats, recordNetwork } from "./metrics";
import {
  db,
  loads,
  downloads,
  meta,
  identity,
  operations,
  type Receipt,
} from "./store";
import type { Load, Group } from "./domain";
import { historyFor } from "./sync";
import { listLoads } from "./mock";
export type Presence = { actor: string; product: string };
export const status = new Map<
  string,
  { people: Presence[]; problem: string; busy: boolean; actor: string }
>();
export const assignment = new Map<string, string>();
type ResponseData = {
  decisions?: boolean;
  serverTime: number;
  lastChange?: { at: number; device: string };
  source: Load;
  groups: Group[];
  heads: Record<string, string>;
  revision: number;
  people: Presence[];
  receipts: (Receipt & {
    device: string;
    loadId: string;
    error: string;
    sourceVersion: number;
    resolved?: string[];
    photoStored: boolean;
    at: number;
  })[];
};
function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
function notify() {
  window.dispatchEvent(new Event("shared-status"));
}
export function exchange(load: Load) {
  const id = identity(load);
  return navigator.locks.request("shared:" + id, async () => {
    const old = status.get(id);
    status.set(id, {
      people: old?.people ?? [],
      problem: old?.problem ?? "",
      busy: true,
      actor: old?.actor ?? "",
    });
    notify();
    try {
      const device = await db.transaction("rw", meta, async () => {
        const item = await meta.get("device");
        if (item) return item.value;
        const value = crypto.randomUUID();
        await meta.add({ key: "device", value });
        return value;
      });
      const actor = "Demo " + device.slice(0, 6);
      const local = await loads.get(id);
      const batch = (await historyFor(id))
        .filter((x) => x.status === "pending" || x.status === "error")
        .slice(0, 100);
      const reportIndex = batch.findIndex((o) => o.intent === "report");
      if (reportIndex >= 0) batch.splice(reportIndex + 1);
      const ops = await Promise.all(
        batch.map(async (o) => {
          const report = o.reportRef
            ? local?.groups.find((g) => g.key === o.key)?.report
            : undefined;
          return {
            operationId: o.operationId,
            loadId: o.loadId,
            actor: o.actor,
            device: o.device,
            seq: o.seq,
            key: o.key,
            parent: o.parent,
            sourceVersion: o.sourceVersion,
            intent: o.intent,
            decision: o.decision,
            count: o.count,
            report: report
              ? {
                  ...report,
                  photo: report.photo ? await encode(report.photo) : undefined,
                }
              : undefined,
          };
        }),
      );
      const body = JSON.stringify({
          alias: alias(device),
          loadId: load.id,
          device,
          actor,
          product: assignment.get(id) ?? "",
          active: location.hash === "#" + load.id,
          ops,
        }),
        begin = performance.now();
      stats.solicitudes++;
      stats.bytesEnviados += new Blob([body]).size;
      stats.bytesFotosSubidas += ops.reduce(
        (sum, o) => sum + (o.report?.photo?.length ?? 0),
        0,
      );
      const response = await fetch("/dev/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw Error("Servidor rechazó el lote");
      const raw = await response.text();
      stats.ultimaRespuesta = new Blob([raw]).size;
      stats.bytesRecibidos += stats.ultimaRespuesta;
      const data: ResponseData = JSON.parse(raw);
      recordNetwork(true);
      const half = (performance.now() - begin) / 2;
      if (
        data.lastChange &&
        data.lastChange.device !== device &&
        local &&
        data.revision > (local.remote ?? 0)
      )
        stats.propagacionEstimadaMs = Math.round(
          data.serverTime - data.lastChange.at + half,
        );
      if (
        data.source.id !== load.id ||
        !Number.isSafeInteger(data.revision) ||
        data.revision < (local?.remote ?? 0)
      )
        throw Error("Respuesta antigua");
      for (const g of data.groups)
        if (typeof g.report?.photo === "string") {
          stats.bytesFotosRecibidas += String(g.report.photo).length;
          const [type, bytes] = (g.report.photo as string).split(",");
          g.report.photo = new Blob(
            [Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))],
            { type: type.slice(5, -7) },
          );
        }
      await db.transaction("rw", loads, downloads, operations, async () => {
        const state = (await loads.get(id)) ?? {
          id,
          groups: data.groups,
          seq: 0,
          updated: Date.now(),
        };
        if (data.source.revision !== load.revision) {
          await downloads.put({
            id: identity(data.source),
            source: data.source,
            downloaded: Date.now(),
          });
          state.sourceChanged = true;
          await loads.put(state);
          return;
        }
        if (!(await downloads.get(id)))
          await downloads.add({
            id,
            source: data.source,
            downloaded: Date.now(),
          });
        for (const o of ops) {
          const r = data.receipts.find((x) => x.operationId === o.operationId);
          if (
            !r ||
            r.device !== device ||
            r.seq !== o.seq ||
            r.loadId !== load.id ||
            r.sourceVersion !== o.sourceVersion ||
            !Number.isSafeInteger(r.revision) ||
            r.revision > data.revision ||
            typeof r.accepted !== "boolean" ||
            (r.accepted && o.report?.photo && !r.photoStored)
          )
            throw Error("Acuse incompleto");
          if (o.decision) {
            if (r.accepted) {
              if (JSON.stringify(r.resolved) !== JSON.stringify(o.decision.ids))
                throw Error("Acuse de resolución incompleto");
              for (const ref of o.decision.ids)
                await operations.update(ref, {
                  status: "resolved",
                  resolvedBy: o.operationId,
                });
            }
            state.resolving = state.resolving?.filter(
              (p) => p !== state.groups.find((g) => g.key === o.key)?.product,
            );
          }
          await operations.update(o.operationId, {
            status: r.accepted ? "acked" : o.decision ? "rejected" : "conflict",
            ack: r.revision,
            error: r.error,
          });
        }
        const pending = (await historyFor(id)).filter(
          (o) =>
            !o.decision && ["pending", "conflict", "error"].includes(o.status),
        );
        const merged = structuredClone(data.groups);
        const heads = { ...data.heads };
        for (const o of pending) {
          const g = merged.find((g) => g.key === o.key)!;
          g.count = o.count;
          if (o.reportRef)
            g.report = state.groups.find((x) => x.key === o.key)?.report;
          heads[g.product] = o.operationId;
        }
        const undoProduct = state.groups.find(
          (g) => g.key === state.undo?.key,
        )?.product;
        if (undoProduct && heads[undoProduct] !== state.heads?.[undoProduct])
          state.undo = undefined;
        if (
          state.remote !== data.revision ||
          ops.length ||
          !state.confirmed ||
          state.decisions !== data.decisions
        )
          await loads.put({
            ...state,
            groups: merged,
            confirmedHeads: data.heads,
            decisions: data.decisions,
            confirmed: data.groups,
            review: pending
              .filter((o) => o.status === "conflict")
              .map((o) => o.key),
            heads,
            remote: data.revision,
            lastSync:
              data.receipts.filter((r) => r.accepted).at(-1)?.at ??
              state.lastSync,
          });
      });
      status.set(id, { people: data.people, actor, busy: false, problem: "" });
    } catch (e) {
      recordNetwork(false);
      status.set(id, {
        people: [],
        actor: old?.actor ?? "",
        busy: false,
        problem: String(e),
      });
      throw e;
    } finally {
      notify();
    }
  });
}
export function startShared() {
  const poll = () => {
    for (const load of listLoads())
      if (!status.get(identity(load))?.busy) exchange(load).catch(() => {});
  };
  poll();
  window.addEventListener("online", poll);
  setInterval(poll, 5000);
}

export async function decide(
  load: Load,
  key: string,
  parent: string,
  decision: import("./decision").Decision,
  count: number | null,
) {
  const id = identity(load);
  const uuid = crypto.randomUUID();
  await db.transaction("rw", loads, operations, meta, async () => {
    const s = await loads.get(id);
    const g = s?.groups.find((x) => x.key === key);
    if (
      !s?.decisions ||
      !g ||
      s.sourceChanged ||
      s.groups.some((x) => x.product === g.product && x.report) ||
      s.resolving?.includes(g.product) ||
      (s.confirmedHeads?.[g.product] ?? "root") !== parent
    )
      throw Error("Cambió el producto. Revisa el conteo.");
    const rows = (await historyFor(id)).filter(
      (o) =>
        o.key === key && ["conflict", "error", "pending"].includes(o.status),
    );
    if (
      !rows.length ||
      rows.some((o) => o.status !== "conflict" || o.reportRef) ||
      JSON.stringify(rows.map((o) => o.operationId)) !==
        JSON.stringify(decision.ids)
    )
      throw Error("Cambiaron los aportes. Revisa el conteo.");
    s.seq++;
    s.resolving = [...(s.resolving ?? []), g.product];
    if (s.undo?.key === key) s.undo = undefined;
    await loads.put(s);
    await operations.add({
      ...rows[0],
      operationId: uuid,
      seq: s.seq,
      kind: "count",
      intent: "resolve",
      status: "pending",
      decision,
      parent,
      revision: s.remote!,
      at: Date.now(),
      count,
      ack: undefined,
      error: undefined,
    });
  });
  try {
    await exchange(load);
  } catch {
    return "Decisión guardada. Falta confirmación del servidor.";
  }
  const sent = await operations.get(uuid);
  return sent?.status === "acked"
    ? "Decisión confirmada por el servidor."
    : sent?.status === "rejected"
      ? "El servidor cambió o rechazó la decisión. Revisa los valores."
      : "Decisión pendiente de confirmación.";
}
