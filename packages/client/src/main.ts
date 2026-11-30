// Steward on Even Realities G2. In the Even app the game goes on the glasses, played with the R1
// ring, and the phone shows a preview, buttons and the settings; in a browser, the preview alone,
// played with the buttons or the keyboard (↑ approve, ↓ refuse, Enter a tap, C a hold). Either way
// the page lists your sessions, each a card with its Steward's face: what it is doing (Claude's
// plan, and what it did lately) or, once it has finished, what it reported; a button to open its
// court, and one to set its report aside. It shows what a session needs from you as a card too: the Steward who brings it, what it asks, and a
// button for each answer with what it means under it. The page's own words are the app's; the
// game's are the theme's, and come with its pack. The settings choose where to play: your own
// server, or Steward Cloud with the token you get by signing in there (the page says where, once
// the cloud has said). The debug panel shows the latest model calls, decisions and pictures sent
// while it is open, and the log. Without a token (or with one turned away) the page is a way in:
// a link to sign in, which comes back here ready to play, or a box to paste a token. Out of reach,
// it says so and keeps trying; paused while no one played, it says a move carries on. In the Even app the glasses' microphone hears your own words, to answer in
// them where a session allows it; in a browser there is none.

import { waitForEvenAppBridge, type EvenAppBridge } from '@evenrealities/even_hub_sdk';
import { bitmap, drawSprite, sizeOf } from '@steward/art';
import { METERS, isDifficulty, type AnnouncementView, type ClientPack, type DebugEntries, type Difficulty, type PlanView, type ReportView, type SessionView, type WorkView } from '@steward/engine';
import { TokenNeeded, httpApi, signInOf, type StewardApi } from './api.ts';
import { debugPanel } from './debug.ts';
import { GlassesDisplay, type PictureSent } from './display.ts';
import { rgba } from './draw.ts';
import { Game, type Display, type Status } from './game.ts';
import { actionOf, Debounce, pcmOf, type Action } from './input.ts';
import { BrowserMicrophone, GlassesMicrophone } from './microphone.ts';
import { GREEN, PreviewDisplay } from './preview.ts';
import { askedFrom, lately, planWords, reportPoints, sessionOrder, sessionState, stewardName, workOf } from './screens.ts';
import { cloudOf, difficultyChoices, loadSettings, playing, saveSettings, signInAddress, themeChoices, type Built, type Store, type Where } from './settings.ts';
import './style.css';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function log(message: string): void {
  console.log(`[steward] ${message}`);
  const line = Object.assign(document.createElement('div'), { textContent: `${new Date().toLocaleTimeString()}  ${message}` });
  $('log').prepend(line);
  while ($('log').childElementCount > 40) $('log').lastElementChild?.remove();
}

/** The Even app's WebView (its bridge's handler appears as the page loads), or null in a browser. */
async function evenApp(): Promise<EvenAppBridge | null> {
  const has = () => typeof (window as { flutter_inappwebview?: { callHandler?: unknown } }).flutter_inappwebview?.callHandler === 'function';
  for (let i = 0; i < 20 && !has(); i++) await new Promise((r) => setTimeout(r, 100));
  return has() ? Promise.race([waitForEvenAppBridge(), new Promise<null>((r) => setTimeout(() => r(null), 5000))]) : null;
}

function storeOf(bridge: EvenAppBridge | null): Store {
  if (!bridge) {
    // localStorage can throw (private mode, some WebViews): then a setting is used, not kept.
    return {
      get: async (k) => {
        try {
          return localStorage.getItem(k);
        } catch {
          return null;
        }
      },
      set: async (k, v) => {
        try {
          localStorage.setItem(k, v);
        } catch (e) {
          log(`could not keep ${k}: ${(e as Error).message}`);
        }
      },
    };
  }
  return {
    get: async (k) => (await bridge.getLocalStorage(k).catch(() => '')) || null,
    set: async (k, v) => void (await bridge.setLocalStorage(k, v).catch((e: unknown) => log(`could not keep ${k}: ${e}`))),
  };
}

/** The page's title, and the tab's: the theme's name, and whether the game is paused. */
let paused = false;
function showTitle(): void {
  const name = $('title').textContent || 'Steward';
  document.title = paused ? `Paused · ${name}` : name;
}

/** The page in the theme's name and words. */
function showTheme(pack: ClientPack): void {
  $('title').textContent = pack.name;
  showTitle();
  const lex = pack.lexicon;
  const labels = METERS.map((m) => pack.meters[m].label).join(', ');
  $('help-choose').textContent =
    `Someone comes before you with a request. ${lex.approve} or ${lex.refuse}: each choice moves the four meters (${labels}), ` +
    'and a meter that empties or fills is the end. Each answer shows which meters it moves, never how far. Last as long as you can.';
}

/** The theme picker, filled from the server's themes. */
async function fillThemes(game: Game): Promise<void> {
  const select = $<HTMLSelectElement>('theme');
  const note = $('theme-note');
  try {
    const choices = themeChoices(await game.themes());
    select.replaceChildren(...choices.map((c) => Object.assign(document.createElement('option'), { value: c.id, textContent: c.label, disabled: !c.available, selected: c.active })));
    select.disabled = choices.filter((c) => c.available).length < 2;
    const notes = choices.flatMap((c) => (c.note ? [c.note] : []));
    note.textContent = notes.join(' ');
    note.hidden = !notes.length;
  } catch (e) {
    select.replaceChildren(Object.assign(document.createElement('option'), { textContent: '…' }));
    select.disabled = true;
    log(`could not list the themes: ${(e as Error).message}`);
  }
}

/** The difficulty picker, set to `level`. Its choices are put in, and it is enabled, when the
 * first state comes. */
function showDifficulty(level: Difficulty): void {
  const select = $<HTMLSelectElement>('difficulty');
  if (select.disabled) {
    select.replaceChildren(...difficultyChoices().map((c) => Object.assign(document.createElement('option'), { value: c.id, textContent: c.label })));
    select.disabled = false;
  }
  select.value = level;
}

/** Whether `el` was last drawn from something other than `key` (and notes `key`): drawn again only
 * when what it shows has changed, it keeps its focus, and a click on it is not lost. */
function changed(el: HTMLElement, key: string): boolean {
  if (el.dataset.shown === key) return false;
  el.dataset.shown = key;
  return true;
}

/** A Steward's face on a canvas a pixel a cell (the page scales it up, pixelated). */
function drawFace(canvas: HTMLCanvasElement, face: readonly string[]): void {
  const [w, h] = sizeOf(face).map((n) => Math.max(n, 1)) as [number, number];
  const b = bitmap(w, h);
  drawSprite(b, face, 0, 0, 1);
  Object.assign(canvas, { width: w, height: h });
  canvas.getContext('2d')?.putImageData(new ImageData(rgba(b, GREEN), w, h), 0, 0);
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);

/** What a session needs from you, above the settings, as a card: the Steward who brings it (their
 * face, what it is, who they are, from where), its label and words, then a button for each answer
 * with what it means under it, and one to answer at the keyboard when Claude waits on it. */
function showAnnouncement(a: AnnouncementView | null, game: Game): void {
  const block = $('asked');
  block.hidden = !a;
  if (!changed(block, a ? `${a.id} ${game.theme?.hash}` : '') || !a) return;
  drawFace($<HTMLCanvasElement>('asked-face'), a.face);
  $('asked-heading').textContent = a.heading;
  $('asked-steward').textContent = stewardName(a.office, a.steward);
  $('asked-from').textContent = askedFrom(a);
  $('asked-label').textContent = a.label;
  $('asked-label').hidden = !a.label;
  $('asked-text').textContent = `“${a.text.trim()}”`;
  const button = (choice: number | 'defer', label: string, note = '') => {
    const b = element('button', { type: 'button', className: choice === 'defer' ? 'defer' : 'option' });
    b.replaceChildren(element('span', { className: 'label', textContent: label }), ...(note ? [element('span', { className: 'note', textContent: note })] : []));
    b.addEventListener('click', () => void game.answer(a.id, choice));
    return b;
  };
  $('asked-options').replaceChildren(
    ...a.options.map((o, i) => button(i, o, a.notes[i])),
    ...(a.blocking ? [button('defer', 'Answer at the keyboard instead')] : []),
  );
}

/** Claude's plan: the step it is on of how many, a bar of those done, and the step's words. */
function planBlock(p: PlanView): HTMLElement {
  const top = element('div', { className: 'plan-top' });
  top.replaceChildren(element('span', { textContent: planWords(p) }), element('span', { textContent: "Claude's plan" }));
  const bar = element('div', { className: 'bar' });
  const about: [string, string][] = [['role', 'progressbar'], ['aria-label', 'Steps done'], ['aria-valuemin', '0'], ['aria-valuemax', String(p.total)], ['aria-valuenow', String(p.done)]];
  for (const [k, v] of about) bar.setAttribute(k, v);
  const done = element('div');
  done.style.width = `${Math.round((100 * p.done) / Math.max(p.total, 1))}%`;
  bar.replaceChildren(done);
  const block = element('div', { className: 'plan' });
  block.replaceChildren(top, bar, ...(p.step ? [element('span', { className: 'step', textContent: p.step })] : []));
  return block;
}

/** What a session did lately, each with how long ago. */
function latelyBlock(rows: [string, string][]): HTMLElement {
  const list = element('ol');
  list.replaceChildren(...rows.map(([what, when]) => {
    const row = element('li');
    row.replaceChildren(element('span', { textContent: what }), element('span', { className: 'when', textContent: when }));
    return row;
  }));
  const block = element('div', { className: 'lately' });
  block.replaceChildren(element('h3', { textContent: 'Lately' }), list);
  return block;
}

/** What a session reported: its points, then Claude's whole reply, folded away. */
function reportBlocks(r: ReportView): HTMLElement[] {
  const points = element('ul', { className: 'points' });
  points.replaceChildren(...reportPoints(r).map((p) => element('li', { textContent: p })));
  const reply = element('details', { className: 'reply' });
  reply.replaceChildren(element('summary', { textContent: "Claude's whole reply" }), element('p', { textContent: r.text.trim() }));
  return [...(points.childElementCount ? [points] : []), ...(r.text.trim() ? [reply] : [])];
}

/** A session's card: its Steward's face and name, where it works and how it is now (the open
 * court's marked as playing, one with a report unseen as done); then what it is doing (its plan,
 * and what it did lately) or, once it has finished, its report; then a button to open its court,
 * and one to set aside a report unseen. */
function sessionCard(s: SessionView, open: boolean, game: Game, now: number): HTMLLIElement {
  const r = s.report ?? null;
  const unseen = !!r && !r.seen;
  const face = element('canvas', { className: 'face small' });
  face.setAttribute('aria-hidden', 'true');
  drawFace(face, s.face);
  const about = element('div', { className: 'about' });
  about.replaceChildren(
    element('span', { className: 'steward', textContent: stewardName(s.office, s.steward) }),
    element('span', { className: 'note', textContent: [s.project, s.realm, sessionState(s, now)].filter(Boolean).join(' · ') }),
  );
  const top = element('div', { className: 'top' });
  top.replaceChildren(
    face,
    about,
    ...(open ? [element('span', { className: 'pill', textContent: 'Playing' })] : []),
    ...(unseen ? [element('span', { className: 'pill done', textContent: 'Done' })] : []),
  );
  const doing = lately(s, now);
  const body = r ? reportBlocks(r) : s.retired || s.status === 'ended' ? [] : [...(s.plan?.total ? [planBlock(s.plan)] : []), ...(doing.length ? [latelyBlock(doing)] : [])];
  const button = (label: string, className: string, act: () => void) => {
    const b = element('button', { type: 'button', className, textContent: label });
    b.addEventListener('click', act);
    return b;
  };
  const buttons = [
    ...(open ? [] : [button('Open its court', 'open', () => {
      log(`opening ${s.project}`);
      void game.openCourt(s.id);
    })]),
    ...(unseen ? [button('Seen it', 'seen', () => {
      log(`set aside what ${s.project} reported`);
      void game.setAside(s.id);
    })] : []),
  ];
  const actions = element('div', { className: 'actions' });
  actions.replaceChildren(...buttons);
  const card = element('li', { className: ['session', s.retired || s.status === 'ended' ? 'gone' : '', unseen ? 'done' : ''].filter(Boolean).join(' ') });
  card.replaceChildren(top, ...body, ...(buttons.length ? [actions] : []));
  return card;
}

/** Each session's card as last drawn, and what it was drawn from. */
const cards = new Map<string, { key: string; card: HTMLLIElement }>();

/** Your sessions, the most recently active first, each a card. A card is drawn again only when
 * what it shows has changed (how long ago included), so it keeps its focus, a click on it is not
 * lost, and a reply being read stays open. */
function showSessions(work: WorkView, game: Game): void {
  const list = $('session-list');
  const sessions = sessionOrder(work);
  $('no-sessions').hidden = sessions.length > 0;
  const now = Date.now();
  const shown = sessions.map((s) => {
    const open = s.id === work.court;
    const key = JSON.stringify([s, open, sessionState(s, now), lately(s, now)]);
    const had = cards.get(s.id);
    if (had?.key === key) return had.card;
    const card = sessionCard(s, open, game, now);
    const reply = card.querySelector('details');
    if (reply && had?.card.querySelector('details')?.open) reply.open = true;
    cards.set(s.id, { key, card });
    return card;
  });
  for (const id of cards.keys()) if (!sessions.some((s) => s.id === id)) cards.delete(id);
  if (shown.length !== list.childElementCount || shown.some((card, i) => list.children[i] !== card)) list.replaceChildren(...shown);
}

/** The settings' fields for where the game is played: your own server's, or Steward Cloud's. */
function showWhere(where: Where): void {
  $('own').hidden = where !== 'own';
  $('cloud').hidden = where !== 'cloud';
}

/** In the Even app's WebView (not a browser). */
let inApp = false;

/** Where to sign in for a Steward Cloud token, as the cloud said: in the settings, the top line's
 * Account link and the sessions card's. */
function showSignIn(address: string): void {
  const url = signInAddress(address);
  if (!url) {
    $('sign-in').textContent = "Sign in on the server's own page to get your token, then put it here.";
    return;
  }
  const link = Object.assign(document.createElement('a'), { href: url.href, target: '_blank', rel: 'noopener', textContent: 'the Steward Cloud sign-in page' });
  $('sign-in').replaceChildren('Get your token on ', link, ', then put it here.');
  // In the Even app a link would take the app's own page away: it opens beside it.
  const out = (a: HTMLAnchorElement, href: string) => Object.assign(a, { href, hidden: false, ...(inApp ? { target: '_blank', rel: 'noopener' } : {}) });
  out($<HTMLAnchorElement>('account'), url.href);
  out($<HTMLAnchorElement>('sessions-how'), `${url.href.replace(/#.*$/, '')}#claude-code`);
}

/** The sign-in page, asked to come straight back to the game once you're signed in. */
function signInAndBack(url: URL): string {
  const back = new URL(url.href);
  back.searchParams.set('play', '1');
  return back.href;
}

/** The page as things stand: the way in without a token, a word while out of reach or paused, and
 * the controls dimmed until there's a game. */
function showStatus(s: Status, cloud: boolean, serverName: () => string): void {
  const page = $('page');
  page.classList.toggle('starting', s.kind === 'opening' || s.kind === 'waking');
  page.classList.toggle('gated', s.kind === 'token');
  page.classList.toggle('paused', s.kind === 'paused');
  paused = s.kind === 'paused';
  showTitle();
  $('paused').hidden = !paused;
  $('own-instead').hidden = !(s.kind === 'token' && cloud);

  $('trouble').hidden = s.kind !== 'out';
  if (s.kind === 'out') {
    $('trouble-text').textContent = cloud
      ? "Can't reach Steward Cloud. Your connection may have dropped, or the server is restarting. It keeps trying, and your game is kept."
      : `Can't reach the server at ${serverName()}. It keeps trying.`;
  }

  $('gate').hidden = s.kind !== 'token';
  if (s.kind !== 'token') return;
  if (s.signIn) showSignIn(s.signIn);
  const way = s.signIn ? signInAddress(s.signIn) : null;
  $('gate').classList.toggle('turned', s.given);
  $('gate-title').textContent = s.given ? "Your saved token wasn't accepted" : way ? 'Sign in to play' : 'This server needs its token';
  $('gate-text').textContent = s.given
    ? way ? 'It may be from before tokens were renewed. Sign in again for a fresh one: your game is still there.' : 'Check the token in the settings, or paste the right one here.'
    : !way ? 'It was started with a token (STEWARD_TOKEN). Put it in here to play.'
    : inApp ? "Sign in on Steward Cloud's page to get your token, then paste it here."
    : "Steward Cloud keeps a game for each player. Sign in and you'll come straight back here, ready to play.";
  const button = $<HTMLAnchorElement>('gate-sign-in');
  button.hidden = !way;
  $('gate-or').hidden = !way;
  $('gate-hint').textContent = way ? "It's on the sign-in page, under On your G2 glasses." : '';
  if (way) {
    Object.assign(button, inApp ? { href: way.href, target: '_blank', rel: 'noopener' } : { href: signInAndBack(way) });
    button.textContent = s.given ? 'Sign in again' : inApp ? 'Get your token' : 'Sign in to Steward Cloud';
  }
}

/** How often the open debug panel asks the server again. */
const DEBUG_REFRESH_MS = 3000;

/** The debug panel, drawn while it is open: the server's entries asked for every few seconds,
 * the pictures as each is sent. Returns what to call when one is. */
function debugPanelOn(api: () => StewardApi, pictures: () => readonly PictureSent[]): () => void {
  const panel = $<HTMLDetailsElement>('debug');
  let fetched: DebugEntries | null = null;
  let error: string | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  const draw = () => {
    const parts = debugPanel(fetched, pictures(), error).map((p) => {
      const list = document.createElement('ol');
      list.replaceChildren(...p.rows.map((row) => Object.assign(document.createElement('li'), { textContent: row })));
      const part = document.createElement('section');
      part.replaceChildren(Object.assign(document.createElement('h2'), { textContent: p.title }), list);
      return part;
    });
    $('debug-body').replaceChildren(...parts);
  };
  const refresh = async () => {
    try {
      fetched = await api().debug();
      error = null;
    } catch (e) {
      fetched = null;
      error = (e as Error).message;
    }
    if (panel.open) draw();
  };
  panel.addEventListener('toggle', () => {
    clearInterval(timer);
    if (!panel.open) return;
    draw();
    void refresh();
    timer = setInterval(() => void refresh(), DEBUG_REFRESH_MS);
  });
  return () => {
    if (panel.open) draw();
  };
}

async function main(): Promise<void> {
  const bridge = await evenApp();
  const store = storeOf(bridge);
  const env = import.meta.env;
  const built: Built = { server: env.VITE_STEWARD_SERVER, cloud: env.VITE_STEWARD_CLOUD, hosted: env.VITE_STEWARD_HOSTED === '1' };
  const cloud = cloudOf(location.href, built);
  let settings = await loadSettings(store, location.href, built);
  // A token given in the address is kept now: out of the address bar, so it isn't shared with it.
  const address = new URL(location.href);
  if (address.searchParams.has('token')) {
    address.searchParams.delete('token');
    history.replaceState(null, '', address);
  }
  const connect = () => {
    const to = playing(settings, cloud);
    return httpApi(to.server, to.token);
  };
  let api = connect();

  const displays: Display[] = [new PreviewDisplay($<HTMLCanvasElement>('screen'))];
  let pictureSent = () => {};
  const glasses = bridge
    ? new GlassesDisplay(bridge, {
        log,
        onPicture: (p) => {
          console.log(`[steward] ${p.box}: ${p.bytes} bytes in ${p.ms} ms`);
          pictureSent();
        },
      })
    : null;
  if (glasses) displays.push(glasses);
  // In the Even app, the glasses' microphone; in a browser, the computer's own, where it has one.
  const glassesMicrophone = bridge ? new GlassesMicrophone(bridge, log) : null;
  const microphone = glassesMicrophone ?? new BrowserMicrophone(globalThis, log);
  pictureSent = debugPanelOn(() => api, () => glasses?.sent ?? []);
  inApp = !!bridge;
  $('page').classList.toggle('app', inApp);
  $('where').hidden = !bridge;
  $('where').textContent = 'On your G2, with the ring: swipe up for ▲, down for ▼, hold for your sessions, double tap to leave.';
  const game: Game = new Game(api, displays, {
    log,
    onTheme: (pack) => {
      showTheme(pack);
      void fillThemes(game);
    },
    onState: (s) => {
      showDifficulty(s.difficulty);
      const work = workOf(s);
      showAnnouncement(work.announcement, game);
      showSessions(work, game);
    },
    onError: (e) => {
      if (e instanceof TokenNeeded && e.signIn) showSignIn(e.signIn);
    },
    onStatus: (s) => showStatus(s, settings.where === 'cloud' && !!cloud, () => settings.server || "this page's server"),
    outOfReachRetryMs: 5000,
    microphone,
  });
  $('trouble-retry').addEventListener('click', () => void game.retry());
  const act = (a: Action) => void game.act(a);

  if (bridge) {
    const once = new Debounce();
    bridge.onEvenHubEvent((event) => {
      // What the microphone hears comes as events too.
      const pcm = pcmOf(event);
      if (pcm) return glassesMicrophone?.heard(pcm);
      const a = actionOf(event);
      if (a && once.accept(a, performance.now())) act(a);
    });
  }
  for (const [id, a] of [['up', 'up'], ['down', 'down'], ['tap', 'tap'], ['hold', 'long'], ['leave', 'double']] as const) {
    $(id).addEventListener('click', () => act(a));
  }
  $('leave').hidden = !bridge;
  const keys: Record<string, Action> = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'tap', ' ': 'tap', c: 'long', C: 'long' };
  document.addEventListener('keydown', (e) => {
    const a = keys[e.key];
    // Typing in the settings, or opening a panel with Enter or space, is not a move in the game.
    const own = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLElement && e.target.tagName === 'SUMMARY');
    if (own || !a) return;
    e.preventDefault();
    act(a);
  });

  const [server, token, cloudToken, theme, difficulty] = [
    $<HTMLInputElement>('server'),
    $<HTMLInputElement>('token'),
    $<HTMLInputElement>('cloud-token'),
    $<HTMLSelectElement>('theme'),
    $<HTMLSelectElement>('difficulty'),
  ];
  const whereChoices = [...document.querySelectorAll<HTMLInputElement>('input[name="where"]')];
  const chosen = (): Where => (cloud && whereChoices.find((r) => r.checked)?.value === 'cloud' ? 'cloud' : 'own');
  const where = cloud ? settings.where : 'own';
  $('play-on').hidden = !cloud;
  for (const r of whereChoices) {
    r.checked = r.value === where;
    r.addEventListener('change', () => showWhere(chosen()));
  }
  showWhere(where);
  server.value = settings.server;
  token.value = settings.token ?? '';
  cloudToken.value = settings.cloudToken ?? '';
  const playingText = () => (settings.where === 'cloud' && cloud ? 'on Steward Cloud' : `at ${settings.server || "this page's server"}`);
  const showWhereNow = () => {
    $('where-now').textContent = settings.where === 'cloud' && cloud ? 'Steward Cloud' : settings.server ? (signInAddress(settings.server)?.host ?? settings.server) : "this page's server";
  };
  /** Where the game is played asks where to sign in for a token, for the links that need it. */
  const askSignIn = async () => {
    const at = await signInOf(playing(settings, cloud).server);
    if (at) showSignIn(at);
  };
  const play = async () => {
    server.value = settings.server;
    token.value = settings.token ?? '';
    cloudToken.value = settings.cloudToken ?? '';
    showWhereNow();
    log(`playing ${playingText()}`);
    api = connect();
    void askSignIn();
    await game.useApi(api);
    await fillThemes(game);
  };
  $('settings').addEventListener('submit', async (e) => {
    e.preventDefault();
    settings = await saveSettings(store, { where: chosen(), server: server.value, token: token.value, cloudToken: cloudToken.value });
    $<HTMLDetailsElement>('where-to').open = false;
    await play();
  });
  // A token pasted at the way in: for the server played now.
  $('gate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const given = $<HTMLInputElement>('gate-token').value.trim();
    if (!given) return $('gate-token').focus();
    const forCloud = settings.where === 'cloud' && !!cloud;
    settings = await saveSettings(store, { ...settings, ...(forCloud ? { cloudToken: given } : { token: given }) });
    $<HTMLInputElement>('gate-token').value = '';
    await play();
  });
  $('own-instead-button').addEventListener('click', () => {
    const own = whereChoices.find((r) => r.value === 'own');
    if (own) own.checked = true;
    showWhere('own');
    const details = $<HTMLDetailsElement>('where-to');
    details.open = true;
    details.scrollIntoView({ behavior: 'smooth', block: 'start' });
    server.focus();
  });
  theme.addEventListener('change', async () => {
    log(`switching to the theme "${theme.value}"`);
    await game.switchTheme(theme.value);
    await fillThemes(game);
  });
  difficulty.addEventListener('change', async () => {
    const level = difficulty.value;
    if (!isDifficulty(level)) return;
    log(`setting the difficulty to ${level}`);
    await game.setDifficulty(level);
    // Refused, or the server out of reach: the picker shows the difficulty played again.
    if (game.state) showDifficulty(game.state.difficulty);
  });

  showWhereNow();
  void askSignIn();
  log(playing(settings, cloud).server ? `the game ${playingText()}` : 'no server set: set one in Where to play');
  // A first state that's slow to come is a server waking up: the screen says so.
  setTimeout(() => game.slow(), 1500);
  await game.start();
  // In a browser, a tab out of sight stops asking the server, as the glasses do when Steward is
  // left; back in sight, it asks again. (In the Even app the phone's screen may be off while the
  // glasses play, so there the app's own events say.)
  if (!bridge) document.addEventListener('visibilitychange', () => act(document.hidden ? 'back' : 'front'));
}

main().catch((e: unknown) => log(`could not start: ${e}`));
