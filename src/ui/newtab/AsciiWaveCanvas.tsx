import { useEffect, useRef } from 'react'

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim()
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) / 255,
      parseInt(clean[1] + clean[1], 16) / 255,
      parseInt(clean[2] + clean[2], 16) / 255,
    ]
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ]
  }
  return [0.78, 0.35, 0.2]
}

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_energy;
uniform float u_dark;
uniform float u_dim;
uniform vec3 u_accent;
uniform vec3 u_accent2;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = u_time * 0.14;
  float n1 = fbm(p * 1.35 + vec2(t, -t * 0.55));
  float n2 = fbm(p * 2.1 - vec2(t * 0.7, t * 0.45) + n1 * 0.85);

  // Sculpted Turrell Solstice Horizon Arc: vast planetary rim behind the stage
  vec2 arcCenter = vec2(0.0, -1.42);
  float arcRadius = 1.62;
  float distArc = length(p - arcCenter) - arcRadius;
  float warpedDist = distArc + (n2 - 0.5) * 0.065;

  // Razor corona + atmospheric scatter bloom
  float corona = exp(-abs(warpedDist) * 14.0);
  float upperMist = exp(-max(warpedDist, 0.0) * 3.6) * smoothstep(-0.18, 0.06, warpedDist);
  float lowerVelvet = smoothstep(0.02, -0.14, warpedDist);

  // Diagonal architectural glass-louver caustics
  float causticWave = sin((p.x * 2.6 + p.y * 1.4) + n1 * 3.2 - t * 2.4) * 0.5 + 0.5;
  float caustic = pow(causticWave, 3.0) * exp(-length(p - vec2(0.0, 0.14)) * 1.15);

  // Pointer optical refraction halo
  vec2 mp = vec2((u_mouse.x - 0.5) * aspect, (1.0 - u_mouse.y) - 0.5);
  float mDist = length(p - mp);
  float pointerBloom = exp(-mDist * 3.1) * (0.28 + u_energy * 0.48);

  // Blend primary and secondary chromatic wavelengths across horizon
  float specMix = smoothstep(-0.65, 0.65, p.x + (n1 - 0.5) * 0.55);
  vec3 prism = mix(u_accent, u_accent2, specMix);

  // Subtle architectural precision grid fading softly away from horizon
  vec2 gridUv = gl_FragCoord.xy / 64.0;
  vec2 gridCell = abs(fract(gridUv - 0.5) - 0.5) / max(fwidth(gridUv), vec2(0.001));
  float gridLine = 1.0 - min(min(gridCell.x, gridCell.y), 1.0);
  float gridMask = exp(-abs(warpedDist) * 2.4) * 0.55 + 0.12;

  // Night: Deep Obsidian Observatory with sculpted planetary solstice corona
  vec3 darkBase = vec3(0.024, 0.023, 0.029);
  vec3 darkZenith = vec3(0.044, 0.041, 0.052);
  vec3 colDark = mix(darkBase, darkZenith, smoothstep(-0.35, 0.60, uv.y));
  colDark += prism * upperMist * 0.36;
  colDark += mix(prism, vec3(1.0, 0.94, 0.86), 0.46) * corona * 0.48;
  colDark += prism * caustic * 0.14;
  colDark += mix(prism, vec3(1.0, 0.92, 0.82), 0.35) * pointerBloom * 0.24;
  colDark = mix(colDark, vec3(0.018, 0.017, 0.022), lowerVelvet * 0.72);
  colDark += vec3(1.0, 0.96, 0.90) * gridLine * gridMask * 0.036;

  // Daylight: Sun-warmed architectural mineral paper + celadon-terracotta skylight
  vec3 lightPaper = vec3(0.955, 0.938, 0.905);
  vec3 lightWarm = vec3(0.988, 0.976, 0.952);
  vec3 colLight = mix(lightPaper, lightWarm, smoothstep(0.10, 0.95, uv.y));
  vec3 softPrism = mix(vec3(0.96, 0.93, 0.88), prism, 0.44);
  colLight = mix(colLight, softPrism, upperMist * 0.48);
  colLight = mix(colLight, mix(vec3(1.0, 0.98, 0.95), prism, 0.32), corona * 0.62);
  colLight += (prism - 0.5) * caustic * 0.09;
  colLight = mix(colLight, mix(lightWarm, prism, 0.26), pointerBloom * 0.32);
  colLight = mix(colLight, vec3(0.916, 0.896, 0.858), lowerVelvet * 0.38);
  colLight -= vec3(0.11, 0.095, 0.085) * gridLine * gridMask * 0.06;

  vec3 col = mix(colLight, colDark, u_dark);

  // Subtle dimming veil when typing or opening dialogs
  vec3 dimTarget = mix(vec3(0.945, 0.932, 0.906), vec3(0.032, 0.031, 0.036), u_dark);
  col = mix(col, dimTarget, u_dim * 0.45);

  // Fine photographic film grain to eliminate banding and add material warmth
  float grain = (hash(gl_FragCoord.xy + fract(u_time * 13.7)) - 0.5) * 0.018;
  col += grain;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`

function initWebGL(canvas: HTMLCanvasElement) {
  try {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
    if (!gl || typeof gl.createShader !== 'function') return null

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const vs = compile(gl.VERTEX_SHADER, VERT)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return null

    const program = gl.createProgram()
    if (!program) return null
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)

    const loc = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    gl.useProgram(program)

    return {
      gl,
      program,
      uniforms: {
        res: gl.getUniformLocation(program, 'u_res'),
        time: gl.getUniformLocation(program, 'u_time'),
        mouse: gl.getUniformLocation(program, 'u_mouse'),
        energy: gl.getUniformLocation(program, 'u_energy'),
        dark: gl.getUniformLocation(program, 'u_dark'),
        dim: gl.getUniformLocation(program, 'u_dim'),
        accent: gl.getUniformLocation(program, 'u_accent'),
        accent2: gl.getUniformLocation(program, 'u_accent2'),
      },
      destroy() {
        gl.deleteBuffer(buf)
        gl.deleteShader(vs)
        gl.deleteShader(fs)
        gl.deleteProgram(program)
      },
    }
  } catch {
    return null
  }
}

/**
 * Real-time Solstice Horizon Atmospheric Canvas.
 * Uses a custom WebGL2 GLSL optical light & planetary corona shader with live
 * active-AI chromatic interpolation, graceful Canvas 2D fallback, tab visibility
 * pausing, and static museum-grade rendering under prefers-reduced-motion.
 */
export function AsciiWaveCanvas({
  theme,
  dimmed,
  accent = '#C85A32',
  accent2 = '#E09A48',
}: {
  theme: string
  dimmed: boolean
  accent?: string
  accent2?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const targetState = useRef({
    dark: theme === 'dark' ? 1 : 0,
    dim: dimmed ? 1 : 0,
    accent: hexToRgb(accent),
    accent2: hexToRgb(accent2),
  })

  targetState.current.dark = theme === 'dark' ? 1 : 0
  targetState.current.dim = dimmed ? 1 : 0
  targetState.current.accent = hexToRgb(accent)
  targetState.current.accent2 = hexToRgb(accent2)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

    const webgl = initWebGL(canvas)
    const raw2d = webgl ? null : canvas.getContext('2d')
    const ctx2d = raw2d && typeof raw2d.createRadialGradient === 'function' ? raw2d : null
    if (!webgl && !ctx2d) return

    let animId = 0
    let width = 0
    let height = 0
    let dpr = 1
    let hidden = document.visibilityState === 'hidden'

    const mouse = { tx: 0.5, ty: 0.36, x: 0.5, y: 0.36, energy: 0 }
    const current = {
      dark: targetState.current.dark,
      dim: targetState.current.dim,
      accent: [...targetState.current.accent] as [number, number, number],
      accent2: [...targetState.current.accent2] as [number, number, number],
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, webgl ? 1.5 : 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      if (webgl) {
        webgl.gl.viewport(0, 0, canvas.width, canvas.height)
      } else if (ctx2d) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      if (still) drawFrame(0.6)
    }

    const onMove = (e: MouseEvent) => {
      if (!width || !height) return
      mouse.tx = e.clientX / width
      mouse.ty = e.clientY / height
      mouse.energy = Math.min(1, mouse.energy + 0.14)
    }

    const onVisibility = () => {
      hidden = document.visibilityState === 'hidden'
      if (!hidden && !still) {
        cancelAnimationFrame(animId)
        animId = requestAnimationFrame(loop)
      }
    }

    const lerp = (a: number, b: number, k: number) => a + (b - a) * k

    const draw2d = (t: number) => {
      if (!ctx2d || !width || !height) return
      const isDark = current.dark > 0.5
      const [r1, g1, b1] = current.accent.map((v) => Math.round(v * 255))
      const [r2, g2, b2] = current.accent2.map((v) => Math.round(v * 255))

      ctx2d.fillStyle = isDark ? '#08080A' : '#F4F0E8'
      ctx2d.fillRect(0, 0, width, height)

      // Atmospheric skylight & horizon eclipse glow
      const cx = width * 0.5
      const cy = height * 1.48
      const rad = Math.max(width, height) * 0.92
      const grad = ctx2d.createRadialGradient(cx, cy, rad * 0.72, cx, cy, rad * 1.28)
      if (isDark) {
        grad.addColorStop(0, 'rgba(6, 6, 8, 0.96)')
        grad.addColorStop(0.54, `rgba(${r1}, ${g1}, ${b1}, 0.28)`)
        grad.addColorStop(0.62, `rgba(${r2}, ${g2}, ${b2}, 0.16)`)
        grad.addColorStop(1, 'rgba(8, 8, 10, 0)')
      } else {
        grad.addColorStop(0, 'rgba(235, 229, 218, 0.7)')
        grad.addColorStop(0.54, `rgba(${r1}, ${g1}, ${b1}, 0.14)`)
        grad.addColorStop(0.66, `rgba(${r2}, ${g2}, ${b2}, 0.08)`)
        grad.addColorStop(1, 'rgba(244, 240, 232, 0)')
      }
      ctx2d.fillStyle = grad
      ctx2d.fillRect(0, 0, width, height)

      // Pointer caustic bloom
      const px = mouse.x * width
      const py = mouse.y * height
      const pGrad = ctx2d.createRadialGradient(px, py, 0, px, py, Math.max(width, height) * 0.28)
      pGrad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${isDark ? 0.16 : 0.09})`)
      pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx2d.fillStyle = pGrad
      ctx2d.fillRect(0, 0, width, height)

      // Delicate architectural grid
      ctx2d.strokeStyle = isDark ? 'rgba(255, 248, 238, 0.035)' : 'rgba(28, 24, 19, 0.04)'
      ctx2d.lineWidth = 1
      ctx2d.beginPath()
      const step = 64
      const shift = (t * 4) % step
      for (let x = shift; x < width; x += step) {
        ctx2d.moveTo(x, 0)
        ctx2d.lineTo(x, height)
      }
      for (let y = 0; y < height; y += step) {
        ctx2d.moveTo(0, y)
        ctx2d.lineTo(width, y)
      }
      ctx2d.stroke()
    }

    let lastNow = performance.now()
    const drawFrame = (t: number, dt = 0.016) => {
      const kTheme = still ? 1 : 1 - Math.exp(-dt * 9.0)
      const kColor = still ? 1 : 1 - Math.exp(-dt * 5.2)
      const kMouse = still ? 1 : 1 - Math.exp(-dt * 6.0)
      current.dark = lerp(current.dark, targetState.current.dark, kTheme)
      current.dim = lerp(current.dim, targetState.current.dim, kTheme)
      for (let i = 0; i < 3; i++) {
        current.accent[i] = lerp(current.accent[i], targetState.current.accent[i], kColor)
        current.accent2[i] = lerp(current.accent2[i], targetState.current.accent2[i], kColor)
      }
      mouse.x = lerp(mouse.x, mouse.tx, kMouse)
      mouse.y = lerp(mouse.y, mouse.ty, kMouse)
      mouse.energy *= Math.exp(-dt * 3.5)

      if (webgl) {
        const { gl, uniforms } = webgl
        gl.uniform2f(uniforms.res, canvas.width, canvas.height)
        gl.uniform1f(uniforms.time, t)
        gl.uniform2f(uniforms.mouse, mouse.x, mouse.y)
        gl.uniform1f(uniforms.energy, mouse.energy)
        gl.uniform1f(uniforms.dark, current.dark)
        gl.uniform1f(uniforms.dim, current.dim)
        gl.uniform3f(uniforms.accent, current.accent[0], current.accent[1], current.accent[2])
        gl.uniform3f(uniforms.accent2, current.accent2[0], current.accent2[1], current.accent2[2])
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      } else {
        draw2d(t)
      }
    }

    const start = performance.now()
    const loop = (now: number) => {
      if (hidden) return
      const dt = Math.min(0.25, Math.max(0.001, (now - lastNow) * 0.001))
      lastNow = now
      drawFrame((now - start) * 0.001, dt)
      if (!still) animId = requestAnimationFrame(loop)
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMove, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    if (!still) animId = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('visibilitychange', onVisibility)
      webgl?.destroy()
    }
  }, [])

  // Under reduced motion, re-render once when theme or accent changes
  useEffect(() => {
    if (typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches) return
    window.dispatchEvent(new Event('resize'))
  }, [theme, dimmed, accent, accent2])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 size-full transition-opacity duration-500"
      style={{ opacity: dimmed ? 0.55 : 1 }}
    />
  )
}
