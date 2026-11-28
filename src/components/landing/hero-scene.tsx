"use client";

import { RoundedBox } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import QRCode from "qrcode";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  CanvasTexture,
  DoubleSide,
  LatheGeometry,
  SRGBColorSpace,
  Vector2,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from "three";

/*
 * Home hero 3D scene (React Three Fiber, built from code — no downloaded models or fonts): a
 * phone showing a café menu, a QR card, a steaming coffee cup and "new order" cards popping in.
 * Colours are read from the theme's CSS variables; texts come from the page (visitor's language).
 * Follows the pointer gently; renders nothing while off screen; still for reduced motion.
 */

export type HeroSceneLabels = {
  cafe: string;
  categories: string[];
  items: { name: string; price: string }[];
  qr: string;
  orderTitle: string;
  orders: string[];
};

type Palette = Record<
  "primary" | "onPrimary" | "surface" | "card" | "text" | "muted" | "accent" | "chip",
  string
>;

/** Theme colours from CSS variables (computed, so var() chains are resolved). */
function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    primary: v("--color-primary"),
    onPrimary: v("--color-on-primary"),
    surface: v("--color-background"),
    card: v("--color-surface-container-lowest"),
    text: v("--color-on-surface"),
    muted: v("--color-on-surface-variant"),
    accent: v("--color-tertiary"),
    chip: v("--color-secondary-container"),
  };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Phone screen: café name, category chips and menu rows. */
function screenTexture(p: Palette, l: HeroSceneLabels, rtl: boolean) {
  return canvasTexture(540, 1100, (g) => {
    const font = getComputedStyle(document.body).fontFamily;
    g.direction = rtl ? "rtl" : "ltr";
    const x0 = rtl ? 500 : 40;
    g.textAlign = rtl ? "right" : "left";
    g.fillStyle = p.surface;
    g.fillRect(0, 0, 540, 1100);
    g.fillStyle = p.primary;
    g.fillRect(0, 0, 540, 210);
    g.fillStyle = p.onPrimary;
    g.font = `700 46px ${font}`;
    g.fillText(l.cafe, x0, 130);
    let cx = rtl ? 500 : 40;
    l.categories.slice(0, 3).forEach((c, i) => {
      g.font = `600 26px ${font}`;
      const w = g.measureText(c).width + 40;
      const x = rtl ? cx - w : cx;
      g.fillStyle = i === 0 ? p.primary : p.chip;
      roundRect(g, x, 245, w, 56, 28);
      g.fill();
      g.fillStyle = i === 0 ? p.onPrimary : p.text;
      g.textAlign = "center";
      g.fillText(c, x + w / 2, 282);
      g.textAlign = rtl ? "right" : "left";
      cx = rtl ? x - 14 : x + w + 14;
    });
    l.items.slice(0, 5).forEach((it, i) => {
      const y = 340 + i * 145;
      g.fillStyle = p.card;
      roundRect(g, 30, y, 480, 125, 22);
      g.fill();
      g.fillStyle = p.chip;
      roundRect(g, rtl ? 400 : 45, y + 15, 95, 95, 18);
      g.fill();
      g.fillStyle = p.text;
      g.font = `700 30px ${font}`;
      g.fillText(it.name, rtl ? 380 : 160, y + 58);
      g.fillStyle = p.primary;
      g.font = `700 28px ${font}`;
      g.fillText(it.price, rtl ? 380 : 160, y + 98);
    });
  });
}

/** White card with a real, scannable QR code and a label. */
function qrTexture(p: Palette, label: string, url: string, onReady: (t: CanvasTexture) => void) {
  const qr = document.createElement("canvas");
  QRCode.toCanvas(
    qr,
    url,
    { margin: 0, width: 300, color: { dark: p.text, light: p.card } },
    () => {
      onReady(
        canvasTexture(400, 500, (g) => {
          const font = getComputedStyle(document.body).fontFamily;
          g.fillStyle = p.card;
          roundRect(g, 0, 0, 400, 500, 36);
          g.fill();
          g.drawImage(qr, 50, 50, 300, 300);
          g.fillStyle = p.primary;
          g.font = `700 34px ${font}`;
          g.textAlign = "center";
          g.fillText(label, 200, 430);
        }),
      );
    },
  );
}

/** "New order" card: title + one order line. */
function orderTexture(p: Palette, title: string, line: string, rtl: boolean) {
  return canvasTexture(560, 170, (g) => {
    const font = getComputedStyle(document.body).fontFamily;
    g.direction = rtl ? "rtl" : "ltr";
    g.textAlign = rtl ? "right" : "left";
    g.fillStyle = p.card;
    roundRect(g, 0, 0, 560, 170, 30);
    g.fill();
    g.fillStyle = p.primary;
    g.beginPath();
    g.arc(rtl ? 500 : 60, 85, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.onPrimary;
    g.font = `700 40px ${font}`;
    g.textAlign = "center";
    g.fillText("✓", rtl ? 500 : 60, 99);
    g.textAlign = rtl ? "right" : "left";
    g.fillStyle = p.accent;
    g.font = `700 28px ${font}`;
    g.fillText(title, rtl ? 440 : 120, 70);
    g.fillStyle = p.text;
    g.font = `600 30px ${font}`;
    g.fillText(line, rtl ? 440 : 120, 118);
  });
}

function Phone({ texture, color }: { texture: CanvasTexture; color: string }) {
  return (
    <group rotation={[0.08, -0.35, 0.04]} position={[-0.25, 0, 0]}>
      <RoundedBox args={[1.12, 2.24, 0.1]} radius={0.12} smoothness={6}>
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.052]}>
        <planeGeometry args={[1.02, 2.08]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function QrCard({ texture }: { texture: CanvasTexture }) {
  return (
    <mesh position={[1.15, 0.65, -0.3]} rotation={[0, -0.55, 0.06]}>
      <planeGeometry args={[0.8, 1]} />
      <meshBasicMaterial map={texture} transparent side={DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/** Cup from a turned profile + handle + saucer; steam puffs rise and fade. */
function Cup({
  cup,
  coffee,
  steam,
  animate,
}: {
  cup: string;
  coffee: string;
  steam: string;
  animate: boolean;
}) {
  const profile = useMemo(
    () =>
      new LatheGeometry(
        [
          new Vector2(0, 0),
          new Vector2(0.26, 0),
          new Vector2(0.3, 0.05),
          new Vector2(0.36, 0.42),
          new Vector2(0.34, 0.42),
          new Vector2(0.28, 0.06),
          new Vector2(0, 0.06),
        ],
        48,
      ),
    [],
  );
  const puffs = useRef<Mesh[]>([]);
  useFrame(({ clock }) => {
    if (!animate) return;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const t = (clock.elapsedTime * 0.35 + i / 4) % 1;
      m.position.y = 0.5 + t * 0.7;
      m.position.x = Math.sin((t + i) * 4) * 0.06;
      m.scale.setScalar(0.1 + t * 0.22);
      (m.material as MeshBasicMaterial).opacity = 0.22 * Math.sin(Math.PI * t);
    });
  });
  return (
    <group position={[1.05, -0.95, 0.35]} rotation={[0.25, -0.4, 0]}>
      <mesh geometry={profile}>
        <meshStandardMaterial color={cup} roughness={0.25} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0.38, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.33, 40]} />
        <meshStandardMaterial color={coffee} roughness={0.5} />
      </mesh>
      <mesh position={[0.38, 0.22, 0]}>
        <torusGeometry args={[0.1, 0.028, 16, 32]} />
        <meshStandardMaterial color={cup} roughness={0.25} />
      </mesh>
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.55, 0.5, 0.04, 48]} />
        <meshStandardMaterial color={cup} roughness={0.3} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(m) => void (puffs.current[i] = m!)} position={[0, 0.5, 0]}>
          <sphereGeometry args={[1, 16, 16]} />
          <meshBasicMaterial color={steam} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Order cards popping in turn beside the phone. */
function Orders({ textures, animate }: { textures: CanvasTexture[]; animate: boolean }) {
  const refs = useRef<Mesh[]>([]);
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      if (!animate) {
        m.scale.setScalar(i === 0 ? 1 : 0.001);
        return;
      }
      const cycle = 2.6;
      const t = (clock.elapsedTime - i * cycle) % (cycle * textures.length);
      const local = t < 0 ? -1 : t;
      const show = local >= 0 && local < cycle;
      const k = show ? Math.min(1, local / 0.35) * Math.min(1, (cycle - local) / 0.35) : 0;
      const ease = 1 - Math.pow(1 - k, 3);
      m.scale.setScalar(Math.max(0.001, ease));
      m.position.y = 0.55 + (1 - ease) * -0.2;
    });
  });
  return (
    <>
      {textures.map((t, i) => (
        <mesh
          key={i}
          ref={(m) => void (refs.current[i] = m!)}
          position={[-0.95, 0.55, 0.6]}
          rotation={[0, 0.35, 0]}
        >
          <planeGeometry args={[1.1, 0.33]} />
          <meshBasicMaterial map={t} transparent toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Whole composition: gentle float + pointer follow. */
function Composition({
  palette,
  labels,
  qrUrl,
  rtl,
  animate,
}: {
  palette: Palette;
  labels: HeroSceneLabels;
  qrUrl: string;
  rtl: boolean;
  animate: boolean;
}) {
  const group = useRef<Group>(null);
  const screen = useMemo(() => screenTexture(palette, labels, rtl), [palette, labels, rtl]);
  const orders = useMemo(
    () => labels.orders.map((o) => orderTexture(palette, labels.orderTitle, o, rtl)),
    [palette, labels, rtl],
  );
  const [qr, setQr] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    let live = true;
    qrTexture(palette, labels.qr, qrUrl, (t) => (live ? setQr(t) : t.dispose()));
    return () => {
      live = false;
    };
  }, [palette, labels.qr, qrUrl]);
  useEffect(() => () => [screen, ...orders].forEach((t) => t.dispose()), [screen, orders]);
  useEffect(() => () => qr?.dispose(), [qr]);

  useFrame(({ clock, pointer }) => {
    const g = group.current;
    if (!g || !animate) return;
    const t = clock.elapsedTime;
    g.position.y = Math.sin(t * 0.8) * 0.06;
    g.rotation.y += ((rtl ? -1 : 1) * pointer.x * 0.35 - g.rotation.y) * 0.05;
    g.rotation.x += (-pointer.y * 0.15 - g.rotation.x) * 0.05;
  });

  return (
    <group ref={group}>
      <Phone texture={screen} color={palette.text} />
      {qr ? <QrCard texture={qr} /> : null}
      <Cup cup={palette.card} coffee={palette.primary} steam={palette.card} animate={animate} />
      <Orders textures={orders} animate={animate} />
    </group>
  );
}

const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const getReduced = () => window.matchMedia(REDUCED).matches;

export default function HeroScene({
  labels,
  qrUrl,
  rtl,
  onReady,
}: {
  labels: HeroSceneLabels;
  qrUrl: string;
  rtl: boolean;
  /** Called once the first frames are on screen (the page then hides the picture). */
  onReady?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Client-only component (loaded without SSR): the theme is readable on first render.
  const [palette] = useState<Palette>(readPalette);
  const [visible, setVisible] = useState(true);
  const reduced = useSyncExternalStore(subscribeReduced, getReduced, () => true);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);

  const animate = visible && !reduced;
  return (
    <div ref={box} aria-hidden="true" className="h-full w-full">
      <Canvas
        dpr={[1, 1.75]}
        frameloop={animate ? "always" : "demand"}
        camera={{ position: [0, 0, 5.2], fov: 38 }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        onCreated={() => requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()))}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[3, 4, 5]} intensity={1.4} />
        <directionalLight position={[-4, -2, 2]} intensity={0.4} />
        <Composition palette={palette} labels={labels} qrUrl={qrUrl} rtl={rtl} animate={animate} />
      </Canvas>
    </div>
  );
}
