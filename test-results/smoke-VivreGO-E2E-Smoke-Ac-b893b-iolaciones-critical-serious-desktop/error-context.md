# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.mjs >> VivreGO E2E Smoke & Accessibility >> Auditoría de accesibilidad (axe) sin violaciones critical/serious
- Location: e2e\smoke.spec.mjs:67:3

# Error details

```
Error: Violaciones axe en /: [{"id":"aria-allowed-attr","impact":"critical","tags":["cat.aria","wcag2a","wcag412","EN-301-549","EN-9.4.1.2","RGAAv4","RGAA-7.1.1"],"description":"Ensure an element's role supports its ARIA attributes","help":"Elements must only use supported ARIA attributes","helpUrl":"https://dequeuniversity.com/rules/axe/4.14/aria-allowed-attr?application=playwright","nodes":[{"any":[],"all":[{"id":"aria-allowed-attr","data":{"messageKey":"singular","values":["aria-expanded=\"false\""]},"relatedNodes":[],"impact":"critical","message":"ARIA attribute is not allowed: aria-expanded=\"false\""}],"none":[],"impact":"critical","html":"<input type=\"search\" id=\"global-search\" class=\"gsearch-inp\" placeholder=\"Buscar Pokémon, ataques, guías…\" aria-label=\"Buscador global de VivreGO\" aria-autocomplete=\"list\" aria-controls=\"global-search-list\" aria-expanded=\"false\" autocomplete=\"off\" data-testid=\"global-search-input\">","target":["#global-search"],"failureSummary":"Fix all of the following:\n  ARIA attribute is not allowed: aria-expanded=\"false\""}]},{"id":"color-contrast","impact":"serious","tags":["cat.color","wcag2aa","wcag143","TTv5","TT13.c","EN-301-549","EN-9.1.4.3","ACT","RGAAv4","RGAA-3.2.1"],"description":"Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds","help":"Elements must meet minimum color contrast ratio thresholds","helpUrl":"https://dequeuniversity.com/rules/axe/4.14/color-contrast?application=playwright","nodes":[{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"12.0pt (16px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<a href=\"#inicio\" data-nav=\"inicio\" aria-current=\"page\">Inicio</a>","target":["a[data-nav=\"inicio\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Temporada</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Temporada</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"0\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"0\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#d5e3eb","contrastRatio":3.76,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Evento</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 3.76 (foreground color: #1f6fd1, background color: #d5e3eb, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Evento</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 3.76 (foreground color: #1f6fd1, background color: #d5e3eb, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"8\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"8\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1b7a46","bgColor":"#d5e4db","contrastRatio":4.06,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Día de la Comunidad</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.06 (foreground color: #1b7a46, background color: #d5e4db, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Día de la Comunidad</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.06 (foreground color: #1b7a46, background color: #d5e4db, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e6e2d2","contrastRatio":2.8,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-shiny"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-shiny"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"9\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"9\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#c8323b","bgColor":"#e9dcd9","contrastRatio":3.95,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Incursiones</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 3.95 (foreground color: #c8323b, background color: #e9dcd9, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Incursiones</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 3.95 (foreground color: #c8323b, background color: #e9dcd9, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e6e2d2","contrastRatio":2.8,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-shiny"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-shiny"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"14\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"14\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"10.8pt (14.4px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<a href=\"/movimientos/\">Movimientos PvP</a>","target":[".wrap > a[href$=\"movimientos/\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"10.8pt (14.4px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<a href=\"/guias/\">Guías</a>","target":[".wrap > a[href$=\"guias/\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"10.8pt (14.4px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<summary>Licencia de PvPoke (MIT)</summary>","target":[".wrap > details > summary"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}]}]

expect(received).toEqual(expected) // deep equality

- Expected  -   1
+ Received  + 756

- Array []
+ Array [
+   Object {
+     "description": "Ensure an element's role supports its ARIA attributes",
+     "help": "Elements must only use supported ARIA attributes",
+     "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/aria-allowed-attr?application=playwright",
+     "id": "aria-allowed-attr",
+     "impact": "critical",
+     "nodes": Array [
+       Object {
+         "all": Array [
+           Object {
+             "data": Object {
+               "messageKey": "singular",
+               "values": Array [
+                 "aria-expanded=\"false\"",
+               ],
+             },
+             "id": "aria-allowed-attr",
+             "impact": "critical",
+             "message": "ARIA attribute is not allowed: aria-expanded=\"false\"",
+             "relatedNodes": Array [],
+           },
+         ],
+         "any": Array [],
+         "failureSummary": "Fix all of the following:
+   ARIA attribute is not allowed: aria-expanded=\"false\"",
+         "html": "<input type=\"search\" id=\"global-search\" class=\"gsearch-inp\" placeholder=\"Buscar Pokémon, ataques, guías…\" aria-label=\"Buscador global de VivreGO\" aria-autocomplete=\"list\" aria-controls=\"global-search-list\" aria-expanded=\"false\" autocomplete=\"off\" data-testid=\"global-search-input\">",
+         "impact": "critical",
+         "none": Array [],
+         "target": Array [
+           "#global-search",
+         ],
+       },
+     ],
+     "tags": Array [
+       "cat.aria",
+       "wcag2a",
+       "wcag412",
+       "EN-301-549",
+       "EN-9.4.1.2",
+       "RGAAv4",
+       "RGAA-7.1.1",
+     ],
+   },
+   Object {
+     "description": "Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds",
+     "help": "Elements must meet minimum color contrast ratio thresholds",
+     "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/color-contrast?application=playwright",
+     "id": "color-contrast",
+     "impact": "serious",
+     "nodes": Array [
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "12.0pt (16px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<a href=\"#inicio\" data-nav=\"inicio\" aria-current=\"page\">Inicio</a>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           "a[data-nav=\"inicio\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e7e4d6",
+               "contrastRatio": 2.85,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.9pt (11.84px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-cat\">Temporada</span>",
+                 "target": Array [
+                   ".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-cat",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-cat\">Temporada</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-cat",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e7e4d6",
+               "contrastRatio": 2.85,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.8pt (11.68px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+                 "target": Array [
+                   ".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "9.6pt (12.8px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"0\">Detalles →</button>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog-foot > .ev-more-btn[data-ev-idx=\"0\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#d5e3eb",
+               "contrastRatio": 3.76,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "8.9pt (11.84px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 3.76 (foreground color: #1f6fd1, background color: #d5e3eb, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-cat\">Evento</span>",
+                 "target": Array [
+                   ".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-cat",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 3.76 (foreground color: #1f6fd1, background color: #d5e3eb, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-cat\">Evento</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-cat",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e7e4d6",
+               "contrastRatio": 2.85,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.8pt (11.68px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+                 "target": Array [
+                   ".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "9.6pt (12.8px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"8\">Detalles →</button>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog-foot > .ev-more-btn[data-ev-idx=\"8\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#d5e4db",
+               "contrastRatio": 4.06,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1b7a46",
+               "fontSize": "8.9pt (11.84px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.06 (foreground color: #1b7a46, background color: #d5e4db, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-cat\">Día de la Comunidad</span>",
+                 "target": Array [
+                   ".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-cat",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.06 (foreground color: #1b7a46, background color: #d5e4db, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-cat\">Día de la Comunidad</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-cat",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e7e4d6",
+               "contrastRatio": 2.85,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.8pt (11.68px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+                 "target": Array [
+                   ".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e6e2d2",
+               "contrastRatio": 2.8,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.9pt (11.84px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-shiny\">✦ Variocolor</span>",
+                 "target": Array [
+                   ".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-shiny",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-shiny\">✦ Variocolor</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-shiny",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "9.6pt (12.8px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"9\">Detalles →</button>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog-foot > .ev-more-btn[data-ev-idx=\"9\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e9dcd9",
+               "contrastRatio": 3.95,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#c8323b",
+               "fontSize": "8.9pt (11.84px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 3.95 (foreground color: #c8323b, background color: #e9dcd9, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-cat\">Incursiones</span>",
+                 "target": Array [
+                   ".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-cat",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 3.95 (foreground color: #c8323b, background color: #e9dcd9, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-cat\">Incursiones</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-cat",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e7e4d6",
+               "contrastRatio": 2.85,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.8pt (11.68px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+                 "target": Array [
+                   ".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-status.is-provisional",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#e6e2d2",
+               "contrastRatio": 2.8,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#b7791f",
+               "fontSize": "8.9pt (11.84px)",
+               "fontWeight": "bold",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<span class=\"ev-shiny\">✦ Variocolor</span>",
+                 "target": Array [
+                   ".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-shiny",
+                 ],
+               },
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1",
+         "html": "<span class=\"ev-shiny\">✦ Variocolor</span>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-shiny",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "9.6pt (12.8px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"14\">Detalles →</button>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".infog-foot > .ev-more-btn[data-ev-idx=\"14\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "10.8pt (14.4px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<a href=\"/movimientos/\">Movimientos PvP</a>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".wrap > a[href$=\"movimientos/\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "10.8pt (14.4px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<a href=\"/guias/\">Guías</a>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".wrap > a[href$=\"guias/\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": Object {
+               "bgColor": "#eef3ef",
+               "contrastRatio": 4.39,
+               "expectedContrastRatio": "4.5:1",
+               "fgColor": "#1f6fd1",
+               "fontSize": "10.8pt (14.4px)",
+               "fontWeight": "normal",
+               "messageKey": null,
+             },
+             "id": "color-contrast",
+             "impact": "serious",
+             "message": "Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1",
+             "relatedNodes": Array [
+               Object {
+                 "html": "<body>",
+                 "target": Array [
+                   "body",
+                 ],
+               },
+             ],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1",
+         "html": "<summary>Licencia de PvPoke (MIT)</summary>",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           ".wrap > details > summary",
+         ],
+       },
+     ],
+     "tags": Array [
+       "cat.color",
+       "wcag2aa",
+       "wcag143",
+       "TTv5",
+       "TT13.c",
+       "EN-301-549",
+       "EN-9.1.4.3",
+       "ACT",
+       "RGAAv4",
+       "RGAA-3.2.1",
+     ],
+   },
+ ]
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - banner [ref=e2]:
    - link "VivreGO" [ref=e3] [cursor=pointer]:
      - /url: "#inicio"
    - generic [ref=e9]:
      - navigation "Secciones" [ref=e10]:
        - link "Inicio" [ref=e11] [cursor=pointer]:
          - /url: "#inicio"
        - link "Calendario" [ref=e12] [cursor=pointer]:
          - /url: "#calendario"
        - link "Calculadora IV" [ref=e13] [cursor=pointer]:
          - /url: "#iv"
        - link "Equipo" [ref=e14] [cursor=pointer]:
          - /url: "#equipo"
        - link "Tipos" [ref=e15] [cursor=pointer]:
          - /url: "#tipos"
        - link "Ranking" [ref=e16] [cursor=pointer]:
          - /url: "#ranking"
        - link "Movimientos" [ref=e17] [cursor=pointer]:
          - /url: movimientos/
        - link "Guías" [ref=e18] [cursor=pointer]:
          - /url: guias/
      - searchbox "Buscador global de VivreGO" [ref=e20]
      - button "Cambiar entre tema claro y oscuro" [ref=e21] [cursor=pointer]: ☾ Oscuro
  - main [ref=e22]:
    - heading "Rankings PvP de Pokémon GO · VivreGO" [level=1] [ref=e23]
    - generic [ref=e24]:
      - paragraph [ref=e25]: Noticias y acceso rápido
      - timer [ref=e26]:
        - generic [ref=e27]:
          - generic [ref=e28]: "0"
          - text: días
        - generic [ref=e29]:
          - generic [ref=e30]: "2"
          - text: horas
        - generic [ref=e31]:
          - generic [ref=e32]: "34"
          - text: min
        - generic [ref=e33]:
          - generic [ref=e34]: "14"
          - text: seg
      - paragraph [ref=e35]: "Falta para «Minior Showers: Geminids» (Del 11 dic (5:00 p. m.) al 16 dic (11:59 p. m.) · Hora local)."
      - generic [ref=e36]:
        - article [ref=e37]:
          - generic [ref=e38]:
            - generic [ref=e39]:
              - generic [ref=e40]: Temporada
              - generic "Evento pendiente de confirmación oficial" [ref=e41]: Provisional
              - generic [ref=e42]: En curso
            - heading [level=3] [ref=e43]:
              - 'button "Nueva temporada: Daydream Destinations" [ref=e44] [cursor=pointer]'
          - generic [ref=e45]:
            - paragraph [ref=e46]: Del 1 dic 2026 al 1 mar 2027 · Todo el día
            - button "Detalles →" [ref=e49] [cursor=pointer]
        - article [ref=e50]:
          - generic [ref=e51]:
            - generic [ref=e52]:
              - generic [ref=e53]: Evento
              - generic "Evento pendiente de confirmación oficial" [ref=e54]: Provisional
              - generic [ref=e55]: Próximo
            - heading [level=3] [ref=e56]:
              - 'button "Minior Showers: Geminids" [ref=e57] [cursor=pointer]'
          - generic [ref=e58]:
            - paragraph [ref=e59]: Del 11 dic (5:00 p. m.) al 16 dic (11:59 p. m.) · Hora local
            - button "Detalles →" [ref=e62] [cursor=pointer]
        - article [ref=e63]:
          - generic [ref=e64]:
            - generic [ref=e65]:
              - generic [ref=e66]: Día de la Comunidad
              - generic "Evento pendiente de confirmación oficial" [ref=e67]: Provisional
              - generic [ref=e68]: ✦ Variocolor
              - generic [ref=e69]: Próximo
            - heading [level=3] [ref=e70]:
              - button "Día de la Comunidad de diciembre (Día 1)" [ref=e71] [cursor=pointer]
          - generic [ref=e72]:
            - paragraph [ref=e73]: Sáb 12 dic, de 2:00 p. m. a 5:00 p. m. · Hora local
            - button "Detalles →" [ref=e76] [cursor=pointer]
        - article [ref=e77]:
          - generic [ref=e78]:
            - generic [ref=e79]:
              - generic [ref=e80]: Incursiones
              - generic "Evento pendiente de confirmación oficial" [ref=e81]: Provisional
              - generic [ref=e82]: ✦ Variocolor
              - generic [ref=e83]: Próximo
            - heading [level=3] [ref=e84]:
              - button "Día especial de incursiones (Clones)" [ref=e85] [cursor=pointer]
          - generic [ref=e86]:
            - paragraph [ref=e87]: Sáb 19 dic · Todo el día
            - button "Detalles →" [ref=e90] [cursor=pointer]
      - region "Resumen informativo de VivreGO" [ref=e91]:
        - generic [ref=e92]:
          - heading "Resumen de hoy" [level=2] [ref=e93]
          - generic [ref=e94]:
            - link "Liga Súper" [ref=e95] [cursor=pointer]:
              - /url: liga-super/
            - link "Analizador" [ref=e96] [cursor=pointer]:
              - /url: analizador-equipos/
            - link "Calculadora IV" [ref=e97] [cursor=pointer]:
              - /url: calculadora-iv/
            - link "Tipos" [ref=e98] [cursor=pointer]:
              - /url: calculadora-tipos/
            - link "Calendario" [ref=e99] [cursor=pointer]:
              - /url: calendario-eventos/
            - link "Movimientos" [ref=e100] [cursor=pointer]:
              - /url: movimientos/
        - generic [ref=e101]:
          - generic [ref=e102]:
            - heading "Ligas y copas activas" [level=3] [ref=e103]
            - list [ref=e105]:
              - listitem [ref=e106]:
                - link "Liga Super (1500 PC)" [ref=e107] [cursor=pointer]:
                  - /url: liga-super/
              - listitem [ref=e108]:
                - link "Liga Ultra (2500 PC)" [ref=e109] [cursor=pointer]:
                  - /url: liga-ultra/
              - listitem [ref=e110]:
                - link "Liga Master (Sin límite)" [ref=e111] [cursor=pointer]:
                  - /url: liga-master/
              - listitem [ref=e112]:
                - link "Liga Mega (1500 PC)" [ref=e113] [cursor=pointer]:
                  - /url: "#ranking-mega_1500"
                - generic [ref=e114]: Copa activa
          - generic [ref=e115]:
            - heading "Cambios destacados del meta" [level=3] [ref=e116]
            - paragraph [ref=e118]:
              - text: Meta estable frente a la referencia anterior.
              - link "Ver detalle →" [ref=e119] [cursor=pointer]:
                - /url: cambios-temporada/
          - generic [ref=e120]:
            - heading "Próximos eventos" [level=3] [ref=e121]
            - list [ref=e123]:
              - listitem [ref=e124]:
                - strong [ref=e125]: "Nueva temporada: Daydream Destinations"
                - text: (2026-12-01)
              - listitem [ref=e126]:
                - strong [ref=e127]: Pokémon Champions Celebration
                - text: (2026-12-08)
              - listitem [ref=e128]:
                - strong [ref=e129]: "Hora destacada: Starly"
                - text: (2026-12-10)
      - heading "1. Eventos" [level=2] [ref=e130]
      - link [ref=e132] [cursor=pointer]:
        - /url: "#calendario"
        - heading "Calendario de eventos →" [level=3] [ref=e133]
        - paragraph [ref=e134]: Consulta fechas, horas destacadas, incursiones y próximos eventos del mes.
      - heading "2. Herramientas" [level=2] [ref=e135]
      - generic [ref=e136]:
        - link [ref=e137] [cursor=pointer]:
          - /url: "#iv"
          - heading "Calculadora de rango PvP →" [level=3] [ref=e138]
          - paragraph [ref=e139]: "Calcula el puesto exacto (#1 a #4096), nivel y Producto de Estadísticas en Liga Super, Ultra y Master."
        - link [ref=e140] [cursor=pointer]:
          - /url: "#equipo"
          - heading "Analizador de equipo →" [level=3] [ref=e141]
          - paragraph [ref=e142]: Evalúa cobertura ofensiva, debilidades y coste de tu trío en Super, Ultra o Master.
        - link [ref=e143] [cursor=pointer]:
          - /url: "#tipos"
          - heading "Calculadora de tipos →" [level=3] [ref=e144]
          - paragraph [ref=e145]: Consulta debilidades, resistencias y los mejores Pokémon PvP para cualquier combinación de tipos.
      - heading "3. Rankings PvP" [level=2] [ref=e146]
      - generic [ref=e147]:
        - link [ref=e148] [cursor=pointer]:
          - /url: "#ranking-super"
          - heading "Liga Super (1500 PC) →" [level=3] [ref=e149]
          - paragraph [ref=e150]: Los mejores Pokémon y ataques del meta abierto a 1500 PC.
        - link [ref=e151] [cursor=pointer]:
          - /url: "#ranking-ultra"
          - heading "Liga Ultra (2500 PC) →" [level=3] [ref=e152]
          - paragraph [ref=e153]: Clasificación y movimientos recomendados hasta 2500 PC.
        - link [ref=e154] [cursor=pointer]:
          - /url: "#ranking-master"
          - heading "Liga Master (Sin límite) →" [level=3] [ref=e155]
          - paragraph [ref=e156]: Clasificación a nivel 50 sin límite de PC.
        - link [ref=e157] [cursor=pointer]:
          - /url: "#ranking-mega_1500"
          - heading "Liga Mega (1500 PC) Copa activa →" [level=3] [ref=e158]:
            - text: Liga Mega (1500 PC)
            - generic [ref=e159]: Copa activa
            - text: →
          - paragraph [ref=e160]: Formato hasta 1500 PC. Permite Pokémon Megaevolucionados en combate.
  - contentinfo [ref=e161]:
    - generic [ref=e162]:
      - text: VivreGO es un proyecto independiente creado por un fan, sin fines de lucro. No está afiliada ni respaldada por Niantic, Nintendo ni The Pokémon Company. Pokémon y Pokémon GO son marcas de sus dueños.
      - link "Movimientos PvP" [ref=e163] [cursor=pointer]:
        - /url: movimientos/
      - text: ·
      - link "Guías" [ref=e164] [cursor=pointer]:
        - /url: guias/
      - text: ·
      - generic [ref=e165]:
        - text: "Última actualización de PvPoke:"
        - strong [ref=e166]: 10 dic 2026, 19:24
        - text: .
      - group [ref=e167]:
        - generic "Licencia de PvPoke (MIT)" [ref=e168] [cursor=pointer]
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | import AxeBuilder from "@axe-core/playwright";
  3  | 
  4  | test.describe("VivreGO E2E Smoke & Accessibility", () => {
  5  |   test("Portada, acceso a /liga-super/ y cambio de formato", async ({ page }) => {
  6  |     await page.goto("/");
  7  |     await expect(page.getByTestId("home-summary")).toBeVisible();
  8  | 
  9  |     await page.goto("/liga-super/");
  10 |     await expect(page.locator("#grid .row").first()).toBeVisible();
  11 |     await page.selectOption("#rfmt", "ultra");
  12 |     await expect(page.locator("#rk-desc")).toContainText("2500");
  13 |   });
  14 | 
  15 |   test("Calendario de eventos y catálogo de movimientos", async ({ page }) => {
  16 |     await page.goto("/calendario-eventos/");
  17 |     await expect(page.locator("#view-calendario")).toBeVisible();
  18 | 
  19 |     await page.goto("/movimientos/");
  20 |     await expect(page.locator("h1")).toContainText("Movimientos PvP");
  21 |   });
  22 | 
  23 |   test("Calculadora de Tipos Bento sin <img> de sprites y cálculo real", async ({ page }) => {
  24 |     await page.goto("/calculadora-tipos/");
  25 |     await expect(page.getByTestId("type-calc-controls")).toBeVisible();
  26 |     await expect(page.getByTestId("type-calc-results")).toBeVisible();
  27 |     await expect(page.getByTestId("type-matrix-table")).toBeVisible();
  28 |     await expect(page.locator("#view-tipos img")).toHaveCount(0);
  29 | 
  30 |     await page.selectOption("#ty1", "fire");
  31 |     await page.selectOption("#ty2", "flying");
  32 |     await expect(page.getByTestId("type-calc-results")).toContainText("Doble Debilidad");
  33 |     await expect(page.getByTestId("type-calc-results")).toContainText("Inmunidad en GO");
  34 |   });
  35 | 
  36 |   test("Calculadora IV realiza cálculo real", async ({ page }) => {
  37 |     await page.goto("/calculadora-iv/");
  38 |     await page.fill("#dq", "Azumarill");
  39 |     await page.locator("#dres .ac-item").first().click();
  40 |     await expect(page.locator("#ivr")).toContainText("Liga Super");
  41 |   });
  42 | 
  43 |   test("Analizador de Equipos selecciona 3 Pokémon y abre enlace compartido", async ({ page }) => {
  44 |     await page.goto("/analizador-equipos/");
  45 |     for (const [slot, name] of [[0, "Altaria"], [1, "Azumarill"], [2, "Registeel"]]) {
  46 |       await page.fill(`#t${slot}`, name);
  47 |       await page.locator(`#tl${slot} .ac-item`).first().click();
  48 |     }
  49 |     await expect(page.locator("#res")).toContainText("Cobertura ofensiva");
  50 |     const shareUrl = await page.evaluate(() => buildTeamShareUrl());
  51 |     expect(shareUrl).toContain("team=");
  52 |     await page.goto(new URL(shareUrl).pathname + new URL(shareUrl).search);
  53 |     await expect(page.locator("#res")).toContainText("Cobertura ofensiva");
  54 |   });
  55 | 
  56 |   test("Buscador global bajo demanda encuentra Pokémon y movimiento", async ({ page }) => {
  57 |     await page.goto("/");
  58 |     const gs = page.getByTestId("global-search-input");
  59 |     await gs.focus();
  60 |     await gs.fill("Azumarill");
  61 |     await expect(page.getByTestId("global-search-results")).toContainText("Azumarill");
  62 | 
  63 |     await gs.fill("Hydro Cannon");
  64 |     await expect(page.getByTestId("global-search-results")).toContainText("Hidrocañón");
  65 |   });
  66 | 
  67 |   test("Auditoría de accesibilidad (axe) sin violaciones critical/serious", async ({ page }) => {
  68 |     for (const route of ["/", "/liga-super/", "/calculadora-tipos/"]) {
  69 |       await page.goto(route);
  70 |       const results = await new AxeBuilder({ page }).analyze();
  71 |       const bad = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
> 72 |       expect(bad, `Violaciones axe en ${route}: ${JSON.stringify(bad)}`).toEqual([]);
     |                                                                          ^ Error: Violaciones axe en /: [{"id":"aria-allowed-attr","impact":"critical","tags":["cat.aria","wcag2a","wcag412","EN-301-549","EN-9.4.1.2","RGAAv4","RGAA-7.1.1"],"description":"Ensure an element's role supports its ARIA attributes","help":"Elements must only use supported ARIA attributes","helpUrl":"https://dequeuniversity.com/rules/axe/4.14/aria-allowed-attr?application=playwright","nodes":[{"any":[],"all":[{"id":"aria-allowed-attr","data":{"messageKey":"singular","values":["aria-expanded=\"false\""]},"relatedNodes":[],"impact":"critical","message":"ARIA attribute is not allowed: aria-expanded=\"false\""}],"none":[],"impact":"critical","html":"<input type=\"search\" id=\"global-search\" class=\"gsearch-inp\" placeholder=\"Buscar Pokémon, ataques, guías…\" aria-label=\"Buscador global de VivreGO\" aria-autocomplete=\"list\" aria-controls=\"global-search-list\" aria-expanded=\"false\" autocomplete=\"off\" data-testid=\"global-search-input\">","target":["#global-search"],"failureSummary":"Fix all of the following:\n  ARIA attribute is not allowed: aria-expanded=\"false\""}]},{"id":"color-contrast","impact":"serious","tags":["cat.color","wcag2aa","wcag143","TTv5","TT13.c","EN-301-549","EN-9.1.4.3","ACT","RGAAv4","RGAA-3.2.1"],"description":"Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds","help":"Elements must meet minimum color contrast ratio thresholds","helpUrl":"https://dequeuniversity.com/rules/axe/4.14/color-contrast?application=playwright","nodes":[{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"12.0pt (16px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<a href=\"#inicio\" data-nav=\"inicio\" aria-current=\"page\">Inicio</a>","target":["a[data-nav=\"inicio\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Temporada</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Temporada</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-temporada.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"0\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"0\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#d5e3eb","contrastRatio":3.76,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Evento</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 3.76 (foreground color: #1f6fd1, background color: #d5e3eb, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Evento</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 3.76 (foreground color: #1f6fd1, background color: #d5e3eb, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-evento > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"8\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"8\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1b7a46","bgColor":"#d5e4db","contrastRatio":4.06,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Día de la Comunidad</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.06 (foreground color: #1b7a46, background color: #d5e4db, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Día de la Comunidad</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.06 (foreground color: #1b7a46, background color: #d5e4db, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e6e2d2","contrastRatio":2.8,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-shiny"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".ev-type-comunidad.infog > div:nth-child(1) > .infog-top > .ev-shiny"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"9\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"9\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#c8323b","bgColor":"#e9dcd9","contrastRatio":3.95,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-cat\">Incursiones</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-cat"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 3.95 (foreground color: #c8323b, background color: #e9dcd9, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-cat\">Incursiones</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-cat"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 3.95 (foreground color: #c8323b, background color: #e9dcd9, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e7e4d6","contrastRatio":2.85,"fontSize":"8.8pt (11.68px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-status.is-provisional"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-status is-provisional\" title=\"Evento pendiente de confirmación oficial\">Provisional</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-status.is-provisional"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.85 (foreground color: #b7791f, background color: #e7e4d6, font size: 8.8pt (11.68px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#b7791f","bgColor":"#e6e2d2","contrastRatio":2.8,"fontSize":"8.9pt (11.84px)","fontWeight":"bold","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-shiny"]},{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<span class=\"ev-shiny\">✦ Variocolor</span>","target":[".infog.ev-type-incursion > div:nth-child(1) > .infog-top > .ev-shiny"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 2.8 (foreground color: #b7791f, background color: #e6e2d2, font size: 8.9pt (11.84px), font weight: bold). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"9.6pt (12.8px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<button type=\"button\" class=\"ev-more-btn\" data-ev-idx=\"14\">Detalles →</button>","target":[".infog-foot > .ev-more-btn[data-ev-idx=\"14\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 9.6pt (12.8px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"10.8pt (14.4px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<a href=\"/movimientos/\">Movimientos PvP</a>","target":[".wrap > a[href$=\"movimientos/\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"10.8pt (14.4px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<a href=\"/guias/\">Guías</a>","target":[".wrap > a[href$=\"guias/\"]"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"},{"any":[{"id":"color-contrast","data":{"fgColor":"#1f6fd1","bgColor":"#eef3ef","contrastRatio":4.39,"fontSize":"10.8pt (14.4px)","fontWeight":"normal","messageKey":null,"expectedContrastRatio":"4.5:1"},"relatedNodes":[{"html":"<body>","target":["body"]}],"impact":"serious","message":"Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}],"all":[],"none":[],"impact":"serious","html":"<summary>Licencia de PvPoke (MIT)</summary>","target":[".wrap > details > summary"],"failureSummary":"Fix any of the following:\n  Element has insufficient color contrast of 4.39 (foreground color: #1f6fd1, background color: #eef3ef, font size: 10.8pt (14.4px), font weight: normal). Expected contrast ratio of 4.5:1"}]}]
  73 |     }
  74 |   });
  75 | });
  76 | 
```