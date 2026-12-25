export type Line = {
  client?: string;
  order?: string;
  id: string;
  product: string;
  name: string;
  uom: "Bultos" | "Unidades";
  factor: number;
  qty: number;
  picking: string;
  invoice: string;
  invoiceLine: string;
};
export type Load = {
  plate?: string;
  id: string;
  route: string;
  vehicle: string;
  date: string;
  revision: number;
  initial?: Record<string, { count: number; report?: Report }>;
  lines: Line[];
};
export const reasons = [
  "Falta de bulto",
  "Producto dañado",
  "Producto equivocado",
] as const;
export type Report = {
  reason: (typeof reasons)[number];
  note: string;
  photo?: Blob;
};
export type Group = Pick<Line, "product" | "name" | "uom" | "factor"> & {
  key: string;
  lines: Line[];
  expected: number;
  count: number | null;
  report?: Report;
};
function positive(n: number) {
  if (!Number.isSafeInteger(n) || n <= 0)
    throw Error("Cantidad o factor inválido");
  return n;
}
export function group(lines: Line[]) {
  const groups = new Map<string, Group>(),
    ids = new Set<string>(),
    totals = new Map<string, number>();
  for (const line of lines) {
    const {
      product,
      name,
      uom,
      factor,
      qty,
      id,
      picking,
      invoice,
      invoiceLine,
    } = line;
    if (
      ![product, name, id, picking, invoice, invoiceLine].every((x) =>
        x?.trim(),
      ) ||
      ids.has(id)
    )
      throw Error("Origen incompleto o línea duplicada");
    ids.add(id);
    if (
      !["Bultos", "Unidades"].includes(uom) ||
      (uom === "Unidades" && factor !== 1)
    )
      throw Error("Presentación desconocida");
    totals.set(
      product,
      positive((totals.get(product) ?? 0) + positive(qty) * positive(factor)),
    );
    const key = JSON.stringify([product, uom, factor]);
    const g: Group = groups.get(key) ?? {
      key,
      product,
      name,
      uom,
      factor,
      expected: 0,
      count: null,
      lines: [],
    };
    g.expected += qty;
    g.lines.push(line);
    groups.set(key, g);
  }
  return [...groups.values()];
}
export type Action =
  1 | -1 | "complete" | "zero" | Report | { value: number } | "undo";
export function apply(
  groups: Group[],
  key: string,
  a: Exclude<Action, "undo">,
) {
  const g = groups.find((x) => x.key === key);
  if (!g || groups.some((x) => x.product === g.product && x.report))
    throw Error("Producto bloqueado o inexistente");
  if (typeof a === "object" && "reason" in a) {
    if (
      g.count === null ||
      g.count >= g.expected ||
      !reasons.includes(a.reason) ||
      (a.reason === reasons[0] && g.uom !== "Bultos")
    )
      throw Error("Novedad no válida");
    if (
      a.photo &&
      (!["image/png", "image/jpeg", "image/webp"].includes(a.photo.type) ||
        !a.photo.size ||
        a.photo.size > 5242880)
    )
      throw Error("Usa PNG, JPEG o WebP de hasta 5 MB");
    g.report = a;
  } else {
    const next =
      typeof a === "object"
        ? a.value
        : a === "complete"
          ? g.expected
          : a === "zero"
            ? 0
            : (g.count ?? 0) + a;
    if (!Number.isSafeInteger(next) || next < 0 || next > g.expected)
      throw Error("Conteo fuera de rango");
    g.count = next;
  }
  return g;
}

export function initialGroups(load: Load) {
  const groups = group(load.lines);
  for (const g of groups) {
    const seed = load.initial?.[g.key];
    if (seed) {
      apply(groups, g.key, { value: seed.count });
      if (seed.report) apply(groups, g.key, seed.report);
    }
  }
  return groups;
}
