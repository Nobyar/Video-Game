/**
 * The airport's four airlines' liveries and marks (shared world/airport-hangars.ts AIRPORT_HANGARS, in that order):
 * drawn on each hangar's sign (airport-hangars-view.ts) and on the fin of the airline's airliner (airliner-model.ts).
 */

/**
 * Each airline's livery: the board's ground, its lettering and the stripe round the shed. Shiett Airlines' accent (the
 * disc round its mark and the line under its name) is yellow; the rest of its hangar keeps its brown and gold.
 */
export const LIVERIES: readonly { ground: string; ink: string; accent: string; stripe: number }[] = [
  { ground: '#4a2f1b', ink: '#f3e7c9', accent: '#f5c518', stripe: 0xb9831c },
  { ground: '#0f3a4a', ink: '#f2f5f4', accent: '#f0772b', stripe: 0xd9652a },
  { ground: '#3c2358', ink: '#f4f1f8', accent: '#c9b6ee', stripe: 0x6b4a9c },
  { ground: '#26352b', ink: '#eef0e6', accent: '#b9c44a', stripe: 0x75803a },
];

type Ctx = CanvasRenderingContext2D;

/**
 * The airlines' marks, each drawn in a 100 px square centred at the origin. All four are the game's own designs:
 * a paper dart in a dive, an arrow leaving a doorway, a disc split in two halves that no longer meet, and a star
 * turned on its head between two wings.
 */
const MARKS: readonly ((g: Ctx, ink: string, accent: string) => void)[] = [
  (g, ink, accent) => {
    g.fillStyle = accent;
    g.beginPath();
    g.arc(0, 0, 48, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.rotate(0.6);
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(40, 0);
    g.lineTo(-30, -24);
    g.lineTo(-16, 0);
    g.lineTo(-30, 24);
    g.closePath();
    g.fill();
    g.restore();
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i <= 12; i++) g.lineTo(-38 + i * 2.2, -34 + i * 1.6 + Math.sin(i * 1.3) * 4);
    g.stroke();
  },
  (g, ink, accent) => {
    g.strokeStyle = ink;
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(4, -40);
    g.lineTo(-40, -40);
    g.lineTo(-40, 40);
    g.lineTo(4, 40);
    g.stroke();
    g.fillStyle = accent;
    g.beginPath();
    g.moveTo(48, 0);
    g.lineTo(14, -30);
    g.lineTo(14, -11);
    g.lineTo(-22, -11);
    g.lineTo(-22, 11);
    g.lineTo(14, 11);
    g.lineTo(14, 30);
    g.closePath();
    g.fill();
  },
  (g, ink, accent) => {
    g.fillStyle = ink;
    g.beginPath();
    g.arc(-5, -9, 40, Math.PI / 2, Math.PI * 1.5);
    g.closePath();
    g.fill();
    g.fillStyle = accent;
    g.beginPath();
    g.arc(5, 9, 40, -Math.PI / 2, Math.PI / 2);
    g.closePath();
    g.fill();
  },
  (g, ink, accent) => {
    g.fillStyle = accent;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 12, 6);
      g.lineTo(side * 48, -22);
      g.lineTo(side * 48, -6);
      g.lineTo(side * 12, 26);
      g.closePath();
      g.fill();
    }
    g.fillStyle = ink;
    g.beginPath();
    // A five-pointed star, point down.
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 9 : 22;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(Math.cos(a) * r, -8 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  },
];

/** Airline `i`'s mark, drawn in a 100 px square centred on the context's origin. */
export function drawAirlineMark(g: Ctx, i: number, ink: string, accent: string): void {
  MARKS[i % MARKS.length]!(g, ink, accent);
}
