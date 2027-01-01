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
      "/comparador/?a=azumarill&b=clodsire",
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
      "/comparador/?a=azumarill&b=clodsire",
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

  test("Comparador: personalizar movimientos, aviso estático, intercambio A↔B y enlace compartido", async ({ page, context }) => {
    await page.goto("/comparador/?a=azumarill&b=clodsire&league=super");
    await expect(page.locator("#cmp-a")).toHaveValue("Azumarill");
    await expect(page.locator("#cmp-b")).toHaveValue("Clodsire");
    await expect(page.locator(".cmp-card")).toHaveCount(2);
    await expect(page.locator(".cmp-custom-note")).toHaveCount(0);

    // Guardar movimientos recomendados originales
    const recAFast = await page.locator("#cmp-a-f").inputValue();
    const recBC1 = await page.locator("#cmp-b-c1").inputValue();

    // Seleccionar otro movimiento rápido en A
    const altAFast = await page.locator("#cmp-a-f option").evaluateAll((opts, cur) => {
      const hit = opts.find((o) => o.value && o.value !== cur);
      return hit ? hit.value : "";
    }, recAFast);
    expect(altAFast).not.toBe("");
    await page.selectOption("#cmp-a-f", altAFast);
    await expect(page.locator(".cmp-custom-note")).toBeVisible();
    await expect(page.locator(".cmp-custom-note")).toContainText("no se han recalculado con tus ataques personalizados");
    await expect(page.locator("#cmp-a-f")).toHaveValue(altAFast);

    // Seleccionar otro movimiento cargado en B
    const altBC1 = await page.locator("#cmp-b-c1 option").evaluateAll((opts, cur) => {
      const hit = opts.find((o) => o.value && o.value !== cur);
      return hit ? hit.value : "";
    }, recBC1);
    expect(altBC1).not.toBe("");
    await page.selectOption("#cmp-b-c1", altBC1);
    await expect(page.locator("#cmp-b-c1")).toHaveValue(altBC1);

    // Intercambio A ↔ B: los movimientos personalizados deben seguir al Pokémon
    await page.click("#cmp-swap");
    await expect(page.locator("#cmp-a")).toHaveValue("Clodsire");
    await expect(page.locator("#cmp-b")).toHaveValue("Azumarill");
    await expect(page.locator("#cmp-a-c1")).toHaveValue(altBC1);
    await expect(page.locator("#cmp-b-f")).toHaveValue(altAFast);
    await expect(page.locator(".cmp-custom-note")).toBeVisible();

    // Volver a intercambiar y comprobar coherencia
    await page.click("#cmp-swap");
    await expect(page.locator("#cmp-a")).toHaveValue("Azumarill");
    await expect(page.locator("#cmp-b")).toHaveValue("Clodsire");
    await expect(page.locator("#cmp-a-f")).toHaveValue(altAFast);
    await expect(page.locator("#cmp-b-c1")).toHaveValue(altBC1);

    // Restaurar movimientos recomendados -> desaparece el aviso
    await page.selectOption("#cmp-a-f", recAFast);
    await expect(page.locator(".cmp-custom-note")).toBeVisible();
    await page.selectOption("#cmp-b-c1", recBC1);
    await expect(page.locator(".cmp-custom-note")).toHaveCount(0);

    // Enlace compartido: verificar restauración de A, B y liga en página nueva
    await page.selectOption("#cmp-league", "ultra");
    await expect(page).toHaveURL(/league=ultra/);
    const sharedUrl = page.url();
    const page2 = await context.newPage();
    try {
      await page2.goto(sharedUrl);
      await expect(page2.locator("#cmp-league")).toHaveValue("ultra");
      await expect(page2.locator("#cmp-a")).toHaveValue("Azumarill");
      await expect(page2.locator("#cmp-b")).toHaveValue("Clodsire");
      await expect(page2.locator(".cmp-card")).toHaveCount(2);
    } finally {
      await page2.close();
    }
  });

  test("Jerarquía semántica de encabezados sin saltos en vistas principales y comparador", async ({ page }) => {
    for (const route of ["/", "/comparador/?a=azumarill&b=clodsire", "/calculadora-iv/"]) {
      await page.goto(route);
      if (route.startsWith("/comparador/")) {
        await expect(page.locator(".cmp-card").first()).toBeVisible();
      }
      const check = await page.evaluate(() => {
        const hs = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"))
          .filter((el) => {
            const st = window.getComputedStyle(el);
            return el.offsetParent !== null && st.display !== "none" && st.visibility !== "hidden";
          })
          .map((el) => Number(el.tagName[1]));
        const jumps = [];
        for (let i = 1; i < hs.length; i++) {
          if (hs[i] > hs[i - 1] + 1) jumps.push([hs[i - 1], hs[i]]);
        }
        return { h1Count: hs.filter((n) => n === 1).length, first: hs[0], jumps, hs };
      });
      expect(check.h1Count, `Debe haber exactamente 1 h1 visible en ${route}`).toBe(1);
      expect(check.first, `El primer encabezado debe ser h1 en ${route}`).toBe(1);
      expect(check.jumps, `Saltos de encabezado en ${route}: ${JSON.stringify(check.hs)}`).toEqual([]);
    }
  });
});