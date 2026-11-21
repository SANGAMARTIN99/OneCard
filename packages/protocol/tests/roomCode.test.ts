/** Room-code utilities (spec §6). */

import {
  ROOM_CODE_ALPHABET,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from '../src/index.js';

describe('room codes', () => {
  it('generates 4-character codes from the unambiguous alphabet', () => {
    // Seeded deterministic RNG: always picks index 0.
    expect(generateRoomCode(() => 0)).toBe('AAAA');
    // Always the last index.
    expect(generateRoomCode(() => 0.999)).toBe(
      ROOM_CODE_ALPHABET.slice(-1).repeat(4),
    );
  });

  it('never contains I, O, 0 or 1', () => {
    const random = () => 0.42; // deterministic mixed pick
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode(random);
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    }
  });

  it('normalizes case and whitespace (codes are case-insensitive)', () => {
    expect(normalizeRoomCode(' kd4x ')).toBe('KD4X');
  });

  it('validates codes', () => {
    expect(isValidRoomCode('KD4X')).toBe(true);
    expect(isValidRoomCode('kd4x')).toBe(false);
    expect(isValidRoomCode('KIO1')).toBe(false);
    expect(isValidRoomCode('KD4')).toBe(false);
    expect(isValidRoomCode('KD4XY')).toBe(false);
    expect(isValidRoomCode('')).toBe(false);
  });
});
