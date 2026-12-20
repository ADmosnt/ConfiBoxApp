import { it, expect } from "vitest";
import { contribution, result } from "./decision";
it("suma solo el neto positivo sin reutilizar la base", () => {
  const net = contribution(
    ["increment", "increment", "decrement"].map((intent) => ({ intent })),
  );
  expect(result("add", 7, net, 8, 12)).toBe(8);
  expect(() => result("add", 12, net, 13, 12)).toThrow();
});
it("para 12 a 4 permite conservar 7 o recontar sin confundir 4 con el aporte", () => {
  const net = contribution(
    Array.from({ length: 10 }, (_, i) => ({
      intent: i === 6 ? "increment" : "decrement",
    })),
  );
  expect(net).toBe(-8);
  expect(() => result("add", 7, net, 11, 12)).toThrow();
  expect(result("keep", 7, net, null, 12)).toBe(7);
  expect(result("recount", 7, net, 0, 12)).toBe(0);
  expect(result("keep", null, net, null, 12)).toBeNull();
});
it("bloquea la suma de correcciones absolutas y los recuentos inválidos", () => {
  expect(contribution([{ intent: "set" }])).toBeNull();
  for (const n of [1.5, -1, 13, null])
    expect(() => result("recount", 7, null, n, 12)).toThrow();
});
