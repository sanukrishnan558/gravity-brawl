import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Mobile responsive 375x667 & WCAG 2.1 AA accessibility", () => {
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

  test("renders unclipped HUD, virtual touch controls & zero horizontal overflow on 375x667 mobile", async ({
    browser
  }) => {
    const mobileCtx = await browser.newContext({
      viewport: { width: 375, height: 667 },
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

      // Verify zero horizontal scroll clipping & accessible hit targets inside 375x667
      const layoutMetrics = await page.evaluate(() => {
        const scrollW = document.documentElement.scrollWidth;
        const innerW = window.innerWidth;
        const innerH = window.innerHeight;
        const hud = document.querySelector('[data-testid="hud-scoreboard"]')?.getBoundingClientRect();
        const dash = document.querySelector('[data-testid="touch-dash-btn"]')?.getBoundingClientRect();
        const shove = document.querySelector('[data-testid="touch-shove-btn"]')?.getBoundingClientRect();
        const joy = document.querySelector('[data-testid="touch-joystick"]')?.getBoundingClientRect();
        return { scrollW, innerW, innerH, hud, dash, shove, joy };
      });

      expect(layoutMetrics.scrollW).toBeLessThanOrEqual(layoutMetrics.innerW);
      expect(layoutMetrics.dash?.width).toBeGreaterThanOrEqual(44);
      expect(layoutMetrics.shove?.height).toBeGreaterThanOrEqual(44);
      expect(layoutMetrics.joy?.bottom ?? 9999).toBeLessThanOrEqual(layoutMetrics.innerH);
      expect(layoutMetrics.hud?.bottom ?? 9999).toBeLessThanOrEqual(
        (layoutMetrics.dash?.top ?? 9999) + 4
      );

      // Mobile HUD WCAG 2.1 AA scan
      const hudScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(hudScan.violations).toEqual([]);
    } finally {
      await mobileCtx.close();
    }
  });
});
