import { expect, test, type Page, type TestInfo } from "@playwright/test";

/**
 * Responsive checks run on the page as it is on screen right now. Each one
 * targets a way a layout breaks on a small or touch screen:
 *
 * - page-scroll:   the whole page scrolls sideways.
 * - sideways-scroll: a box meant to scroll up and down also scrolls sideways.
 * - off-screen:    text or a control sticks out past the edge of the screen.
 * - clipped:       text or a control is cut off by the box it sits in.
 * - text-cut:      a line of text is wider than its box and is cut, with no "…".
 * - tiny-text:     text under 11px, too small to read on a phone.
 * - dialog:        a dialog, menu or popover doesn't fit on the screen.
 * - tap-target:    (touch) a control is smaller than 24 × 24 px and crowded by
 *                  another one (WCAG 2.2, 2.5.8 Target Size).
 * - hover-only:    (touch) a control stays invisible until hovered, and a
 *                  finger can't hover.
 * - input-zoom:    (phones) a text field under 16px, which makes iOS Safari
 *                  zoom the page in when it's focused.
 */
export type LayoutIssue = { check: string; element: string; detail: string };

type AuditOptions = {
  touch: boolean;
  /** Selectors whose insides may be cut off on purpose, like a pannable canvas. */
  ignoreClippingInside: string[];
};

/** Waits for fonts, transitions and layout shifts to finish. */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A frame, or 100ms if the browser isn't painting frames right now.
    const frame = () =>
      new Promise((r) => {
        requestAnimationFrame(() => r(null));
        setTimeout(() => r(null), 100);
      });
    // A dialog that just opened starts its fade-in on the next frames.
    await frame();
    await frame();
    const deadline = performance.now() + 3000;
    while (performance.now() < deadline) {
      const finite = document.getAnimations().filter((a) => {
        const timing = a.effect?.getComputedTiming();
        return a.playState === "running" && timing && timing.iterations !== Infinity;
      });
      if (finite.length === 0) break;
      await Promise.race([
        Promise.all(finite.map((a) => a.finished.catch(() => undefined))),
        new Promise((r) => setTimeout(r, 500)),
      ]);
      await frame();
    }
  });
  // Then until the boxes of the text and controls stop moving.
  let previous = "";
  for (let i = 0; i < 20; i++) {
    const current = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll("h1,h2,h3,p,a,button,input,textarea,[role=dialog],[role=alertdialog]"),
      )
        .map((el) => {
          const r = el.getBoundingClientRect();
          return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
        })
        .join("|"),
    );
    if (current === previous) return;
    previous = current;
    await page.waitForTimeout(120);
  }
}

function auditInPage({ touch, ignoreClippingInside }: AuditOptions): LayoutIssue[] {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const issues: LayoutIssue[] = [];
  const TOL = 1;

  const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"], [role="radio"], [role="slider"], [contenteditable="true"]';
  const TEXT_FIELDS =
    'input:not([type]), input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="tel"], input[type="url"], input[type="number"], input[type="date"], input[type="time"], input[type="datetime-local"], textarea, select, [contenteditable="true"]';

  const describe = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    const label =
      el.getAttribute("aria-label") ||
      el.getAttribute("placeholder") ||
      el.getAttribute("title") ||
      (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 50);
    return label ? `<${tag}> "${label}"` : `<${tag} class="${(el.getAttribute("class") ?? "").slice(0, 60)}">`;
  };

  const ownText = (el: Element) =>
    Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0);

  const effectiveOpacity = (el: Element) => {
    let o = 1;
    for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  };

  // Screen-reader-only text and honeypots: inside a 1px box that hides overflow.
  const visuallyHidden = (el: Element) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      if ((r.width <= 1 || r.height <= 1) && s.overflow !== "visible") return true;
      if (e.getAttribute("aria-hidden") === "true") return true;
    }
    return false;
  };

  const shown = (el: Element) =>
    el.checkVisibility({ visibilityProperty: true, opacityProperty: false } as CheckVisibilityOptions) &&
    !visuallyHidden(el);

  const ignored = (el: Element) => ignoreClippingInside.some((sel) => el.closest(sel));

  // ── page-scroll ──────────────────────────────────────────────────────────
  const scroller = document.scrollingElement ?? document.documentElement;
  if (scroller.scrollWidth > window.innerWidth + TOL) {
    issues.push({
      check: "page-scroll",
      element: "<html>",
      detail: `the page scrolls sideways: ${scroller.scrollWidth}px of content on a ${window.innerWidth}px screen`,
    });
  }

  const all = Array.from(document.body.querySelectorAll("*")).filter(
    (el) => el instanceof HTMLElement || el instanceof SVGSVGElement,
  );

  // ── sideways-scroll ──────────────────────────────────────────────────────
  // A box set to scroll up and down also scrolls sideways when its content is
  // too wide (overflow-y: auto makes overflow-x auto too). Only boxes meant to
  // scroll sideways may: code blocks, tables, carousels marked overflow-x-auto.
  const SIDEWAYS_OK =
    'pre, textarea, input, select, [class*="overflow-x-auto"], [class*="overflow-x-scroll"], [class*="overflow-auto"], [class*="overflow-scroll"]';
  for (const el of all) {
    const s = getComputedStyle(el);
    if (s.overflowX !== "auto" && s.overflowX !== "scroll") continue;
    if (el.scrollWidth <= el.clientWidth + TOL || el.clientWidth === 0) continue;
    if (el.matches(SIDEWAYS_OK) || ignored(el) || !el.checkVisibility()) continue;
    // Name the culprit: the innermost element that reaches past either side
    // of the box (the box may already be scrolled sideways).
    const box = el.getBoundingClientRect();
    const past = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && (r.right > box.right + TOL || r.left < box.left - TOL);
    };
    let culprit: Element | null = Array.from(el.querySelectorAll("*")).find(past) ?? null;
    while (culprit) {
      const inner: Element | undefined = Array.from(culprit.children).find(past);
      if (!inner) break;
      culprit = inner;
    }
    if (!culprit) {
      // Text spilling out of its element: the element's box stays inside.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + TOL || r.left < box.left - TOL)) {
          culprit = n.parentElement;
          break;
        }
      }
    }
    issues.push({
      check: "sideways-scroll",
      element: describe(el),
      detail:
        `scrolls sideways: ${el.scrollWidth}px of content in a ${el.clientWidth}px box` +
        (culprit ? `, pushed by ${describe(culprit)}` : ""),
    });
  }
  const candidates = all.filter((el) => (ownText(el) || el.matches(INTERACTIVE)) && shown(el));

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (effectiveOpacity(el) < 0.05) continue;

    // ── off-screen / clipped ──────────────────────────────────────────────
    let inScroller = false;
    let clippedBy: { anc: Element; r: DOMRect } | null = null;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === "auto" || s.overflowX === "scroll") {
        // Scrolls sideways on purpose; only vertical scrollers count as a box.
        if (a.scrollWidth > a.clientWidth + TOL) {
          inScroller = true;
          break;
        }
        continue;
      }
      if ((s.overflowX === "hidden" || s.overflowX === "clip") && !clippedBy) {
        const ar = a.getBoundingClientRect();
        if (r.left < ar.left - TOL || r.right > ar.right + TOL) clippedBy = { anc: a, r: ar };
      }
    }
    if (inScroller || ignored(el)) continue;

    if (r.right > vw + TOL || r.left < -TOL) {
      const overlapsScreen = r.right > 0 && r.left < vw;
      if (overlapsScreen) {
        issues.push({
          check: "off-screen",
          element: describe(el),
          detail:
            r.right > vw + TOL
              ? `sticks out ${Math.round(r.right - vw)}px past the right edge of a ${vw}px screen`
              : `sticks out ${Math.round(-r.left)}px past the left edge`,
        });
        continue;
      }
    }
    if (clippedBy) {
      const visible = Math.min(r.right, clippedBy.r.right) - Math.max(r.left, clippedBy.r.left);
      if (visible > 0) {
        issues.push({
          check: "clipped",
          element: describe(el),
          detail: `${Math.round(r.width - visible)}px of it is cut off by ${describe(clippedBy.anc)}`,
        });
      }
    }

    // ── text-cut / tiny-text ──────────────────────────────────────────────
    if (ownText(el)) {
      const s = getComputedStyle(el);
      const size = parseFloat(s.fontSize);
      if (size < 11) {
        issues.push({
          check: "tiny-text",
          element: describe(el),
          detail: `has ${size}px text, too small to read on a phone (11px at least)`,
        });
      }
      if (
        (s.overflowX === "hidden" || s.overflowX === "clip") &&
        s.textOverflow !== "ellipsis" &&
        el.scrollWidth > el.clientWidth + TOL &&
        el.clientWidth > 0
      ) {
        issues.push({
          check: "text-cut",
          element: describe(el),
          detail: `its text is ${el.scrollWidth - el.clientWidth}px wider than its box and is cut off`,
        });
      }
    }
  }

  // ── dialog ─────────────────────────────────────────────────────────────
  const floating = document.querySelectorAll(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper] > *',
  );
  for (const el of floating) {
    if (!el.checkVisibility()) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const out = [
      r.left < -TOL && `${Math.round(-r.left)}px past the left edge`,
      r.right > vw + TOL && `${Math.round(r.right - vw)}px past the right edge`,
      r.top < -TOL && `${Math.round(-r.top)}px above the top`,
      r.bottom > vh + TOL && `${Math.round(r.bottom - vh)}px below the bottom`,
    ].filter(Boolean);
    if (out.length) {
      issues.push({ check: "dialog", element: describe(el), detail: `doesn't fit on screen: ${out.join(", ")}` });
    }
  }

  if (touch) {
    const targets = all.filter(
      (el) =>
        el.matches(INTERACTIVE) &&
        !el.matches(":disabled, [aria-disabled='true'], [tabindex='-1']:not(button, a, [role])") &&
        shown(el) &&
        getComputedStyle(el).pointerEvents !== "none",
    );
    // Only what a finger can reach now: on screen and not under a dialog or overlay.
    const reachable = (el: Element, r: DOMRect) => {
      const x = (Math.max(r.left, 0) + Math.min(r.right, vw)) / 2;
      const y = (Math.max(r.top, 0) + Math.min(r.bottom, vh)) / 2;
      const hit = document.elementFromPoint(x, y);
      return !!hit && (el.contains(hit) || hit.contains(el) || hit.closest("label")?.contains(el) === true);
    };
    const onScreen = targets
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh)
      .filter(({ el, r }) => effectiveOpacity(el) < 0.05 || reachable(el, r));

    // ── hover-only ────────────────────────────────────────────────────────
    for (const { el } of onScreen) {
      if (effectiveOpacity(el) < 0.05) {
        issues.push({
          check: "hover-only",
          element: describe(el),
          detail: "is invisible until hovered, and a finger can't hover",
        });
      }
    }

    // ── tap-target ────────────────────────────────────────────────────────
    // A control's hit area includes a <label> wrapped around it or pointing at it.
    const hitBox = (el: Element) => {
      let r = el.getBoundingClientRect();
      const labels = (el as HTMLInputElement).labels ?? [];
      for (const label of Array.from(labels)) {
        const lr = label.getBoundingClientRect();
        if (lr.width * lr.height > r.width * r.height) r = lr;
      }
      return r;
    };
    // Links inside a sentence are exempt from 2.5.8.
    const inline = (el: Element) =>
      el.tagName === "A" &&
      !!el.parentElement &&
      Array.from(el.parentElement.childNodes).some(
        (n) => n !== el && n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0,
      );

    const boxes = onScreen
      .filter(({ el }) => effectiveOpacity(el) >= 0.05)
      .map(({ el }) => ({ el, r: hitBox(el) }));
    const distToRect = (x: number, y: number, r: DOMRect) => {
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      return Math.hypot(dx, dy);
    };
    const nested = (a: Element, b: Element) => a.contains(b) || b.contains(a);

    for (const { el, r } of boxes) {
      if (r.width >= 24 - TOL && r.height >= 24 - TOL) continue;
      if (inline(el)) continue;
      // Inside the tree canvas, sizes follow the zoom, which a finger sets by pinching.
      if (el.closest(".react-flow__viewport")) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      // Spacing exception: a 24px circle on its centre touches no other control.
      const crowdedBy = boxes.find(({ el: other, r: or }) => {
        if (other === el || nested(other, el)) return false;
        const small = or.width < 24 - TOL || or.height < 24 - TOL;
        if (small) {
          const ox = or.left + or.width / 2;
          const oy = or.top + or.height / 2;
          return Math.hypot(ox - cx, oy - cy) < 24 - TOL;
        }
        return distToRect(cx, cy, or) < 12 - TOL;
      });
      if (crowdedBy) {
        issues.push({
          check: "tap-target",
          element: describe(el),
          detail: `is ${Math.round(r.width)}×${Math.round(r.height)}px, under 24×24, right next to ${describe(crowdedBy.el)}`,
        });
      }
    }

    // ── input-zoom ────────────────────────────────────────────────────────
    // Phones only: iPad Safari browses as a desktop and doesn't zoom, and the
    // app's fields go to 14px from md (768px) up, like its <Input>.
    for (const { el } of vw < 768 ? onScreen : []) {
      if (!el.matches(TEXT_FIELDS)) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) {
        issues.push({
          check: "input-zoom",
          element: describe(el),
          detail: `has ${size}px text; iOS Safari zooms the page in on fields under 16px`,
        });
      }
    }
  }

  // One line per element and check.
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.check}|${i.element}|${i.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Runs every responsive check on the current screen and returns what failed. */
export async function auditLayout(page: Page, testInfo: TestInfo, ignoreClippingInside: string[] = []) {
  await settle(page);
  const touch = Boolean(testInfo.project.use.hasTouch);
  return page.evaluate(auditInPage, { touch, ignoreClippingInside });
}

/**
 * Checks the current screen and records a full-page screenshot of it in the
 * report. Failures are soft, so one test reports every broken screen it sees.
 */
export async function expectResponsive(
  page: Page,
  screen: string,
  options: { ignoreClippingInside?: string[] } = {},
) {
  const testInfo = test.info();
  await test.step(`responsive: ${screen}`, async () => {
    const issues = await auditLayout(page, testInfo, options.ignoreClippingInside);
    await testInfo.attach(`${screen}.png`, {
      body: await page.screenshot({ fullPage: true, animations: "disabled" }),
      contentType: "image/png",
    });
    const report = issues.map((i) => `  [${i.check}] ${i.element} ${i.detail}`).join("\n");
    expect.soft(issues, `${screen} on ${testInfo.project.name}:\n${report}`).toEqual([]);
  });
}
