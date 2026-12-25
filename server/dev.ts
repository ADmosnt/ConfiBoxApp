import {
  blank,
  applyFlow,
  fixtureFlow,
  type Flow,
  type Change,
} from "../src/flow.ts";
import { contribution, result, type Decision } from "../src/decision.ts";
import { setup } from "./lan.ts";
import { createServer as https } from "node:https";
import type { RequestListener } from "node:http";
const lan = process.argv.includes("--lan") ? setup() : null;
if (lan && process.argv.includes("--check-local")) {
  lan.ip = "127.0.0.1";
  lan.allowed.addAddress(lan.ip);
}
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname } from "node:path";
import { apply, initialGroups, type Load, type Group } from "../src/domain.ts";
import { listLoads } from "../src/mock.ts";

const sql = new DatabaseSync(
  process.env.DB_FILE || (lan ? "lan.sqlite" : "development.sqlite"),
);
sql.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS resolutions(original TEXT PRIMARY KEY,decision TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources(id TEXT,version INTEGER,body TEXT,PRIMARY KEY(id,version));
CREATE TABLE IF NOT EXISTS state(id TEXT PRIMARY KEY,body TEXT);
CREATE TABLE IF NOT EXISTS events(uuid TEXT PRIMARY KEY,request TEXT,receipt TEXT,previous INTEGER);
CREATE TABLE IF NOT EXISTS people(device TEXT,load TEXT,actor TEXT,product TEXT,seen INTEGER,PRIMARY KEY(device,load));`);
type State = {
  flow?: Flow;
  lastChange?: { at: number; device: string };
  source: Load;
  groups: Group[];
  heads: Record<string, string>;
  revision: number;
};
function read(id: string): State {
  const row = sql.prepare("SELECT body FROM state WHERE id=?").get(id);
  if (!row) throw Error("Carga desconocida");
  return JSON.parse(String(row.body));
}
function write(s: State) {
  sql
    .prepare("INSERT OR REPLACE INTO state VALUES(?,?)")
    .run(s.source.id, JSON.stringify(s));
}
for (const l of listLoads()) {
  sql
    .prepare("INSERT OR IGNORE INTO sources VALUES(?,?,?)")
    .run(l.id, l.revision, JSON.stringify(l));
  if (!sql.prepare("SELECT id FROM state WHERE id=?").get(l.id)) {
    const groups = initialGroups(l);
    write({
      source: l,
      groups,
      heads: {},
      revision: 0,
      flow: fixtureFlow(
        l,
        groups,
        ["C-202", "C-299"].includes(l.id)
          ? "data:image/png;base64," +
              readFileSync("public/icon-192.png", "base64")
          : undefined,
      ),
    });
  }
}
// Prueba explícita de sustitución del documento de origen, sin modificar el conteo anterior.
if (process.env.DEMO_SOURCE_V2 === "1") {
  const s = read("C-104");
  if (s.source.revision === 1) {
    const next = structuredClone(s.source);
    next.revision = 2;
    next.lines[0].qty++;
    sql
      .prepare("INSERT OR IGNORE INTO sources VALUES(?,?,?)")
      .run(next.id, next.revision, JSON.stringify(next));
  }
}
type Command = {
  flow?: Change;
  decision?: Decision;
  operationId: string;
  loadId: string;
  device: string;
  actor: string;
  sourceVersion: number;
  seq: number;
  key: string;
  parent: string;
  intent: string;
  count: number | null;
  report?: { reason: "Producto dañado"; note: string; photo?: string };
};
function currentSource(s: State): Load {
  return JSON.parse(
    String(
      sql
        .prepare(
          "SELECT body FROM sources WHERE id=? ORDER BY version DESC LIMIT 1",
        )
        .get(s.source.id)!.body,
    ),
  );
}
function unresolved(id: string) {
  return Number(
    sql
      .prepare(
        `SELECT count(*) AS n FROM events e LEFT JOIN resolutions r ON r.original=e.uuid WHERE r.original IS NULL AND json_extract(e.request,'$.loadId')=? AND json_extract(e.receipt,'$.accepted')=0 AND json_extract(e.request,'$.intent')!='resolve' AND json_extract(e.request,'$.flow.type') IS NOT 'dispatch' AND json_extract(e.request,'$.flow.type') IS NOT 'close' AND json_extract(e.request,'$.flow.resolve') IS NULL`,
      )
      .get(id)!.n,
  );
}
function processFlow(s: State, o: Command) {
  const f = s.flow ?? blank(),
    c = o.flow!;
  if (
    o.sourceVersion !== s.source.revision ||
    currentSource(s).revision !== s.source.revision
  )
    throw Error("Cambió el origen");
  if (c.type === "dispatch" || c.type === "close") {
    if (c.resolve || o.parent !== String(s.revision) || unresolved(o.loadId))
      throw Error("Cambios o conflictos recientes. Revisa el resumen.");
  } else if (c.entry && o.parent !== (f.heads[c.entry.line] ?? "root"))
    throw Error(
      "Otro dispositivo modificó esta línea. Revisa posibles duplicados.",
    );
  if (c.resolve) {
    const prev = sql
      .prepare("SELECT * FROM events WHERE uuid=?")
      .get(c.resolve);
    const original = prev && JSON.parse(String(prev.request));
    if (
      !prev ||
      JSON.parse(String(prev.receipt)).accepted ||
      original.device !== o.device ||
      original.loadId !== o.loadId ||
      (!original.flow &&
        (c.type !== "discard" || original.intent === "resolve")) ||
      original.flow?.resolve ||
      sql
        .prepare("SELECT original FROM resolutions WHERE original=?")
        .get(c.resolve)
    )
      throw Error("Revisión inválida");
    if (
      c.type !== "discard" &&
      (original.flow.type !== c.type ||
        JSON.stringify(original.flow.entry) !== JSON.stringify(c.entry))
    )
      throw Error("Cambió la propuesta");
  }
  const updated = applyFlow(
    f,
    s.source,
    s.groups,
    c,
    o.operationId,
    o.device,
    Date.now(),
  );
  if (c.resolve)
    sql
      .prepare("INSERT INTO resolutions VALUES(?,?)")
      .run(c.resolve, o.operationId);
  s.flow = updated;
  s.revision++;
}
function execute(s: State, o: Command) {
  const request = JSON.stringify(o);
  const prior = sql
    .prepare("SELECT * FROM events WHERE uuid=?")
    .get(o.operationId);
  if (prior) {
    if (prior.request !== request) throw Error("UUID reutilizado");
    return JSON.parse(String(prior.receipt));
  }
  if (
    o.intent === "flow" &&
    o.flow &&
    o.loadId === s.source.id &&
    o.operationId &&
    Number.isSafeInteger(o.seq)
  ) {
    let error = "";
    try {
      processFlow(s, o);
    } catch (e) {
      error = (e as Error).message;
    }
    const receipt = {
      operationId: o.operationId,
      loadId: o.loadId,
      device: o.device,
      seq: o.seq,
      accepted: !error,
      error,
      revision: s.revision,
      sourceVersion: s.source.revision,
      photoStored: !error,
      at: Date.now(),
    };
    sql
      .prepare("INSERT INTO events VALUES(?,?,?,?)")
      .run(o.operationId, request, JSON.stringify(receipt), null);
    return receipt;
  }
  const g = s.groups.find((x) => x.key === o.key);
  if (
    !g ||
    o.loadId !== s.source.id ||
    !o.operationId ||
    !Number.isSafeInteger(o.seq) ||
    !o.parent
  )
    throw Error("Operación inválida");
  const previous = g.count;
  let error = "";
  try {
    if (
      o.sourceVersion !== s.source.revision ||
      currentSource(s).revision !== s.source.revision
    )
      throw Error("Cambió la carga de origen");
    if (s.flow && s.flow.phase !== "dispatch")
      throw Error("Despacho ya confirmado. Se conserva la operación tardía.");
    if (s.groups.some((x) => x.product === g.product && x.report))
      throw Error("Producto bloqueado por novedad");
    if ((s.heads[g.product] ?? "root") !== o.parent)
      throw Error("Otra aportación al mismo producto");
    if (o.intent === "resolve") {
      const decision = o.decision;
      if (!decision?.ids?.length || !Array.isArray(decision.ids))
        throw Error("Falta la lista de operaciones");
      const originals = sql
        .prepare(
          `SELECT e.uuid,json_extract(e.request,'$.intent') AS intent FROM events e
LEFT JOIN resolutions r ON r.original=e.uuid
WHERE r.original IS NULL AND json_extract(e.receipt,'$.accepted')=0
AND json_extract(e.request,'$.device')=? AND json_extract(e.request,'$.key')=?
AND json_extract(e.request,'$.loadId')=? AND json_extract(e.request,'$.sourceVersion')=?
AND json_extract(e.request,'$.intent')!='resolve' ORDER BY json_extract(e.request,'$.seq')`,
        )
        .all(o.device, o.key, o.loadId, o.sourceVersion);
      if (
        JSON.stringify(originals.map((x) => x.uuid)) !==
          JSON.stringify(decision.ids) ||
        originals.some((x) => x.intent === "report")
      )
        throw Error("Conflictos distintos o novedad pendiente");
      const total = result(
        decision.choice,
        previous,
        contribution(originals.map((x) => ({ intent: String(x.intent) }))),
        o.count,
        g.expected,
      );
      if (total !== o.count) throw Error("Revisa el total");
      for (const id of decision.ids)
        sql
          .prepare("INSERT INTO resolutions VALUES(?,?)")
          .run(id, o.operationId);
      g.count = total;
    } else if (o.intent === "report" && o.report) {
      const { photo, reason, note } = o.report;
      if (
        photo &&
        (!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(photo) ||
          Buffer.from(photo.split(",")[1], "base64").length > 5242880)
      )
        throw Error("Foto inválida");
      apply(s.groups, g.key, { reason, note });
      if (photo) Object.assign(g.report!, { photo });
    } else if (o.intent === "undo") {
      const p = sql.prepare("SELECT * FROM events WHERE uuid=?").get(o.parent);
      const original = p && JSON.parse(String(p.request));
      if (
        !p ||
        original.device !== o.device ||
        original.key !== o.key ||
        original.intent === "undo" ||
        original.intent === "resolve" ||
        o.count !== p.previous
      )
        throw Error("Compensación inválida");
      g.count = o.count;
    } else {
      const action =
        o.intent === "increment"
          ? 1
          : o.intent === "decrement"
            ? -1
            : o.intent === "complete"
              ? "complete"
              : o.intent === "set" && o.count !== null
                ? { value: o.count }
                : null;
      if (!action) throw Error("Intención inválida");
      apply(s.groups, g.key, action);
    }
    s.heads[g.product] = o.operationId;
    s.revision++;
    s.lastChange = { at: Date.now(), device: o.device };
  } catch (e) {
    error = (e as Error).message;
  }
  const receipt = {
    operationId: o.operationId,
    loadId: o.loadId,
    device: o.device,
    seq: o.seq,
    accepted: !error,
    error,
    revision: s.revision,
    sourceVersion: s.source.revision,
    resolved: !error && o.intent === "resolve" ? o.decision!.ids : undefined,
    photoStored: !error && !!o.report?.photo,
    at: Date.now(),
  };
  sql
    .prepare("INSERT INTO events VALUES(?,?,?,?)")
    .run(o.operationId, request, JSON.stringify(receipt), previous);
  return receipt;
}
function exchange(body: {
  loadId: string;
  device: string;
  actor: string;
  product: string;
  alias?: string;
  knownFlow?: number;
  active: boolean;
  ops: Command[];
}) {
  sql.exec("BEGIN IMMEDIATE");
  try {
    const s = read(body.loadId);
    if (!body.device || body.actor !== "Demo " + body.device.slice(0, 6))
      throw Error("Identidad de prueba inválida");
    if (body.active)
      sql
        .prepare("INSERT OR REPLACE INTO people VALUES(?,?,?,?,?)")
        .run(
          body.device,
          body.loadId,
          body.alias?.trim().slice(0, 24) || body.actor,
          body.product,
          Date.now(),
        );
    const receipts = body.ops.map((o) => {
      if (o.actor !== body.actor || o.device !== body.device)
        throw Error("Dispositivo incorrecto");
      return execute(s, o);
    });
    if (body.ops.length) write(s);
    const people = sql
      .prepare("SELECT actor,product FROM people WHERE load=? AND seen>?")
      .all(body.loadId, Date.now() - 20000);
    const conflicts = unresolved(body.loadId);
    sql.exec("COMMIT");
    return {
      ...s,
      flow: body.knownFlow === s.revision ? undefined : (s.flow ?? blank()),
      conflicts,
      source: currentSource(s),
      receipts,
      people,
      decisions: true,
      serverTime: Date.now(),
    };
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
}
const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const handler: RequestListener = async (req, res) => {
  if (
    lan &&
    (!lan.allowed.check(req.socket.remoteAddress ?? "") ||
      req.headers.host !== lan.ip + ":4180")
  ) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    if (req.method === "GET" && req.url === "/healthz") {
      const ready =
        existsSync("dist/index.html") &&
        sql.prepare("SELECT 1 FROM state LIMIT 1").get();
      res.writeHead(ready ? 200 : 503, { "Cache-Control": "no-store" });
      res.end(ready ? "ok" : "unavailable");
      return;
    }
    if (
      lan &&
      process.env.LAN_DRILL === "pause" &&
      req.url === "/dev/exchange"
    ) {
      res.writeHead(503, { "Cache-Control": "no-store" });
      res.end("Prueba de interrupción");
      return;
    }
    if (
      req.url === "/dev/exchange" &&
      req.method === "POST" &&
      req.headers["content-type"] === "application/json"
    ) {
      if (
        req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host
      )
        throw Error();
      let text = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        text += part;
        if (text.length > 9_000_000) throw Error();
      }
      const result = exchange(JSON.parse(text));
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(result));
      return;
    }
    const name = req.url === "/" ? "index.html" : (req.url?.slice(1) ?? "");
    if (
      !/^(assets\/)?[\w.-]+$/.test(name) ||
      !types[extname(name)] ||
      !existsSync("dist/" + name)
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    let file = readFileSync("dist/" + name);
    if (lan && process.env.LAN_DRILL === "pause" && name === "sw.js")
      file = Buffer.from(
        file.toString().replace("confiApp-shell-", "confiApp-shell-drill-"),
      );
    res.writeHead(200, {
      "Content-Type": types[extname(name)],
      "Cache-Control": "no-cache",
    });
    res.end(
      name === "index.html"
        ? file
            .toString()
            .replace(
              "<head>",
              '<head><meta name="shared" content="development">',
            )
        : file,
    );
  } catch {
    res.writeHead(400);
    res.end("Solicitud de desarrollo inválida");
  }
};
const server = lan
  ? https({ key: lan.key, cert: lan.cert }, handler)
  : createServer(handler);
server.listen(
  lan ? 4180 : Number(process.env.PORT || 4180),
  lan?.ip ?? process.env.CONFIAPP_HOST ?? "127.0.0.1",
  () => console.log("confiApp compartida", server.address()),
);

function shutdown() {
  server.close(() => sql.close());
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
