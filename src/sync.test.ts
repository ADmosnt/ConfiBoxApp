import "fake-indexeddb/auto";
import { expect, it, beforeEach } from "vitest";
import Dexie from "dexie";
import { listLoads } from "./mock";
import {
  db,
  identity,
  openLoad,
  loads,
  operations,
  receipts,
  save,
} from "./store";
import { Simulator, synchronize, historyFor } from "./sync";
const load = listLoads()[2],
  id = identity(load);
beforeEach(async () => {
  await db.delete();
  await db.open();
  await openLoad(load);
});
async function populate() {
  const key = (await loads.get(id))!.groups[0].key;
  await save(load, key, 1, 0);
  await save(load, key, 1, 1);
  return key;
}
it.each([
  "Acuse perdido",
  "Versión antigua",
  "Error temporal",
  "Sin conexión",
] as const)("reintenta %s sin duplicación", async (mode) => {
  await populate();
  const ids = (await historyFor(id)).map((o) => o.operationId);
  await synchronize(id, new Simulator(mode));
  expect((await historyFor(id)).every((o) => o.status !== "acked")).toBe(true);
  db.close();
  await db.open();
  await synchronize(id, new Simulator("Duplicadas"));
  expect(await receipts.count()).toBe(2);
  expect((await historyFor(id)).map((o) => o.operationId)).toEqual(ids);
  expect((await historyFor(id)).every((o) => o.status === "acked")).toBe(true);
});
it("conflicto durable sin sobrescribir conteos ni avanzar", async () => {
  const key = await populate();
  await synchronize(id, new Simulator("Conflicto"));
  await save(load, key, 1, 2);
  await synchronize(id, new Simulator("Normal"));
  expect((await historyFor(id)).map((o) => o.status)).toEqual([
    "conflict",
    "pending",
    "pending",
  ]);
  expect((await loads.get(id))!.groups[0].count).toBe(3);
});
it("rechaza acuses de otro ámbito y mantiene cambios posteriores", async () => {
  const key = await populate();
  const backend = new Simulator("Normal");
  backend.send = async (batch) => {
    await save(load, key, 1, 2);
    return [
      {
        operationId: batch[0].operationId,
        id: "otro",
        seq: 1,
        revision: 2,
        accepted: true,
      },
    ];
  };
  await synchronize(id, backend);
  expect((await historyFor(id)).map((o) => o.status)).toEqual([
    "error",
    "pending",
    "pending",
  ]);
  expect((await loads.get(id))?.groups[0].count).toBe(3);
});
it("migra v1 sin perder la clave, el estado de deshacer ni la foto", async () => {
  const key = await populate();
  await save(
    load,
    key,
    {
      reason: "Producto dañado",
      note: "foto",
      photo: new Blob(["abc"], { type: "image/png" }),
    },
    2,
  );
  const state = await loads.get(id),
    items = await operations.toArray();
  await db.delete();
  const old = new Dexie(db.name);
  old.version(1).stores({ loads: "id", operations: "operationId,&[id+seq]" });
  await old.table("loads").add(state);
  await old
    .table("operations")
    .bulkAdd(
      items.map((o) => ({
        ...o,
        revision: undefined,
        loadId: undefined,
        reportRef: undefined,
      })),
    );
  old.close();
  await db.open();
  await openLoad(load, false);
  expect(await (await loads.get(id))!.groups[0].report!.photo!.text()).toBe(
    "abc",
  );
  expect((await historyFor(id))[2].reportRef).toBe(key);
  expect((await operations.toArray()).map((o) => o.operationId)).toEqual(
    items.map((o) => o.operationId),
  );
  await synchronize(id, new Simulator("Desordenadas"));
  expect(await receipts.count()).toBe(3);
});
