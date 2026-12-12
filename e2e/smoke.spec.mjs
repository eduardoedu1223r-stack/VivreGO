import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("VivreGO E2E Smoke & Accessibility", () => {
  test("Portada, acceso a /liga-super/ y cambio de formato", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("home-summary")).toBeVisible();

    await page.goto("/liga-super/");
    await expect(page.locator("#grid .row").first()).toBeVisible();
    await page.selectOption("#rfmt", "ultra");
    await expect(page.locator("#rk-desc")).toContainText("2500");
  });

  test("Calendario de eventos y catálogo de movimientos", async ({ page }) => {
    await page.goto("/calendario-eventos/");
    await expect(page.locator("#view-calendario")).toBeVisible();

    await page.goto("/movimientos/");
    await expect(page.locator("h1")).toContainText("Movimientos PvP");
  });

  test("Calculadora de Tipos Bento sin <img> de sprites y cálculo real", async ({ page }) => {
    await page.goto("/calculadora-tipos/");
    await expect(page.getByTestId("type-calc-controls")).toBeVisible();
    await expect(page.getByTestId("type-calc-results")).toBeVisible();
    await expect(page.getByTestId("type-matrix-table")).toBeVisible();
    await expect(page.locator("#view-tipos img")).toHaveCount(0);

    await page.selectOption("#ty1", "fire");
    await page.selectOption("#ty2", "flying");
    await expect(page.getByTestId("type-calc-results")).toContainText("Doble Debilidad");
    await expect(page.getByTestId("type-calc-results")).toContainText("Inmunidad en GO");
  });

  test("Calculadora IV realiza cálculo real", async ({ page }) => {
    await page.goto("/calculadora-iv/");
    await page.fill("#dq", "Azumarill");
    await page.locator("#dres .ac-item").first().click();
    await expect(page.locator("#ivr")).toContainText("Liga Super");
  });

  test("Analizador de Equipos selecciona 3 Pokémon y abre enlace compartido", async ({ page }) => {
    await page.goto("/analizador-equipos/");
    for (const [slot, name] of [[0, "Altaria"], [1, "Azumarill"], [2, "Registeel"]]) {
      await page.fill(`#t${slot}`, name);
      await page.locator(`#tl${slot} .ac-item`).first().click();
    }
    await expect(page.locator("#res")).toContainText("Cobertura ofensiva");
    const shareUrl = await page.evaluate(() => buildTeamShareUrl());
    expect(shareUrl).toContain("team=");
    await page.goto(new URL(shareUrl).pathname + new URL(shareUrl).search);
    await expect(page.locator("#res")).toContainText("Cobertura ofensiva");
  });

  test("Buscador global bajo demanda encuentra Pokémon y movimiento", async ({ page }) => {
    await page.goto("/");
    const gs = page.getByTestId("global-search-input");
    await gs.focus();
    await gs.fill("Azumarill");
    await expect(page.getByTestId("global-search-results")).toContainText("Azumarill");

    await gs.fill("Hydro Cannon");
    await expect(page.getByTestId("global-search-results")).toContainText("Hidrocañón");
  });

  test("Auditoría de accesibilidad (axe) sin violaciones critical/serious", async ({ page }) => {
    for (const route of ["/", "/liga-super/", "/calculadora-iv/", "/analizador-equipos/", "/calculadora-tipos/", "/calendario-eventos/", "/movimientos/", "/cambios-temporada/", "/guias/"]) {
      await page.goto(route);
      const results = await new AxeBuilder({ page }).analyze();
      const bad = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(bad, `Violaciones axe en ${route}: ${JSON.stringify(bad)}`).toEqual([]);
    }
  });
});
