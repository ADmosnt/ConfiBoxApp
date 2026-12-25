import { test, expect, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
const shot = async (p: Page, name: string) => {
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll("dialog[open]")).every(
          (x) => x.scrollWidth <= x.clientWidth,
        ),
    ),
  ).toBe(true);
  if (process.env.CLOSE_SHOTS)
    await p.screenshot({ path: process.env.CLOSE_SHOTS + "/" + name + ".png" });
};
test("Despacho y cierre · excepciones offline, revisión entre dos perfiles y acuses", async ({
  browser,
  request,
}, info) => {
  test.setTimeout(90000);
  const port = String(4900 + info.workerIndex);
  const server = spawn(
    process.execPath,
    ["--experimental-strip-types", "server/dev.ts"],
    {
      env: {
        ...process.env,
        PORT: port,
        DB_FILE: info.outputPath("closure.sqlite"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  await once(server.stdout, "data");
  const url = "http://127.0.0.1:" + port + "/";
  const a = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    b = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const A = await a.newPage(),
    B = await b.newPage();
  for (const p of [A, B])
    p.on("pageerror", (e) => console.log("page error", e.message));
  const button = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const synced = (p: Page) =>
    expect(p.locator(".sync > button")).toContainText("Sincronizado", {
      timeout: 16000,
    });
  try {
    await A.goto(url);
    await expect(
      A.getByText("Disponible sin red", { exact: true }),
    ).toHaveCount(3);
    await expect(
      A.getByRole("link", { name: "Buscar actualizaciones" }),
    ).toHaveCount(0);
    await shot(A, "inicio");
    const title = button(A, "confiApp · Actualizaciones");
    await title.click();
    await expect(
      A.getByRole("link", { name: "Buscar actualizaciones" }),
    ).toHaveAttribute("href", "/actualizar.html");
    await shot(A, "actualizaciones");
    await button(A, "Cerrar actualizaciones").click();
    await a.setOffline(true);
    await title.click();
    await expect(A.getByRole("dialog")).toContainText("Conéctate");
    await A.keyboard.press("Escape");
    await a.setOffline(false);
    await A.getByRole("navigation").getByText("Despacho").click();
    await expect(title).toHaveCount(0);
    await A.getByText("C-104", { exact: true }).click();
    await expect(A.locator("section").first()).toBeVisible();
    await shot(A, "conteo");
    await A.getByRole("navigation").getByText("Despacho").click();
    await A.getByText("C-105", { exact: true }).click();
    await A.waitForFunction(() => !!navigator.serviceWorker.controller);
    await button(A, "Confirmar despacho").click();
    await expect(button(A, "Enviar despacho")).toBeDisabled();
    await button(A, "Cerrar ventana").click();
    await A.getByLabel("Sumar").click();
    await A.getByRole("button", { name: "Reportar novedad" }).click();
    await A.getByRole("textbox", { name: "Observaciones" }).fill("Faltan dos");
    await button(A, "Reportar").click();
    await expect(A.locator("section")).toContainText("Bloqueado");
    await synced(A);
    await button(A, "Confirmar despacho").click();
    await shot(A, "01-despacho");
    await button(A, "Enviar despacho").click();
    await expect(A.getByText("Pendiente de cierre")).toBeVisible();
    await A.getByText("Novedades de despacho").click();
    await expect(A.getByText("Faltan dos")).toBeVisible();
    await expect(A.locator("section")).toContainText("Original 3");
    await button(A, "Confirmar cierre").click();
    await expect(A.locator("dialog[open]")).toContainText("Sin devoluciones");
    await button(A, "Cerrar definitivamente").click();
    await expect(A.getByText("Completada", { exact: true })).toBeVisible();
    await expect(button(A, "Devolver")).toHaveCount(0);
    await A.getByRole("navigation").getByText("Cierre").click();
    await button(A, "Completadas").click();
    await expect(A.getByText(/C-105 ·/)).toBeVisible();
    await button(A, "Pendientes").click();
    await shot(A, "02-cargas");
    await A.getByText(/C-201 ·/).click();
    await expect(A.locator("section")).toHaveCount(4);
    const rice = A.locator("section").first(),
      bar = rice.locator(".bar div");
    await expect(bar).toHaveAttribute("style", /100%/);
    await expect(rice).not.toContainText("Saldo");
    await shot(A, "03-detalle");
    await button(A, "Todas las facturas").click();
    await A.getByLabel("Factura, cliente, pedido o despacho").fill("PED-302");
    await shot(A, "04-facturas");
    await A.getByRole("button", { name: /F-302 · Comercio/ }).click();
    await expect(A.locator("section")).toHaveCount(2);
    await A.getByLabel("Producto o referencia").fill("AC-02");
    await expect(A.locator("section")).toHaveCount(1);
    await expect(A.locator("section")).toContainText("Unidad · F-302");
    await A.getByLabel("Producto o referencia").fill("");
    await A.getByLabel("Quitar factura").click();
    await B.goto(url + "#C-201");
    await expect(B.locator("section")).toHaveCount(4);
    await a.setOffline(true);
    await A.locator("section").first().getByText("Devolver").click();
    await A.getByRole("button", { name: /F-301 · Comercio/ }).click();
    await A.getByLabel("Cantidad a devolver").fill("6");
    await expect(button(A, "Guardar devolución")).toBeDisabled();
    await A.getByLabel("Cantidad a devolver").fill("2");
    await A.getByLabel("Motivo").selectOption({ index: 1 });
    await A.locator("dialog[open] input[type=file]").setInputFiles(
      "public/icon-192.png",
    );
    await expect(A.locator("dialog img")).toBeVisible();
    await shot(A, "05-devolucion");
    await button(A, "Guardar devolución").click();
    await A.getByText("Fotos generales").click();
    await A.getByLabel("Foto general").setInputFiles("public/icon-192.png");
    await expect(A.getByText(/Fotos generales · 1/)).toBeVisible();
    await A.reload();
    await expect(A.locator("section img")).toHaveJSProperty(
      "naturalWidth",
      192,
    );
    await expect(A.getByText(/Fotos generales · 1/)).toBeVisible();
    await button(A, "Editar o anular").click();
    await A.getByLabel("Cantidad a devolver").fill("3");
    await button(A, "Guardar devolución").click();
    await expect(A.locator("section .returnCount").first()).toContainText(
      "Devuelto 3",
    );
    await button(A, "Confirmar cierre").click();
    await expect(button(A, "Cerrar definitivamente")).toBeDisabled();
    await button(A, "Cerrar ventana").click();
    await a.setOffline(false);
    await synced(A);
    await expect(bar).toHaveAttribute("style", /70%/);
    await expect(rice.locator("strong")).toHaveText("3 / 10");
    await rice.locator("summary").click();
    await expect(rice.locator(".invoiceRow").first()).toContainText(
      "Devuelto 3 / 5",
    );
    await expect(rice.locator(".invoiceRow").last()).toContainText(
      "Devuelto 0 / 5",
    );
    await rice.evaluate((x) => x.scrollIntoView({ block: "center" }));
    await shot(A, "09-facturas");
    await rice.locator("summary").click();
    await expect(B.locator("section .returnCount").first()).toContainText(
      "Devuelto 3",
      {
        timeout: 18000,
      },
    );
    await B.locator("section")
      .first()
      .evaluate((x) => x.scrollIntoView({ block: "center" }));
    await shot(B, "10-parcial-360");
    await b.setOffline(true);
    for (const [p, n] of [
      [B, "4"],
      [A, "1"],
    ] as const) {
      await button(p, "Editar o anular").click();
      await p.getByLabel("Cantidad a devolver").fill(n);
      await button(p, "Guardar devolución").click();
      await expect(p.locator("section .returnCount").first()).toContainText(
        "Devuelto " + n,
      );
    }
    await synced(A);
    await b.setOffline(false);
    await expect(B.getByText(/Revisar devolución/)).toBeVisible({
      timeout: 15000,
    });
    await B.evaluate(() => window.scrollTo(0, 0));
    await shot(B, "06-conflicto");
    B.on("dialog", (d) => d.accept());
    await button(B, "Conservar servidor").click();
    await synced(B);
    await button(B, "Editar o anular").click();
    await button(B, "Anular devolución").click();
    await expect(B.locator("section .returnCount").first()).toContainText(
      "Devuelto 0",
    );
    await synced(B);
    await expect(A.locator("section .returnCount").first()).toContainText(
      "Devuelto 0",
      {
        timeout: 16000,
      },
    );
    await expect(bar).toHaveAttribute("style", /100%/);
    await a.setOffline(true);
    await button(A, "Confirmar cierre").click();
    await button(A, "Cerrar definitivamente").click();
    await expect(
      A.getByText("Pendiente de confirmación del servidor"),
    ).toBeVisible();
    await A.reload();
    await expect(A.getByText("Pendiente de cierre")).toBeVisible();
    await a.setOffline(false);
    await expect(B.getByText("Completada", { exact: true })).toBeVisible({
      timeout: 16000,
    });
    await A.goto(url + "#C-202");
    await A.reload();
    await expect(A.locator("section .returnCount").first()).toContainText(
      "Devuelto 8",
    );
    await button(A, "Con devoluciones").click();
    await expect(A.locator("section")).toHaveCount(1);
    await button(A, "Confirmar cierre").click();
    await shot(A, "07-resumen");
    const sent = A.waitForRequest(
      (req) =>
        req.url().endsWith("/dev/exchange") &&
        req.postDataJSON()?.ops?.[0]?.flow?.type === "close",
    );
    await button(A, "Cerrar definitivamente").click();
    await expect(A.getByText("Completada", { exact: true })).toBeVisible();
    await shot(A, "08-historial");
    const original = await sent;
    const ack = await (await original.response())!.json();
    expect(ack.receipts[0].accepted).toBe(true);
    const retry = await (
      await request.post(original.url(), { data: original.postDataJSON() })
    ).json();
    expect(retry.receipts).toEqual(ack.receipts);
    expect(retry.revision).toEqual(ack.revision);
    expect(retry.flow.close).toEqual(ack.flow.close);
    const send = async (
      device: string,
      seq: number,
      type: string,
      line: string,
      qty: number,
      parent = "root",
      loadId = "C-280",
    ) => {
      const actor = "Demo " + device;
      const entry = {
        id: device + seq,
        line,
        qty,
        reason: "Desecho / Merma",
        photos: [],
        note: "",
      };
      const op = {
        actor,
        device,
        seq,
        operationId: device + seq,
        loadId,
        sourceVersion: 1,
        parent,
        intent: "flow",
        flow: {
          type,
          alias: "Prueba",
          entry: type === "create" ? entry : undefined,
        },
      };
      return (
        await request.post(url + "dev/exchange", {
          data: { device, actor, loadId, ops: [op] },
        })
      ).json();
    };
    const close = () => send("Z", 12, "close", "", 0, "0", "C-299");
    expect((await close()).receipts[0].accepted).toBe(false);
    const exchange280 = async (ops: object[]) =>
      (
        await request.post(url + "dev/exchange", {
          data: { device: "L", actor: "Demo L", loadId: "C-280", ops },
        })
      ).json();
    const initial = await exchange280([]);
    const late = {
      actor: "Demo L",
      device: "L",
      loadId: "C-280",
      sourceVersion: 1,
      operationId: "late",
      seq: 1,
      key: initial.groups[0].key,
      parent: "root",
      intent: "increment",
      count: 1,
    };
    const rejected = await exchange280([late]);
    expect(rejected.receipts[0].error).toContain("Despacho ya confirmado");
    expect(rejected.conflicts).toBe(1);
    const reviewed = await exchange280([
      {
        ...late,
        operationId: "archive",
        seq: 2,
        intent: "flow",
        flow: { type: "discard", resolve: "late", alias: "L" },
      },
    ]);
    expect(reviewed.conflicts).toBe(0);
    expect(reviewed.groups).toEqual(initial.groups);
    const [first, second] = await Promise.all([
      send("A", 1, "create", "AL-100-0", 2),
      send("B", 1, "create", "AL-100-1", 1),
    ]);
    expect(first.receipts[0].accepted && second.receipts[0].accepted).toBe(
      true,
    );
    expect(
      (await send("A", 1, "create", "AL-100-0", 2)).flow.returns.length,
    ).toBe(2);
    const collision = await send("B", 2, "create", "AL-100-0", 1);
    expect(collision.receipts[0].accepted).toBe(false);
    expect((await send("A", 2, "close", "", 0, "3")).receipts[0].accepted).toBe(
      false,
    );
    const archived = await request.post(url + "dev/exchange", {
      data: { device: "Z", actor: "Demo Z", loadId: "C-202", ops: [] },
    });
    expect((await archived.json()).flow.phase).toBe("done");
    expect(
      (await send("Z", 22, "create", "1", 1, "ret-1", "C-202")).receipts[0]
        .accepted,
    ).toBe(false);
  } finally {
    await a.close();
    await b.close();
    server.kill();
    await once(server, "exit");
  }
});
