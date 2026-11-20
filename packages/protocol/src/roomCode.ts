/**
 * Room codes (spec §6): 4 characters from an unambiguous alphabet
 * (no I, O, 0, 1). Case-insensitive; rooms expire when idle.
 */

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const ROOM_CODE_LENGTH = 4;

/** Normalizes user input: trims, uppercases. (Case-insensitive codes.) */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidRoomCode(code: string): boolean {
  return (
    code.length === ROOM_CODE_LENGTH &&
    [...code].every((c) => ROOM_CODE_ALPHABET.includes(c))
  );
}

/**
 * Generates a random room code. The host injects its RNG (the server passes a
 * crypto-backed generator; tests pass a seeded one).
 */
export function generateRoomCode(rng: () => number): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const index = Math.min(
      Math.floor(rng() * ROOM_CODE_ALPHABET.length),
      ROOM_CODE_ALPHABET.length - 1,
    );
    code += ROOM_CODE_ALPHABET[index];
  }
  return code;
}
