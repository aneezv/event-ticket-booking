import { useMemo } from 'react';
import { encodeQrMatrix } from '../utils/qr-code';

interface TicketQrCodeProps {
  value: string;
  label: string;
  size?: number;
}

/**
 * Renders a scannable SVG QR code matrix with a standard quiet zone for digital event passes.
 */
export function TicketQrCode({ value, label, size = 128 }: TicketQrCodeProps) {
  const matrix = useMemo(() => encodeQrMatrix(value), [value]);
  const quietZone = 2;
  const viewBoxSize = matrix.length + quietZone * 2;

  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      className="rounded-xl border border-border bg-white p-1.5 shadow-xs"
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((isDark, c) =>
          isDark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={1}
              height={1}
              fill="#191918"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
