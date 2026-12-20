import { test, expect, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
test("Dos dispositivos · servidor compartido, reinicio y acuse perdido", async ({
  browser,
}, info) => {
  test.setTimeout(90000);
  const port = String(4300 + info.workerIndex);
  const url = "http://127.0.0.1:" + port + "/#C-104";
  async function launch() {
    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", "server/dev.ts"],
      {
        env: {
          ...process.env,
          PORT: port,
          DB_FILE: info.outputPath("shared.sqlite"),
        },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("Servidor no iniciado");
      }),
    ]);
    return child;
  }
  let server = await launch();
  const stop = async () => {
    server.kill();
    await once(server, "exit");
  };
  const a = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    b = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const A = await a.newPage(),
    B = await b.newPage();
  const row = (p: Page, i = 0) => p.locator("section").nth(i);
  const plus = (p: Page, i = 0) => row(p, i).getByLabel("Sumar").click();
  const indicator = (p: Page) => p.locator(".sync > button");
  const shot = async (p: Page, name: string) => {
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  };
  try {
    for (const p of [A, B]) {
      p.on("pageerror", (e) => console.log(e.message));
      await p.goto(url);
      await expect(row(p)).toContainText("Arroz blanco");
    }
    await plus(A);
    await plus(B, 1);
    await expect(row(A, 1)).toContainText("1 / 2", { timeout: 16000 });
    await expect(row(B)).toContainText("1 / 10", { timeout: 16000 });
    await expect(A.locator(".sync > small")).toContainText(
      /Almacenista .+, Almacenista/,
    );
    await shot(A, "despacho");
    await indicator(A).click();
    await A.getByLabel("Asignación voluntaria").selectOption("AR-01");
    await expect(indicator(A)).toContainText("Sincronizado");
    await shot(A, "panel");
    await A.getByText("Cerrar panel").click();
    await a.setOffline(true);
    await plus(A);
    await plus(B, 1);
    await expect(indicator(B)).toContainText("pendiente");
    await expect(indicator(B)).toContainText("Sincronizado", {
      timeout: 12000,
    });
    await a.setOffline(false);
    await expect(row(B)).toContainText("2 / 10", { timeout: 16000 });
    await expect(row(A, 1)).toContainText("2 / 2");
    await a.setOffline(true);
    await plus(A);
    await plus(B);
    await expect(indicator(B)).toContainText("pendiente");
    await expect(indicator(B)).toContainText("Sincronizado", {
      timeout: 12000,
    });
    await a.setOffline(false);
    await expect(indicator(A)).toContainText("Conflicto", { timeout: 12000 });
    await indicator(A).click();
    await expect(row(A)).toContainText("Requiere revisión");
    const refresh = A.getByRole("button", {
      name: "Actualizar datos del servidor",
    });
    await expect(refresh).toBeEnabled();
    await refresh.click();
    await expect(A.getByText(/Consulta completada/)).toBeVisible();
    await expect(A.getByText(/Por enviar · 0.*En conflicto · 1/)).toBeVisible();
    const label = A.locator(".sync dialog > b");
    await label.evaluate((el) =>
      new MutationObserver(() =>
        el.setAttribute("data-changed", "yes"),
      ).observe(el, { subtree: true, childList: true, characterData: true }),
    );
    await A.waitForResponse(
      (r) =>
        r.url().endsWith("/dev/exchange") &&
        r.request().postDataJSON().loadId === "C-104",
    );
    await expect(label).not.toHaveAttribute("data-changed", "yes");
    await A.getByText("Hacer un reconteo físico").click();
    await A.getByLabel("Total físico").fill("11");
    await expect(A.getByText("Introduce un entero de 0 a 10")).toBeDisabled();
    await A.getByText("Conservar el conteo del servidor").click();
    await expect(A.getByText("Confirmar total · 3")).toBeEnabled();
    await A.getByText(/Sumar mi aporte/).click();
    await shot(A, "conflicto");
    await A.getByText("Confirmar total · 4").click();
    await expect(
      A.getByText("Decisión confirmada por el servidor."),
    ).toBeVisible();
    await expect(indicator(A)).toContainText("Sincronizado");
    await expect(row(B)).toContainText("4 / 10", { timeout: 12000 });
    await A.getByText("Cerrar panel").click();
    await row(B, 1).getByLabel("Restar").click();
    await expect(indicator(B)).toContainText("pendiente");
    await expect(indicator(B)).toContainText("Sincronizado", {
      timeout: 12000,
    });
    let lost = false;
    await B.route("**/dev/exchange", async (route) => {
      if (
        route
          .request()
          .postDataJSON()
          .ops.some((o: { intent: string }) => o.intent === "report")
      ) {
        await route.fetch();
        lost = true;
        await route.abort();
      } else await route.continue();
    });
    await row(B, 1).getByRole("button", { name: "Reportar novedad" }).click();
    await B.locator("dialog[open] input[type=file]").setInputFiles(
      "public/icon-192.png",
    );
    await B.getByRole("button", { name: "Reportar", exact: true }).click();
    await expect.poll(() => lost, { timeout: 12000 }).toBe(true);
    await stop();
    await B.unroute("**/dev/exchange");
    server = await launch();
    await expect(indicator(B)).toContainText("Sincronizado", {
      timeout: 15000,
    });
    await expect(row(A, 1).locator("aside img")).toHaveJSProperty(
      "naturalWidth",
      192,
      { timeout: 15000 },
    );
    await expect(row(A, 1).getByLabel("Sumar")).toBeDisabled();
    await expect(row(B)).toContainText("4 / 10");
  } finally {
    await a.close();
    await b.close();
    await stop();
  }
});

test("Contrato · correcciones concurrentes, novedad, compensación y versión de origen", async ({
  request,
}, info) => {
  const port = String(4500 + info.workerIndex);
  async function launch(v2 = false) {
    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", "server/dev.ts"],
      {
        env: {
          ...process.env,
          PORT: port,
          DB_FILE: info.outputPath("protocol.sqlite"),
          DEMO_SOURCE_V2: v2 ? "1" : "0",
        },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    await once(child.stdout, "data");
    return async () => {
      child.kill();
      await once(child, "exit");
    };
  }
  let stop = await launch();
  try {
    let key = JSON.stringify(["AR-01", "Bultos", 6]);
    async function send(
      device: string,
      intent: string,
      parent: string,
      count: number,
      seq: number,
      decision?: { choice: string; ids: string[] },
    ) {
      const actor = "Demo " + device;
      const op = {
        actor,
        device,
        seq,
        key,
        decision,
        operationId: device + seq,
        loadId: "C-104",
        intent,
        parent,
        count,
        sourceVersion: 1,
        report:
          intent === "report"
            ? { reason: "Producto dañado", note: "Prueba" }
            : undefined,
      };
      const response = await request.post(
        "http://127.0.0.1:" + port + "/dev/exchange",
        { data: { actor, device, loadId: "C-104", ops: [op] } },
      );
      expect(response.ok()).toBe(true);
      return response.json();
    }
    const first = await send("A", "set", "root", 5, 1);
    expect(first.revision).toBe(1);
    expect((await send("A", "set", "root", 5, 1)).revision).toBe(1);
    const second = await send("B", "set", "root", 8, 1);
    expect(second.receipts[0].accepted).toBe(false);
    expect(second.groups[0].count).toBe(5);
    expect((await send("A", "complete", "A1", 10, 2)).groups[0].count).toBe(10);
    expect((await send("A", "undo", "A2", 5, 3)).groups[0].count).toBe(5);
    expect((await send("A", "report", "A3", 5, 4)).receipts[0].accepted).toBe(
      true,
    );
    expect(
      (await send("B", "increment", "A3", 6, 2)).receipts[0].error,
    ).toContain("bloqueado");
    const rice = key;
    key = JSON.stringify(["CF-03", "Unidades", 1]);
    await send("A", "set", "root", 2, 10);
    await send("B", "increment", "root", 1, 10);
    const keep = { choice: "keep", ids: ["B10"] };
    expect(
      (await send("B", "resolve", "A10", 2, 11, keep)).receipts[0].accepted,
    ).toBe(true);
    await send("A", "set", "A10", 5, 11);
    const recount = { choice: "recount", ids: ["A11"] };
    expect(
      (await send("A", "resolve", "A10", 4, 12, recount)).receipts[0].accepted,
    ).toBe(false);
    expect(
      (await send("A", "resolve", "B11", 4, 13, recount)).receipts[0].accepted,
    ).toBe(true);
    expect(
      (await send("A", "resolve", "B11", 4, 13, recount)).receipts[0].accepted,
    ).toBe(true);
    expect(
      (await send("A", "resolve", "A13", 6, 14, recount)).receipts[0].accepted,
    ).toBe(false);
    key = rice;
    await stop();
    stop = await launch(true);
    const changed = await send("B", "increment", "A4", 6, 3);
    expect(changed.source.revision).toBe(2);
    expect(changed.groups[0].count).toBe(5);
    expect(changed.receipts[0].error).toContain("origen");
  } finally {
    await stop();
  }
});
