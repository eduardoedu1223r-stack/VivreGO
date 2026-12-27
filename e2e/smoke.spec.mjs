import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("VivreGO E2E Smoke & Accessibility", () => {
  let jsErrors = [];

  test.beforeEach(({ page }) => {
    jsErrors = [];
    page.on("pageerror", (err) => jsErrors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") jsErrors.push(`console.error: ${msg.text()}`);
    });
  });

  test.afterEach(() => {
    expect(jsErrors, `Errores JS en navegador: ${jsErrors.join(" | ")}`).toEqual([]);
  });

  test("Portada, acceso a /liga-super/ y cambio de formato", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("home-summary")).toBeVisible();

    await page.goto("/liga-super/");
    await expect(page.locator("#grid .row").first()).toBeVisible();
    await page.selectOption("#rfmt", "ultra");
    await expect(page.locator("#rk-desc")).toContainText("2500");
  });

  test("Equipos recomendados carga y filtra por liga", async ({ page }) => {
    await page.goto("/equipos/");
    await expect(page.locator("h1")).toContainText("Equipos PvP recomendados");
    await expect(page.locator('[role="group"]')).toBeVisible();
    await expect(page.locator(".eq-card, article").first()).toBeVisible();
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
    await expect(page.getByTestId("type-calc-results")).toContainText("Doble resistencia (inmunidad clásica)");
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

  test("Auditoría de accesibilidad (axe): bloquea critical/serious y registra moderate", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const rutas = [
      "/", "/liga-super/", "/calculadora-iv/", "/analizador-equipos/",
      "/calculadora-tipos/", "/calendario-eventos/", "/movimientos/",
      "/movimientos/hydro-cannon/", "/cambios-temporada/", "/guias/",
      "/equipos/", "/pokemon/azumarill/",
    ];
    const moderadas = [];
    for (const route of rutas) {
      await page.goto(route);
      const results = await new AxeBuilder({ page }).analyze();
      const bad = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(bad, `Violaciones axe en ${route}: ${JSON.stringify(bad)}`).toEqual([]);
      for (const v of results.violations.filter((item) => item.impact === "moderate")) {
        moderadas.push({
          project: testInfo.project.name,
          route,
          id: v.id,
          nodes: v.nodes.length,
          help: v.help,
          targets: v.nodes.map((n) => n.target),
          html: v.nodes.map((n) => n.html.slice(0, 120)),
        });
      }
    }
    if (moderadas.length > 0) {
      console.warn(`[axe-moderate][${testInfo.project.name}] ${moderadas.length} advertencia(s):`, JSON.stringify(moderadas));
    }
  });

  test("Navegación por teclado y gestión de foco en modal de configuración IV", async ({ page }) => {
    await page.goto("/calculadora-iv/");
    const openBtn = page.locator("[data-open-iv-modal='1']");
    await expect(openBtn).toBeVisible();
    await openBtn.focus();
    await page.keyboard.press("Enter");

    const modal = page.locator("#iv-settings-modal");
    await expect(modal).toBeVisible();
    const focusInsideOpen = await page.evaluate(() => {
      const dlg = document.getElementById("iv-settings-modal");
      return Boolean(dlg && dlg.contains(document.activeElement));
    });
    expect(focusInsideOpen).toBe(true);

    await page.keyboard.press("Tab");
    const focusInsideAfterTab = await page.evaluate(() => {
      const dlg = document.getElementById("iv-settings-modal");
      return Boolean(dlg && dlg.contains(document.activeElement));
    });
    expect(focusInsideAfterTab).toBe(true);

    await page.keyboard.press("Escape");
    await expect(modal).not.toBeVisible();
    const returnedToTrigger = await page.evaluate(() => {
      const active = document.activeElement;
      return Boolean(active && active.getAttribute("data-open-iv-modal") === "1");
    });
    expect(returnedToTrigger).toBe(true);
  });

  test("Sin desbordamiento horizontal y tablas contenidas en escritorio y móvil", async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const rutas = [
      "/", "/liga-super/", "/calculadora-iv/", "/analizador-equipos/",
      "/calculadora-tipos/", "/calendario-eventos/", "/movimientos/",
      "/movimientos/hydro-cannon/", "/cambios-temporada/", "/guias/",
      "/equipos/", "/pokemon/azumarill/",
    ];
    for (const route of rutas) {
      await page.goto(route);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const vw = window.innerWidth;
        const overflowingTables = Array.from(document.querySelectorAll("table"))
          .filter((tbl) => {
            const rect = tbl.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return false;
            const scroller = tbl.closest(".tw, .tp-matrix-scroll, [style*='overflow-x']");
            if (scroller) {
              return scroller.getBoundingClientRect().right > vw + 1;
            }
            return rect.right > vw + 1;
          })
          .map((tbl) => tbl.id || tbl.className || "table");
        return { scrollWidth: doc.scrollWidth, innerWidth: vw, overflowingTables };
      });
      expect(
        metrics.scrollWidth,
        `Desbordamiento horizontal en ${route} (${testInfo.project.name}): scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
      ).toBeLessThanOrEqual(metrics.innerWidth + 1);
      expect(
        metrics.overflowingTables,
        `Tablas desbordadas sin contenedor scroll en ${route} (${testInfo.project.name})`
      ).toEqual([]);
    }
  });
});