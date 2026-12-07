import { SKYDIVE_COURSES, TICK_HZ, courseOf, type SkydiveStateMessage } from '@game/shared';

/** A run's time as m:ss.t. */
export function formatLap(ticks: number): string {
  const tenths = Math.floor((ticks / TICK_HZ) * 10);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${tenths % 10}`;
}

export interface SkydiveHud {
  /** An invitation near a start, a run in progress, or how a run ended. Invitations and endings can be closed. */
  kind: 'invite' | 'run' | 'result';
  /** Big line: what is happening. */
  title: string;
  /** Smaller lines under it: your times and the board. */
  lines: string[];
}

const MEDAL = ['no medal', 'Bronze', 'Silver', 'Gold'];
const FAIL = ['', 'You died', 'You landed before the last ring', 'You flew off the course', 'Out of time'];

/**
 * What the skydiving overlay says, or null when it has nothing to say (not on a course and not near a start).
 * `tick` is the server tick as the client estimates it, `nearCourse` the course whose first ring is close, and
 * `recent` whether the run ended in the last few seconds. Pure, so the wording is unit-tested. It never names a key:
 * the controls are the ones the air prompt already teaches.
 */
export function skydiveHud(state: SkydiveStateMessage | null, tick: number, playerId: number, nearCourse: number, recent = false): SkydiveHud | null {
  if (!state) return null;
  const { you } = state;
  const course = courseOf(you.course);
  const board = state.board.slice(0, 3).map((e, i) => `${i + 1}. ${e.player === playerId ? 'You' : `Player ${e.player}`}  ${formatLap(e.time)}`);
  if (you.phase === 'running' && course) {
    const gates = course.gates.length;
    const title = you.gate >= gates ? `${formatLap(Math.max(0, tick - you.startTick))}   land on the pad` : `${formatLap(Math.max(0, tick - you.startTick))}   ring ${you.gate + 1} of ${gates}`;
    return { kind: 'run', title, lines: you.misses ? [`${you.misses} missed (+${you.misses * 2} s)`] : [] };
  }
  if (recent && you.phase === 'finished' && course) {
    const place = you.rank > 0 ? ` · #${you.rank} on ${course.name}` : '';
    return { kind: 'result', title: `${course.name}: ${formatLap(you.lastTime)} · ${MEDAL[you.medal] ?? ''}`, lines: [`Best ${formatLap(you.best)}${place}`, ...(you.misses ? [`${you.misses} missed ring${you.misses > 1 ? 's' : ''}`] : []), ...board] };
  }
  if (recent && you.phase === 'failed') return { kind: 'result', title: FAIL[you.fail] ?? 'Run over', lines: ['Fly through the first ring to try again'] };
  const near = SKYDIVE_COURSES.find((c) => c.id === nearCourse);
  if (near) {
    const mine = near.id === state.boardCourse;
    return { kind: 'invite', title: `${near.name}: ${near.note}`, lines: ['Fly through the first ring to start the clock, then land on the pad', ...(mine ? board : [])] };
  }
  return null;
}

/**
 * The course to invite the player to once they may have closed an invitation: a closed course stays quiet until the
 * player leaves its start (or comes up to another), then it can invite again. Returns what to show and what stays closed.
 */
export function afterDismiss(near: number, closed: number): { near: number; closed: number } {
  return near === closed ? { near: 0, closed } : { near, closed: 0 };
}

/** How long a result or failure stays up. */
const SHOWN_MS = 10_000;

const CSS = `
.skydive-hud{position:fixed;top:calc(env(safe-area-inset-top) + 56px);left:50%;transform:translateX(-50%);z-index:20;pointer-events:none;text-align:center;font:600 13px system-ui,sans-serif;color:#f4efe2;text-shadow:0 1px 2px rgba(0,0,0,.7);background:rgba(16,22,20,.6);border:1px solid rgba(255,208,77,.55);border-radius:10px;padding:6px 12px;display:none;max-width:calc(100vw - 24px)}
.skydive-hud b{display:block;font-size:17px;color:#ffe08a}
.skydive-hud span{display:block;opacity:.9;font-size:12px}
.skydive-hud.closable{padding-right:34px}
.skydive-hud button{position:absolute;top:2px;right:2px;width:30px;height:30px;border:0;border-radius:8px;background:transparent;color:#f4efe2;font:600 18px system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:manipulation}
.skydive-hud button:hover{background:rgba(255,255,255,.12)}
`;

/**
 * The skydiving overlay: clock and ring count while flying, the result after, an invitation near a start. Plain DOM;
 * its only tap is the close button on an invitation or a result (a run ends on its own the moment you touch down).
 */
export class SkydiveUi {
  private readonly style = document.createElement('style');
  private readonly root = document.createElement('div');
  private state: SkydiveStateMessage | null = null;
  private shown = '';
  private endedAt = -Infinity;
  /** The course whose invitation the player closed (0: none). */
  private closed = 0;
  private near = 0;
  private kind: SkydiveHud['kind'] | null = null;
  private readonly close = document.createElement('button');

  constructor(private readonly playerId: () => number) {
    this.style.textContent = CSS;
    document.head.appendChild(this.style);
    this.root.className = 'skydive-hud';
    document.body.appendChild(this.root);
    this.close.type = 'button';
    this.close.textContent = '×';
    this.close.setAttribute('aria-label', 'Close');
    // Not the touch sticks' or the camera's: the tap is the button's alone.
    this.close.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.close.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dismiss();
    });
  }

  /** Closes what the overlay shows: an invitation until the player leaves that start, a result for good. */
  dismiss(): void {
    if (this.kind === 'invite') this.closed = this.near;
    else if (this.kind === 'result') this.endedAt = -Infinity;
  }

  /** What the overlay says right now (empty when it is hidden), for tests. */
  get text(): string {
    return this.shown;
  }

  get latest(): SkydiveStateMessage | null {
    return this.state;
  }

  update(state: SkydiveStateMessage): void {
    const was = this.state?.you.phase;
    if ((state.you.phase === 'finished' || state.you.phase === 'failed') && was !== state.you.phase) this.endedAt = performance.now();
    this.state = state;
  }

  /** Each frame. Rewrites the text only when it changes. */
  frame(tick: number, nearCourse: number): void {
    const open = afterDismiss(nearCourse, this.closed);
    this.closed = open.closed;
    this.near = open.near;
    const hud = skydiveHud(this.state, tick, this.playerId(), open.near, performance.now() - this.endedAt < SHOWN_MS);
    this.kind = hud?.kind ?? null;
    const text = hud ? `${hud.title}\n${hud.lines.join('\n')}` : '';
    if (text === this.shown) return;
    this.shown = text;
    this.root.style.display = hud ? 'block' : 'none';
    this.root.replaceChildren();
    if (!hud) return;
    const closable = hud.kind !== 'run';
    this.root.classList.toggle('closable', closable);
    if (closable) this.root.append(this.close);
    const title = document.createElement('b');
    title.textContent = hud.title;
    this.root.append(title);
    for (const line of hud.lines) {
      const el = document.createElement('span');
      el.textContent = line;
      this.root.append(el);
    }
  }

  dispose(): void {
    this.root.remove();
    this.style.remove();
  }
}
