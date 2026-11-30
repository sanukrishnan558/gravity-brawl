export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_REGEX = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(normalizeRoomCode(code));
}

export function generateRoomCode(randomFn: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(randomFn() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

/**
 * Strips HTML markup & control characters, trims, collapses whitespace, and guarantees 2..16 chars.
 */
export function sanitizeDisplayName(
  raw: string,
  fallbackNum: number = Math.floor(1000 + Math.random() * 9000)
): string {
  const withoutTags = raw.replace(/[<>]/g, "");
  // Strip ASCII control chars without triggering eslint no-control-regex
  let noControls = "";
  for (let i = 0; i < withoutTags.length; i++) {
    const code = withoutTags.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      noControls += withoutTags[i];
    }
  }
  const collapsed = noControls.replace(/\s+/g, " ").trim().slice(0, 16).trim();
  if (collapsed.length < 2) {
    const suffix = String(Math.abs(Math.floor(fallbackNum)) % 10000).padStart(4, "0");
    return `Pilot-${suffix}`;
  }
  return collapsed;
}

export function clampMoveVector(x: number, y: number): { moveX: number; moveY: number } {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { moveX: 0, moveY: 0 };
  }
  const mag = Math.hypot(x, y);
  if (mag <= 1) {
    return { moveX: x, moveY: y };
  }
  return { moveX: x / mag, moveY: y / mag };
}

export function normalizeAimVector(
  x: number,
  y: number,
  fallbackX = 1,
  fallbackY = 0
): { aimX: number; aimY: number } {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { aimX: fallbackX, aimY: fallbackY };
  }
  const mag = Math.hypot(x, y);
  if (mag < 1e-6) {
    return { aimX: fallbackX, aimY: fallbackY };
  }
  return { aimX: x / mag, aimY: y / mag };
}
