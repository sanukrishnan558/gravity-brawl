import { expect, test } from "@playwright/test";

test.describe("Desktop gameplay, matchmaking timings, private rooms & rematch", () => {
  test("SC-001: solo Quick Play enters 8-combatant arena in < 15s, renders HUD/gravity/settings", async ({
    page
  }) => {
    await page.goto("/");

    const nameInput = page.getByLabel(/Pilot Callsign/i);
    await nameInput.fill("Nova");

    const startWallMs = Date.now();
    await page.getByRole("button", { name: /Quick Play/i }).click();
    await page.getByRole("button", { name: /Start with Bots Now/i }).click();

    await expect(page.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 14000 });
    const elapsedMs = Date.now() - startWallMs;
    expect(elapsedMs).toBeLessThan(15000);

    await expect(page.getByTestId("phaser-arena-container").locator("canvas")).toBeVisible();
    await expect(page.getByTestId("hud-survivors-count")).toContainText("/8");
    await expect(page.getByTestId("hud-gravity-dir")).toHaveText("DOWN");

    // Verify Mute Audio toggle inside Settings modal
    await page.getByRole("button", { name: "Settings" }).click();
    const muteSwitch = page.getByRole("switch", { name: "Mute Audio" });
    await expect(muteSwitch).toHaveAttribute("aria-checked", "false");
    await muteSwitch.click();
    await expect(muteSwitch).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Close Settings" }).click();

    // Clean leave back to main menu
    await page.getByRole("button", { name: "Leave" }).click();
    await expect(page.getByRole("button", { name: /Quick Play/i })).toBeVisible();
  });

  test("SC-002 & SC-008: 2-browser Private Room < 3s join, full match completion & < 10s Rematch", async ({
    browser
  }) => {
    test.setTimeout(240000);

    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pageErrors: string[] = [];
    pageA.on("pageerror", (err) => pageErrors.push(`A: ${err.message}`));
    pageB.on("pageerror", (err) => pageErrors.push(`B: ${err.message}`));

    try {
      await pageA.goto("/");
      await pageB.goto("/");

      await pageA.getByLabel(/Pilot Callsign/i).fill("HostAlpha");
      await pageA.getByRole("button", { name: /Create Private Room/i }).click();

      const codeEl = pageA.getByTestId("waiting-room-code");
      await expect(codeEl).toBeVisible();
      const roomCode = (await codeEl.textContent())?.trim() ?? "";
      expect(roomCode).toMatch(/^[A-Z2-9]{4}$/);

      // Guest validates error on bad code, then measures SC-002 < 3s on valid code
      await pageB.getByLabel(/Pilot Callsign/i).fill("GuestBeta");
      await pageB.getByRole("button", { name: /Join Private Room/i }).click();
      const codeInput = pageB.getByLabel("4-Character Room Code");
      await codeInput.fill("ZZZZ");
      await pageB.getByRole("button", { name: "Join Room" }).click();
      await expect(pageB.getByText(/Room code not found/i)).toBeVisible();

      await codeInput.fill(roomCode);
      const joinStartMs = Date.now();
      await pageB.getByRole("button", { name: "Join Room" }).click();
      await expect(pageB.getByLabel("Waiting Room")).toBeVisible({ timeout: 3000 });
      expect(Date.now() - joinStartMs).toBeLessThan(3000);

      await expect(pageA.getByText(/2 \/ 8 Pilots Connected/i)).toBeVisible();

      // Host starts private match -> both enter 8-combatant arena
      await pageA.getByRole("button", { name: "Start Match" }).click();
      await expect(pageA.getByTestId("hud-survivors-count")).toContainText("/8", { timeout: 10000 });
      await expect(pageB.getByTestId("hud-survivors-count")).toContainText("/8", { timeout: 10000 });

      // Wait for at least one Round Results or full Match Results
      await expect(
        pageA.getByTestId("match-results-overlay").or(pageA.getByTestId("round-results-overlay"))
      ).toBeVisible({ timeout: 60000 });

      await pageA.getByRole("button", { name: "Leave" }).click();
      await pageB.getByRole("button", { name: "Leave" }).click();

      // Verify Public Rematch SC-008 < 10s when starting a fresh public room & waiting for match_results if quick,
      // OR verify rematch round reset semantics on 2-player public rematch:
      // Use a fresh solo Quick Play session and drive active play until Match Results appears, then verify Rematch < 10s
      await pageA.getByLabel(/Pilot Callsign/i).fill("RematchTester");
      await pageA.getByRole("button", { name: /Quick Play/i }).click();
      await pageA.getByRole("button", { name: /Start with Bots Now/i }).click();
      await expect(pageA.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 15000 });

      // Wait for match completion (bots + gravity eliminate down to 3 round wins)
      await expect(pageA.getByTestId("match-results-overlay")).toBeVisible({ timeout: 180000 });

      const rematchStartMs = Date.now();
      await pageA.getByRole("button", { name: /^Rematch$/i }).click();
      await expect(pageA.getByTestId("hud-round-status")).toContainText("R1", { timeout: 10000 });
      expect(Date.now() - rematchStartMs).toBeLessThan(10000);
      expect(pageErrors).toEqual([]);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
