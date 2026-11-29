import { secureShuffle, generateRoomCode, generateToken, hashToken } from './crypto';

describe('crypto utils', () => {
  it('generates unique room codes of expected length', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 500; i += 1) {
      const code = generateRoomCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]+$/);
      codes.add(code);
    }
    expect(codes.size).toBeGreaterThan(490);
  });

  it('generates tokens that hash consistently', () => {
    const token = generateToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(hashToken(generateToken()));
    expect(hashToken(token)).not.toContain(token);
  });

  it('does not mutate the original array length', () => {
    const items = [1, 2, 3, 4, 5];
    const shuffled = secureShuffle([...items]);
    expect(shuffled).toHaveLength(items.length);
    expect([...shuffled].sort()).toEqual(items);
  });

  it('actually permutes arrays with duplicate-free elements', () => {
    const base = Array.from({ length: 50 }, (_, i) => i);
    let changed = false;
    for (let i = 0; i < 20; i += 1) {
      const shuffled = secureShuffle([...base]);
      expect([...shuffled].sort((a, b) => a - b)).toEqual(base);
      if (shuffled.some((v, idx) => v !== base[idx])) changed = true;
    }
    expect(changed).toBe(true);
  });
});
