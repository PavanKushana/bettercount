/**
 * Dial3D.tsx - the dial as a real 3D object (three.js), for the Welcome screen.
 * You can turn it with a finger or the mouse; it swings back when you let go.
 *
 * Everything is built here from simple shapes, no model file is downloaded:
 *  - the metal rim is one outline spun around (a "lathe")
 *  - the printed face (scale, numbers, red line) is drawn on a canvas and laid on a disc
 *  - the needle is a flat shape with thickness, and the glass is a slice of a ball
 *
 * three.js is big, so this file is loaded only when the Welcome screen asks for it (see HeroDial.tsx).
 */
import {
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useEffect, useRef } from "react";
import { dialScale, SCALE_START, SCALE_SWEEP, scaleLabel } from "../lib/dialScale";

/** Reads one of the design tokens (tokens.css), so the 3D dial follows light and dark mode. */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Draws the printed face: ticks, numbers, the red line, and the band up to what was eaten. */
function drawFace(kcal: number, kcalTarget: number): HTMLCanvasElement {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext("2d");
  if (!c) return canvas;
  const mid = size / 2;
  const { max, step } = dialScale(kcalTarget, kcal);
  const rad = (share: number) => ((SCALE_START + SCALE_SWEEP * share) * Math.PI) / 180;
  const ink = token("--ink");

  c.fillStyle = token("--surface");
  c.fillRect(0, 0, size, size);

  /** One arc of the scale. */
  const band = (from: number, to: number, colour: string) => {
    c.strokeStyle = colour;
    c.lineWidth = 34;
    c.beginPath();
    c.arc(mid, mid, 400, rad(from), rad(to));
    c.stroke();
  };
  band(0, 1, token("--dial-track"));
  band(kcalTarget / max, 1, token("--critical"));
  band(0, Math.min(kcal, kcalTarget) / max, ink);

  c.fillStyle = ink;
  c.strokeStyle = ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = '600 44px "JetBrains Mono Variable", monospace';
  for (let v = 0; v <= max; v += step / 5) {
    const major = v % step === 0;
    const a = rad(v / max);
    c.lineWidth = major ? 8 : 4;
    c.beginPath();
    c.moveTo(mid + Math.cos(a) * 368, mid + Math.sin(a) * 368);
    c.lineTo(mid + Math.cos(a) * (major ? 328 : 346), mid + Math.sin(a) * (major ? 328 : 346));
    c.stroke();
    if (major) c.fillText(scaleLabel(v), mid + Math.cos(a) * 274, mid + Math.sin(a) * 274);
  }
  c.font = '700 92px "JetBrains Mono Variable", monospace';
  c.fillText((kcalTarget - kcal).toLocaleString("en-GB"), mid, mid + 196);
  c.fillStyle = token("--ink-2");
  c.font = '700 36px "Figtree Variable", sans-serif';
  c.fillText("KCAL LEFT", mid, mid + 270);
  return canvas;
}

/** Builds the dial and starts drawing. Returns a function that stops and frees everything. */
function startScene(host: HTMLElement, kcal: number, kcalTarget: number): () => void {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 5.6);

  // A small studio room that the metal and the glass reflect
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.6;
  const key = new DirectionalLight(0xffffff, 1.5);
  key.position.set(-2.5, 3.5, 4);
  scene.add(key);

  let stopped = false;
  const dial = new Group();
  scene.add(dial);

  // Metal body: the outline from the glass edge over the rim to the back, spun around
  const metal = new MeshStandardMaterial({ color: 0x3a3f45, metalness: 1, roughness: 0.28, side: DoubleSide });
  const outline = [
    [1.06, 0.02], [1.08, 0.15], [1.13, 0.2], [1.2, 0.19], [1.25, 0.12], [1.27, 0], [1.25, -0.2], [1.17, -0.3], [0, -0.32],
  ].map(([x, y]) => new Vector2(x, y));
  const body = new Mesh(new LatheGeometry(outline, 128), metal);
  body.rotation.x = Math.PI / 2; // a lathe stands upright; lay it so it faces us
  dial.add(body);

  // The printed face
  const faceMaterial = new MeshStandardMaterial({ color: 0xd2d2d2, roughness: 1, metalness: 0 });
  let faceTexture: CanvasTexture | null = null;
  const paintFace = () => {
    faceTexture?.dispose();
    faceTexture = new CanvasTexture(drawFace(kcal, kcalTarget));
    faceTexture.colorSpace = SRGBColorSpace;
    faceTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    faceMaterial.map = faceTexture;
    faceMaterial.needsUpdate = true;
  };
  const face = new Mesh(new CircleGeometry(1.058, 128), faceMaterial);
  face.position.z = 0.02;
  dial.add(face);

  // The needle: a long thin arrow pointing right, with an orange tip, turned to its angle
  const needle = new Group();
  const needleMaterial = new MeshStandardMaterial({ metalness: 0, roughness: 0.6 });
  const tipMaterial = new MeshStandardMaterial({ metalness: 0, roughness: 0.7 });
  /** A four-sided strip between two x positions, with its own width at each end. */
  const strip = (x1: number, w1: number, x2: number, w2: number, material: MeshStandardMaterial) => {
    const s = new Shape();
    s.moveTo(x1, -w1);
    s.lineTo(x2, -w2);
    s.lineTo(x2, w2);
    s.lineTo(x1, w1);
    return new Mesh(new ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false }), material);
  };
  needle.add(strip(-0.2, 0.03, 0.52, 0.021, needleMaterial));
  needle.add(strip(0.52, 0.021, 0.8, 0.008, tipMaterial));
  needle.position.z = 0.1;
  dial.add(needle);
  const hub = new Mesh(new CylinderGeometry(0.085, 0.1, 0.12, 48), needleMaterial);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.12;
  const dot = new Mesh(new CylinderGeometry(0.034, 0.034, 0.02, 32), tipMaterial);
  dot.rotation.x = Math.PI / 2;
  dot.position.z = 0.185;
  dial.add(hub, dot);

  // The glass: the top slice of a big ball, almost clear, it mostly shows reflections
  const glassMaterial = new MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.05, roughness: 0.02, metalness: 0, clearcoat: 1, depthWrite: false,
  });
  const glassAngle = Math.asin(1.08 / 3);
  const glass = new Mesh(new SphereGeometry(3, 64, 24, 0, Math.PI * 2, 0, glassAngle), glassMaterial);
  glass.rotation.x = Math.PI / 2;
  glass.position.z = 0.14 - 3 * Math.cos(glassAngle);
  dial.add(glass);

  /** Takes the colours from the current light or dark mode. */
  const applyColours = () => {
    needleMaterial.color = new Color(token("--needle"));
    tipMaterial.color = new Color(token("--signal"));
    paintFace();
  };
  applyColours();
  void document.fonts?.ready.then(() => {
    if (!stopped) paintFace(); // once more when the number font has loaded
  });

  // ---- moving ----
  const { max } = dialScale(kcalTarget, kcal);
  const angleFor = (share: number) => (-(SCALE_START + SCALE_SWEEP * share) * Math.PI) / 180; // SVG angles run the other way round
  const goal = angleFor(kcal / max);
  let needleAngle = angleFor(0);
  let needleSpeed = 0;
  let yaw = -0.9; // it starts turned away and swings to the front
  let pitch = 0.45;
  let wantYaw = 0;
  let wantPitch = 0;
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;

  const el = renderer.domElement;
  const onDown = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, yaw: wantYaw, pitch: wantPitch };
    el.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const limit = (v: number, m: number) => Math.min(Math.max(v, -m), m);
    wantYaw = limit(drag.yaw + ((e.clientX - drag.x) / el.clientWidth) * 3, 1.2);
    wantPitch = limit(drag.pitch + ((e.clientY - drag.y) / el.clientHeight) * 2, 0.8);
  };
  const onUp = () => {
    drag = null;
    wantYaw = 0;
    wantPitch = 0;
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);

  const resize = () => {
    const size = host.clientWidth;
    renderer.setSize(size, size);
  };
  resize();
  const sizeWatch = new ResizeObserver(resize);
  sizeWatch.observe(host);

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 1 / 30); // a slow frame must not make the spring jump
    last = now;
    // the needle is a spring with a little friction, so it overshoots and settles like a real meter
    needleSpeed += ((goal - needleAngle) * 42 - needleSpeed * 5.5) * dt;
    needleAngle += needleSpeed * dt;
    needle.rotation.z = needleAngle;
    // the body follows the finger, or sways slowly by itself
    const sway = drag ? 0 : 1;
    const ease = 1 - Math.exp(-dt * 5);
    yaw += (wantYaw + sway * Math.sin(now / 1900) * 0.2 - yaw) * ease;
    pitch += (wantPitch + sway * Math.cos(now / 2500) * 0.1 - pitch) * ease;
    dial.rotation.set(pitch, yaw, 0);
    renderer.render(scene, camera);
  };

  // Draw only while the dial is on screen and the app is open (saves battery)
  let onScreen = true;
  const update = () => {
    last = performance.now();
    renderer.setAnimationLoop(onScreen && !document.hidden ? frame : null);
  };
  const seenWatch = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    update();
  });
  seenWatch.observe(host);
  document.addEventListener("visibilitychange", update);
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  dark.addEventListener("change", applyColours);
  update();

  return () => {
    stopped = true;
    renderer.setAnimationLoop(null);
    sizeWatch.disconnect();
    seenWatch.disconnect();
    document.removeEventListener("visibilitychange", update);
    dark.removeEventListener("change", applyColours);
    scene.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    for (const m of [metal, faceMaterial, needleMaterial, tipMaterial, glassMaterial]) m.dispose();
    faceTexture?.dispose();
    env.dispose();
    pmrem.dispose();
    room.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // browsers allow only a few 3D drawings at once
    el.remove();
  };
}

interface Dial3DProps {
  kcal: number;
  kcalTarget: number;
  onFail: () => void; // the browser can not draw 3D
}

/** The turnable dial. */
export function Dial3D({ kcal, kcalTarget, onFail }: Dial3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const fail = useRef(onFail);
  useEffect(() => {
    if (!host.current) return;
    try {
      return startScene(host.current, kcal, kcalTarget);
    } catch {
      fail.current();
    }
  }, [kcal, kcalTarget]);
  return (
    <div
      ref={host}
      className="dial3d"
      role="img"
      aria-label={`Example dial: ${kcal.toLocaleString("en-GB")} of ${kcalTarget.toLocaleString("en-GB")} kcal eaten. Drag to turn it.`}
    />
  );
}
