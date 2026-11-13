// The living table on the home page: a slowly moving surface z = f(x, y), drawn as its level
// curves in the six unit colours. The surface rises under the pointer, and a click sends a
// ripple out across it. One full-screen WebGL2 fragment shader; without WebGL2 the table is
// simply the plain blue, and with reduced motion it is a single still frame.
import { calm } from './progress';

const COLOURS = ['#FF5A36', '#FFD23F', '#2EDBA6', '#FF8CC6', '#7DD3FF', '#C9B1FF'];

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;      // canvas size in device pixels
uniform float uTime;    // seconds
uniform float uPx;      // device pixels per CSS pixel
uniform vec2 uMouse;    // pointer, in surface coordinates
uniform float uAmp;     // 0..1, how far the hill under the pointer has risen
uniform vec3 uClick;    // xy: where the table was last clicked, z: seconds since
uniform vec3 uCols[6];
out vec4 outColour;

float height(vec2 p) {
  float t = uTime;
  float h = 0.62 * sin(p.x * 1.15 + t * 0.090) * cos(p.y * 1.35 - t * 0.071)
          + 0.44 * sin(p.x * 0.62 - p.y * 1.05 + t * 0.057)
          + 0.30 * cos(length(p - vec2(0.9 * sin(t * 0.041), 0.6 * cos(t * 0.033))) * 2.1 - t * 0.080);
  vec2 q = p - uMouse;
  h += 0.80 * uAmp * exp(-dot(q, q) / 0.11);
  float age = uClick.z;
  if (age < 7.0) {
    float d = length(p - uClick.xy);
    h += 0.20 * sin(13.0 * d - 6.5 * age) * exp(-0.9 * age) * exp(-1.1 * d);
  }
  return h;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 3.2;
  float v = height(p) * 5.0;                      // five level curves per unit of height
  float fw = fwidth(v);
  float d = abs(fract(v - 0.5) - 0.5) / max(fw, 1e-5);   // distance to the nearest curve, in pixels
  float halfWidth = 0.95 * uPx;
  float line = 1.0 - smoothstep(halfWidth - 0.7, halfWidth + 0.7, d);
  line *= smoothstep(0.0006, 0.005, fw);          // where the surface is flat a curve has no direction: let it go
  int level = int(mod(floor(v + 0.5) + 600.0, 6.0));
  float alpha = line * 0.9;
  outColour = vec4(uCols[level] * alpha, alpha);
}`;

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;
  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const uRes = u('uRes'), uTime = u('uTime'), uPx = u('uPx'), uMouse = u('uMouse'), uAmp = u('uAmp'), uClick = u('uClick');
  const rgb = COLOURS.flatMap((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
  gl.uniform3fv(u('uCols[0]'), new Float32Array(rgb));

  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };

  // Client pixels to the shader's surface coordinates.
  const toSurface = (x: number, y: number): [number, number] => [
    (x / innerWidth - 0.5) * (innerWidth / innerHeight) * 3.2,
    (0.5 - y / innerHeight) * 3.2,
  ];

  const still = calm();
  let mouse: [number, number] = [0, 0];
  let target: [number, number] = [0, 0];
  let amp = 0;
  let ampTarget = 0;
  let click: [number, number] = [0, 0];
  let clickAt = -100;
  const t0 = performance.now();

  const draw = (now: number) => {
    const t = still ? 24 : (now - t0) / 1000 + 24;
    mouse = [mouse[0] + (target[0] - mouse[0]) * 0.09, mouse[1] + (target[1] - mouse[1]) * 0.09];
    amp += (ampTarget - amp) * 0.06;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uPx, dpr);
    gl.uniform2f(uMouse, mouse[0], mouse[1]);
    gl.uniform1f(uAmp, amp);
    gl.uniform3f(uClick, click[0], click[1], still ? 100 : t - clickAt);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  resize();
  canvas.classList.add('is-on');

  if (still) {
    draw(0);
    addEventListener('resize', () => { resize(); draw(0); });
    return;
  }

  let frame = 0;
  const loop = (now: number) => {
    draw(now);
    frame = requestAnimationFrame(loop);
  };
  const play = () => { if (!frame) frame = requestAnimationFrame(loop); };
  const pause = () => { cancelAnimationFrame(frame); frame = 0; };

  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    target = toSurface(e.clientX, e.clientY);
    if (amp < 0.02) mouse = target;   // rise where the pointer is, not on the way to it
    ampTarget = 1;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { ampTarget = 0; });
  addEventListener('pointerdown', (e) => {
    click = toSurface(e.clientX, e.clientY);
    clickAt = (performance.now() - t0) / 1000 + 24;
  }, { passive: true });
  play();
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-field]');
if (canvas) start(canvas);
