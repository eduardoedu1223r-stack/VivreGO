import { test, expect } from "@playwright/test";

test.describe("Glosario PvP — búsqueda, filtros y teclado", () => {
  test("Búsqueda, filtros, Tab trap, Escape y retorno de foco", async ({ page }) => {
    await page.goto("/");

    const moreSummary = page.locator("details.nav-more > summary");
    await moreSummary.click();

    const fab = page.locator("#glosario-fab");
    await expect(fab).toBeVisible();
    await fab.focus();
    await page.keyboard.press("Enter");

    const backdrop = page.locator("#glosario-backdrop");
    const panel = page.locator("#glosario-panel");
    const input = page.locator("#glosario-q");
    const list = page.locator("#glosario-list");

    await expect(backdrop).toBeVisible();
    await expect(panel).toBeVisible();
    await expect(input).toBeFocused();

    // Búsqueda
    await input.fill("CMP");
    await expect(list).toContainText("CMP");

    // Limpiar y probar filtro por categoría (segundo chip)
    await input.fill("");
    const chips = page.locator("[data-glo-cat]");
    const chipCount = await chips.count();
    expect(chipCount).toBeGreaterThan(1);
    await chips.nth(1).click();
    await expect(chips.nth(1)).toHaveClass(/is-active/);

    // Verificar que Tab y Shift+Tab no escapan de #glosario-panel
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const p = document.getElementById("glosario-panel");
        return Boolean(p && p.contains(document.activeElement));
      });
      expect(inside, `El foco salió del glosario en Tab #${i + 1}`).toBe(true);
    }

    await input.focus();
    await page.keyboard.press("Shift+Tab");
    const insideShift = await page.evaluate(() => {
      const p = document.getElementById("glosario-panel");
      return Boolean(p && p.contains(document.activeElement));
    });
    expect(insideShift, "El foco salió del glosario con Shift+Tab").toBe(true);

    // Cerrar con Escape y verificar retorno de foco
    await page.keyboard.press("Escape");
    await expect(backdrop).toBeHidden();
    const returnedFocus = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return false;
      return el.id === "glosario-fab" || (el.tagName === "SUMMARY" && Boolean(el.closest("details.nav-more")));
    });
    expect(returnedFocus).toBe(true);
  });
});