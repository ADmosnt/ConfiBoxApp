import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { apply, group } from "./domain";
import { listLoads } from "./mock";
import {
  db,
  identity,
  loads,
  openLoad,
  operations,
  save,
  scope,
} from "./store";
const load = listLoads()[0],
  id = identity(load),
  groups = group(load.lines),
  key = groups[0].key;
beforeEach(async () => {
  await db.delete();
  await db.open();
  await openLoad(load);
});
it("conserva las asignaciones y separa presentaciones", () => {
  expect(groups.map((x) => x.expected)).toEqual([10, 2, 5, 8]);
  expect(groups[0].lines.map((l) => [l.invoice, l.qty])).toEqual([
    ["F-301", 5],
    ["F-302", 5],
  ]);
  expect(
    groups.slice(1, 3).reduce((n, g) => n + g.expected * g.factor, 0),
  ).toBe(29);
});
it("rechaza cargas vacías, factores, asociaciones y cantidades inválidas antes de guardar", async () => {
  for (const lines of [
    [],
    ...[
      { factor: 0 },
      { invoice: "" },
      { qty: 1.5 },
      { qty: Number.MAX_SAFE_INTEGER },
    ].map((p) => [{ ...load.lines[0], ...p }]),
    [load.lines[0], load.lines[0]],
  ]) {
    await expect(openLoad({ ...load, id: "bad", lines })).rejects.toThrow();
  }
  expect(await loads.count()).toBe(1);
});
it("serializa pulsaciones y rechaza revisión antigua", async () => {
  await Promise.all(
    ([1, 1, 1, -1, 1] as const).map((a, i) => save(load, key, a, i)),
  );
  await expect(save(load, key, -1, 2)).rejects.toThrow(/cambió/);
  await openLoad(load);
  expect((await loads.get(id))?.groups[0].count).toBe(3);
  expect(
    (await operations.orderBy("[id+seq]").toArray()).map((o) => o.count),
  ).toEqual([1, 2, 3, 2, 3]);
});
it("revierte también el conteo al fallar la operación por cuota", async () => {
  vi.spyOn(operations, "add").mockImplementationOnce(() => {
    throw new DOMException("Sin espacio", "QuotaExceededError");
  });
  await expect(save(load, key, 1, 0)).rejects.toThrow();
  expect((await loads.get(id))?.seq).toBe(0);
  expect(await operations.count()).toBe(0);
  vi.restoreAllMocks();
});
it("distingue cero de pendiente, conserva foto y bloquea el producto sin repartir faltantes", async () => {
  const g = groups[1],
    report = {
      reason: "Producto dañado" as const,
      note: "Prueba",
      photo: new Blob(["abc"], { type: "image/png" }),
    };
  await expect(save(load, g.key, report, 0)).rejects.toThrow();
  await save(load, g.key, "zero", 0);
  await save(load, g.key, report, 1);
  db.close();
  await db.open();
  const saved = (await loads.get(id))!.groups;
  expect(await saved[1].report?.photo?.text()).toBe("abc");
  expect(saved[1].lines).toEqual(g.lines);
  expect(() => apply(saved, groups[2].key, 1)).toThrow();
  expect(
    await loads.get(identity(load, { ...scope, actor: "otro" })),
  ).toBeUndefined();
});
it("impide negativos y excesos", () => {
  const gs = group(load.lines);
  expect(() => apply(gs, key, -1)).toThrow();
  apply(gs, key, "complete");
  expect(() => apply(gs, key, 1)).toThrow();
});
it("valida la entrada directa incluso fuera de la interfaz", async () => {
  for (const value of [-1, 1.2, 11, NaN])
    await expect(save(load, key, { value }, 0)).rejects.toThrow();
  expect(await operations.count()).toBe(0);
});
it("deshacer conserva el historial y exige la última revisión y grupo", async () => {
  await save(load, key, { value: 0 }, 0);
  await expect(save(load, key, "undo", 0)).rejects.toThrow();
  await expect(save(load, groups[1].key, "undo", 1)).rejects.toThrow();
  const state = await save(load, key, "undo", 1);
  expect(state.groups[0].count).toBeNull();
  await expect(save(load, key, "undo", 2)).rejects.toThrow();
  expect(await operations.count()).toBe(2);
});
