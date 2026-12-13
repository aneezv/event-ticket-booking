import { describe, expect, it } from 'vitest';
import { encodeQrMatrix } from '../../src/utils/qr-code';

describe('encodeQrMatrix', () => {
  it('generates a square matrix of at least 21x21 modules with 7x7 corner finder patterns', () => {
    const matrix = encodeQrMatrix('EVENTPASS|b1|EVT-1|TICKETS:2');

    expect(matrix.length).toBeGreaterThanOrEqual(21);
    for (const row of matrix) {
      expect(row).toHaveLength(matrix.length);
    }

    // Top-left finder pattern has solid outer 7x7 dark border corners
    expect(matrix[0][0]).toBe(true);
    expect(matrix[0][6]).toBe(true);
    expect(matrix[6][0]).toBe(true);
    expect(matrix[6][6]).toBe(true);
    expect(matrix[1][1]).toBe(false);
    expect(matrix[3][3]).toBe(true);

    // Top-right and bottom-left finder centers
    const n = matrix.length;
    expect(matrix[3][n - 4]).toBe(true);
    expect(matrix[n - 4][3]).toBe(true);
  });

  it('produces deterministic and distinct matrices for different payloads', () => {
    const first = encodeQrMatrix('EVENTPASS|b1|EVT-1|TICKETS:2');
    const firstRepeat = encodeQrMatrix('EVENTPASS|b1|EVT-1|TICKETS:2');
    const second = encodeQrMatrix('EVENTPASS|b2|EVT-2|TICKETS:4');

    expect(first).toEqual(firstRepeat);
    expect(first).not.toEqual(second);
  });
});
