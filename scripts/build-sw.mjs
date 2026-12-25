import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter(
    (f) => f.isFile() && f.name !== "sw.js" && f.name !== "actualizar.html",
  )
  .map((f) =>
    ("/" + f.parentPath + "/" + f.name).replaceAll("\\", "/").slice(5),
  )
  .sort();
const body = readFileSync("scripts/worker.js", "utf8");
const hash = createHash("sha256").update(body);
for (const f of files) hash.update(f).update(readFileSync("dist" + f));
writeFileSync(
  "dist/sw.js",
  'const cacheName="confiApp-shell-' +
    hash.digest("hex").slice(0, 20) +
    '", files=' +
    JSON.stringify(files) +
    ";\n" +
    body,
);
