import { describe, it, expect } from "vitest";
import { listLoads } from "./mock";
import { group } from "./domain";
import {
  applyFlow,
  blank,
  fixtureFlow,
  returned,
  motives,
  summary,
  type Change,
  type Flow,
} from "./flow";
const l = listLoads().find((l) => l.id === "C-201")!,
  groups = group(l.lines),
  initial = fixtureFlow(l, groups);
const step = (f: Flow, c: Omit<Change, "alias">) =>
  applyFlow(
    f,
    l,
    groups,
    { ...c, alias: "Ana" },
    crypto.randomUUID(),
    "d",
    123,
  );
const entry = {
  id: "ret1",
  line: "3",
  qty: 2,
  reason: motives[0],
  note: "",
  photos: [],
};
describe("Ciclo de carga", () => {
  it("solo permite despacho con todos los productos completos o reportados", () => {
    const gs = group(l.lines);
    expect(summary(gs).missing.length).toBe(3);
    expect(() =>
      applyFlow(blank(), l, gs, { type: "dispatch", alias: "A" }, "u", "d", 0),
    ).toThrow();
    for (const g of gs) g.count = g.expected;
    gs[0].count = 0;
    gs[0].report = { reason: "Falta de bulto", note: "Prueba" };
    const f = applyFlow(
      blank(),
      l,
      gs,
      { type: "dispatch", alias: "A" },
      "u",
      "d",
      123,
    );
    expect(f.manifest?.lines[0].qty).toBe(5);
    expect(gs[0].report?.note).toBe("Prueba");
    expect(f.returns).toEqual([]);
    expect(f.dispatch).toEqual({ alias: "A", device: "d", at: 123 });
    expect(() => step(f, { type: "dispatch" })).toThrow();
  });
  it("agrupa solo visualmente y preserva saldos por factura", () => {
    expect(groups[0].lines.map((x) => x.invoice)).toEqual(["F-301", "F-302"]);
    const f = step(initial, {
      type: "create",
      entry: { ...entry, line: "1", qty: 5 },
    });
    expect(returned(f, "1")).toBe(5);
    expect(returned(f, "2")).toBe(0);
    expect(() =>
      step(f, {
        type: "create",
        entry: { ...entry, line: "1", id: "z", qty: 1 },
      }),
    ).toThrow();
  });
  it("verifica equivalencia exacta de bultos y unidades", () => {
    const f = step(initial, { type: "create", entry });
    expect(returned(f, "3") * l.lines[2].factor).toBe(24);
    expect(
      returned(
        step(f, {
          type: "create",
          entry: { ...entry, id: "x", line: "4", qty: 3 },
        }),
        "4",
      ) * l.lines[3].factor,
    ).toBe(3);
  });
  it.each([0, -1, 0.5, 3, NaN])(
    "rechaza %s en una línea de dos bultos",
    (qty) =>
      expect(() =>
        step(initial, { type: "create", entry: { ...entry, qty } }),
      ).toThrow(),
  );
  it("exige una línea inequívoca y motivo permitido", () => {
    for (const data of [{ line: "F-301" }, { line: "" }, { reason: "otro" }])
      expect(() =>
        step(initial, { type: "create", entry: { ...entry, ...data } }),
      ).toThrow();
  });
  it("conserva ediciones y anulaciones validando la suma", () => {
    const a = { ...entry, line: "4", qty: 3 };
    const b = { ...a, id: "ret2", reason: motives[1], qty: 1 };
    let f = step(step(initial, { type: "create", entry: a }), {
      type: "create",
      entry: b,
    });
    expect(returned(f, "4")).toBe(4);
    expect(() => step(f, { type: "edit", entry: { ...a, qty: 5 } })).toThrow();
    f = step(f, { type: "edit", entry: { ...a, qty: 4 } });
    expect(returned(f, "4")).toBe(5);
    f = step(f, { type: "cancel", entry: b });
    expect(returned(f, "4")).toBe(4);
    expect(f.log.map((x) => x.entry?.qty)).toEqual([3, 1, 4, 1]);
    expect(() => step(f, { type: "edit", entry: b })).toThrow();
  });
  it("permite finalizar sin devoluciones y bloquea cualquier modificación", () => {
    const done = step(initial, { type: "close" });
    expect(done.phase).toBe("done");
    for (const type of ["create", "edit", "cancel", "photo", "close"] as const)
      expect(() => step(done, { type, entry })).toThrow();
  });
});
