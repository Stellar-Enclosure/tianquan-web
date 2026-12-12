import { useEffect, useRef } from 'react'

export interface AuroraBackgroundProps {
  colorStops?: readonly [string, string, string]
  amplitude?: number
  blend?: number
  speed?: number
}

const VERT_SHADER = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const FRAG_SHADER = `
precision highp float;
uniform float uTime;
uniform float uAmplitude;
uniform float uBlend;
uniform vec2 uResolution;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.xy;
  vec3 ramp = uv.x < 0.5
    ? mix(uColor1, uColor2, uv.x * 2.0)
    : mix(uColor2, uColor3, (uv.x - 0.5) * 2.0);

  float height = snoise(vec2(uv.x * 1.9 + uTime * 0.08, uTime * 0.16)) * 0.5 * uAmplitude;
  height += snoise(vec2(uv.x * 3.4 - uTime * 0.06, uTime * 0.11)) * 0.22 * uAmplitude;
  height = exp(height);
  float wave = (uv.y * 2.0 - height + 0.22);
  float intensity = 0.58 * wave;

  float midPoint = 0.24;
  float auroraAlpha = smoothstep(midPoint - uBlend * 0.5, midPoint + uBlend * 0.5, intensity);
  vec3 baseBg = vec3(0.028, 0.043, 0.095);
  vec3 color = mix(baseBg, ramp * (0.65 + 0.45 * intensity), clamp(auroraAlpha * 0.82, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
}
`

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const num = parseInt(clean, 16)
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255]
}

export function AuroraBackground({
  colorStops = ['#38bdf8', '#6366f1', '#10b981'],
  amplitude = 1.05,
  blend = 0.55,
  speed = 0.85,
}: AuroraBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let gl: WebGLRenderingContext | null = null
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' })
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
    const uAmplitude = gl.getUniformLocation(program, 'uAmplitude')
    const uBlend = gl.getUniformLocation(program, 'uBlend')
    const uResolution = gl.getUniformLocation(program, 'uResolution')
    const uColor1 = gl.getUniformLocation(program, 'uColor1')
    const uColor2 = gl.getUniformLocation(program, 'uColor2')
    const uColor3 = gl.getUniformLocation(program, 'uColor3')

    const c1 = hexToRgb(colorStops[0])
    const c2 = hexToRgb(colorStops[1])
    const c3 = hexToRgb(colorStops[2])
    gl.uniform3f(uColor1, c1[0], c1[1], c1[2])
    gl.uniform3f(uColor2, c2[0], c2[1], c2[2])
    gl.uniform3f(uColor3, c3[0], c3[1], c3[2])
    gl.uniform1f(uAmplitude, amplitude)
    gl.uniform1f(uBlend, blend)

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
      gl!.uniform1f(uTime, elapsed)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
      rafId = window.requestAnimationFrame(render)
    }
    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      gl!.deleteProgram(program)
      gl!.deleteShader(vs)
      gl!.deleteShader(fs)
      gl!.deleteBuffer(buffer)
    }
  }, [colorStops, amplitude, blend, speed])

  return <canvas ref={canvasRef} className="rb-aurora-canvas" aria-hidden="true" />
}
