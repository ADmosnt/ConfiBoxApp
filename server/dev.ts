import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname } from "node:path";
import { apply, initialGroups, type Load, type Group } from "../src/domain.ts";
import { listLoads } from "../src/mock.ts";

const sql = new DatabaseSync(process.env.DB_FILE || "development.sqlite");
sql.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS sources(id TEXT,version INTEGER,body TEXT,PRIMARY KEY(id,version));
CREATE TABLE IF NOT EXISTS state(id TEXT PRIMARY KEY,body TEXT);
CREATE TABLE IF NOT EXISTS events(uuid TEXT PRIMARY KEY,request TEXT,receipt TEXT,previous INTEGER);
CREATE TABLE IF NOT EXISTS people(device TEXT,load TEXT,actor TEXT,product TEXT,seen INTEGER,PRIMARY KEY(device,load));`);
type State = {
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
  if (!sql.prepare("SELECT id FROM state WHERE id=?").get(l.id))
    write({ source: l, groups: initialGroups(l), heads: {}, revision: 0 });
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
function execute(s: State, o: Command) {
  const request = JSON.stringify(o);
  const prior = sql
    .prepare("SELECT * FROM events WHERE uuid=?")
    .get(o.operationId);
  if (prior) {
    if (prior.request !== request) throw Error("UUID reutilizado");
    return JSON.parse(String(prior.receipt));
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
    if (s.groups.some((x) => x.product === g.product && x.report))
      throw Error("Producto bloqueado por novedad");
    if ((s.heads[g.product] ?? "root") !== o.parent)
      throw Error("Otra aportación al mismo producto");
    if (o.intent === "report" && o.report) {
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
        .run(body.device, body.loadId, body.actor, body.product, Date.now());
    const receipts = body.ops.map((o) => {
      if (o.actor !== body.actor || o.device !== body.device)
        throw Error("Dispositivo incorrecto");
      return execute(s, o);
    });
    if (body.ops.length) write(s);
    const people = sql
      .prepare("SELECT actor,product FROM people WHERE load=? AND seen>?")
      .all(body.loadId, Date.now() - 20000);
    sql.exec("COMMIT");
    return { ...s, source: currentSource(s), receipts, people };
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
const server = createServer(async (req, res) => {
  try {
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
    const file = readFileSync("dist/" + name);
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
});
server.listen(Number(process.env.PORT || 4180), "127.0.0.1", () =>
  console.log("confiApp compartida", server.address()),
);
