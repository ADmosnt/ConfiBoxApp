import { group } from "./domain.ts";
import type { Load, Line } from "./domain.ts";
function line(
  id: string,
  product: string,
  name: string,
  qty: number,
  factor: number,
  doc: string,
): Line {
  return {
    id,
    product,
    name,
    qty,
    factor,
    uom: factor === 1 ? "Unidades" : "Bultos",
    invoice: "F-" + doc,
    invoiceLine: "FL-" + id,
    picking: "D-" + doc,
  };
}
export function listLoads(): Load[] {
  const base: Load[] = [
    {
      id: "C-104",
      route: "Ruta Norte",
      vehicle: "Camión 04",
      date: "2026-12-19",
      revision: 1,
      lines: [
        line("1", "AR-01", "Arroz blanco", 5, 6, "301"),
        line("2", "AR-01", "Arroz blanco", 5, 6, "302"),
        line("3", "AC-02", "Aceite vegetal", 2, 12, "301"),
        line("4", "AC-02", "Aceite vegetal", 5, 1, "302"),
        line("5", "CF-03", "Café molido", 8, 1, "301"),
      ],
    },
    {
      id: "C-105",
      route: "Ruta Sur",
      vehicle: "Camión 07",
      date: "2026-12-19",
      revision: 1,
      lines: [line("6", "AR-01", "Arroz blanco", 3, 6, "303")],
    },
    jornada(),
  ];
  return [
    ...base,
    ...[201, 202, 280, 299].map((n) => ({
      ...base[n === 280 ? 2 : 0],
      id: "C-" + n,
      vehicle: "Camión " + n,
      route:
        "Ruta " +
        { 201: "Oeste", 202: "Mercado", 280: "Central", 299: "Puerto" }[n],
      initial: undefined,
    })),
  ];
}

function jornada(): Load {
  const names = [
    "Aceite de girasol",
    "Arroz premium",
    "Café molido",
    "Harina de maíz blanco precocida enriquecida",
    "Azúcar refinada",
    "Avena en hojuelas",
    "Pasta corta",
    "Salsa de tomate",
    "Atún en agua",
    "Leche entera en polvo",
    "Galletas integrales",
    "Frijoles negros",
    "Chocolate de taza",
    "Sal marina",
    "Lentejas",
    "Cereal de trigo con miel",
  ];
  const brands = ["Sol", "Monte Claro", "La Cosecha", "Valle Azul", "Buen Día"];
  const lines: Line[] = [];
  for (let i = 0; i < 80; i++) {
    const code = "AL-" + String(100 + i),
      name = names[i % 16] + " " + brands[Math.floor(i / 16)];
    const add = (qty: number, factor: number, j: number) =>
      lines.push(
        line(
          code + "-" + j,
          code,
          name,
          qty,
          factor,
          String(500 + ((i + j) % 18)),
        ),
      );
    const factor = [12, 6, 8, 24][i % 4];
    add([8, 2, 19, 120, 1, 57, 6, 14][i % 8], factor, 0);
    if (i % 3 === 0) add(4, factor, 1);
    if (i % 2 === 0) add(1 + i * 3, 1, 2);
  }
  const initial: NonNullable<Load["initial"]> = {};
  for (const g of group(lines)) {
    const i = Number(g.product.slice(3)) - 100;
    if (i % 8 === 1) initial[g.key] = { count: g.expected };
    if (i % 8 === 2) initial[g.key] = { count: Math.floor(g.expected / 2) };
    if (i % 16 === 5)
      initial[g.key] = {
        count: g.expected - 1,
        report: {
          reason: "Producto dañado",
          note: "Empaque roto en la revisión inicial.",
        },
      };
  }
  return {
    id: "C-180",
    route: "Ruta Centro",
    vehicle: "Camión 12",
    date: "2026-12-19",
    revision: 1,
    lines,
    initial,
  };
}
