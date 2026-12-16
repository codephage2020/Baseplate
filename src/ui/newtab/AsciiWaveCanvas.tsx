import { useEffect, useRef } from 'react'
export function AsciiWaveCanvas({ theme, dimmed }: {theme: string; dimmed: boolean}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let animId: number;
    let width = 0;
    let height = 0;
    const mouse = { x: -999, y: -999 };
    const chars = ' .,:;~=+*';

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (still) animId = requestAnimationFrame(render)
    };

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };


    let t = 0;
    const render = () => {
      t += 0.012;
      ctx.clearRect(0, 0, width, height);

      const cellW = 24;
      const cellH = 26;
      const cols = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);
      const isDark = theme === 'dark';
      const baseAlpha = (dimmed ? 0.06 : 0.16);

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW / 2;
          const y = r * cellH + cellH / 2;

          const wave =
            Math.sin(c * 0.18 + t) * 0.5 +
            Math.cos(r * 0.22 - t * 0.75) * 0.5 +
            Math.sin((c + r) * 0.1 + t * 0.45) * 0.35;

          const dx = x - mouse.x;
          const dy = y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const ripple = dist < 180 ? (1 - dist / 180) * 1.1 : 0;

          const norm = Math.max(0, Math.min(1, (wave + 1.35) / 2.7 + ripple * 0.45));
          const charIdx = Math.floor(norm * (chars.length - 1));
          const ch = chars[charIdx];
          if (ch === ' ') continue;

          const alpha = Math.min(0.45, baseAlpha * (0.4 + norm * 0.9 + ripple));
          ctx.fillStyle = isDark
            ? `rgba(218, 224, 236, ${alpha.toFixed(3)})`
            : `rgba(32, 35, 42, ${alpha.toFixed(3)})`;
          ctx.fillText(ch, x, y);
        }
      }

      if (!still) animId = requestAnimationFrame(render);
    };

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove)
    if (!still) animId = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [theme, dimmed]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0 transition-opacity duration-700"
      style={{ opacity: dimmed ? 0.45 : 1 }}
    />
  );
}
