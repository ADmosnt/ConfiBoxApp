import { group, type Group, type Line, type Load } from "./domain.ts";
export const motives = [
  "Desecho / Merma",
  "Devolución a proveedor",
  "Reintegro a inventario bueno",
];
export type Stamp = { at: number; alias: string; device: string };
export type ReturnEntry = {
  id: string;
  line: string;
  qty: number;
  reason: string;
  note: string;
  photos: string[];
  voided?: boolean;
};
export type Change = {
  type:
    "dispatch" | "close" | "photo" | "create" | "edit" | "cancel" | "discard";
  alias: string;
  entry?: ReturnEntry;
  photo?: string;
  resolve?: string;
};
export type Flow = {
  phase: "dispatch" | "close" | "done";
  manifest?: Load;
  dispatch?: Stamp;
  close?: Stamp;
  returns: ReturnEntry[];
  heads: Record<string, string>;
  photos: string[];
  log: (Stamp & { type: string; id?: string; entry?: ReturnEntry })[];
};
export function blank(): Flow {
  return { phase: "dispatch", returns: [], photos: [], heads: {}, log: [] };
}
export function client(l: Line) {
  return l.client ?? "Comercio " + l.invoice.slice(2);
}
export function order(l: Line) {
  return l.order ?? "PED-" + l.invoice.slice(2);
}
export function plate(l: Load) {
  return l.plate ?? "SIM-" + l.id.slice(2);
}
export function summary(groups: Group[]) {
  const products = [...new Set(groups.map((g) => g.product))];
  const list = products.map((p) => groups.filter((g) => g.product === p));
  return {
    expected: list.length,
    counted: list.filter((a) => a.some((g) => g.count !== null)).length,
    complete: list.filter((a) => a.every((g) => g.count === g.expected)).length,
    reported: list.filter((a) => a.some((g) => g.report)).length,
    missing: list
      .filter(
        (a) =>
          !a.some((g) => g.report) && a.some((g) => g.count !== g.expected),
      )
      .map((a) => a[0].name),
  };
}
export function returned(f: Flow, line: string, exclude?: string) {
  return f.returns
    .filter((r) => !r.voided && r.line === line && r.id !== exclude)
    .reduce((n, r) => n + r.qty, 0);
}
export function validate(f: Flow) {
  if (!f.manifest?.lines.length) throw Error("Sin composición original");
  group(f.manifest.lines);
  for (const r of f.returns) {
    const l = f.manifest.lines.find((x) => x.id === r.line);
    if (
      !l ||
      !r.id ||
      !motives.includes(r.reason) ||
      !Number.isSafeInteger(r.qty) ||
      r.qty <= 0 ||
      r.qty > l.qty ||
      returned(f, l.id) > l.qty
    )
      throw Error("Revisa la línea, el motivo y el saldo disponible");
  }
}
function checkPhotos(photos: string[]) {
  if (
    !Array.isArray(photos) ||
    photos.some(
      (p) =>
        typeof p !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p),
    ) ||
    photos.reduce((a, p) => a + p.length, 0) > 6990600
  )
    throw Error("Usa imágenes PNG, JPEG o WebP de hasta 5 MB en total");
}
export function applyFlow(
  base: Flow,
  source: Load,
  groups: Group[],
  change: Change,
  uuid: string,
  device: string,
  at: number,
) {
  const f = structuredClone(base),
    { type, entry } = change,
    stamp = { device, at, alias: change.alias };
  if (!stamp.alias?.trim()) throw Error("Falta alias");
  if (type === "dispatch") {
    if (
      f.phase !== "dispatch" ||
      !groups.length ||
      summary(groups).missing.length
    )
      throw Error("Quedan productos sin regularizar o ya se despachó");
    f.manifest = {
      ...source,
      lines: source.lines.map((l) => ({
        ...l,
        client: client(l),
        order: order(l),
      })),
      plate: plate(source),
    };
    validate(f);
    f.dispatch = stamp;
    f.phase = "close";
    return f;
  }
  if (f.phase !== "close") throw Error("La carga no admite devoluciones");
  if (type === "close") {
    validate(f);
    f.close = stamp;
    f.phase = "done";
    return f;
  }
  if (type === "photo" && change.photo) {
    checkPhotos([change.photo]);
    f.photos.push(change.photo);
  } else if (type === "discard" && change.resolve) {
    /* revisión sin modificar saldo */
  } else if (entry && ["create", "edit", "cancel"].includes(type)) {
    const prior = f.returns.find((x) => x.id === entry.id);
    if (
      type === "create"
        ? !!prior
        : !prior || prior.voided || prior.line !== entry.line
    )
      throw Error("Registro inexistente, repetido o anulado");
    checkPhotos(entry.photos);
    const next =
      type === "cancel"
        ? { ...prior!, voided: true }
        : { ...entry, voided: false };
    if (prior) Object.assign(prior, next);
    else f.returns.push(next);
    validate(f);
    f.heads[entry.line] = uuid;
  } else throw Error("Acción de cierre inválida");
  f.log.push({
    ...stamp,
    type,
    id: entry?.id,
    entry: entry
      ? structuredClone(f.returns.find((r) => r.id === entry.id))
      : undefined,
  });
  return f;
}
export function fixtureFlow(l: Load, groups: Group[], samplePhoto?: string) {
  if (!["C-201", "C-202", "C-280", "C-299"].includes(l.id)) return blank();
  for (const g of groups) g.count = g.expected;
  const stamp = {
    alias: "Ejemplo",
    at: Date.UTC(2026, 11, 19, 14),
    device: "muestra",
  };
  let f = applyFlow(
    blank(),
    l,
    groups,
    { type: "dispatch", alias: stamp.alias },
    "seed",
    stamp.device,
    stamp.at,
  );
  if (["C-202", "C-299"].includes(l.id)) {
    for (const [i, qty] of [2, 1, 5].entries()) {
      const id = "ret-" + i;
      f = applyFlow(
        f,
        l,
        groups,
        {
          type: "create",
          alias: stamp.alias,
          entry: {
            id,
            line: l.lines[i === 2 ? 1 : 0].id,
            qty,
            reason: motives[i],
            note: "Ejemplo",
            photos: i === 0 && samplePhoto ? [samplePhoto] : [],
          },
        },
        id,
        stamp.device,
        stamp.at + 1000 + i,
      );
    }
  }
  if (l.id === "C-299")
    f = applyFlow(
      f,
      l,
      groups,
      { type: "close", alias: stamp.alias },
      "end",
      stamp.device,
      stamp.at + 3600000,
    );
  return f;
}
