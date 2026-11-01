"use client";

import { useEffect, useRef } from "react";
import { OceanEngine, type OceanOptions } from "./engine";
import type { KeepOut, SharkSpec } from "./world";

/**
 * Glyphs come from the canvas's font-family, so give it (or a parent) a
 * monospace font. `keepOut` holds areas (client px) the water swims around;
 * `options` change the water as it swims, without starting it over.
 */
export function AsciiOcean({
  className,
  sharks,
  keepOut,
  options,
}: {
  className?: string;
  sharks?: SharkSpec[];
  keepOut?: { readonly current: readonly KeepOut[] };
  options?: Partial<OceanOptions>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<OceanEngine | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new OceanEngine(canvas, sharks, keepOut);
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // The roster, and where the areas are kept, are fixed for the life of the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { fish, surface, splash } = options ?? {};
  useEffect(() => {
    engineRef.current?.setOptions({ fish, surface, splash });
  }, [fish, surface, splash]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`ascii-ocean ${className ?? ""}`} />;
}
