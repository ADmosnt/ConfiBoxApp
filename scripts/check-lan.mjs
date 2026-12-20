import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { X509Certificate, createHash, randomUUID } from "node:crypto";
import { checkServerIdentity } from "node:tls";
import { get } from "node:https";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const local = process.argv.includes("--check-local");
const child = spawn(
  process.execPath,
  [
    "--experimental-strip-types",
    "server/dev.ts",
    "--lan",
    ...(local ? ["--check-local"] : []),
  ],
  {
    env: {
      ...process.env,
      DB_FILE: join(
        process.env.LOCALAPPDATA,
        "confiApp-lan",
        "check-" + randomUUID() + ".sqlite",
      ),
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let browser;
try {
  let log = "";
  for await (const part of child.stdout) {
    log += part;
    if (log.includes("confiApp compartida")) break;
  }
  const address = log.match(/https:\/\/[\d.]+:4180\//)?.[0];
  if (!address || !log.includes("confiApp compartida")) throw Error(log);
  const url = local ? "https://127.0.0.1:4180/" : address;
  const dir = join(
    process.env.LOCALAPPDATA,
    "confiApp-lan",
    new URL(address).hostname,
  );
  const cert = new X509Certificate(readFileSync(join(dir, "server.pem")));
  const ca = readFileSync(join(dir, "confiApp.crt"));
  await new Promise((resolve, reject) =>
    get(
      address,
      {
        ca,
        ...(local
          ? {
              host: "127.0.0.1",
              hostname: "127.0.0.1",
              checkServerIdentity: (_, c) =>
                checkServerIdentity(new URL(address).hostname, c),
            }
          : {}),
      },
      (res) => {
        res.resume();
        expect(res.statusCode).toBe(200);
        resolve();
      },
    ).on("error", reject),
  );
  const pin = createHash("sha256")
    .update(cert.publicKey.export({ type: "spki", format: "der" }))
    .digest("base64");
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    args: ["--ignore-certificate-errors-spki-list=" + pin, "--no-proxy-server"],
  });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const dest = process.env.SHOTS;
  if (dest) {
    await p.goto(pathToFileURL(join(dir, "acceso.svg")).href);
    await p.locator("svg").screenshot({ path: join(dest, "QR.png") });
  }
  await p.goto(url + "#C-104");
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await p.locator(".sync > button").click();
  await p.getByLabel("Alias de prueba").fill("Almacenista 1");
  await p.getByText("Guardar alias").click();
  await p.reload();
  await expect(p.locator(".sync > small")).toContainText("Almacenista 1");
  await p.locator(".sync > button").click();
  await p.getByText("Diagnóstico de desarrollo").click();
  const download = p.waitForEvent("download");
  await p.getByText("Exportar diagnóstico").click();
  const raw = readFileSync(await (await download).path(), "utf8");
  expect(raw).not.toMatch(/Almacenista|photo|base64|[0-9a-f]{8}-[0-9a-f]{4}/i);
  expect(JSON.parse(raw)).toMatchObject({
    WebLocks: "Disponible",
    ServiceWorker: "Activo",
    IndexedDB: "Operativa",
  });
  console.log(url, raw);
  if (dest) await p.screenshot({ path: join(dest, "diagnostico.png") });
  await p.context().setOffline(true);
  await p.reload();
  await expect(p.locator("section").first()).toContainText("Arroz blanco");
} finally {
  await browser?.close();
  if (child.exitCode === null) {
    child.kill();
    await once(child, "exit");
  }
}
