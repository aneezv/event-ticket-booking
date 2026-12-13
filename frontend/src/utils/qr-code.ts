interface QrVersionSpec {
  version: number;
  size: number;
  dataBytes: number;
  ecBytes: number;
  alignmentCenters: number[];
}

// ISO/IEC 18004 Versions 1..5 at Error Correction Level L (single Reed-Solomon block)
const QR_VERSIONS: QrVersionSpec[] = [
  { version: 1, size: 21, dataBytes: 19, ecBytes: 7, alignmentCenters: [] },
  {
    version: 2,
    size: 25,
    dataBytes: 34,
    ecBytes: 10,
    alignmentCenters: [6, 18],
  },
  {
    version: 3,
    size: 29,
    dataBytes: 55,
    ecBytes: 15,
    alignmentCenters: [6, 22],
  },
  {
    version: 4,
    size: 33,
    dataBytes: 80,
    ecBytes: 20,
    alignmentCenters: [6, 26],
  },
  {
    version: 5,
    size: 37,
    dataBytes: 108,
    ecBytes: 26,
    alignmentCenters: [6, 30],
  },
];

// Format bits for Error Correction Level L (01) with Mask Pattern 0 (000), XOR 0x5412
const FORMAT_BITS_L_MASK0 = 0x77c4;

function initGf256Tables(): { exp: Uint8Array; log: Uint8Array } {
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    exp[i] = value;
    log[value] = i;
    value <<= 1;
    if (value & 0x100) {
      value ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    exp[i] = exp[i - 255];
  }
  return { exp, log };
}

const GF = initGf256Tables();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) {
    return 0;
  }
  return GF.exp[GF.log[a] + GF.log[b]];
}

function buildGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF.exp[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeEcBytes(data: Uint8Array, ecCount: number): Uint8Array {
  const generator = buildGeneratorPoly(ecCount);
  const buffer = new Uint8Array(data.length + ecCount);
  buffer.set(data, 0);

  for (let i = 0; i < data.length; i += 1) {
    const lead = buffer[i];
    if (lead === 0) {
      continue;
    }
    for (let j = 0; j < generator.length; j += 1) {
      buffer[i + j] ^= gfMul(generator[j], lead);
    }
  }

  return buffer.slice(data.length);
}

function pushBits(bits: number[], value: number, width: number): void {
  for (let shift = width - 1; shift >= 0; shift -= 1) {
    bits.push((value >> shift) & 1);
  }
}

function buildDataCodewords(
  payloadBytes: Uint8Array,
  dataBytes: number,
): Uint8Array {
  const maxBytes = dataBytes - 2; // 4-bit mode + 8-bit length + 4-bit terminator overhead
  const clipped = payloadBytes.slice(0, Math.max(0, maxBytes));
  const bits: number[] = [];

  pushBits(bits, 0b0100, 4); // Byte mode
  pushBits(bits, clipped.length, 8);
  for (const byte of clipped) {
    pushBits(bits, byte, 8);
  }

  const totalDataBits = dataBytes * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < terminatorLen; i += 1) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const out = new Uint8Array(dataBytes);
  const byteCount = Math.min(dataBytes, bits.length / 8);
  for (let i = 0; i < byteCount; i += 1) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | bits[i * 8 + b];
    }
    out[i] = val;
  }

  const padBytes = [0xec, 0x11];
  for (let i = byteCount; i < dataBytes; i += 1) {
    out[i] = padBytes[(i - byteCount) % 2];
  }

  return out;
}

function placeFinder(
  modules: boolean[][],
  isFunction: boolean[][],
  startRow: number,
  startCol: number,
): void {
  const n = modules.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = startRow + dr;
      const c = startCol + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) {
        continue;
      }
      const inOuterRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inCenterBox = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      const isDark =
        dr >= 0 &&
        dr <= 6 &&
        dc >= 0 &&
        dc <= 6 &&
        (inOuterRing || inCenterBox);
      modules[r][c] = isDark;
      isFunction[r][c] = true;
    }
  }
}

function placeAlignment(
  modules: boolean[][],
  isFunction: boolean[][],
  centerRow: number,
  centerCol: number,
): void {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (isFunction[r][c]) {
        return;
      }
    }
  }

  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      const onBorder = Math.abs(dr) === 2 || Math.abs(dc) === 2;
      const atCenter = dr === 0 && dc === 0;
      modules[r][c] = onBorder || atCenter;
      isFunction[r][c] = true;
    }
  }
}

function reserveFormatAndTiming(
  modules: boolean[][],
  isFunction: boolean[][],
  version: number,
): void {
  const n = modules.length;

  for (let i = 8; i < n - 8; i += 1) {
    const dark = i % 2 === 0;
    modules[6][i] = dark;
    isFunction[6][i] = true;
    modules[i][6] = dark;
    isFunction[i][6] = true;
  }

  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = n - 8; i < n; i += 1) {
    isFunction[8][i] = true;
  }
  for (let i = n - 7; i < n; i += 1) {
    isFunction[i][8] = true;
  }

  modules[4 * version + 9][8] = true;
  isFunction[4 * version + 9][8] = true;
}

function writeFormatBits(modules: boolean[][]): void {
  const n = modules.length;
  for (let i = 0; i < 15; i += 1) {
    const bit = ((FORMAT_BITS_L_MASK0 >> i) & 1) === 1;

    if (i < 6) {
      modules[i][8] = bit;
    } else if (i < 8) {
      modules[i + 1][8] = bit;
    } else {
      modules[n - 15 + i][8] = bit;
    }

    if (i < 8) {
      modules[8][n - 1 - i] = bit;
    } else if (i < 9) {
      modules[8][15 - i] = bit;
    } else {
      modules[8][14 - i] = bit;
    }
  }
}

/**
 * Encodes a UTF-8 string into a Byte-mode QR code boolean matrix (ISO/IEC 18004 Level L).
 */
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec =
    QR_VERSIONS.find((candidate) => bytes.length <= candidate.dataBytes - 2) ??
    QR_VERSIONS[QR_VERSIONS.length - 1];

  const data = buildDataCodewords(bytes, spec.dataBytes);
  const ec = computeEcBytes(data, spec.ecBytes);
  const codewords = new Uint8Array(data.length + ec.length);
  codewords.set(data, 0);
  codewords.set(ec, data.length);

  const n = spec.size;
  const modules = Array.from({ length: n }, () =>
    new Array<boolean>(n).fill(false),
  );
  const isFunction = Array.from({ length: n }, () =>
    new Array<boolean>(n).fill(false),
  );

  placeFinder(modules, isFunction, 0, 0);
  placeFinder(modules, isFunction, 0, n - 7);
  placeFinder(modules, isFunction, n - 7, 0);

  for (const r of spec.alignmentCenters) {
    for (const c of spec.alignmentCenters) {
      placeAlignment(modules, isFunction, r, c);
    }
  }

  reserveFormatAndTiming(modules, isFunction, spec.version);

  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) {
      col -= 1;
    }
    for (let step = 0; step < n; step += 1) {
      const row = upward ? n - 1 - step : step;
      for (let offset = 0; offset < 2; offset += 1) {
        const c = col - offset;
        if (isFunction[row][c]) {
          continue;
        }
        let bit = false;
        if (bitIndex < totalBits) {
          const byte = codewords[bitIndex >> 3];
          bit = ((byte >> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex += 1;
        }
        // Apply mask 0 ((row + col) % 2 === 0)
        if ((row + c) % 2 === 0) {
          bit = !bit;
        }
        modules[row][c] = bit;
      }
    }
    upward = !upward;
  }

  writeFormatBits(modules);
  return modules;
}
