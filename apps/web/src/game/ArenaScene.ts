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
  shadow: Phaser.GameObjects.Ellipse;
  selfRing: Phaser.GameObjects.Ellipse;
  aimArrow: Phaser.GameObjects.Triangle;
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  fighterVariant: number;
  lastLabelText: string;
  lastIsSelf: boolean | null;
  prevAlive: boolean;
  isFalling: boolean;
  hitUntilTime: number;
  lastDashTrailAt: number;
  lastX: number;
  lastY: number;
}

interface GravityParticle {
  dot: Phaser.GameObjects.Rectangle;
  x: number;
  y: number;
  speed: number;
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
  private sceneReady = false;

  private playerVisuals = new Map<number, PlayerVisual>();
  private gravityParticles: GravityParticle[] = [];
  private arenaRim!: Phaser.GameObjects.Arc;
  private warningRing!: Phaser.GameObjects.Arc;
  private gravityBeacon!: Phaser.GameObjects.Triangle;
  private warningBeacon!: Phaser.GameObjects.Triangle;
  private prevGravityDir: GravityDirection | null = null;
  private prevWarningActive: boolean | null = null;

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

  preload(): void {
    this.load.image("arena-station", "/assets/arena-station.png");
    for (let i = 0; i < DEFAULT_GAME_CONFIG.maxSlots; i++) {
      this.load.spritesheet(`fighter-${i}`, `/assets/fighters/fighter-${i}.png`, {
        frameWidth: 96,
        frameHeight: 96
      });
    }
  }

  private registerFighterAnimations(): void {
    for (let i = 0; i < DEFAULT_GAME_CONFIG.maxSlots; i++) {
      const sheetKey = `fighter-${i}`;
      if (!this.textures.exists(sheetKey)) continue;

      if (!this.anims.exists(`${sheetKey}-idle`)) {
        this.anims.create({
          key: `${sheetKey}-idle`,
          frames: [{ key: sheetKey, frame: 0 }],
          frameRate: 4,
          repeat: -1
        });
      }
      if (!this.anims.exists(`${sheetKey}-run`)) {
        this.anims.create({
          key: `${sheetKey}-run`,
          frames: this.anims.generateFrameNumbers(sheetKey, { frames: [1, 2] }),
          frameRate: 9,
          repeat: -1
        });
      }
      if (!this.anims.exists(`${sheetKey}-dash`)) {
        this.anims.create({
          key: `${sheetKey}-dash`,
          frames: [{ key: sheetKey, frame: 3 }],
          frameRate: 12,
          repeat: 0
        });
      }
      if (!this.anims.exists(`${sheetKey}-shove`)) {
        this.anims.create({
          key: `${sheetKey}-shove`,
          frames: [{ key: sheetKey, frame: 4 }],
          frameRate: 12,
          repeat: 0
        });
      }
      if (!this.anims.exists(`${sheetKey}-hit`)) {
        this.anims.create({
          key: `${sheetKey}-hit`,
          frames: [{ key: sheetKey, frame: 5 }],
          frameRate: 12,
          repeat: 0
        });
      }
    }
  }

  private playFighterAnim(sprite: Phaser.GameObjects.Sprite, key: string): void {
    if (sprite.anims.currentAnim?.key !== key && this.anims.exists(key)) {
      sprite.play(key, true);
    }
  }

  private spawnSparkBurst(x: number, y: number, color: number, count: number, radius: number): void {
    if (!this.sceneReady || !this.scene || !this.sys?.isActive()) return;
    const sparks = this.bridge?.reducedMotion ? Math.min(2, count) : count;
    for (let i = 0; i < sparks; i++) {
      const angle = (Math.PI * 2 * i) / sparks;
      const spark = this.add.rectangle(x, y, 5, 5, color, 0.85);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        scale: 0.2,
        alpha: 0,
        duration: this.bridge?.reducedMotion ? 100 : 210,
        onComplete: () => spark.destroy()
      });
    }
  }

  handleCombatEvent(evt: CombatEvent): void {
    if (!this.sceneReady || !this.scene || !this.sys?.isActive() || !this.latestSnapshot) return;
    const source = this.latestSnapshot.combatants[evt.sourceSlot];
    if (!source) return;

    const palette = PLAYER_PALETTE[evt.sourceSlot % PLAYER_PALETTE.length]!;
    const color = Phaser.Display.Color.HexStringToColor(palette.hex).color;

    if (evt.kind === "dash") {
      const burst = this.add.circle(source.x, source.y + 8, 16, 0x38bdf8, 0.38);
      this.tweens.add({
        targets: burst,
        scale: 2.0,
        alpha: 0,
        duration: this.bridge?.reducedMotion ? 90 : 200,
        onComplete: () => burst.destroy()
      });
      this.spawnSparkBurst(source.x, source.y + 10, 0xbae6fd, 3, 24);
    } else if (evt.kind === "shove_hit") {
      const target =
        evt.targetSlot !== undefined ? this.latestSnapshot.combatants[evt.targetSlot] : undefined;
      const sx = target ? target.x : source.x + source.aimX * 42;
      const sy = target ? target.y : source.y + source.aimY * 42;

      const wave = this.add.circle(sx, sy, 14);
      wave.setStrokeStyle(3.5, 0xf59e0b, 0.92);
      this.tweens.add({
        targets: wave,
        scale: 2.7,
        alpha: 0,
        duration: this.bridge?.reducedMotion ? 100 : 210,
        onComplete: () => wave.destroy()
      });
      this.spawnSparkBurst(sx, sy, 0xfbbf24, 5, 36);

      if (evt.targetSlot !== undefined) {
        const targetVis = this.playerVisuals.get(evt.targetSlot);
        if (targetVis) {
          targetVis.hitUntilTime = this.time.now + 240;
          targetVis.sprite.setTint(0xfde68a);
        }
      }

      if (!this.bridge?.reducedMotion) {
        this.cameras.main.shake(75, 0.0028);
      }
    } else if (evt.kind === "eliminated") {
      const ringBurst = this.add.circle(source.x, source.y, 24);
      ringBurst.setStrokeStyle(3, color, 0.85);
      this.tweens.add({
        targets: ringBurst,
        scale: 2.9,
        alpha: 0,
        duration: this.bridge?.reducedMotion ? 110 : 300,
        onComplete: () => ringBurst.destroy()
      });
      this.spawnSparkBurst(source.x, source.y, color, 5, 48);
      if (!this.bridge?.reducedMotion) {
        this.cameras.main.shake(110, 0.0045);
      }
    }
  }

  create(): void {
    const r = DEFAULT_GAME_CONFIG.arenaRadius;
    this.cameras.main.setBackgroundColor("#060913");
    this.cameras.main.centerOn(0, 0);

    if (this.textures.exists("arena-station")) {
      this.add.image(0, 0, "arena-station");
    }

    // Subtle playable-boundary conduit rim & gravity transition warning overlay
    this.arenaRim = this.add.circle(0, 0, r);
    this.arenaRim.setStrokeStyle(3, 0x38bdf8, 0.48);

    this.warningRing = this.add.circle(0, 0, r + 6);
    this.warningRing.setStrokeStyle(5, 0xf59e0b, 1);
    this.warningRing.setAlpha(0);

    // Lightweight directional atmospheric dust particles
    this.gravityParticles = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const dist = Math.sqrt((i + 0.5) / 12) * (r * 0.88);
      const px = Math.cos(angle) * dist;
      const py = Math.sin(angle) * dist;
      const dot = this.add.rectangle(px, py, 3, 3, 0x7dd3fc, 0.22);
      this.gravityParticles.push({ dot, x: px, y: py, speed: 46 + (i % 4) * 14 });
    }

    // Perimeter gravity beacons placed along outer mechanical wall ring
    this.gravityBeacon = this.add.triangle(0, r + 42, -16, -11, 16, -11, 0, 14, 0x38bdf8, 0.92);
    this.warningBeacon = this.add.triangle(0, r + 62, -18, -12, 18, -12, 0, 15, 0xf59e0b, 0);

    this.registerFighterAnimations();

    // Pre-create 8 armored combatant rigs
    for (let i = 0; i < DEFAULT_GAME_CONFIG.maxSlots; i++) {
      const palette = PLAYER_PALETTE[i % PLAYER_PALETTE.length]!;
      const color = Phaser.Display.Color.HexStringToColor(palette.hex).color;

      const shadow = this.add.ellipse(0, 17, 40, 18, 0x020617, 0.6);

      // Subtle holographic 2.5D floor base marker for local player distinction
      const selfRing = this.add.ellipse(0, 16, 48, 22);
      selfRing.setStrokeStyle(2.5, 0x38bdf8, 0.9);
      selfRing.setVisible(false);

      // Compact floor directional aim chevron
      const aimArrow = this.add.triangle(28, 12, -5, -5, -5, 5, 7, 0, color, 0.85);

      const sheetKey = `fighter-${i}`;
      const sprite = this.add.sprite(0, 16, sheetKey, 0);
      sprite.setOrigin(0.5, 0.82);
      sprite.setScale(0.76);

      const label = this.add
        .text(0, -56, "", {
          fontSize: "13px",
          fontStyle: "bold",
          color: "#f1f5f9",
          stroke: "#060913",
          strokeThickness: 4
        })
        .setOrigin(0.5);

      const container = this.add.container(0, 0, [shadow, selfRing, aimArrow, sprite, label]);
      container.setVisible(false);
      this.playerVisuals.set(i, {
        container,
        shadow,
        selfRing,
        aimArrow,
        sprite,
        label,
        fighterVariant: i,
        lastLabelText: "",
        lastIsSelf: null,
        prevAlive: false,
        isFalling: false,
        hitUntilTime: 0,
        lastDashTrailAt: 0,
        lastX: 0,
        lastY: 0
      });
    }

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

    this.sceneReady = true;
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

  private directionVector(dir: GravityDirection): { gx: number; gy: number } {
    switch (dir) {
      case "down":
        return { gx: 0, gy: 1 };
      case "left":
        return { gx: -1, gy: 0 };
      case "up":
        return { gx: 0, gy: -1 };
      case "right":
        return { gx: 1, gy: 0 };
    }
  }

  private triggerFallingElimination(vis: PlayerVisual, vx: number, vy: number): void {
    vis.isFalling = true;
    vis.container.setVisible(true);
    vis.shadow.setVisible(false);
    vis.selfRing.setVisible(false);
    vis.aimArrow.setVisible(false);
    vis.label.setVisible(false);

    if (this.bridge?.reducedMotion) {
      vis.container.setVisible(false);
      vis.isFalling = false;
      return;
    }

    const driftMag = Math.max(1, Math.hypot(vx, vy));
    const pushX = (vx / driftMag) * 58;
    const pushY = (vy / driftMag) * 58 + 36;

    this.tweens.add({
      targets: vis.container,
      x: vis.lastX + pushX,
      y: vis.lastY + pushY,
      scale: 0.22,
      alpha: 0,
      angle: vis.sprite.flipX ? -45 : 45,
      duration: 420,
      ease: "Quad.easeIn",
      onComplete: () => {
        vis.isFalling = false;
        vis.container.setVisible(false);
        vis.container.setScale(1);
        vis.container.setAlpha(1);
        vis.container.setAngle(0);
      }
    });
  }

  override update(time: number, delta: number): void {
    this.bridge?.onFpsSample?.(this.game.loop.actualFps);

    const snapshot = this.latestSnapshot;
    if (!snapshot) return;

    const r = DEFAULT_GAME_CONFIG.arenaRadius;

    // Trigger subtle directional transition pulse when gravity vector changes
    if (this.prevGravityDir !== null && this.prevGravityDir !== snapshot.gravity.direction) {
      if (!this.bridge?.reducedMotion) {
        const shiftWave = this.add.circle(0, 0, r * 0.94);
        shiftWave.setStrokeStyle(4, 0x38bdf8, 0.75);
        this.tweens.add({
          targets: shiftWave,
          scale: 1.09,
          alpha: 0,
          duration: 280,
          onComplete: () => shiftWave.destroy()
        });
      }
    }
    this.prevGravityDir = snapshot.gravity.direction;

    // Update atmospheric particles flowing along server gravity direction
    const dtSec = Math.min(0.05, delta / 1000);
    const { gx, gy } = this.directionVector(snapshot.gravity.direction);
    const motionFactor = this.bridge?.reducedMotion ? 0 : 1;
    const maxParticleR = r * 0.9;
    const warningChanged = this.prevWarningActive !== snapshot.gravity.warningActive;
    if (warningChanged) {
      this.prevWarningActive = snapshot.gravity.warningActive;
      const pColor = snapshot.gravity.warningActive ? 0xf59e0b : 0x7dd3fc;
      for (const p of this.gravityParticles) {
        p.dot.setFillStyle(pColor, motionFactor > 0 ? 0.24 : 0.1);
      }
      this.arenaRim.setStrokeStyle(
        snapshot.gravity.warningActive ? 4 : 3,
        snapshot.gravity.warningActive ? 0xf59e0b : 0x38bdf8,
        snapshot.gravity.warningActive ? 0.88 : 0.48
      );
    }

    if (motionFactor > 0) {
      for (const p of this.gravityParticles) {
        p.x += gx * p.speed * dtSec;
        p.y += gy * p.speed * dtSec;
        if (Math.hypot(p.x, p.y) > maxParticleR) {
          if (gx !== 0) {
            p.x = -gx * maxParticleR * 0.85;
            p.y = ((p.y + maxParticleR) % (maxParticleR * 1.4)) - maxParticleR * 0.7;
          } else {
            p.y = -gy * maxParticleR * 0.85;
            p.x = ((p.x + maxParticleR) % (maxParticleR * 1.4)) - maxParticleR * 0.7;
          }
        }
        p.dot.setPosition(p.x, p.y);
      }
    }

    // Update outer wall gravity beacons
    const activeAngle = this.directionToAngle(snapshot.gravity.direction);
    this.gravityBeacon.setPosition(
      -Math.sin(activeAngle) * (r + 42),
      Math.cos(activeAngle) * (r + 42)
    );
    this.gravityBeacon.setRotation(activeAngle);

    if (snapshot.gravity.warningActive) {
      const pulse = this.bridge?.reducedMotion ? 0.85 : 0.4 + 0.6 * Math.abs(Math.sin(time * 0.015));
      this.warningRing.setAlpha(pulse);
      const nextAngle = this.directionToAngle(snapshot.gravity.nextDirection);
      this.warningBeacon.setPosition(
        -Math.sin(nextAngle) * (r + 62),
        Math.cos(nextAngle) * (r + 62)
      );
      this.warningBeacon.setRotation(nextAngle);
      this.warningBeacon.setAlpha(pulse);
    } else if (warningChanged) {
      this.warningRing.setAlpha(0);
      this.warningBeacon.setAlpha(0);
    }

    // Interpolate and render 8 armored combatant rigs
    const interpolated = this.interpolator.sample();
    const mySlot = this.bridge?.mySlotIndex ?? -1;
    let selfPos: { x: number; y: number } | null = null;

    for (const c of interpolated) {
      const vis = this.playerVisuals.get(c.slotIndex);
      const slotInfo = snapshot.slots[c.slotIndex];
      if (!vis) continue;

      const occupied = slotInfo !== undefined && slotInfo.participantType !== "empty";
      const alive = c.alive && occupied;

      // Trigger falling animation on live -> eliminated transition
      if (vis.prevAlive && !alive && occupied && !vis.isFalling) {
        this.triggerFallingElimination(vis, c.vx, c.vy);
      }
      vis.prevAlive = alive;

      if (!alive) {
        if (!vis.isFalling) {
          vis.container.setVisible(false);
        }
        continue;
      }

      if (vis.isFalling) {
        // Respawned in a new round while tween was lingering
        this.tweens.killTweensOf(vis.container);
        vis.isFalling = false;
        vis.container.setScale(1);
        vis.container.setAlpha(1);
        vis.container.setAngle(0);
      }

      vis.container.setVisible(true);
      vis.shadow.setVisible(true);
      vis.aimArrow.setVisible(true);
      vis.label.setVisible(true);

      vis.lastX = c.x;
      vis.lastY = c.y;
      vis.container.setPosition(c.x, c.y);

      // 2.5D orientation: horizontal flip + subtle vertical aim tilt + 360° floor aim indicator
      const aimAngle = Math.atan2(c.aimY, c.aimX);
      const facingLeft = c.aimX < -0.05;
      vis.sprite.setFlipX(facingLeft);
      vis.sprite.setRotation(
        this.bridge?.reducedMotion ? 0 : Math.max(-0.22, Math.min(0.22, c.aimY * 0.22)) * (facingLeft ? -1 : 1)
      );
      vis.aimArrow.setPosition(Math.cos(aimAngle) * 28, 13 + Math.sin(aimAngle) * 14);
      vis.aimArrow.setRotation(aimAngle);

      const isSelf = c.slotIndex === mySlot;
      const nextText = slotInfo?.displayName || `P${c.slotIndex + 1}`;
      if (vis.lastLabelText !== nextText) {
        vis.lastLabelText = nextText;
        vis.label.setText(nextText);
      }
      if (vis.lastIsSelf !== isSelf) {
        vis.lastIsSelf = isSelf;
        vis.selfRing.setVisible(isSelf);
        vis.label.setColor(isSelf ? "#38bdf8" : "#f1f5f9");
      } else {
        vis.selfRing.setVisible(isSelf);
      }

      if (isSelf) {
        selfPos = { x: c.x, y: c.y };
        vis.selfRing.setScale(this.bridge?.reducedMotion ? 1 : 1 + 0.035 * Math.sin(time * 0.006));
      }

      // Select animation state based on server-authoritative flags & velocity
      const variantKey = `fighter-${(slotInfo?.colorIndex ?? c.slotIndex) % DEFAULT_GAME_CONFIG.maxSlots}`;
      if (vis.fighterVariant !== ((slotInfo?.colorIndex ?? c.slotIndex) % DEFAULT_GAME_CONFIG.maxSlots)) {
        vis.fighterVariant = (slotInfo?.colorIndex ?? c.slotIndex) % DEFAULT_GAME_CONFIG.maxSlots;
        vis.sprite.setTexture(variantKey);
      }

      if (time > vis.hitUntilTime) {
        vis.sprite.clearTint();
      }

      const speed = Math.hypot(c.vx, c.vy);
      if (c.shoveActive) {
        this.playFighterAnim(vis.sprite, `${variantKey}-shove`);
        vis.sprite.setScale(0.8);
      } else if (c.dashActive) {
        this.playFighterAnim(vis.sprite, `${variantKey}-dash`);
        vis.sprite.setScale(0.78);
        if (!this.bridge?.reducedMotion && time - vis.lastDashTrailAt > 48) {
          vis.lastDashTrailAt = time;
          const ghost = this.add.sprite(c.x, c.y + 16, variantKey, 3);
          ghost.setOrigin(0.5, 0.82);
          ghost.setScale(0.74);
          ghost.setFlipX(facingLeft);
          ghost.setTint(0x38bdf8);
          ghost.setAlpha(0.32);
          this.tweens.add({
            targets: ghost,
            alpha: 0,
            duration: 150,
            onComplete: () => ghost.destroy()
          });
        }
      } else if (time < vis.hitUntilTime) {
        this.playFighterAnim(vis.sprite, `${variantKey}-hit`);
        vis.sprite.setScale(0.76);
      } else if (speed > 28) {
        this.playFighterAnim(vis.sprite, `${variantKey}-run`);
        vis.sprite.setScale(0.76);
      } else {
        this.playFighterAnim(vis.sprite, `${variantKey}-idle`);
        vis.sprite.setScale(0.76);
      }
    }

    // Sample and emit player inputs when actively playing (~45 Hz baseline + immediate action bursts, safely under 65/s server cap)
    const dashDown = Boolean(this.keys.space?.isDown || this.keys.shift?.isDown);
    const shoveDown = Boolean(this.keys.keyE?.isDown);
    const dashTrigger = (dashDown && !this.dashWasDown) || this.touchDashQueued;
    const shoveTrigger = (shoveDown && !this.shoveWasDown) || this.touchShoveQueued;

    if (
      snapshot.phase === "playing" &&
      this.bridge &&
      (dashTrigger || shoveTrigger || time - this.lastInputSentAt >= 22)
    ) {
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
    } else if (snapshot.phase !== "playing") {
      this.dashWasDown = dashDown;
      this.shoveWasDown = shoveDown;
      this.touchDashQueued = false;
      this.touchShoveQueued = false;
    }
  }
}
