export type Decision = { choice: "add" | "keep" | "recount"; ids: string[] };
export function contribution(items: { intent?: string }[]) {
  let delta = 0;
  for (const item of items) {
    if (item.intent === "increment") delta++;
    else if (item.intent === "decrement") delta--;
    else return null;
  }
  return delta;
}
export function result(
  choice: Decision["choice"],
  confirmed: number | null,
  delta: number | null,
  value: number | null,
  limit: number,
) {
  if (choice === "keep") return confirmed;
  if (choice === "add") {
    if (delta === null || delta <= 0)
      throw Error("No hay aporte positivo verificable");
    value = (confirmed ?? 0) + delta;
  } else if (choice !== "recount") throw Error("Decisión inválida");
  if (
    value === null ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > limit
  )
    throw Error("Cantidad fuera del límite");
  return value;
}
