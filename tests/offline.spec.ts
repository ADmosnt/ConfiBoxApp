import { test, expect, chromium, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
async function snapshot(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("confiApp-local-v1");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const read = (name: string) =>
      new Promise<unknown[]>((resolve, reject) => {
        const r = db.transaction(name).objectStore(name).getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    const data = await Promise.all(
      ["loads", "operations", "receipts"].map(read),
    );
    db.close();
    return JSON.stringify(data);
  });
}
test("C-180 · reinicio real de navegador sin red y actualización controlada", async ({
  browserName,
}, testInfo) => {
  expect(browserName).toBe("chromium");
  test.setTimeout(90000);
  // Servir dos versiones del worker en un origen de prueba aislado.
  let updated = false;
  const server = createServer(async (req, res) => {
    try {
      if (req.url === "/sw.js") {
        const src = readFileSync("dist/sw.js", "utf8");
        res.writeHead(200, {
          "Content-Type": "application/javascript",
          "Cache-Control": "no-store",
        });
        res.end(
          updated
            ? src.replace("confiApp-shell-", "confiApp-shell-test-")
            : src,
        );
        return;
      }
      const upstream = await fetch("http://127.0.0.1:4173" + req.url);
      res.writeHead(upstream.status, {
        "Content-Type": upstream.headers.get("Content-Type") ?? "text/plain",
      });
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.writeHead(500);
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url =
    "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/";
  const launch = () =>
    chromium.launchPersistentContext(testInfo.outputPath("profile"), {
      channel: process.env.BROWSER_CHANNEL ?? "chromium",
      viewport: { width: 390, height: 844 },
    });
  let context = await launch();
  try {
    let page = context.pages()[0];
    const shot = async (name: string) => {
      if (process.env.OFFLINE_SHOTS)
        await page.screenshot({
          path: process.env.OFFLINE_SHOTS + "/" + name + ".png",
        });
    };
    await page.goto(url + "#C-180");
    await expect(page.getByText(/Aplicación disponible sin red/)).toBeVisible();
    await page.locator(".sync > button").click();
    await expect(page.getByText(/Última descarga válida/)).toBeVisible();
    await shot("01-conexion");
    await context.setOffline(true);
    await page.reload();
    expect(
      await page.evaluate(async () =>
        Promise.all(
          ["/missing.js", "/missing.css", "/api/missing"].map(async (path) => {
            try {
              return (await fetch(path)).ok;
            } catch {
              return false;
            }
          }),
        ),
      ),
    ).toEqual([false, false, false]);
    await expect(page.getByText("Sin red", { exact: true })).toBeVisible();
    await page.getByLabel("Volver a despacho").click();
    await page.getByText("C-105").click();
    await expect(
      page.getByRole("heading", { name: "Carga no descargada" }),
    ).toBeVisible();
    await shot("02-no-descargada");
    await page.getByLabel("Volver a despacho").click();
    await page.getByText("C-180").click();
    const row = page.locator("section").nth(3);
    await row.getByLabel("Sumar").evaluate((el) => {
      for (let i = 0; i < 100; i++) (el as HTMLButtonElement).click();
    });
    await expect(row).toContainText("100 / 124", { timeout: 30000 });
    await expect(page.locator(".sync > button")).toContainText("100 cambios");
    await row.getByRole("button", { name: "Reportar novedad" }).click();
    await row.getByLabel("Observaciones").fill("Evidencia sin red");
    await page
      .locator("dialog[open] input[type=file]")
      .setInputFiles("public/icon-192.png");
    await page.getByRole("button", { name: "Reportar", exact: true }).click();
    await expect(page.locator(".sync > button")).toContainText(
      "101 cambios pendientes",
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator(".sync > button").click();
    await shot("03-pendientes");
    const saved = await snapshot(page);
    await context.close();
    context = await launch();
    await context.setOffline(true);
    page = context.pages()[0];
    await page.goto(url + "#C-180");
    const restored = page.locator("section").nth(3);
    await expect(restored).toContainText("100 / 124");
    await expect(restored).toContainText("Evidencia sin red");
    await expect(restored.locator("aside img")).toHaveJSProperty(
      "naturalWidth",
      192,
    );
    await expect(restored.getByLabel("Sumar")).toBeDisabled();
    expect(await snapshot(page)).toEqual(saved);
    await context.setOffline(false);
    updated = true;
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      await reg.update();
    });
    await expect(page.getByText(/Actualización lista/)).toBeVisible();
    await shot("04-actualizacion");
    await page.close();
    page = await context.newPage();
    await expect
      .poll(async () => {
        await page.goto(url);
        return page.evaluate(async () =>
          (await caches.keys()).some((x) =>
            x.startsWith("confiApp-shell-test-"),
          ),
        );
      })
      .toBe(true);
    await page.goto(url + "#C-180");
    await expect(page.locator(".sync > button")).toContainText(
      "101 cambios pendientes",
    );
    expect(await snapshot(page)).toEqual(saved);
    await expect(
      page.locator("section").nth(3).locator("aside img"),
    ).toHaveJSProperty("naturalWidth", 192);
    // Una pestaña abierta conserva la versión antigua mientras se activa la nueva.
    const other = await context.newPage();
    await other.goto(url);
    updated = false;
    await page.bringToFront();
    await page.evaluate(async () =>
      (await navigator.serviceWorker.ready).update().then(() => true),
    );
    await expect(page.getByText(/Actualización lista/)).toBeVisible();
    await page.getByRole("link", { name: /Actualizar confiApp/ }).click();
    await page.getByRole("button", { name: "Actualizar ahora" }).click();
    await expect(page).toHaveURL(url + "#C-180");
    await expect(page.locator(".sync > button")).toContainText(
      "101 cambios pendientes",
    );
    expect(await snapshot(page)).toEqual(saved);
    expect(
      await page.evaluate(async () =>
        (await caches.keys()).some((k) => k.startsWith("confiApp-shell-test-")),
      ),
    ).toBe(false);
    await other.close();
    await page.locator(".sync > button").click();
    const simulate = async (mode: string) => {
      if (!(await page.locator(".sync dialog").isVisible()))
        await page.locator(".sync > button").click();
      if (!(await page.getByLabel("Escenario simulado").isVisible()))
        await page.getByText("Desarrollo · Simulador").click();
      await page.getByLabel("Escenario simulado").selectOption(mode);
      await page.getByText("Sincronizar con simulador").click();
    };
    await simulate("Error temporal");
    await expect(page.locator(".sync > button")).toContainText("Error");
    await shot("05-error");
    await simulate("Desordenadas");
    await expect(page.locator(".sync > button")).toContainText("Sincronizado");
    await shot("06-sincronizado");
    await page.getByText("Cerrar panel").click();
    await page.locator("section").first().getByLabel("Sumar").click();
    await expect(page.locator(".sync > button")).toContainText(
      "1 cambio pendiente",
    );
    await simulate("Duplicadas");
    await expect(page.locator(".sync > button")).toContainText("Sincronizado");
    const [, history, receipts] = JSON.parse(await snapshot(page));
    expect(history).toHaveLength(102);
    expect(receipts).toHaveLength(102);
    await page.getByText("Cerrar panel").click();
    await page.locator("section").first().getByLabel("Sumar").click();
    await expect(page.locator(".sync > button")).toContainText(
      "1 cambio pendiente",
    );
    await simulate("Latencia alta");
    await expect(page.locator(".sync > button")).toContainText("Sincronizando");
    await shot("07-sincronizando");
    await expect(page.locator(".sync > button")).toContainText("Sincronizado");
    await page.getByText("Cerrar panel").click();
    await page.locator("section").first().getByLabel("Sumar").click();
    await expect(page.locator(".sync > button")).toContainText(
      "1 cambio pendiente",
    );
    await simulate("Conflicto");
    await expect(page.locator(".sync > button")).toContainText("Conflicto");
    await shot("08-conflicto");
  } finally {
    server.close();
    await context.close();
  }
});
