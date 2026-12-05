import * as THREE from 'three/webgpu';
import { PLAYER_BODIES, PROTEST_SIGNS, PROTESTERS, type Look } from '@game/shared';

/**
 * The protesters outside Ephue Bank (shared/world/ephue-protest.ts): each one's body and dye, and the placard they hold
 * up over their head. A placard is a foam board with its slogan hand-lettered on both faces, drawn once per slogan on a
 * canvas and shared by whoever holds it; everything is freed with `dispose()` (the pedestrian view's).
 */

/** Board size (m) and how high its centre is held, over the head with the arms up, and how far in front. */
const BOARD = { w: 0.92, h: 0.62, d: 0.02 } as const;
const HELD_Y = 2.2;
const HELD_FORWARD = 0.12;

/** The pink and blue of HAIR_COLOURS (shared/look.ts), as `hair` (1 + index), and the outfit's black. */
const PINK_HAIR = 10;
const BLUE_HAIR = 11;
const BLACK_OUTFIT = 1;

/** A protester's body and clips. */
export function protesterCast(index: number): { model: string; clips: 'rocketbox/female' | 'rocketbox/male' } {
  const body = PLAYER_BODIES[PROTESTERS[index]?.body ?? 0] ?? PLAYER_BODIES[0]!;
  return { model: body.model, clips: body.sex === 'male' ? 'rocketbox/male' : 'rocketbox/female' };
}

/** A protester's look for the outfit dye: all in black, their hair as scanned, blue or pink. */
export function protesterLook(index: number): Look {
  const p = PROTESTERS[index];
  return { body: p?.body ?? 0, head: 0, outfit: BLACK_OUTFIT, outfit2: BLACK_OUTFIT, hair: p?.hair === 'pink' ? PINK_HAIR : p?.hair === 'blue' ? BLUE_HAIR : 0, hat: 0, eyes: 0, extras: 0 };
}

/** The slogan's lines: words wrapped to about `width` characters. */
export function wrapSlogan(text: string, width = 11): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

export class Placards {
  private readonly geometry = new THREE.BoxGeometry(BOARD.w, BOARD.h, BOARD.d);
  private readonly edge = new THREE.MeshStandardNodeMaterial({ color: 0xf4f2ec, roughness: 0.9 });
  private readonly faces = new Map<number, { material: THREE.MeshStandardNodeMaterial; texture: THREE.CanvasTexture }>();

  /** A placard for protester `index`, positioned for the hands-up pose (a child of their root). */
  make(index: number): THREE.Mesh {
    const sign = PROTESTERS[index]?.sign ?? 0;
    let face = this.faces.get(sign);
    if (!face) {
      const texture = new THREE.CanvasTexture(paint(PROTEST_SIGNS[sign] ?? ''));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      face = { material: new THREE.MeshStandardNodeMaterial({ map: texture, roughness: 0.85 }), texture };
      this.faces.set(sign, face);
    }
    // Box faces: +x, -x, +y, -y, +z, -z. The slogan on both broad faces, so it reads from the bank and the street.
    const mesh = new THREE.Mesh(this.geometry, [this.edge, this.edge, this.edge, this.edge, face.material, face.material]);
    mesh.name = 'protest:placard';
    mesh.position.set(0, HELD_Y, -HELD_FORWARD);
    // Held a little askew, each their own way.
    mesh.rotation.z = ((index % 5) - 2) * 0.05;
    mesh.castShadow = false;
    return mesh;
  }

  dispose(): void {
    this.geometry.dispose();
    this.edge.dispose();
    for (const f of this.faces.values()) {
      f.material.dispose();
      f.texture.dispose();
    }
    this.faces.clear();
  }
}

/** The slogan in thick marker on white foam board: black, with the bank's name and the last line in red. */
function paint(text: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 345;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#f6f4ee';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const lines = wrapSlogan(text);
  const size = Math.min(110, Math.floor(300 / lines.length));
  g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const top = canvas.height / 2 - ((lines.length - 1) * size * 1.02) / 2;
  lines.forEach((line, i) => {
    g.fillStyle = i === lines.length - 1 && lines.length > 1 ? '#c41e1e' : '#141414';
    const w = g.measureText(line).width;
    const squeeze = Math.min(1, (canvas.width - 36) / w);
    g.save();
    g.translate(canvas.width / 2, top + i * size * 1.02);
    g.scale(squeeze, 1);
    g.fillText(line, 0, 0);
    g.restore();
  });
  return canvas;
}
