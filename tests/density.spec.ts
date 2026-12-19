import { test, expect } from "@playwright/test";
for (const width of [360, 390])
  test("Densidad " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#C-180");
    const rows = page.locator("section"),
      first = rows.first();
    await expect(rows).toHaveCount(80);
    await page.evaluate(() => document.fonts.ready);
    async function measure(mode: string) {
      const stats = await rows.evaluateAll((nodes) => ({
        mean: Math.round(
          nodes.reduce((n, x) => n + x.clientHeight, 0) / nodes.length,
        ),
        width: document.documentElement.scrollWidth,
        targets: [
          ...document.querySelectorAll("section button,summary"),
        ].filter(
          (x) =>
            x.getClientRects().length && x.getBoundingClientRect().height < 48,
        ).length,
      }));
      expect(stats.width).toBe(width);
      expect(stats.targets).toBe(0);
      console.log(width, mode, stats.mean);
      if (process.env.COMPARE) {
        await page.evaluate(() => scrollTo(0, 219));
        await page.screenshot({
          path: process.env.COMPARE + "/" + width + "-" + mode + ".png",
        });
        await page.evaluate(() => scrollTo(0, 0));
      }
      return stats.mean;
    }
    await expect(first).toHaveClass(/compact/);
    const small = await measure("compacta");
    await page.getByLabel("Vista detallada").click();
    const large = await measure("detallada");
    expect(small).toBeLessThan(large * 0.65);
    await page.reload();
    await expect(first.locator(".metrics")).toBeVisible();
    await page.getByLabel("Vista compacta").click();
    await page.getByLabel("Ocultar completos").click();
    await expect(rows).toHaveCount(70);
    await page.getByLabel("Ordenar productos").selectOption("name");
    await expect(first).toContainText("Aceite");
    await page.getByLabel("Ordenar productos").selectOption("code");
    await expect(first).toContainText("AL-100");
    await rows.nth(40).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(page.locator(".sticky")).toBeInViewport();
    const y = await page.evaluate(() => scrollY);
    await page.getByRole("navigation").getByText("Inicio").click();
    await page.getByText("C-180").click();
    await expect(rows).toHaveCount(70);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(y, 0);
  });
test("Teclado, ráfaga y deshacer transaccional", async ({ page }) => {
  await page.goto("/#C-180");
  const row = page.locator("section").first();
  await row.getByLabel(/Editar cantidad/).click();
  const input = row.getByLabel("Cantidad contada");
  for (const value of ["13", "-1", "0.5", "2,5"]) {
    await input.fill(value);
    await expect(page.getByRole("button", { name: "Guardar" })).toBeDisabled();
  }
  await input.fill("4");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(row).toContainText("4 / 12");
  await page.reload();
  await expect(row).toContainText("4 / 12");
  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Deshacer último conteo").click();
  await expect(row).toContainText("Sin contar");
  const start = Date.now();
  await row.getByLabel("Sumar").evaluate((el) => {
    for (let i = 0; i < 10; i++) (el as HTMLButtonElement).click();
  });
  await expect(row).toContainText("10 / 12");
  console.log("10 pulsaciones, ms", Date.now() - start);
  await page.getByLabel("Deshacer último conteo").click();
  await expect(row).toContainText("9 / 12");
  await row.getByRole("button", { name: "Reportar novedad" }).click();
  await page.getByRole("button", { name: "Reportar", exact: true }).click();
  await expect(row).toContainText("Bloqueado");
  await expect(page.getByLabel("Deshacer último conteo")).toBeDisabled();
});
