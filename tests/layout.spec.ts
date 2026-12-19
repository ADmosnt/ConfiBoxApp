import { test, expect } from "@playwright/test";
for (const width of [360, 390, 412, 768])
  test("Despacho móvil " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 844 });
    await page.goto("/");
    const row = page.locator("section").first();
    async function shot(name: string, card = false) {
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            Array.from(document.querySelectorAll("dialog[open]")).every(
              (d) => d.scrollWidth <= d.clientWidth,
            ),
        ),
      ).toBe(true);
      const dir = process.env.CAPTURES;
      if (dir) {
        const path = dir + "/" + width + "/" + name + ".png";
        if (card) {
          await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
          await row.screenshot({ path });
        } else await page.screenshot({ path });
      }
    }
    await expect(page.getByText("0 / 4")).toBeVisible();
    await shot("01-inicio");
    await page.getByRole("navigation").getByText("Despacho").click();
    await expect(page.getByText("0 / 4")).toBeVisible();
    await shot("02-cargas");
    await page.getByText("C-104").click();
    await expect(row).toContainText("Sin contar");
    await page.getByLabel("Vista detallada").click();
    await shot("03-despacho");
    await shot("04-pendiente", true);
    await row.getByRole("button", { name: "Reportar novedad" }).click();
    await page.getByRole("button", { name: "Cerrar" }).click();
    await expect(row).toContainText("Sin contar");
    for (let i = 0; i < 4; i++) await row.getByLabel("Sumar").click();
    await expect(row).toContainText("4 / 10");
    await shot("05-parcial", true);
    await row.locator("summary").click();
    await shot("07-facturas", true);
    await row.getByRole("button", { name: "Reportar novedad" }).click();
    await page
      .getByLabel("Observaciones")
      .fill("Se encontraron cuatro bultos en el área de preparación.");
    await shot("08-novedad");
    await page.getByRole("button", { name: "Cancelar" }).click();
    await row.locator("summary").click();
    await row.getByText("Marcar completo").click();
    await expect(row).toContainText("10 / 10");
    await shot("06-completo", true);
    await page.getByRole("button", { name: "Completos", exact: true }).click();
    await expect(page.locator("section")).toHaveCount(1);
    await page.getByText("Todos").click();
    await page.getByRole("button", { name: /Unidades/ }).click();
    await expect(row).toContainText("Unidad individual");
    await row.getByRole("button", { name: "Reportar novedad" }).click();
    await row.getByText("Registrar cero").click();
    await expect(row).toContainText("Parcial");
    await page.reload();
    await expect(row).toContainText("10 / 10");
  });
