import { expect, test } from "@playwright/test";

test.describe("Browser rendering frame cadence (60 FPS target)", () => {
  test("maintains smooth ~60 FPS requestAnimationFrame rendering during active 8-combatant combat", async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");

    await page.getByLabel(/Pilot Callsign/i).fill("PerfTester");
    await page.getByRole("button", { name: /Quick Play/i }).click();
    await page.getByRole("button", { name: /Start with Bots Now/i }).click();

    await expect(page.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("hud-round-countdown")).toBeHidden({ timeout: 8000 });

    const sample = await page.evaluate(async () => {
      return await new Promise<{ fps: number; phaserFps: number; maxDeltaMs: number }>((resolve) => {
        const deltas: number[] = [];
        let last = performance.now();
        const start = last;

        const step = (now: number) => {
          deltas.push(now - last);
          last = now;
          if (now - start >= 2000) {
            const totalSec = (now - start) / 1000;
            const fps = deltas.length / totalSec;
            const maxDeltaMs = Math.max(...deltas);
            const phaserFps =
              (window as unknown as { __GRAVITY_BRAWL_FPS?: number }).__GRAVITY_BRAWL_FPS ?? fps;
            resolve({
              fps: Number(fps.toFixed(1)),
              phaserFps: Number(phaserFps.toFixed(1)),
              maxDeltaMs: Number(maxDeltaMs.toFixed(1))
            });
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    });

    expect(sample.fps).toBeGreaterThanOrEqual(50);
    expect(sample.phaserFps).toBeGreaterThanOrEqual(50);
    expect(sample.maxDeltaMs).toBeLessThan(120);
  });
});
