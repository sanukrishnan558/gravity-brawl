import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function rectsOverlap(a: RectBox, b: RectBox, tolerance = 1): boolean {
  return (
    a.left < b.right - tolerance &&
    a.right > b.left + tolerance &&
    a.top < b.bottom - tolerance &&
    a.bottom > b.top + tolerance
  );
}

function isInsideViewport(r: RectBox, vw: number, vh: number): boolean {
  return r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
}

test.describe("Responsive desktop/mobile HUD layout, non-overlap & WCAG 2.1 AA accessibility", () => {
  test("passes axe-core WCAG 2.1 AA on menu, settings, waiting room, and persists Reduced Motion + keyboard nav", async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");

    const menuScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(menuScan.violations).toEqual([]);

    // Keyboard navigation opens Settings & Control Guide and Escape closes it
    await page.getByRole("button", { name: /Settings & Controls/i }).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: /Settings/i });
    await expect(dialog).toBeVisible();
    await expect(page.getByText(/W A S D or Arrow Keys/i)).toBeVisible();
    await expect(page.getByText(/On-screen Virtual Stick/i)).toBeVisible();

    const reducedSwitch = page.getByRole("switch", { name: "Reduced Motion" });
    await reducedSwitch.click();
    await expect(reducedSwitch).toHaveAttribute("aria-checked", "true");

    const settingsScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(settingsScan.violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Reload verifies Reduced Motion preference persists
    await page.reload();
    await page.getByRole("button", { name: /Settings & Controls/i }).click();
    await expect(page.getByRole("switch", { name: "Reduced Motion" })).toHaveAttribute(
      "aria-checked",
      "true"
    );
    await page.keyboard.press("Escape");

    await page.getByLabel(/Pilot Callsign/i).fill("AxeRunner");
    await page.getByRole("button", { name: /Quick Play/i }).click();
    await expect(page.getByLabel("Waiting Room")).toBeVisible();
    const lobbyScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(lobbyScan.violations).toEqual([]);
  });

  for (const vp of [
    { name: "desktop-1280x720", width: 1280, height: 720 },
    { name: "desktop-1920x1080", width: 1920, height: 1080 }
  ]) {
    test(`renders non-overlapping neon arcade HUD at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");

      await page.getByLabel(/Pilot Callsign/i).fill("DesktopAce");
      await page.getByRole("button", { name: /Quick Play/i }).click();
      await page.getByRole("button", { name: /Start with Bots Now/i }).click();

      await expect(page.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("hud-round-countdown")).toBeHidden({ timeout: 8000 });

      await expect(page.getByTestId("hud-match-timer")).toBeVisible();
      await expect(page.getByTestId("hud-scoreboard")).toBeVisible();
      await expect(page.getByTestId("touch-dash-btn")).toContainText("READY");
      await expect(page.getByTestId("touch-shove-btn")).toContainText("READY");

      // Verify Dash button triggers Dash cooldown cleanly right at round start
      await page.getByTestId("touch-dash-btn").click();
      await expect(page.getByTestId("touch-dash-btn")).not.toContainText("READY", {
        timeout: 3000
      });

      const metrics = await page.evaluate(() => {
        const grab = (sel: string): RectBox | null => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height
          };
        };
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          innerH: window.innerHeight,
          gravity: grab('[data-testid="hud-gravity-panel"]'),
          matchInfo: grab('[data-testid="hud-round-status"]'),
          actions: grab('nav[aria-label="Game Actions"]'),
          leaderboard: grab('[data-testid="hud-scoreboard"]'),
          cooldowns: grab('[data-testid="hud-cooldowns"]'),
          dash: grab('[data-testid="touch-dash-btn"]'),
          shove: grab('[data-testid="touch-shove-btn"]')
        };
      });

      expect(metrics.scrollW).toBeLessThanOrEqual(metrics.innerW);
      const regions = [
        metrics.gravity,
        metrics.matchInfo,
        metrics.actions,
        metrics.leaderboard,
        metrics.cooldowns
      ];
      for (const box of regions) {
        expect(box).not.toBeNull();
        expect(isInsideViewport(box!, metrics.innerW, metrics.innerH)).toBe(true);
      }

      for (let i = 0; i < regions.length; i++) {
        for (let j = i + 1; j < regions.length; j++) {
          expect(rectsOverlap(regions[i]!, regions[j]!)).toBe(false);
        }
      }
      expect(rectsOverlap(metrics.dash!, metrics.shove!)).toBe(false);

      const hudScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(hudScan.violations).toEqual([]);
    });
  }

  for (const mobileVp of [
    { name: "mobile-375x667", width: 375, height: 667 },
    { name: "mobile-390x844", width: 390, height: 844 }
  ]) {
    test(`renders unclipped HUD, virtual touch controls & zero overlap at ${mobileVp.name} (${mobileVp.width}x${mobileVp.height})`, async ({
      browser
    }) => {
      const mobileCtx = await browser.newContext({
        viewport: { width: mobileVp.width, height: mobileVp.height },
        hasTouch: true,
        isMobile: true
      });
      const page = await mobileCtx.newPage();

      try {
        await page.goto("/");
        await page.getByLabel(/Pilot Callsign/i).fill("MobileAce");
        await page.getByRole("button", { name: /Quick Play/i }).click();
        await page.getByRole("button", { name: /Start with Bots Now/i }).click();

        await expect(page.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId("hud-round-countdown")).toBeHidden({ timeout: 8000 });

        const stick = page.getByTestId("touch-joystick");
        const dashBtn = page.getByTestId("touch-dash-btn");
        const shoveBtn = page.getByTestId("touch-shove-btn");
        await expect(stick).toBeVisible();
        await expect(dashBtn).toBeVisible();
        await expect(shoveBtn).toBeVisible();

        const layoutMetrics = await page.evaluate(() => {
          const grab = (sel: string): RectBox | null => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return {
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height
            };
          };
          return {
            scrollW: document.documentElement.scrollWidth,
            innerW: window.innerWidth,
            innerH: window.innerHeight,
            gravity: grab('[data-testid="hud-gravity-panel"]'),
            matchInfo: grab('[data-testid="hud-round-status"]'),
            actions: grab('nav[aria-label="Game Actions"]'),
            hud: grab('[data-testid="hud-scoreboard"]'),
            dash: grab('[data-testid="touch-dash-btn"]'),
            shove: grab('[data-testid="touch-shove-btn"]'),
            joy: grab('[data-testid="touch-joystick"]')
          };
        });

        expect(layoutMetrics.scrollW).toBeLessThanOrEqual(layoutMetrics.innerW);
        expect(layoutMetrics.dash?.width).toBeGreaterThanOrEqual(44);
        expect(layoutMetrics.shove?.height).toBeGreaterThanOrEqual(44);

        const mobileBoxes = [
          layoutMetrics.gravity,
          layoutMetrics.matchInfo,
          layoutMetrics.actions,
          layoutMetrics.hud,
          layoutMetrics.joy,
          layoutMetrics.dash,
          layoutMetrics.shove
        ];
        for (const box of mobileBoxes) {
          expect(box).not.toBeNull();
          expect(isInsideViewport(box!, layoutMetrics.innerW, layoutMetrics.innerH)).toBe(true);
        }

        for (let i = 0; i < mobileBoxes.length; i++) {
          for (let j = i + 1; j < mobileBoxes.length; j++) {
            expect(rectsOverlap(mobileBoxes[i]!, mobileBoxes[j]!)).toBe(false);
          }
        }

        expect(layoutMetrics.hud?.bottom ?? 9999).toBeLessThanOrEqual(
          (layoutMetrics.dash?.top ?? 9999) + 4
        );

        const hudScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(hudScan.violations).toEqual([]);
      } finally {
        await mobileCtx.close();
      }
    });
  }
});
