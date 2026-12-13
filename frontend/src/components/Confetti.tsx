const COLORS = ['#f06449', '#8ac7c0', '#b5a8d5', '#d89aa2', '#9bbf7d'];
const PIECES = Array.from({ length: 24 }, (_, index) => index);

/**
 * Pointer-events-free burst of falling confetti pieces, positioned over the nearest relative parent.
 */
export function Confetti() {
  return (
    <div
      aria-hidden="true"
      data-testid="booking-confetti"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl motion-reduce:hidden"
    >
      {PIECES.map((index) => (
        <span
          key={index}
          className="confetti-piece absolute top-0 h-2.5 w-1.5 rounded-[1px]"
          style={
            {
              left: `${(index * 37) % 100}%`,
              backgroundColor: COLORS[index % COLORS.length],
              animationDelay: `${(index % 6) * 90}ms`,
              '--confetti-drift': `${((index % 5) - 2) * 22}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
