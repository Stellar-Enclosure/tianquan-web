import { useEffect, useRef } from 'react'

export interface AuroraBackgroundProps {
  speed?: number
  mouseReact?: boolean
}

const VERT_SHADER = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`

// React Bits Iridescence + Aurora domain-warped luminous silk shader
const FRAG_SHADER = `
precision highp float;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;

void main() {
  float mr = min(uResolution.x, uResolution.y);
  vec2 uv = (gl_FragCoord.xy * 2.0 - uResolution.xy) / mr;
  uv += (uMouse - vec2(0.5)) * 0.16;

  float d = -uTime * 0.38;
  float a = 0.0;
  for (float i = 0.0; i < 8.0; ++i) {
    a += cos(i - d - a * uv.x);
    d += sin(uv.y * i + a);
  }
  d += uTime * 0.38;

  vec3 wave = 0.5 + 0.5 * cos(vec3(d, a, d * 0.55 + a * 0.45) * 0.52 + vec3(0.15, 0.55, 1.05));

  vec3 twilightBase  = vec3(0.090, 0.155, 0.345);
  vec3 royalBlue     = vec3(0.180, 0.420, 0.850);
  vec3 auroraCyan    = vec3(0.210, 0.740, 0.910);
  vec3 irisViolet    = vec3(0.455, 0.345, 0.875);
  vec3 pearlHighlight= vec3(0.680, 0.850, 0.990);

  vec3 col = mix(twilightBase, royalBlue, smoothstep(0.10, 0.85, wave.z));
  col = mix(col, irisViolet, smoothstep(0.28, 0.90, wave.x) * 0.62);
  col = mix(col, auroraCyan, smoothstep(0.42, 0.95, wave.y) * 0.58);
  col = mix(col, pearlHighlight, pow(clamp(wave.y * wave.z, 0.0, 1.0), 3.2) * 0.42);

  vec2 screenUv = gl_FragCoord.xy / uResolution.xy;
  float centerGlow = 1.0 - smoothstep(0.0, 0.95, distance(screenUv, vec2(0.5, 0.48)));
  col += vec3(0.04, 0.09, 0.18) * centerGlow;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

export function AuroraBackground({ speed = 1.0, mouseReact = true }: AuroraBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let gl: WebGLRenderingContext | null = null
    try {
      gl =
        (canvas.getContext('webgl', { alpha: true, antialias: true }) as WebGLRenderingContext | null) ||
        (canvas.getContext('experimental-webgl', { alpha: true, antialias: true }) as WebGLRenderingContext | null)
    } catch {
      gl = null
    }
    if (!gl) return

    const compile = (type: number, source: string) => {
      const shader = gl!.createShader(type)
      if (!shader) return null
      gl!.shaderSource(shader, source)
      gl!.compileShader(shader)
      if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
        gl!.deleteShader(shader)
        return null
      }
      return shader
    }

    const vs = compile(gl.VERTEX_SHADER, VERT_SHADER)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SHADER)
    if (!vs || !fs) return

    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)

    const posLoc = gl.getAttribLocation(program, 'position')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    const uTime = gl.getUniformLocation(program, 'uTime')
    const uResolution = gl.getUniformLocation(program, 'uResolution')
    const uMouse = gl.getUniformLocation(program, 'uMouse')

    let targetMouseX = 0.5
    let targetMouseY = 0.5
    let curMouseX = 0.5
    let curMouseY = 0.5

    const onPointerMove = (e: PointerEvent) => {
      if (!mouseReact) return
      targetMouseX = e.clientX / Math.max(1, window.innerWidth)
      targetMouseY = 1.0 - e.clientY / Math.max(1, window.innerHeight)
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.floor(window.innerWidth * dpr))
      const h = Math.max(1, Math.floor(window.innerHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl!.viewport(0, 0, w, h)
        gl!.uniform2f(uResolution, w, h)
      }
    }
    resize()
    window.addEventListener('resize', resize)

    let rafId = 0
    const start = performance.now()
    const render = (now: number) => {
      const elapsed = ((now - start) / 1000) * speed
      curMouseX += (targetMouseX - curMouseX) * 0.05
      curMouseY += (targetMouseY - curMouseY) * 0.05
      gl!.uniform1f(uTime, elapsed)
      gl!.uniform2f(uMouse, curMouseX, curMouseY)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
      rafId = window.requestAnimationFrame(render)
    }
    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      gl!.deleteProgram(program)
      gl!.deleteShader(vs)
      gl!.deleteShader(fs)
      gl!.deleteBuffer(buffer)
    }
  }, [speed, mouseReact])

  return <canvas ref={canvasRef} className="rb-aurora-canvas" aria-hidden="true" />
}
