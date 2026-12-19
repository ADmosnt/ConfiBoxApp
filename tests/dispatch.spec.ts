import { test, expect } from "@playwright/test";
test("conteo rápido, reporte y evidencia recuperados", async ({
  page,
  context,
}) => {
  await page.goto("/#C-104");
  const row = page.locator("section").first();
  await row.locator("summary").click();
  await expect(row.getByText(/F-302/)).toContainText("5 bultos");
  await row.getByLabel("Sumar").evaluate((b) => {
    for (let i = 0; i < 5; i++) (b as HTMLButtonElement).click();
  });
  await expect(row).toContainText("5 / 10");
  await context.setOffline(true);
  await row.getByRole("button", { name: "Reportar novedad" }).click();
  await page.getByLabel("Observaciones").fill("Prueba local");
  await page.locator("[type=file]").setInputFiles({
    name: "demo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByRole("button", { name: "Reportar", exact: true }).click();
  await expect(row).toContainText("Reporte pendiente");
  await context.setOffline(false);
  await page.reload();
  await expect(row).toContainText("Prueba local");
  await expect(row).toContainText("5 / 10");
  await expect(row.getByLabel("Sumar")).toBeDisabled();
  await expect(row.locator("img")).toHaveJSProperty("naturalWidth", 1);
});

test("una pestaña antigua no pisa el conteo y el exceso se bloquea", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto("/#C-104");
    await expect(tab.getByText("Sin cambios")).toBeVisible();
  }
  await page
    .getByLabel("Sumar")
    .first()
    .evaluate((el) => {
      for (let i = 0; i < 14; i++) (el as HTMLButtonElement).click();
    });
  await expect(page.getByText("10 / 10 bultos")).toBeVisible();
  await other.getByLabel("Sumar").first().click();
  await expect(other.getByRole("alert")).toContainText("La carga cambió");
  await other.reload();
  await expect(other.getByText("10 / 10 bultos")).toBeVisible();
});
