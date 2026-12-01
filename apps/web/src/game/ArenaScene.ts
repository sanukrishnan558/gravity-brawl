import * as Phaser from "phaser";
import {
  DEFAULT_GAME_CONFIG,
  PLAYER_PALETTE,
  type ActionInput,
  type CombatEvent,
  type GravityDirection,
  type RoomSnapshot
} from "@gravity-brawl/shared";
import { SnapshotInterpolator } from "./SnapshotInterpolator";

interface PlayerVisual {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Arc;
  visor: Phaser.GameObjects.Triangle;
  selfRing: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
}

export interface ArenaSceneBridge {
  mySlotIndex: number;
  reducedMotion: boolean;
  onInputSample: (input: Omit<ActionInput, "seq">) => void;
  onFpsSample?: (fps: number) => void;
}

export class ArenaScene extends Phaser.Scene {
  private readonly interpolator = new SnapshotInterpolator(75);
  private latestSnapshot: RoomSnapshot | null = null;
  private bridge: ArenaSceneBridge | null = null;

  private playerVisuals = new Map<number, PlayerVisual>();
  private arenaRim!: Phaser.GameObjects.Arc;
  private warningRing!: Phaser.GameObjects.Arc;
  private gravityArrowGroup!: Phaser.GameObjects.Container;
  private gravityArrowShape!: Phaser.GameObjects.Triangle;
  private warningArrowShape!: Phaser.GameObjects.Triangle;

  private keys: {
    w?: Phaser.Input.Keyboard.Key;
    a?: Phaser.Input.Keyboard.Key;
    s?: Phaser.Input.Keyboard.Key;
    d?: Phaser.Input.Keyboard.Key;
    up?: Phaser.Input.Keyboard.Key;
    down?: Phaser.Input.Keyboard.Key;
    left?: Phaser.Input.Keyboard.Key;
    right?: Phaser.Input.Keyboard.Key;
    space?: Phaser.Input.Keyboard.Key;
    shift?: Phaser.Input.Keyboard.Key;
    keyE?: Phaser.Input.Keyboard.Key;
  } = {};

  private touchMove = { x: 0, y: 0 };
  private touchDashQueued = false;
  private touchShoveQueued = false;
  private dashWasDown = false;
  private shoveWasDown = false;
  private lastAim = { x: 1, y: 0 };
  private lastInputSentAt = 0;

  constructor() {
    super({ key: "ArenaScene" });
  }

  setBridge(bridge: ArenaSceneBridge): void {
    this.bridge = bridge;
  }

  setReducedMotion(reduced: boolean): void {
    if (this.bridge) {
      this.bridge.reducedMotion = reduced;
    }
  }

  pushSnapshot(snapshot: RoomSnapshot): void {
    this.latestSnapshot = snapshot;
    this.interpolator.push(snapshot.combatants);
  }

  setTouchMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  triggerTouchDash(): void {
    this.touchDashQueued = true;
  }

  triggerTouchShove(): void {
    this.touchShoveQueued = true;
  }

  handleCombatEvent(evt: CombatEvent): void {
    if (!this.scene || !this.sys?.isActive() || !this.latestSnapshot) return;
    const source = this.latestSnapshot.combatants[evt.sourceSlot];
    if (!source) return;

    const palette = PLAYER_PALETTE[evt.sourceSlot % PLAYER_PALETTE.length]!;
    const color = Phaser.Display.Color.HexStringToColor(palette.hex).color;

    if (evt.kind === "dash") {
      const ring = this.add.circle(source.x, source.y, 18, color, 0.55);
      this.tweens.add({
        targets: ring,
        scale: 2.0,
        alpha: 0,
        duration: this.bridge?.reducedMotion ? 100 : 220,
        onComplete: () => ring.destroy()
      });
    } else if (evt.kind === "shove_hit") {
      const target =
        evt.targetSlot !== undefined ? this.latestSnapshot.combatants[evt.targetSlot] : undefined;
      const sx = target ? target.x : source.x + source.aimX * 42;
      const sy = target ? target.y : source.y + source.aimY * 42;
      const wave = this.add.circle(sx, sy, 14, 0xfbbf24, 0.8);
      this.tweens.add({
        targets: wave,
        scale: 2.6,
        alpha: 0,
        duration: 240,
        onComplete: () => wave.destroy()
      });
      if (!this.bridge?.reducedMotion) {
        this.cameras.main.shake(90, 0.004);
      }
    } else if (evt.kind === "eliminated") {
      const burst = this.add.circle(source.x, source.y, 26, color, 0.9);
      this.tweens.add({
        targets: burst,
        scale: 3.2,
        alpha: 0,
        duration: this.bridge?.reducedMotion ? 120 : 350,
        onComplete: () => burst.destroy()
      });
      if (!this.bridge?.reducedMotion) {
        this.cameras.main.shake(140, 0.007);
      }
    }
  }

  create(): void {
    const r = DEFAULT_GAME_CONFIG.arenaRadius;
    this.cameras.main.setBackgroundColor("#090d1a");
    this.cameras.main.centerOn(0, 0);

    // Subtle sci-fi starfield
    const bg = this.add.graphics();
    for (let i = 0; i < 65; i++) {
      const sx = Math.sin(i * 19.3) * 620;
      const sy = Math.cos(i * 31.7) * 620;
      bg.fillStyle(i % 3 === 0 ? 0x22d3ee : 0x94a3b8, 0.35);
      bg.fillCircle(sx, sy, (i % 2) + 1);
    }

    // Floating circular arena platform
    this.add.circle(0, 0, r + 14, 0x0f172a, 0.95);
    this.add.circle(0, 0, r, 0x16223d, 1);

    const grid = this.add.graphics();
    grid.lineStyle(1, 0x243258, 0.65);
    grid.strokeCircle(0, 0, r * 0.35);
    grid.strokeCircle(0, 0, r * 0.7);
    grid.lineBetween(-r, 0, r, 0);
    grid.lineBetween(0, -r, 0, r);

    this.arenaRim = this.add.circle(0, 0, r);
    this.arenaRim.setStrokeStyle(6, 0x22d3ee, 0.95);

    this.warningRing = this.add.circle(0, 0, r + 8);
    this.warningRing.setStrokeStyle(5, 0xfbbf24, 0);

    // Ambient directional gravity indicator around arena edge
    this.gravityArrowGroup = this.add.container(0, 0);
    this.gravityArrowShape = this.add.triangle(0, r + 32, -16, -12, 16, -12, 0, 14, 0x22d3ee, 0.9);
    this.warningArrowShape = this.add.triangle(0, r + 48, -18, -14, 18, -14, 0, 16, 0xfbbf24, 0);
    this.gravityArrowGroup.add([this.gravityArrowShape, this.warningArrowShape]);

    // Pre-create 8 player visual containers
    for (let i = 0; i < DEFAULT_GAME_CONFIG.maxSlots; i++) {
      const palette = PLAYER_PALETTE[i % PLAYER_PALETTE.length]!;
      const color = Phaser.Display.Color.HexStringToColor(palette.hex).color;

      const selfRing = this.add.circle(0, 0, DEFAULT_GAME_CONFIG.playerRadius + 7);
      selfRing.setStrokeStyle(3, 0xffffff, 0.9);
      selfRing.setVisible(false);

      const body = this.add.circle(0, 0, DEFAULT_GAME_CONFIG.playerRadius, color, 1);
      body.setStrokeStyle(3, 0x090d1a, 1);

      const visor = this.add.triangle(16, 0, -6, -8, -6, 8, 12, 0, 0xf8fafc, 0.95);
      const label = this.add
        .text(0, -DEFAULT_GAME_CONFIG.playerRadius - 14, "", {
          fontSize: "13px",
          fontStyle: "bold",
          color: "#f8fafc",
          stroke: "#090d1a",
          strokeThickness: 3
        })
        .setOrigin(0.5);

      const container = this.add.container(0, 0, [selfRing, body, visor, label]);
      container.setVisible(false);
      this.playerVisuals.set(i, { container, body, visor, selfRing, label });
    }

    // Keyboard bindings
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = {
        w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
        up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
        down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false),
        left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false),
        right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false),
        space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false),
        shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT, false),
        keyE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E, false)
      };
    }

    this.input.on("pointerdown", () => {
      this.touchShoveQueued = true;
    });
  }

  private directionToAngle(dir: GravityDirection): number {
    switch (dir) {
      case "down":
        return 0;
      case "left":
        return Math.PI * 0.5;
      case "up":
        return Math.PI;
      case "right":
        return -Math.PI * 0.5;
    }
  }

  override update(time: number): void {
    this.bridge?.onFpsSample?.(this.game.loop.actualFps);

    const snapshot = this.latestSnapshot;
    if (!snapshot) return;

    // Update arena gravity telegraphs
    this.gravityArrowShape.setRotation(0);
    const activeAngle = this.directionToAngle(snapshot.gravity.direction);
    const r = DEFAULT_GAME_CONFIG.arenaRadius;
    this.gravityArrowShape.setPosition(
      -Math.sin(activeAngle) * (r + 30),
      Math.cos(activeAngle) * (r + 30)
    );
    this.gravityArrowShape.setRotation(activeAngle);

    if (snapshot.gravity.warningActive) {
      const pulse = this.bridge?.reducedMotion ? 0.85 : 0.45 + 0.55 * Math.abs(Math.sin(time * 0.015));
      this.warningRing.setStrokeStyle(6, 0xfbbf24, pulse);
      const nextAngle = this.directionToAngle(snapshot.gravity.nextDirection);
      this.warningArrowShape.setPosition(
        -Math.sin(nextAngle) * (r + 48),
        Math.cos(nextAngle) * (r + 48)
      );
      this.warningArrowShape.setRotation(nextAngle);
      this.warningArrowShape.setAlpha(pulse);
    } else {
      this.warningRing.setStrokeStyle(5, 0xfbbf24, 0);
      this.warningArrowShape.setAlpha(0);
    }

    // Interpolate and render combatants
    const interpolated = this.interpolator.sample();
    const mySlot = this.bridge?.mySlotIndex ?? -1;
    let selfPos: { x: number; y: number } | null = null;

    for (const c of interpolated) {
      const vis = this.playerVisuals.get(c.slotIndex);
      const slotInfo = snapshot.slots[c.slotIndex];
      if (!vis) continue;

      const visible = c.alive && slotInfo !== undefined && slotInfo.participantType !== "empty";
      vis.container.setVisible(visible);
      if (!visible) continue;

      vis.container.setPosition(c.x, c.y);
      const aimAngle = Math.atan2(c.aimY, c.aimX);
      vis.visor.setPosition(Math.cos(aimAngle) * 15, Math.sin(aimAngle) * 15);
      vis.visor.setRotation(aimAngle);

      const isSelf = c.slotIndex === mySlot;
      vis.selfRing.setVisible(isSelf);
      vis.label.setText(slotInfo?.displayName || `P${c.slotIndex + 1}`);
      if (isSelf) {
        selfPos = { x: c.x, y: c.y };
      }

      if (c.dashActive) {
        vis.body.setScale(1.15);
      } else if (c.shoveActive) {
        vis.body.setScale(1.22);
      } else {
        vis.body.setScale(1);
      }
    }

    // Sample and emit player inputs when actively playing
    if (snapshot.phase === "playing" && this.bridge && time - this.lastInputSentAt >= 15) {
      this.lastInputSentAt = time;
      let moveX = this.touchMove.x;
      let moveY = this.touchMove.y;

      if (this.keys.a?.isDown || this.keys.left?.isDown) moveX -= 1;
      if (this.keys.d?.isDown || this.keys.right?.isDown) moveX += 1;
      if (this.keys.w?.isDown || this.keys.up?.isDown) moveY -= 1;
      if (this.keys.s?.isDown || this.keys.down?.isDown) moveY += 1;

      const pointer = this.input.activePointer;
      if (pointer && selfPos && pointer.isDown === false && (pointer.x !== 0 || pointer.y !== 0)) {
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const dx = worldPt.x - selfPos.x;
        const dy = worldPt.y - selfPos.y;
        const mag = Math.hypot(dx, dy);
        if (mag > 4) {
          this.lastAim = { x: dx / mag, y: dy / mag };
        }
      } else if (Math.hypot(moveX, moveY) > 0.1) {
        const mag = Math.hypot(moveX, moveY);
        this.lastAim = { x: moveX / mag, y: moveY / mag };
      }

      const dashDown = Boolean(this.keys.space?.isDown || this.keys.shift?.isDown);
      const shoveDown = Boolean(this.keys.keyE?.isDown);

      const dashTrigger = (dashDown && !this.dashWasDown) || this.touchDashQueued;
      const shoveTrigger = (shoveDown && !this.shoveWasDown) || this.touchShoveQueued;

      this.dashWasDown = dashDown;
      this.shoveWasDown = shoveDown;
      this.touchDashQueued = false;
      this.touchShoveQueued = false;

      this.bridge.onInputSample({
        moveX,
        moveY,
        aimX: this.lastAim.x,
        aimY: this.lastAim.y,
        dash: dashTrigger,
        shove: shoveTrigger
      });
    }
  }
}
