/**
 * painter.ts - the 3D drawing with the graphics chip (WebGL 2, no library).
 *
 * Every thing on the stage is one of five shapes (disc, small disc, hoop, thin hoop, ball). A shape is drawn many times
 * in one go ("instancing"): 200 slices cost hardly more than one. One lamp lights the scene. For its shadow the scene is
 * first drawn from the lamp's place, which tells what the lamp can not see (a "shadow map").
 * The background stays empty, so the colour of the page shines through.
 */
import type { Quat, Vec3 } from "./maths";

export type Shape = "disc" | "small" | "hoop" | "thin" | "ball";
/** How a thing looks: a slice, or the plinth with its marks. */
export const LOOK = { slice: 0, plinth: 1 } as const;

interface Mesh {
  pos: number[];
  nor: number[];
  idx: number[];
}

/** Turns a curve (points [radius, height] from top to bottom) around the middle: a disc or a ball. */
function lathe(line: readonly (readonly [number, number])[], around: number): Mesh {
  const m: Mesh = { pos: [], nor: [], idx: [] };
  line.forEach(([r, y], i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    let nr = -(b[1] - a[1]);
    let ny = b[0] - a[0];
    if (i === 0) [nr, ny] = [0, 1];
    if (i === line.length - 1) [nr, ny] = [0, -1];
    const l = Math.hypot(nr, ny) || 1;
    for (let k = 0; k <= around; k++) {
      const t = (k / around) * Math.PI * 2;
      m.pos.push(r * Math.cos(t), y, r * Math.sin(t));
      m.nor.push((nr / l) * Math.cos(t), ny / l, (nr / l) * Math.sin(t));
    }
  });
  grid(m, line.length - 1, around);
  return m;
}

/** The triangles between rows of points. */
function grid(m: Mesh, rows: number, around: number): void {
  const w = around + 1;
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < around; k++) {
      const a = i * w + k;
      m.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
}

/** A slice: a thin plate with a straight edge and a small bevel. Radius 1 and half height 1, stretched for every slice. */
function discMesh(around: number): Mesh {
  return lathe(
    [[0, 1], [0.9, 1], [0.93, 0.98], [0.965, 0.88], [0.988, 0.7], [0.998, 0.42], [1, 0], [0.998, -0.42], [0.988, -0.7], [0.965, -0.88], [0.93, -0.98], [0.9, -1], [0, -1]],
    around,
  );
}

function ballMesh(): Mesh {
  return lathe(Array.from({ length: 13 }, (_, i) => [Math.sin((i / 12) * Math.PI), Math.cos((i / 12) * Math.PI)] as const), 20);
}

/** A hoop of radius 1. `thick` is the radius of its tube. */
function hoopMesh(thick: number, around: number, tube: number): Mesh {
  const m: Mesh = { pos: [], nor: [], idx: [] };
  for (let i = 0; i <= around; i++) {
    const u = (i / around) * Math.PI * 2;
    for (let k = 0; k <= tube; k++) {
      const v = (k / tube) * Math.PI * 2;
      const r = 1 + thick * Math.cos(v);
      m.pos.push(r * Math.cos(u), thick * Math.sin(v), r * Math.sin(u));
      m.nor.push(Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u));
    }
  }
  grid(m, around, tube);
  return m;
}

// ---------- the small programs that run on the graphics chip ----------

const TURN = "vec3 turn(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }";

const VERTEX = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
layout(location=2) in vec4 iPos; layout(location=3) in vec4 iTurn; layout(location=4) in vec4 iSize; layout(location=5) in vec4 iCol;
uniform mat4 uSee, uLampSee;
out vec3 vNor, vWorld, vLocal, vLamp; out vec4 vCol; out vec2 vExtra;
${TURN}
void main(){
  vec3 w = iPos.xyz + turn(iTurn, aPos * iSize.xyz);
  vNor = turn(iTurn, normalize(aNor / iSize.xyz));
  vWorld = w; vLocal = aPos; vCol = iCol; vExtra = vec2(iPos.w, iSize.w);
  vec4 l = uLampSee * vec4(w + vNor * 0.004, 1.0);
  vLamp = l.xyz * 0.5 + 0.5;
  gl_Position = uSee * vec4(w, 1.0);
}`;

/* vExtra.x = the look (0 slice, 1 plinth), vExtra.y = how much it glows, vCol.a = how much its edge shines */
const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vNor, vWorld, vLocal, vLamp; in vec4 vCol; in vec2 vExtra;
uniform vec3 uEye, uLamp, uSky, uGround, uLampCol, uRim, uMark; uniform sampler2DShadow uShadow; uniform float uShadowPx;
out vec4 outCol;
float lit(){
  if (vLamp.x < 0.0 || vLamp.x > 1.0 || vLamp.y < 0.0 || vLamp.y > 1.0) return 1.0;
  float s = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uShadow, vec3(vLamp.xy + vec2(x, y) * uShadowPx * 1.4, vLamp.z - 0.0022));
  return s / 9.0;
}
void main(){
  vec3 base = vCol.rgb;
  vec3 N = normalize(vNor), V = normalize(uEye - vWorld), L = uLamp;
  float rim = length(vLocal.xz);
  float ao = vExtra.x > 0.5 ? 1.0 : mix(0.62, 1.0, smoothstep(0.55, 0.98, rim)); // between two slices it is darker
  if (vExtra.x > 0.5 && rim > 0.97) {
    float a = atan(vLocal.z, vLocal.x) / 6.2831853;
    base = mix(base, uMark, (1.0 - smoothstep(0.03, 0.045, abs(fract(a * 12.0) - 0.5))) * 0.55);
  }
  float sh = lit();
  float d = max(0.0, (dot(N, L) + 0.28) / 1.28) * sh;
  vec3 sky = mix(uGround, uSky, N.y * 0.5 + 0.5);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 48.0) * 0.32 * sh;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float edge = smoothstep(0.86, 0.99, rim) * (1.0 - smoothstep(0.75, 1.0, abs(vLocal.y)));
  vec3 col = base * (sky + uLampCol * d) * ao + spec * uLampCol + fres * uRim * (0.35 + 0.65 * base);
  col += base * edge * vCol.a * 0.28;
  col = mix(col, base * 1.25 + 0.12, clamp(vExtra.y, 0.0, 1.0));
  outCol = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const SHADOW_VERTEX = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=2) in vec4 iPos; layout(location=3) in vec4 iTurn; layout(location=4) in vec4 iSize;
uniform mat4 uSee;
${TURN}
void main(){ gl_Position = uSee * vec4(iPos.xyz + turn(iTurn, aPos * iSize.xyz), 1.0); }`;
const SHADOW_FRAGMENT = `#version 300 es
precision mediump float; void main(){}`;

const FLOOR_VERTEX = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uSee, uLampSee; uniform vec4 uFloor;
out vec3 vLamp, vWorld;
void main(){
  vec3 w = vec3(aPos.x * uFloor.x, uFloor.y, aPos.z * uFloor.x);
  vWorld = w; vec4 l = uLampSee * vec4(w, 1.0); vLamp = l.xyz * 0.5 + 0.5;
  gl_Position = uSee * vec4(w, 1.0);
}`;
/* The floor draws nothing but the soft shadow. */
const FLOOR_FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vLamp, vWorld; uniform sampler2DShadow uShadow; uniform float uShadowPx; uniform vec3 uInk; uniform vec4 uFloor;
out vec4 outCol;
void main(){
  float s = 0.0;
  float turnBy = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
  for (int i = 0; i < 14; i++) {
    float r = sqrt((float(i) + 0.5) / 14.0), t = float(i) * 2.3999632 + turnBy;
    s += texture(uShadow, vec3(vLamp.xy + vec2(cos(t), sin(t)) * r * uShadowPx * 4.5, vLamp.z - 0.001));
  }
  float a = (1.0 - s / 14.0) * uFloor.z * (1.0 - smoothstep(uFloor.x * 0.25, uFloor.x * 0.95, length(vWorld.xz)));
  if (vLamp.x < 0.0 || vLamp.x > 1.0 || vLamp.y < 0.0 || vLamp.y > 1.0) a = 0.0;
  outCol = vec4(uInk * a, a);
}`;

// ---------- the painter ----------

const STRIDE = 16; // numbers per thing: place + look, turn, size + glow, colour + edge
const SHADOW = 1024; // pixels of the lamp's picture

/** The light of a picture. Colours are linear light (0 to 1). */
export interface Light {
  lampSee: Float32Array;
  lamp: Vec3; // the direction to the lamp
  sky: Vec3;
  ground: Vec3;
  lampCol: Vec3;
  rim: Vec3;
  mark: Vec3; // the marks on the plinth
  floorInk: Vec3;
  floorSize: number;
  floorY: number;
  floorShade: number;
}

export interface Painter {
  begin(): void;
  /** Puts one thing on the list. `size` are three half sizes, `col` is linear light. */
  put(shape: Shape, place: Vec3, turn: Quat, size: Vec3, col: Vec3, glow?: number, look?: number, edge?: number): void;
  draw(see: Float32Array, eye: Vec3, light: Light): void;
}

/** "#rrggbb" as the linear light values a 3D picture calculates with. */
export function toLinear(hexColour: string): Vec3 {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hexColour.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return [r, g, b];
}

/** Sets up the drawing on a canvas. Returns null when the browser has no WebGL 2 (then the flat figure is shown). */
export function createPainter(canvas: HTMLCanvasElement): Painter | null {
  let gl: WebGL2RenderingContext | null;
  try {
    gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  } catch {
    gl = null;
  }
  return gl ? buildPainter(gl, canvas) : null;
}

/** Translates one program for the graphics chip and finds its settings by name. */
function buildProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const names: Record<string, WebGLUniformLocation | null> = {};
  const count = (gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number) ?? 0;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) names[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, names };
}

function buildPainter(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement): Painter {
  const main = buildProgram(gl, VERTEX, FRAGMENT);
  const shadow = buildProgram(gl, SHADOW_VERTEX, SHADOW_FRAGMENT);
  const floor = buildProgram(gl, FLOOR_VERTEX, FLOOR_FRAGMENT);

  /** Sends a shape to the graphics chip, with room for `most` copies of it. */
  function upload(m: Mesh, most: number) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    [m.pos, m.nor].forEach((data, at) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.idx), gl.STATIC_DRAW);
    const list = new Float32Array(most * STRIDE);
    const copies = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, copies);
    gl.bufferData(gl.ARRAY_BUFFER, list.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(2 + i);
      gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(2 + i, 1);
    }
    gl.bindVertexArray(null);
    return { vao, copies, list, most, count: 0, triangles: m.idx.length };
  }

  const meshes = {
    disc: upload(discMesh(40), 400),
    small: upload(discMesh(20), 1700),
    hoop: upload(hoopMesh(0.15, 56, 12), 24),
    thin: upload(hoopMesh(0.035, 72, 10), 140), // also the water rings of a sip and the rings around planned slices
    ball: upload(ballMesh(), 240), // eyes, eyebrows, mouths and thumbs of eight figures, and the needle of the scale
  };
  const all = Object.values(meshes);

  // the floor: one big square
  const floorVao = gl.createVertexArray();
  gl.bindVertexArray(floorVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // the lamp's own picture: how far away everything is, seen from the lamp
  const shadowTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shadowPicture = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowPicture);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTexture, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  /** Draws everything on the lists with the program that is switched on. */
  function drawAll(): void {
    for (const m of all) {
      if (!m.count) continue;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.triangles, gl.UNSIGNED_SHORT, 0, m.count);
    }
  }

  return {
    begin() {
      for (const m of all) m.count = 0;
    },

    put(shape, place, turn, size, col, glow = 0, look = LOOK.slice, edge = 0) {
      const m = meshes[shape];
      if (m.count >= m.most) return;
      const o = m.count++ * STRIDE;
      m.list.set(place, o);
      m.list[o + 3] = look;
      m.list.set(turn, o + 4);
      m.list.set(size, o + 8);
      m.list[o + 11] = glow;
      m.list.set(col, o + 12);
      m.list[o + 15] = edge;
    },

    draw(see, eye, light) {
      for (const m of all) {
        if (!m.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, m.copies);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.list, 0, m.count * STRIDE);
      }

      // 1. from the lamp
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowPicture);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shadow.program);
      gl.uniformMatrix4fv(shadow.names.uSee, false, light.lampSee);
      drawAll();

      // 2. the shadow on the floor
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(floor.program);
      gl.uniformMatrix4fv(floor.names.uSee, false, see);
      gl.uniformMatrix4fv(floor.names.uLampSee, false, light.lampSee);
      gl.uniform1i(floor.names.uShadow, 0);
      gl.uniform1f(floor.names.uShadowPx, 1 / SHADOW);
      gl.uniform3fv(floor.names.uInk, light.floorInk);
      gl.uniform4f(floor.names.uFloor, light.floorSize, light.floorY, light.floorShade, 0);
      gl.bindVertexArray(floorVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // 3. the things themselves
      gl.useProgram(main.program);
      gl.uniformMatrix4fv(main.names.uSee, false, see);
      gl.uniformMatrix4fv(main.names.uLampSee, false, light.lampSee);
      gl.uniform3fv(main.names.uEye, eye);
      gl.uniform3fv(main.names.uLamp, light.lamp);
      gl.uniform3fv(main.names.uSky, light.sky);
      gl.uniform3fv(main.names.uGround, light.ground);
      gl.uniform3fv(main.names.uLampCol, light.lampCol);
      gl.uniform3fv(main.names.uRim, light.rim);
      gl.uniform3fv(main.names.uMark, light.mark);
      gl.uniform1i(main.names.uShadow, 0);
      gl.uniform1f(main.names.uShadowPx, 1 / SHADOW);
      drawAll();
      gl.bindVertexArray(null);
    },
  };
}
