import { useEffect, useRef, useState, type ReactNode } from 'react';

interface MarqueeTextProps {
  text: string;
  className?: string;
  children?: ReactNode;
}

/**
 * Authentic transit-display marquee text:
 * - Static when text fits inside its container.
 * - Smoothly ping-pong scrolls inside the clipped frame whenever it overflows
 *   (no awkward ellipsis truncation or overflowing borders).
 */
export function MarqueeText({ text, className = '', children }: MarqueeTextProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      const inner = innerRef.current;
      if (!container || !inner) return;
      const diff = inner.scrollWidth - container.clientWidth;
      setOverflowPx(diff > 2 ? Math.ceil(diff) + 6 : 0);
    };

    measure();
    const raf = requestAnimationFrame(measure);
    if (typeof ResizeObserver === 'undefined') {
      return () => cancelAnimationFrame(raf);
    }
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    if (innerRef.current) ro.observe(innerRef.current);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [text]);

  const durationSec = Math.max(4.5, Math.min(16, overflowPx / 26 + 3.2));

  return (
    <span
      ref={containerRef}
      className={`mp-mq-clip ${overflowPx > 0 ? 'is-scrolling' : ''} ${className}`.trim()}
      title={text}
    >
      <span
        ref={innerRef}
        className="mp-mq-track"
        style={
          overflowPx > 0
            ? ({
                '--mq-dist': `-${overflowPx}px`,
                '--mq-dur': `${durationSec.toFixed(2)}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {children ?? text}
      </span>
    </span>
  );
}
