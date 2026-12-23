import { listOf, parseBoard } from '../core/board.ts';
import type { Entry } from '../core/board.ts';
import { Booth, parseSeed } from '../core/booth.ts';
import type { Key } from '../core/booth.ts';
import { CHANNEL } from '../core/chart.ts';
import type { Point } from '../core/chart.ts';
import { RAID, REPLAY_SECONDS, RUN_SECONDS } from '../core/config.ts';
import { BOATS, boatAt } from '../core/plan.ts';
import type { GameEvent } from '../core/run.ts';
import { bell, horn, slip, thock, tick, toggleMute, wake, wrong } from './audio.ts';
import { INK, channelMiddle, drawChart } from './chartview.ts';
import { startCrowd } from './crowd.ts';
import type { CrowdFrame } from './crowd.ts';
import { crateX, drawHarbour, paintBackdrop } from './harbour.ts';
import type { Pull } from './harbour.ts';

const STORE = 'fog-bell.board';
const CHART = { x: 1020, y: 180, size: 520 };
const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const stage = el('stage');
const canvas = el<HTMLCanvasElement>('scene');
const g = canvas.getContext('2d')!;
const [points, chain, clock, note, panel, haulButton] = ['points', 'chain', 'clock', 'note', 'panel', 'haul'].map(el) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
const bells = { north: el('north'), south: el('south') };
const backdrop = document.createElement('canvas');
let ratio = 1;
/** Phones and tablets: no keys to name, and held upright the whole game lies on its side to fill the screen. */
const touchOnly = matchMedia('(hover: none) and (pointer: coarse)').matches;
document.body.classList.toggle('touch', touchOnly);

function fit(): void {
  const turned = touchOnly && innerHeight > innerWidth;
  const [wide, high] = turned ? [innerHeight, innerWidth] : [innerWidth, innerHeight];
  const scale = Math.min(wide / 1600, high / 900);
  stage.style.transform = `${turned ? 'rotate(90deg) ' : ''}scale(${scale}) translate(-50%, -50%)`;
  ratio = Math.min(2, Math.max(0.5, scale * devicePixelRatio));
  for (const c of [canvas, backdrop]) { c.width = Math.round(1600 * ratio); c.height = Math.round(900 * ratio); }
  const b = backdrop.getContext('2d')!;
  b.setTransform(ratio, 0, 0, ratio, 0, 0);
  paintBackdrop(b);
}
addEventListener('resize', fit);
fit();
const paint = (draw: (g: CanvasRenderingContext2D) => void): void => {
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw(g);
};

if (location.hash === '#crowd') startCrowd(paint, note);
else startBooth();

function startBooth(): void {
  const load = (): Entry[] => { try { return parseBoard(localStorage.getItem(STORE)); } catch { return []; } };
  const booth = new Booth({
    seed: () => crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1,
    water: parseSeed(location.hash),
    now: () => Date.now(),
    board: load(),
    // A full or blocked storage must not stop the queue; the list then lives until the page closes.
    save: (board) => { try { localStorage.setItem(STORE, JSON.stringify(board)); } catch { /* keep playing */ } },
  });

  // Another tab saved or cleared the board: take it over, or the next save here would undo that.
  addEventListener('storage', (e) => { if (e.key === STORE) booth.board = load(); });

  let crowd: Window | null = null;
  // A crowd window outlives a reload of this page and reports back.
  addEventListener('message', (e) => {
    if (e.data === 'fog-bell-crowd') crowd = e.source as Window;
    if (e.source !== crowd || typeof e.data !== 'object' || e.data === null) return;
    const { crowdKey: code, key, focus } = e.data as { crowdKey?: unknown; key?: unknown; focus?: unknown };
    if (typeof code === 'string') dispatchEvent(new KeyboardEvent('keydown', { code, key: typeof key === 'string' ? key : '' }));
    if (typeof focus === 'boolean') {
      if (crowdFocus && !focus && !document.hasFocus()) leave();
      crowdFocus = focus;
    }
  });
  // Another program has the keyboard: the run waits instead of letting raids land on deaf keys.
  let left = false;
  let leftAt = 0;
  /** The crowd window passes its keys on, so with the keyboard there the run goes on. */
  let crowdFocus = false;
  const leave = (): void => { left = true; leftAt = performance.now(); };
  addEventListener('blur', leave);
  for (const back of ['focus', 'pointerdown', 'keydown']) addEventListener(back, () => { left = false; }, true);
  // Twenty seconds at most: a run nobody comes back to plays out, so the booth resets for the next in the queue.
  const waiting = (): boolean => left && booth.screen === 'play' && performance.now() - leftAt < 20_000
    && !(crowdFocus && crowd !== null && !crowd.closed);
  let last = performance.now();
  let message = { text: '', bad: false, until: 0 };
  let stamp: { p: Point; text: string; at: number } | null = null;
  let pulls: Pull[] = [];
  let shownPanel = '';
  let lastCount = 0;
  const rungAt = { north: -9, south: -9 };
  const now = (): number => last / 1000;
  const say = (text: string, bad = false, seconds = 1.8): void => { message = { text, bad, until: now() + seconds }; };

  function react(events: readonly GameEvent[]): void {
    const quiet = booth.screen === 'attract';
    for (const e of events) {
      if (e.type === 'haul') {
        const crate = booth.run.plan.crates.findLast((at, i) => booth.run.taken.has(i) && at <= booth.run.t + 0.2) ?? booth.run.t;
        pulls = [...pulls.slice(-5), { at: now(), x: crateX(booth.run.t - crate), clean: e.clean }];
        if (!quiet) thock(e.clean, booth.run.chain);
      } else if (e.type === 'slip') {
        if (!quiet) slip();
      } else if (e.type === 'read') {
        rungAt[e.threat.side] = now();
        stamp = { p: boatAt(booth.run.plan, e.threat.boat, booth.run.t).p, text: 'TURNED BACK', at: now() };
        if (!quiet) { bell(e.threat.side); say(`${BOATS[e.threat.boat]} turned back with ${e.spare.toFixed(1)} s to spare. +${e.points}`); }
      } else if (e.type === 'falseAlarm') {
        wrong();
        say({ feint: 'Too soon: that one may only be feinting.', wrongSide: 'Wrong channel!', nothing: 'Nobody is coming.' }[e.why] + ` ${RAID.falseAlarm}, crane shut.`, true);
      } else if (e.type === 'caught' && !quiet) {
        horn();
        say(`${BOATS[e.threat.boat]} came in ${e.threat.side}. ${RAID.caught}`, true, REPLAY_SECONDS);
      }
    }
  }

  /** Runs the clock up to a moment on the event timeline, so a key counts when it was pressed, not at the next frame. */
  function clockTo(ms: number): void {
    const dt = waiting() ? 0 : Math.min(0.1, Math.max(0, (ms - last) / 1000));
    last = Math.max(last, ms);
    booth.crowdOpen = crowd !== null && !crowd.closed;
    react(booth.tick(dt));
  }

  function press(key: Key, stampMs: number): void {
    wake();
    clockTo(stampMs);
    const screen = booth.screen;
    const events = booth.press(key);
    if ((key === 'north' || key === 'south') && screen === 'play' && events.length === 0 && !booth.replay) rungAt[key] = now();
    if (events.some((e) => e.type === 'falseAlarm') && (key === 'north' || key === 'south')) {
      rungAt[key] = now();
      stamp = { p: channelMiddle(key), text: 'NO RAID HERE', at: now() };
    }
    react(events);
    if (screen !== booth.screen) { message.until = 0; stamp = null; }
  }

  addEventListener('keydown', (e) => {
    if (e.repeat || e.altKey || e.metaKey) return;
    if (e.ctrlKey) {
      if (e.shiftKey && e.code === 'KeyX') { booth.clearBoard(); e.preventDefault(); }
      return;
    }
    const typing = booth.screen === 'results' && booth.ranked;
    // On a keyboard set to another alphabet the key's place decides, so F, C and M stay letters here.
    const letter = /^[a-z0-9]$/i.test(e.key) ? e.key : /^(?:Key|Digit)(.)$/.exec(e.code)?.[1];
    if (typing && letter) { press({ letter: letter.toUpperCase() }, e.timeStamp); return; }
    const keys: Record<string, Key> = {
      Space: 'haul', ArrowUp: 'north', KeyW: 'north', ArrowDown: 'south', KeyS: 'south',
      ArrowLeft: 'left', ArrowRight: 'right', Enter: 'enter', NumpadEnter: 'enter', KeyR: 'again',
    };
    const key = keys[e.code];
    if (key) { e.preventDefault(); press(key, e.timeStamp); return; }
    if (e.code === 'KeyM') stage.dataset['muted'] = String(toggleMute());
    if (e.code === 'KeyF') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
    if (e.code === 'KeyC') {
      crowd = window.open(location.href.split('#')[0] + '#crowd', 'fog-bell-crowd', 'width=1280,height=720');
      crowdFocus = crowd !== null;
    }
  });
  // Pointer down, not click: a finger should count when it lands.
  const touch = (target: HTMLElement, key: Key): void => target.addEventListener('pointerdown', (e) => { e.preventDefault(); press(key, e.timeStamp); });
  touch(haulButton, 'haul');
  touch(bells.north, 'north');
  touch(bells.south, 'south');
  touch(el('skip'), 'enter');
  panel.addEventListener('pointerdown', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset['act'];
    if (!act) return;
    e.preventDefault();
    if (act.startsWith('letter')) {
      const i = Number(act.slice(6));
      if (booth.cursor === i) press('north', e.timeStamp);
      // Counted, not "until it is there": just after a run the booth ignores keys and the cursor stays.
      for (let n = booth.cursor; n < i; n++) press('right', e.timeStamp);
      for (let n = booth.cursor; n > i; n--) press('left', e.timeStamp);
    } else press(act as 'haul' | 'enter' | 'again' | 'north' | 'south', e.timeStamp);
  });

  const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const list = (crew: boolean): string => {
    const rows = listOf(booth.board, crew, booth.water);
    return rows.length === 0 ? '<li class="none">No run yet</li>'
      : rows.map((e, i) => `<li${e === booth.saved ? ' class="me"' : ''}><span>${i + 1}</span><span>${esc(e.name)}</span><span>${e.score}</span></li>`).join('');
  };
  const boards = (): string => `<div class="boards"><div><h3>Alone</h3><ol>${list(false)}</ol></div><div><h3>With a shouting queue</h3><ol>${list(true)}</ol></div></div>`;

  const water = booth.water === undefined ? '' : `<p class="water">Same water for everyone: ${booth.water}</p>`;

  function panelHtml(): string {
    switch (booth.screen) {
      case 'attract': return `<h1>Fog Bell</h1><p>Haul the cargo. Watch the chart. Ring the right bell before the raiders come out of the fog.</p>${water}<button type="button" class="cta" data-act="haul">${touchOnly ? 'Tap to play' : 'Press SPACE to play'}</button> <span class="small">&nbsp; 75 seconds, no sign-up</span>`;
      case 'countdown': return `<div class="count">${booth.countdown}</div>`;
      case 'results': {
        const s = booth.summary!;
        const raids = booth.run.plan.threats.filter((x) => x.kind === 'raid').map((x) => {
          const o = booth.run.outcomes.get(x);
          const mark = x.side === 'north' ? '↑' : '↓';
          return o?.result === 'read' ? `<li><i data-fill="${Math.round(((x.end - o.at) / (x.end - x.depart)) * 66)}"></i><b>${mark} ${(x.end - o.at).toFixed(1)}</b></li>` : `<li class="caught"><b>${mark} missed</b></li>`;
        }).join('');
        const letters = booth.initials.map((c, i) => `<button type="button" data-act="letter${i}" class="${i === booth.cursor ? 'on' : ''}">${c}</button>`).join('');
        return `<div class="results"><div class="total"><b>${s.score}</b><span>${booth.crew ? 'with a shouting queue' : 'alone'}${booth.ranked ? `, place ${booth.rank}` : ''}</span></div>
          <h2>${s.read} of ${s.raids} raids read</h2><ul class="raids">${raids}</ul>
          <div class="facts"><span><b>${s.spare.toFixed(1)} s</b> to spare on average</span><span><b>${Math.round((s.hauled / s.crates) * 100)}%</b> of crates</span><span><b>${s.falseAlarms}</b> false alarm${s.falseAlarms === 1 ? '' : 's'}</span></div>
          <p>${s.advice}</p>
          ${booth.ranked ? `<div class="initials">${letters}${touchOnly ? '<button type="button" class="step" data-act="north">▲</button><button type="button" class="step" data-act="south">▼</button>' : ''}<button type="button" class="save" data-act="enter">Save</button>${touchOnly ? '' : '<span class="small">Type three letters, then Enter</span>'}</div>` : `<button type="button" class="cta" data-act="enter">${touchOnly ? 'Go on' : 'Press Enter to go on'}</button>`}</div>`;
      }
      case 'board': return `<div class="results"><h2>Best keepers of this booth</h2>${water}${boards()}<button type="button" class="cta" data-act="haul">Next player${touchOnly ? '' : ': SPACE'}</button> <button type="button" class="cta" data-act="again">Again${touchOnly ? '' : ': R'}</button><p class="small">Back to the start in ${booth.resetIn} s</p></div>`;
      default: return '';
    }
  }

  function lessonText(): string {
    const [raid, feint] = booth.run.plan.threats;
    const side = raid!.side;
    switch (booth.lesson) {
      case 'crate': return booth.frozen ? `A crate is under the hook. ${touchOnly ? 'Tap HAUL' : 'Press SPACE'}.` : 'Crates drift in from the left.';
      case 'rhythm': return booth.run.outcomes.has(raid!) ? 'Good. The bell turned that boat back.' : `Keep hauling: ${touchOnly ? 'tap' : 'SPACE'} on every crate.`;
      case 'bow': return `Look at the chart. ${BOATS[raid!.boat]} points into the ${side} channel: a raid. Ring ${side.toUpperCase()}${touchOnly ? '' : ` (${side === 'north' ? '↑' : '↓'})`}.`;
      case 'feint': return `${BOATS[feint!.boat]} points into a channel too. Some boats only feint. Wait, then look again.`;
      case 'look': return 'Wait. If it comes back into the light, leave the bell alone.';
      case 'back': return 'It came back: no bell. One that stays gone is a raid: ring. Early bells score more, false ones cost you.';
    }
  }

  function render(): void {
    const { run, screen, replay } = booth;
    const t = now();
    const html = panelHtml();
    if (html !== shownPanel) {
      panel.innerHTML = html;
      shownPanel = html;
      for (const bar of panel.querySelectorAll<HTMLElement>('[data-fill]')) bar.style.height = `${bar.dataset['fill']}%`;
    }
    if (screen === 'countdown' && booth.countdown !== lastCount) tick(false);
    if (screen === 'play' && lastCount === 1) tick(true);
    lastCount = screen === 'countdown' ? booth.countdown : 0;

    const playing = screen === 'play' || screen === 'practice';
    el('hud').hidden = screen !== 'play';
    el('hud').style.display = screen === 'play' ? '' : 'none';
    points.textContent = String(run.score);
    chain.textContent = run.chain > 1 ? `${run.chain} in a row` : '';
    const left = 1 - run.t / RUN_SECONDS;
    (clock.firstElementChild as HTMLElement).style.transform = `scaleX(${left})`;
    clock.classList.toggle('late', left < 0.15);

    const said = t < message.until && screen !== 'countdown' && screen !== 'results' && screen !== 'board' && screen !== 'attract';
    const text = waiting() ? `Waiting for you. ${touchOnly ? 'Tap' : 'Click'} the game to go on.`
      : screen === 'practice' && !(said && message.bad) ? lessonText() : said ? message.text : '';
    if (note.textContent !== text) note.textContent = text;
    note.className = screen === 'practice' ? 'big' : message.bad ? 'bad' : '';

    el('skip').hidden = screen !== 'practice';
    const lessonBow = screen === 'practice' && booth.frozen && booth.lesson === 'bow';
    for (const side of ['north', 'south'] as const) {
      bells[side].classList.toggle('go', lessonBow && run.plan.threats[0]!.side === side);
      bells[side].classList.toggle('rung', t - rungAt[side] < 0.35);
      bells[side].style.visibility = playing || screen === 'countdown' || screen === 'attract' ? '' : 'hidden';
    }
    haulButton.style.display = playing ? '' : 'none';
    haulButton.classList.toggle('go', screen === 'practice' && booth.frozen && booth.lesson === 'crate');
    haulButton.classList.toggle('shut', run.t < run.closedUntil);

    paint((c) => {
      drawHarbour(c, backdrop, run, t, pulls);
      c.save();
      c.translate(CHART.x, CHART.y);
      if (replay) {
        const { threat } = replay;
        const f = Math.min(1, replay.at / (REPLAY_SECONDS * 0.8));
        const at = threat.depart + (threat.end - 0.02 - threat.depart) * f;
        drawChart(c, run.plan, at, CHART.size, { trail: { threat, t: at } });
      } else {
        const lesson = screen === 'practice' && booth.frozen && booth.lesson !== 'crate' ? run.plan.threats[booth.lesson === 'bow' ? 0 : 1]!.boat : null;
        const age = stamp ? t - stamp.at : 9;
        const aim = lessonBow ? CHANNEL[run.plan.threats[0]!.side] : null;
        drawChart(c, run.plan, run.t, CHART.size, { highlight: lesson, aim, stamp: stamp && age < 1.2 ? { ...stamp, age } : null });
      }
      c.strokeStyle = replay ? '#f26b21' : INK;
      c.lineWidth = replay ? 8 : 4;
      c.strokeRect(0, 0, CHART.size, CHART.size);
      c.restore();
    });

    if (crowd && !crowd.closed) {
      const frame: CrowdFrame = { app: 'fog-bell', seed: run.plan.seed, t: run.t, live: playing };
      crowd.postMessage(frame, '*');
    }
  }

  const frame = (ms: number): void => {
    clockTo(ms);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
