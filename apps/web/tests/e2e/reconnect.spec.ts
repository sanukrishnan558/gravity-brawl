import { expect, test } from "@playwright/test";

test.describe("Disconnect recovery, sessionStorage persistence & explicit leave", () => {
  test("recovers session seamlessly across unexpected reload during match and clears session on Leave", async ({
    browser
  }) => {
    const ctxHost = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const ctxPlayer = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const hostPage = await ctxHost.newPage();
    const playerPage = await ctxPlayer.newPage();

    try {
      await hostPage.goto("/");
      await hostPage.getByLabel(/Pilot Callsign/i).fill("AnchorHost");
      await hostPage.getByRole("button", { name: /Create Private Room/i }).click();

      const codeEl = hostPage.getByTestId("waiting-room-code");
      await expect(codeEl).toBeVisible();
      const code = (await codeEl.textContent())?.trim() ?? "";

      await playerPage.goto("/");
      await playerPage.getByLabel(/Pilot Callsign/i).fill("ReconnectPilot");
      await playerPage.getByRole("button", { name: /Join Private Room/i }).click();
      await playerPage.getByLabel("4-Character Room Code").fill(code);
      await playerPage.getByRole("button", { name: "Join Room" }).click();
      await expect(playerPage.getByLabel("Waiting Room")).toBeVisible();

      await hostPage.getByRole("button", { name: "Start Match" }).click();
      await expect(playerPage.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 10000 });

      const tokenBeforeReload = await playerPage.evaluate(() =>
        window.sessionStorage.getItem("gravity_brawl_reconnect_session")
      );
      expect(tokenBeforeReload).toBeTruthy();

      // Abrupt tab reload -> sessionStorage reconnects back into active room & rotates token
      await playerPage.reload();
      await expect(playerPage.getByTestId("hud-gravity-panel")).toBeVisible({ timeout: 12000 });

      const tokenAfterReload = await playerPage.evaluate(() =>
        window.sessionStorage.getItem("gravity_brawl_reconnect_session")
      );
      expect(tokenAfterReload).toBeTruthy();
      expect(tokenAfterReload).not.toBe(tokenBeforeReload);

      // Explicit Leave Room clears reconnect session and returns cleanly to Main Menu
      await playerPage.getByRole("button", { name: "Leave" }).click();
      await expect(playerPage.getByRole("button", { name: /Quick Play/i })).toBeVisible();

      const tokenAfterLeave = await playerPage.evaluate(() =>
        window.sessionStorage.getItem("gravity_brawl_reconnect_session")
      );
      expect(tokenAfterLeave).toBeNull();

      // Subsequent reload stays on Main Menu cleanly
      await playerPage.reload();
      await expect(playerPage.getByRole("button", { name: /Quick Play/i })).toBeVisible();

      await hostPage.getByRole("button", { name: "Leave" }).click();
    } finally {
      await ctxHost.close();
      await ctxPlayer.close();
    }
  });
});
