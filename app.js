/* GROKBOT · Swipe Mode (desktop). Plain script: opens by double-click, no build step.
   Paper simulation only: deposited tokens come back in full, nothing is earned or spent. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wait = ms => new Promise(r => setTimeout(r, ms));
const money = (n, d = 2) => '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (n, d = 2) => (n < 0 ? '−' : '+') + money(n, d);
const pctS = p => (p < 0 ? '−' : '+') + Math.abs(p).toFixed(p >= 100 || p <= -100 ? 0 : 1) + '%';
const pad = n => String(n).padStart(2, '0');
const hhmm = d => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const short = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n >= 1e5 ? Math.round(n / 1e3) : (n / 1e3).toFixed(1)) + 'K' : String(Math.round(n));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

/* ───────── tunables ───────── */
const CFG = {
  walletTokens: 66,           // what the connected wallet holds
  minFuel: 25,               // below this the desk cannot be funded at all
  buyWait: 7000,              // prototype only: how long the simulated purchase takes to land
  autoGap: [350, 650],         // Auto: ms between Grok's swipes
  thinkMs: 220,               // Auto: the lean toward the answer before the card goes
  slotRetry: 240,             // Auto: retry gap while all match slots are full
  maxQueue: 3,                // Auto: good cards it may stack up waiting for a slot
  hintAfter: 4500,            // Manual: ms of silence before an agent speaks up
  simFast: 1,                 // 1 = real pace; raise to speed up the demo
  posSize: 0.12,              // share of the live desk per match; five of them put most of it to work
  minPos: 1,                  // never open a position smaller than this
  maxOpen: 5,                 // five slots, as in the reference. Swipes past that queue, they never block
  shareEveryPumps: 5,         // after this many pumps the card comes up by itself — the run carries on
  shiftHours: 24,             // a shift closes on the day boundary; ?day=60 makes it 60 s for demos
  milestones: [100, 250, 500, 1e3, 2.5e3, 5e3, 25e3, 100e3, 500e3, 1e6, 5e6, 25e6, 100e6, 500e6, 1e9],
  /* The takeover rides on the swipe: it is queued when a position closes big and shown
     after the next swipe, so it never lands mid-action. Everything smaller is a toast. */
  pumpMinPct: 35,
  pumpMaxPerRun: 25,
  pumpAutoClose: 5000,
  pumpCooldown: 16000,        // ms of board between two takeovers, so the player can reach the controls
};
const qs = new URLSearchParams(location.search);
if (qs.get('fast')) CFG.simFast = +qs.get('fast') || 1;
if (qs.has('wallet')) CFG.walletTokens = +qs.get('wallet') || 0;
if (qs.has('empty')) CFG.walletTokens = 0;
/* demo hashes (the artifact link passes #name only): #wallet-100 · #wallet-50 · #wallet-10 · #wallet-0 */
{ const m = location.hash.match(/^#wallet-(\d+)$/); if (m) CFG.walletTokens = +m[1]; }
const SHIFT_MS = qs.has('day') ? (+qs.get('day') || 60) * 1000 : CFG.shiftHours * 3600e3;

/* ───────── fictional coin generator ───────── */
const NAMES = [['NOVA', 'Nova'], ['SILENTFLOW', 'Silentflow'], ['CIPHER', 'Cipher'], ['NIGHTWAVE', 'Nightwave'], ['LUMA', 'Luma'], ['ASTRA', 'Astra'], ['ORBIX', 'Orbix'], ['TROLL', 'Trollface'], ['VEXA', 'Vexa'], ['PIXEL', 'Pixelmoon'], ['HALO', 'Halo Cat'], ['KRYPT', 'Kryptid'], ['MOCHI', 'Mochi'], ['ZEPH', 'Zephyr'], ['BLIP', 'Blip'], ['EMBER', 'Ember'], ['QUILL', 'Quill'], ['DRIFT', 'Drift'], ['ONYX', 'Onyx'], ['FUZZ', 'Fuzzball'], ['RAVEN', 'Raven'], ['TIDAL', 'Tidal'], ['SPARK', 'Sparkle'], ['WISP', 'Wisp'], ['BOLT', 'Boltcoin'], ['MIRA', 'Mira']];
/* Coin hues stay inside the brand family — blues, violets and pinks around Signal Blue,
   Sky Blue and Petal Pink — so a card's backdrop never fights the page. */
const HUES = ['201,228,255', '255,188,249', '140,170,255', '230,140,220', '170,140,255',
  '110,200,235', '255,160,200', '100,130,225', '200,170,255', '160,215,255',
  '120,150,205', '236,160,255', '150,190,255', '255,140,180', '74,106,205', '190,200,255'];
/* The deck's own icon set: flat geometric marks that read at 26 px in a message row and at
   150 px on a card. Nothing here is a real token logo. */
const GLYPHS = [
  '<path d="M12 3a8 8 0 1 0 8 9 6.5 6.5 0 0 1-8-9z" fill="currentColor"/>',
  '<path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z" fill="currentColor"/>',
  '<path d="M12 2 4 7v10l8 5 8-5V7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
  '<path d="M3 13h3.6l2.2-6.4 3.4 11 2.4-7.2 1.6 2.6H21" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  '<path d="M4 17c0-6 3.2-10.4 8-12.4C16.8 6.6 20 11 20 17c-3-2.2-5.2-2.2-8 1-2.8-3.2-5-3.2-8-1z" fill="currentColor"/>',
  '<path d="M12 2.6 20.4 12 12 21.4 3.6 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 7.6 16.4 12 12 16.4 7.6 12z" fill="currentColor"/>',
  '<path d="M7 4h7a5 5 0 0 1 0 10H7z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M7 14h4.5a5 5 0 0 1 0 6H7z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>',
  '<path d="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  '<circle cx="9" cy="9" r="4.4" fill="currentColor" opacity=".9"/><circle cx="15" cy="15" r="4.4" fill="none" stroke="currentColor" stroke-width="2.1"/>',
  '<path d="M12 2.8 21 18H3z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><circle cx="12" cy="13.6" r="2.1" fill="currentColor"/>',
  '<path d="M6 18V8M12 18V4M18 18v-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  '<path d="M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 12.6 11 15l4.6-5.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  '<path d="M4.5 12a7.5 7.5 0 0 1 15 0 7.5 7.5 0 0 1-15 0z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 4.5v15M4.5 12h15" stroke="currentColor" stroke-width="1.6"/>',
  '<path d="M12 2.5 14.8 9 21.5 9.4 16.4 13.8 18 20.4 12 16.9 6 20.4l1.6-6.6L2.5 9.4 9.2 9z" fill="currentColor"/>',
  '<rect x="4.4" y="4.4" width="15.2" height="15.2" rx="4.4" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>',
  '<path d="M3.6 15.5 9 6.2l4 6 2.4-3.6 5 6.9z" fill="currentColor"/>',
  '<path d="M12 21s-7.2-4.4-9.2-9C1.2 8.4 3 5 6.4 5c2 0 3.5 1.1 4.4 2.6h2.4C14.1 6.1 15.6 5 17.6 5c3.4 0 5.2 3.4 3.6 7-2 4.6-9.2 9-9.2 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
];
const cv = (c, cls = '') => `<div class="cv ${cls}" style="--cc:${c.hue};color:#fff"><svg viewBox="0 0 24 24">${c.glyph}</svg></div>`;
let uid = 0;
/* kind decides what really happens after a match; score and metrics point to it, with noise */
function makeCoin() {
  const used = new Set([...S.stack.map(c => c.sym), ...S.open.map(p => p.c.sym), ...[...S.msgs.values()].map(m => m.p.c.sym)]);
  const free = NAMES.filter(n => !used.has(n[0]));
  const [sym, name] = pick(free.length ? free : NAMES);
  const roll = Math.random();
  /* `trap` reads as clean as a winner and still bleeds out — without it, every card Grok
     approves is a guaranteed win. 0.54 good / 0.66 clean-looking puts the win rate at 82 %. */
  const kind = roll < 0.35 ? 'pump' : roll < 0.61 ? 'steady' : roll < 0.70 ? 'trap' : roll < 0.82 ? 'dip' : 'rug';
  const good = kind === 'pump' || kind === 'steady' || kind === 'trap';
  const sup = kind === 'pump' && Math.random() < 0.27;        // Super ape: no TP/SL, ride it as a moon bag
  const score = clamp(Math.round(sup ? rnd(96, 99) : good ? rnd(64, 95) : kind === 'dip' ? rnd(42, 68) : rnd(8, 38)), 3, 99);
  const liq = good ? rnd(150e3, 900e3) : kind === 'dip' ? rnd(30e3, 120e3) : rnd(4e3, 24e3);
  const top10 = good ? rnd(14, 34) : kind === 'dip' ? rnd(28, 46) : rnd(46, 82);
  const fdv = good ? rnd(1.4e6, 30e6) : rnd(8e3, 900e3);
  const holders = good ? ri(6000, 70000) : ri(180, 3200);
  const vol = good ? rnd(120e3, 900e3) : rnd(3e3, 90e3);
  const buyers = good ? ri(500, 3600) : ri(40, 700);
  const sol = +(rnd(0.3, 1.2)).toFixed(2);
  const tp = pick([10, 20, 30]);
  const c = {
    id: ++uid, sym, name, kind, score, sup, hue: pick(HUES), glyph: pick(GLYPHS),
    ageD: good ? ri(1, 560) : ri(0, 3), liq, top10, fdv, holders, vol, buyers, sol, tp, sl: 15,
    ch4: kind === 'rug' ? -rnd(30, 90) : kind === 'dip' ? -rnd(6, 20) : rnd(-12, 24),
  };
  c.checks = { liq: liq > 60e3, holders: holders > 1500, top10: top10 < 40, vol: vol > 60e3, fdv: fdv > 1e6, buyers: buyers > 400 };
  c.risky = score < 45 || Object.values(c.checks).filter(v => !v).length >= 3;
  c.reason = !c.checks.liq ? `liquidity ${'$' + short(liq)}` : !c.checks.top10 ? `top 10 hold ${top10.toFixed(0)}%` : !c.checks.holders ? `only ${holders} holders` : `score ${score}`;
  return c;
}

/* ───────── state ───────── */
const S = {
  state: 'guest', mode: store.get('gb.mode', 'manual'), wallet: 0, deposit: 0, cash: 0,
  open: [], closed: [], swiped: 0, passed: 0, dodged: 0, pumps: 0, wins: 0, losses: 0,
  hist: [], t0: 0, runNo: 0, msgs: new Map(), queue: [], pumpOpen: false, hintTimer: 0, autoTimer: 0,
  stack: [], busy: false, dragging: false, lastDodge: 0, milestoneIdx: 0, history: [],
  bestPct: 0, takeovers: 0, pumpT: 0, waiting: [], pumpsSinceShare: 0, shiftEnd: 0,
};
const equity = () => S.cash + S.open.reduce((a, p) => a + p.value, 0);
const posSize = () => Math.max(CFG.minPos, equity() * CFG.posSize);
const canOpen = () => S.open.length < CFG.maxOpen && S.cash >= Math.min(posSize(), CFG.minPos * 2);

/* ───────── UI helpers ───────── */
/* a big number shrinks to fit its column first; only past the minimum size does it get the … */
const bMax = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bmax')) || 76;
function fitFont(el, max, min) {
  const len = el.textContent.length; if (el._fitLen === len) return; el._fitLen = len;
  let s = max; el.style.fontSize = s + 'px';
  while (s > min && el.scrollWidth > el.clientWidth) { s -= 1; el.style.fontSize = s + 'px'; }
}
function setState(s) {
  S.state = s; document.body.dataset.state = s;
  audioSet(s === 'live' ? 'run' : 'idle');
  const emptyH = $('empty-h'), emptyP = $('empty-p'), cta = $('empty-cta'), note = $('fuel-note');
  cta.disabled = false; note.textContent = '';
  if (s === 'guest') { emptyH.textContent = 'Your deck is empty'; emptyP.innerHTML = 'Connect a wallet, add funds, and Grok<br>starts swiping Solana memecoins for you'; cta.textContent = 'Connect wallet'; }
  else if (s === 'ready') { emptyH.textContent = 'Your deck is empty'; emptyP.innerHTML = 'Add funds and Grok starts swiping<br>Solana memecoins for you'; cta.textContent = 'Add funds'; }
  else if (s === 'nofuel') {
    emptyH.textContent = 'The desk runs on $GROKBOT';
    emptyP.innerHTML = 'Grok swipes with your tokens. They are locked while the run is on and come back in full when you stop — nothing is earned and nothing is spent.';
    cta.textContent = 'Get $GROKBOT';
    note.textContent = `In your wallet: ${S.wallet.toLocaleString('en-US')} $GROKBOT · you need at least ${CFG.minFuel.toLocaleString('en-US')}`;
  }
  else if (s === 'waiting') {
    emptyH.textContent = 'Waiting for tokens';
    emptyP.innerHTML = 'Finish the purchase in your wallet.<br>This screen updates by itself once they land.';
    cta.textContent = 'Waiting…'; cta.disabled = true;
    note.textContent = 'Nothing to do here — leave the tab open.';
  }
  else if (s === 'ended') { emptyH.textContent = 'Session closed'; emptyP.innerHTML = 'Your tokens are back in your wallet.<br>Add funds to start a new run.'; cta.textContent = 'Add funds'; }
  paintSwipedLabel();
}
const modeLabel = () => S.mode === 'auto' ? 'auto' : 'manual';
function paintSwipedLabel() { $('swiped-l').textContent = `swiped · ${S.state === 'live' ? modeLabel() : 'idle'}`; }

let toastT = 0;
function toast(icon, h, s, opt = {}) {
  if ((S.pumpOpen || $('share').classList.contains('show')) && !opt.force) return;   // an open popup owns the screen
  const t = $('toast'); $('t-ic').textContent = icon; $('t-h').textContent = h; $('t-s').textContent = s;
  t.classList.toggle('bad', !!opt.bad); t.classList.toggle('spk', !!opt.spark);
  t.classList.toggle('tap', !!opt.share);
  t.onclick = opt.share ? () => { t.classList.remove('show'); openShare(); } : null;
  t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), opt.ms || 3200);
}

function paintBalance(animate) {
  const e = equity();
  const el = $('bal'); el.textContent = e.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  fitFont(el.parentNode, bMax(), 30);
  if (animate) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
  const d = $('delta');
  if (S.state !== 'live' || !S.deposit) { d.textContent = '—'; d.className = 'delta fit z'; }
  else { const diff = e - S.deposit, p = diff / S.deposit * 100; d.textContent = `${signed(diff)} (${pctS(p)})`; d.className = 'delta fit' + (diff < -0.004 ? ' dn' : diff < 0.004 ? ' z' : ''); }
  const up = e >= S.deposit;
  document.documentElement.style.setProperty('--sig', up || !S.deposit ? '255,120,215' : '255,107,122');
  $('bnote').textContent = S.state === 'live' ? `${money(S.deposit, 0)} deposited · Night shift`
    : S.state === 'ended' ? 'Session closed · tokens returned'
    : S.state === 'nofuel' ? 'No $GROKBOT in your wallet · Night shift'
    : S.state === 'waiting' ? 'Waiting for your tokens · Night shift'
    : 'Add funds to start swiping · Night shift';
  paintSpark();
}
function paintSpark() {
  const h = S.hist; const p = $('spark-p'), d = $('spark-d');
  if (h.length < 2 || Math.max(...h) === Math.min(...h)) { p.setAttribute('d', 'M0 17 L120 17'); d.setAttribute('cx', 120); d.setAttribute('cy', 17); return; }   // flat: sits on the middle line
  const lo = Math.min(...h), hi = Math.max(...h), span = hi - lo || 1;
  const pts = h.map((v, i) => [i / (h.length - 1) * 120, 30 - (v - lo) / span * 26]);
  p.setAttribute('d', 'M' + pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L'));
  const l = pts[pts.length - 1]; d.setAttribute('cx', l[0]); d.setAttribute('cy', l[1]);
  p.style.stroke = d.style.fill = S.hist[S.hist.length - 1] >= S.deposit ? 'var(--g)' : 'var(--r)';
}
function paintSession() {
  const fd = S.state === 'ended' && S.final ? S.final.dep : S.deposit;
  $('s-dep').textContent = fd ? money(fd, 0) : '—';
  $('s-sw').textContent = S.swiped; $('s-m').textContent = S.open.length + S.closed.length;
  const done = S.wins + S.losses; $('s-wr').textContent = done ? Math.round(S.wins / done * 100) + '%' : '—';
  $('swiped').textContent = (1700 + S.swiped).toLocaleString('en-US');   // Grok has swiped before; this run adds to it
  $('sess-id').textContent = S.runNo ? `Run #${S.runNo}` : '—';
  $('m-count').textContent = S.waiting.length ? `${S.open.length} open · ${S.waiting.length} queued` : `${S.open.length} open`;
  $('msg-count').textContent = `${S.msgs.size} matches`;
}

/* ───────── the shift: it survives a tab close, and ends on the day boundary ───────── */
const SHIFT_KEY = 'gb.shift';
function snapshot() {
  const eq = equity();
  return {
    dep: S.deposit, eq, hist: S.hist.slice(-60), pumps: S.pumps, wins: S.wins, losses: S.losses,
    dodged: S.dodged, matches: S.closed.length + S.open.length, no: S.runNo, t0: S.t0,
    closed: S.closed.map(p => ({ pct: p.pct, pnl: p.pnl, c: { sym: p.c.sym, hue: p.c.hue, glyph: p.c.glyph } })),
  };
}
const EMBED = qs.has('embed');                // inside review.html's device frames: don't touch the real shift
function saveShift() {
  if (EMBED) return; if (S.state === 'live' && S.deposit) store.set(SHIFT_KEY, JSON.stringify(snapshot())); }
function clearShift() { try { localStorage.removeItem(SHIFT_KEY); } catch {} }
function loadShift() {
  if (EMBED) return null;
  try { const raw = store.get(SHIFT_KEY, null); if (!raw) return null; const d = JSON.parse(raw);
    return d && d.dep ? d : null; } catch { return null; }
}
/* Closing the tab closes the shift. The agents only keep working while the tab is open —
   that is the whole deal, and it is why the recap is worth coming back for. */
addEventListener('pagehide', saveShift);
addEventListener('visibilitychange', () => { if (document.hidden) saveShift(); });

function endShift(reason) {
  const snap = snapshot();
  for (const p of [...S.open]) closePosition(p, 'manual-close', true);
  S.wallet += S.deposit; paintWallet();
  S.stack.forEach(c => c.el && c.el.remove()); S.stack = [];
  S.deposit = 0; S.cash = 0; S.open = []; S.waiting = []; S.queue = [];
  clearTimeout(S.autoTimer); clearTimeout(S.hintTimer); hideHint(); closePump();
  setState('ended'); paintBalance(); $('rings').innerHTML = ''; paintSlots(); paintSession();
  clearShift();
  openShare(Object.assign(snap, { recap: true, reason }));
}

/* ───────── wallet ───────── */
/* the standard Solana wallet picker. Icons are the official ones shipped in each wallet's
   Solana wallet-adapter package (Apache-2.0). The confirm step uses the wording dApps use
   (RainbowKit's English strings): "Opening X...", "Confirm connection in the extension". */
const WALLETS = [
  { n: 'Phantom', f: 'phantom.svg', tag: 'Detected', site: 'https://phantom.com/download' }, { n: 'Solflare', f: 'solflare.svg', tag: 'Detected', site: 'https://solflare.com/download' }, { n: 'Backpack', f: 'backpack.png', site: 'https://backpack.app/download' },
  { n: 'Coinbase Wallet', f: 'coinbase.svg', more: 1, site: 'https://www.coinbase.com/wallet/downloads' }, { n: 'Trust Wallet', f: 'trust.svg', more: 1, site: 'https://trustwallet.com/download' }, { n: 'Ledger', f: 'ledger.svg', more: 1, tag: 'Detected', site: 'https://www.ledger.com/ledger-live' },
];
let wTry = 0;
function openWallets() {
  $('wlist').innerHTML = WALLETS.map((w, i) => `<button class="wrow${w.more ? ' more' : ''}" data-i="${i}"><img src="assets/wallets/${w.f}" alt=""><b>${w.n}</b>${w.tag ? `<em>${w.tag}</em>` : ''}</button>`).join('');
  $('wsel').classList.remove('all', 'conf'); $('wmore').hidden = false; $('wconf').hidden = true;
  $('wsel').classList.add('show'); $('sheet-scrim').classList.add('show'); $('wsel').setAttribute('aria-hidden', 'false'); document.body.classList.add('has-sheet');
}
function closeWallets() { wTry++; $('wsel').classList.remove('show'); $('wsel').setAttribute('aria-hidden', 'true'); if (!$('sheet').classList.contains('show')) { $('sheet-scrim').classList.remove('show'); document.body.classList.remove('has-sheet'); } }
/* Wallet answers, as dApps word them (RainbowKit's strings):
   not installed → "X is not installed" + Install (phone: "Open in X", the wallet's in-app browser)
   rejected      → "Request Cancelled" + Retry
   Demo: wallets without "Detected" are not installed; #reject makes the first request get cancelled. */
let rejectOnce = /(^|[#&])reject\b/.test(location.hash);
async function confirmWallet(w) {
  const my = ++wTry, conf = $('wconf');
  $('wsel').classList.add('conf'); conf.hidden = false; $('wc-retry').hidden = true; $('wc-get').hidden = true; conf.classList.remove('ok', 'bad');
  $('wc-img').src = `assets/wallets/${w.f}`;
  if (!w.tag) {                                          // no extension found for this wallet
    conf.classList.add('bad');
    if (PHONE.matches) { $('wc-t').textContent = `Continue in ${w.n}`; $('wc-s').textContent = `Open GROKBOT inside the ${w.n} app to connect`; $('wc-get').textContent = `Open in ${w.n}`; }
    else { $('wc-t').textContent = `${w.n} is not installed`; $('wc-s').textContent = `Add the ${w.n} extension, then refresh this page`; $('wc-get').textContent = `Get ${w.n}`; }
    $('wc-get').href = w.site; $('wc-get').hidden = false; return;
  }
  $('wc-t').textContent = `Opening ${w.n}...`; $('wc-s').textContent = 'Confirm connection in the extension';
  await wait(reduce ? 200 : 2200);                      // the player approves in the wallet (simulated)
  if (my !== wTry) return;
  if (rejectOnce) {                                     // the player pressed Cancel in the wallet
    rejectOnce = false; conf.classList.add('bad');
    $('wc-t').textContent = 'Request Cancelled'; $('wc-s').textContent = `You declined the request in ${w.n}. Nothing was connected.`;
    $('wc-retry').hidden = false; return;
  }
  $('wconf').classList.add('ok'); $('wc-t').textContent = 'Connected'; $('wc-s').textContent = `${w.n} · 9Kx2…f4Qa`;
  await wait(reduce ? 100 : 650);
  if (my !== wTry) return;
  S.walletPick = w; closeWallets(); connect();
}
$('wlist').onclick = e => { const b = e.target.closest('.wrow'); if (b) confirmWallet(WALLETS[+b.dataset.i]); };
$('wc-back').onclick = () => { wTry++; $('wsel').classList.remove('conf'); $('wconf').hidden = true; };
$('wc-retry').onclick = () => { const w = WALLETS.find(x => $('wc-img').src.endsWith(x.f)); if (w) confirmWallet(w); };
/* mid-run wallet changes: a different account, or a network other than Solana mainnet.
   The shift belongs to the account that deposited, so the desk pauses until it is back. */
function walletChanged(kind) {
  if (S.state !== 'live') return;
  const w = S.walletPick || WALLETS[0];
  S.walletPaused = true; clearTimeout(S.autoTimer); hideHint();
  $('wb-ic').src = `assets/wallets/${w.f}`;
  if (kind === 'network') { $('wb-h').textContent = 'Wrong network'; $('wb-s').textContent = `${w.n} is on Solana Devnet. Switch back to Solana Mainnet to keep playing.`; $('wb-ok').textContent = "I've switched"; }
  else { $('wb-h').textContent = 'Wallet account changed'; $('wb-s').textContent = `${w.n} is now on 7Hq3…aZ91. This shift belongs to 9Kx2…f4Qa — switch back to keep playing.`; $('wb-ok').textContent = 'I switched back'; }
  $('wbanner').hidden = false; document.body.classList.add('paused');
}
$('wb-ok').onclick = () => { S.walletPaused = false; $('wbanner').hidden = true; document.body.classList.remove('paused'); if (S.mode === 'auto') scheduleNext(); else resetHint(); };
{ const m = location.hash.match(/(switch-account|wrong-network)/);
  if (m) { const t = setInterval(() => { if (S.state === 'live' && S.swiped > 2) { clearInterval(t); walletChanged(m[1] === 'wrong-network' ? 'network' : 'account'); } }, 500); } }
$('wmore').onclick = () => { $('wsel').classList.add('all'); $('wmore').hidden = true; };
$('wsel-x').onclick = closeWallets;
function connect() {
  S.wallet = CFG.walletTokens; paintWallet();
  setState(S.wallet < CFG.minFuel ? 'nofuel' : 'ready'); paintBalance();
  if (S.state === 'ready') openSheet();
}
function paintWallet() {
  $('wbal').textContent = S.wallet.toLocaleString('en-US');
  const w = S.walletPick || WALLETS[0], d = $('wpill').querySelector('.dot');   // the pill wears the connected wallet's icon
  d.style.background = `#fff url(assets/wallets/${w.f}) center/cover`;
}
/* The buy destination is not decided yet (#buy). In the prototype the tokens simply land,
   so the whole no-tokens → buy → fund → play path can be walked end to end. */
function buy() {
  setState('waiting'); paintBalance();
  setTimeout(() => {
    if (S.state !== 'waiting') return;
    S.wallet += 5000; paintWallet(); setState('ready'); paintBalance();
    toast('🪙', 'Tokens received', '+5,000 $GROKBOT · the desk can run', { ms: 3000 });
  }, CFG.buyWait / CFG.simFast);
}
function disconnect() {
  if (S.state === 'live') { askReturn(() => returnTokens(() => { S.leaving = true; endSession(true); doDisconnect(); })); return; }
  doDisconnect();
}
function doDisconnect() { S.wallet = 0; setState('guest'); paintBalance(); paintSession(); }

/* ───────── add funds ───────── */
let depAmt = 66;
function openSheet() {
  const PRESETS = [...document.querySelectorAll('#sh-chips button')].map(b => +b.dataset.v);
  if (depAmt > S.wallet) depAmt = Math.max(...PRESETS.filter(v => v <= S.wallet), CFG.minFuel);
  $('sh-avail').textContent = money(S.state === 'live' ? equity() : 0);   // the trading wallet, empty until funded
  $('sh-main').textContent = S.wallet.toLocaleString('en-US');
  const w = S.walletPick || WALLETS[0]; $('sh-wn').textContent = w.n; $('sh-wic').src = `assets/wallets/${w.f}`;
  syncSheet(); $('sheet').classList.add('show'); $('sheet-scrim').classList.add('show'); document.body.classList.add('has-sheet'); $('sheet').setAttribute('aria-hidden', 'false');
}
function closeSheet() { $('sheet').classList.remove('show'); $('sheet-scrim').classList.remove('show'); document.body.classList.remove('has-sheet'); $('sheet').setAttribute('aria-hidden', 'true'); }
/* Every amount stays pickable. Picking more than the wallet holds shows why it cannot go through
   and offers the two ways out: deposit what is there, or get more tokens. */
function syncSheet() {
  const short = depAmt > S.wallet, sh = $('sheet');
  $('sh-amt').textContent = money(depAmt, 0);
  document.querySelectorAll('#sh-chips button').forEach(b => { const v = +b.dataset.v; b.classList.toggle('on', v === depAmt); b.classList.toggle('over', v > S.wallet); b.disabled = false; b.style.opacity = ''; });
  sh.classList.toggle('short', short);
  $('sh-err').hidden = !short; $('sh-get').hidden = !short;
  if (short) {
    $('sh-err-s').textContent = `You have ${S.wallet.toLocaleString('en-US')} · this needs ${depAmt.toLocaleString('en-US')}. Lower the amount or top up your wallet.`;
    $('sh-go').textContent = S.wallet >= CFG.minFuel ? `Deposit max · ${money(S.wallet, 0)}` : `Need at least ${CFG.minFuel} $GROKBOT`;
    $('sh-go').disabled = S.wallet < CFG.minFuel;
  } else { $('sh-go').textContent = `Deposit ${money(depAmt, 0)}`; $('sh-go').disabled = false; }
}
/* Deposit = one Solana transaction the player signs. Outcomes, worded the way wallets and dApps word them:
   approve → confirming on Solana → lands on our card (success)
   no SOL for the fee → stop before asking for a signature
   cancelled in the wallet → nothing moved, try again
   not confirmed in time → nothing charged, try again
   Demo: #no-sol, #tx-reject, #tx-fail (each fires once, the retry goes through). */
const TXDEMO = (location.hash.match(/(no-sol|tx-reject|tx-fail)/) || [])[1] || null;
let txOnce = TXDEMO;
function faState(kind, title, sub, buttons) {
  const fa = $('faceid'); fa.classList.remove('ok', 'bad', 'wait'); if (kind) fa.classList.add(kind);
  $('faceid-t').textContent = title; $('faceid-s').textContent = sub; $('fa-act').hidden = !buttons;
  fa.classList.add('show');
}
async function deposit() {
  const go = $('sh-go');
  if (depAmt > S.wallet) { depAmt = S.wallet; syncSheet(); }      // "Deposit max": take what the wallet holds
  go.disabled = true;
  const w = S.walletPick || WALLETS[0], amt = depAmt;
  $('fa-img').src = `assets/wallets/${w.f}`;
  if (txOnce === 'no-sol') {
    txOnce = null;
    faState('bad', 'Not enough SOL for the fee', `Solana needs a tiny bit of SOL (about 0.00001) to move tokens. Add some SOL to ${w.n} · 9Kx2…f4Qa and try again. Your $GROKBOT wasn't touched.`, true);
    return;
  }
  faState('wait', `Approve in ${w.n}`, 'Confirm the transaction in your wallet', false);
  await wait(reduce ? 200 : 1800);
  if (txOnce === 'tx-reject') {
    txOnce = null;
    faState('bad', 'Transaction cancelled', `You declined it in ${w.n}. No tokens moved.`, true);
    return;
  }
  faState('wait', 'Confirming on Solana…', 'Sent. This usually takes a few seconds.', false);
  await wait(reduce ? 200 : (txOnce === 'tx-fail' ? 4200 : 1500));
  if (txOnce === 'tx-fail') {
    txOnce = null;
    faState('bad', "Transaction didn't go through", `Solana didn't confirm it in time. Your ${amt.toLocaleString('en-US')} $GROKBOT are still in your wallet — nothing was charged.`, true);
    return;
  }
  const fa = $('faceid');
  faState('ok', 'Confirmed', `${money(amt, 0)} on its way`, false); await wait(500);
  fa.classList.remove('show', 'ok');
  /* the money lands on our card: Available to trade counts up to the deposit, then the sheet closes */
  const av = $('sh-avail'), card = document.querySelector('#sheet .wcard'), t0 = performance.now(), D = reduce ? 1 : 900;
  card.classList.add('landed'); go.classList.add('ok'); go.textContent = `✓ ${money(amt, 0)} deposited`;
  $('sh-main').textContent = (S.wallet - amt).toLocaleString('en-US');
  for (;;) { const k = clamp((performance.now() - t0) / D, 0, 1), e2 = 1 - Math.pow(1 - k, 3); av.textContent = money(amt * e2); if (k >= 1) break; await wait(16); }
  await wait(reduce ? 200 : 1100);
  closeSheet(); go.classList.remove('ok'); go.disabled = false; card.classList.remove('landed');
  S.wallet -= amt; paintWallet();
  startSession(amt);
}
$('fa-back').onclick = () => { $('faceid').classList.remove('show', 'bad'); $('sh-go').disabled = false; syncSheet(); };
$('fa-retry').onclick = () => { $('faceid').classList.remove('show', 'bad'); deposit(); };

/* ───────── session ───────── */
function startSession(amount) {
  Object.assign(S, { deposit: amount, cash: amount, open: [], closed: [], swiped: 0, passed: 0, dodged: 0, pumps: 0, wins: 0, losses: 0, bestPct: 0, takeovers: 0, waiting: [], pumpsSinceShare: 0, msgs: new Map(), queue: [], stack: [], milestoneIdx: CFG.milestones.findIndex(m => m > amount), hist: [amount], t0: Date.now(), runNo: S.runNo + 1, history: [{ t: Date.now(), v: amount }] });
  if (S.milestoneIdx < 0) S.milestoneIdx = CFG.milestones.length;
  S.shiftEnd = Date.now() + SHIFT_MS;
  $('msg-list').innerHTML = ''; $('msgs').classList.remove('has'); $('rings').innerHTML = ''; paintSlots();
  $('cl-list').innerHTML = '<span class="cl-empty">Closed matches land here</span>'; $('cl-n').textContent = '—';
  setState('live'); paintUpNext(); toast('⬇', 'Deposit received', `+${money(amount, 2)} · swiping started`);
  paintBalance(true); paintSession(); fillStack(); scheduleNext(); bump();
}
function endSession(silent) {
  clearTimeout(S.autoTimer); clearTimeout(S.hintTimer); hideHint();
  for (const p of [...S.open]) closePosition(p, 'manual-close', true);
  S.wallet += S.deposit; paintWallet();
  S.endedEquity = S.cash;      // screen-only result of the run
  S.stack.forEach(c => c.el && c.el.remove()); S.stack = [];
  S.final = { dep: S.deposit, eq: S.endedEquity, hist: S.hist.slice(), closed: S.closed.slice(), pumps: S.pumps, wins: S.wins, losses: S.losses, dodged: S.dodged, matches: S.closed.length, no: S.runNo, t0: S.t0 };
  setState('ended'); S.deposit = 0; S.cash = 0; S.open = [];
  paintBalance(); paintSession(); paintSlots(); $('s-m').textContent = S.final.matches; $('rings').innerHTML = '';
  if (!silent) { toast('↩', 'Tokens returned', `${money(S.final.dep, 0)} back in your wallet`); }
  openShare(Object.assign({}, S.final, { recap: true, reason: 'returned' }));
}

/* ───────── deck ───────── */
const CHECK = '<svg viewBox="0 0 12 12" fill="none" stroke="#141414" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.5 5 9l4.5-5.5"/></svg>';
const XMARK = '<svg viewBox="0 0 12 12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M3 3l6 6M9 3 3 9"/></svg>';
function miniCandles(c) {
  const n = 13, W = 72, H = 30, cw = 3.4, gap = (W - n * cw) / (n - 1);
  const drift = c.ch4 < 0 ? -1.9 : 1.1;
  let v = 50; const cs = [];
  for (let i = 0; i < n; i++) {
    const o = v; v = clamp(v + drift + rnd(-6, 6), 8, 92);
    cs.push({ o, c: v, h: Math.max(o, v) + rnd(.5, 4), l: Math.min(o, v) - rnd(.5, 4) });
  }
  const lo = Math.min(...cs.map(k => k.l)), hi = Math.max(...cs.map(k => k.h)), sp = hi - lo || 1;
  const y = k => H - (k - lo) / sp * (H - 2) - 1;
  return cs.map((k, i) => {
    const x = i * (cw + gap), mid = (x + cw / 2).toFixed(1), col = k.c >= k.o ? '#5BEA9C' : '#FF6B7A';
    const yt = y(Math.max(k.o, k.c)), yb = y(Math.min(k.o, k.c));
    return `<line x1="${mid}" y1="${y(k.h).toFixed(1)}" x2="${mid}" y2="${y(k.l).toFixed(1)}" stroke="${col}" stroke-width=".7"/>` +
           `<rect x="${x.toFixed(1)}" y="${yt.toFixed(1)}" width="${cw}" height="${Math.max(1, yb - yt).toFixed(1)}" rx=".5" fill="${col}"/>`;
  }).join('');
}
/* restart a CSS animation on an element by re-adding its class */
function fx(el, cls, ms = 1200) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
const hashStr = s => { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
/* The card's own token, blown up and blurred, is the card's background — so every coin
   brings its own backdrop and no two cards look alike. */
function cardBackdrop(c) {
  const h = hashStr(c.sym + c.id);
  const s = 110 + (h % 70), x = -20 + ((h >> 5) % 50), y = -18 + ((h >> 11) % 46);
  const s2 = 46 + ((h >> 17) % 30), x2 = 30 + ((h >> 21) % 50), y2 = 40 + ((h >> 25) % 45);
  return `<i class="card-bg">
    <span class="bg-tok" style="--cc:${c.hue};left:${x}%;top:${y}%;width:${s}%;height:${s}%"><svg viewBox="0 0 24 24">${c.glyph}</svg></span>
    <span class="bg-tok dim" style="--cc:${c.hue};left:${x2}%;top:${y2}%;width:${s2}%;height:${s2}%"><svg viewBox="0 0 24 24">${c.glyph}</svg></span>
  </i><i class="card-scrim"></i>`;
}
const VGLYPH = {
  ok:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17.5 19 7"/></svg>',
  sup: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.4 14.8 9.2 22 12l-7.2 2.8L12 21.6 9.2 14.8 2 12l7.2-2.8z"/></svg>',
  bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M6 12h12"/></svg>'
};
function buildCard(c) {
  const vk = c.risky ? 'bad' : c.sup ? 'sup' : 'ok';
  const el = document.createElement('div'); el.className = 'sc'; el.style.setProperty('--cc', c.hue);
  const scol = c.sup ? 'var(--dia)' : c.score >= 70 ? 'var(--g)' : c.score >= 45 ? 'var(--mut)' : 'var(--r)';
  const circ = 2 * Math.PI * 19;
  const M = [['Liquidity', '$' + short(c.liq), c.checks.liq], ['Holders', c.holders.toLocaleString('en-US'), c.checks.holders], ['Top 10', c.top10.toFixed(1) + '%', c.checks.top10], ['Vol 24h', '$' + short(c.vol), c.checks.vol], ['FDV', '$' + short(c.fdv), c.checks.fdv], ['Buyers 24h', c.buyers.toLocaleString('en-US'), c.checks.buyers]];
  el.innerHTML = `
    ${cardBackdrop(c)}
    <div class="row1"><span class="chip">${c.ageD ? c.ageD + 'd old' : 'new'}</span><span class="chip">Solana</span>
      <div class="score" style="--sc:${scol}"><div class="sr"><svg viewBox="0 0 46 46"><circle class="tr" cx="23" cy="23" r="19"/><circle class="pg" cx="23" cy="23" r="19" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - c.score / 100)}"/></svg><b>${c.score}</b></div>Grok score</div></div>
    <div class="mini"><small>4h</small><small class="p" style="color:${c.ch4 < 0 ? 'var(--r)' : 'var(--g)'}">${pctS(c.ch4)}</small><svg viewBox="0 0 72 30">${miniCandles(c)}</svg></div>
    <div class="hero"><div class="av"><div style="--cc:${c.hue};color:#fff"><svg viewBox="0 0 24 24">${c.glyph}</svg><i class="gloss"></i></div></div><h3 class="sym">$${c.sym}</h3><p class="nm">${c.name}</p></div>
    <div class="mt">${M.map(m => `<div class="m"><div><small>${m[0]}</small><span>${m[1]}</span></div><i class="${m[2] ? '' : 'bad'}">${m[2] ? CHECK : XMARK}</i></div>`).join('')}</div>
    <div class="verdict ${vk}"><i>${VGLYPH[vk]}</i>${c.risky ? `Grok says pass · ${c.reason}` : c.sup ? `Super ape · buy ${c.sol} SOL · moon bag` : `Buy ${c.sol} SOL · TP +${c.tp}% · SL −${c.sl}%`}</div>
    <div class="stamp ape${c.sup ? ' sup' : ''}">${c.sup ? 'Super ape' : 'Ape'}</div><div class="stamp pass">Pass</div>`;
  c.el = el; return el;
}
/* A dry spell: the scanner finds nothing worth a swipe for a while, the deck runs out and shows
   "Grok is scanning…" until new coins land. Demo: #dry-deck (a few swipes into a run, ~9 s). */
const DRY_DEMO = /dry-deck/.test(location.hash);
function fillStack(first) {
  const dry = Date.now() < (S.dryUntil || 0);
  while (!dry && S.stack.length < 3) { const c = makeCoin(); S.stack.push(c); buildCard(c); }
  layoutStack(first); paintDry();
}
let dryLooked = 0;
function paintDry() {
  const on = S.state === 'live' && !S.stack.length;
  if (on && S.dryUntil === Infinity) S.dryUntil = Date.now() + 9000;
  document.body.classList.toggle('deck-dry', on);
  if (on) { $('upnext').classList.remove('show'); hideHint(); }
}
setInterval(() => {
  if (S.state !== 'live') return;
  if (!S.stack.length) {
    dryLooked += ri(4, 12); $('dry-n').textContent = `${dryLooked.toLocaleString('en-US')} looked at · none passed the checks yet`;
    if (Date.now() >= (S.dryUntil || 0)) { dryLooked = 0; fillStack(true); }   // coins found: the deck comes back
  }
}, 600);
/* Cards are never pulled out and re-inserted: each keeps its node and only changes class, so the
   one behind slides up into place instead of blinking out and fading back in. Cards behind show
   only their backdrop, so nothing on them can bleed through the card in front. */
function layoutStack(enter) {
  const deck = $('deck'), keep = new Set(S.stack.map(c => c.el));
  [...deck.children].forEach(ch => { if (!keep.has(ch)) ch.remove(); });
  const firstFill = !deck.children.length;
  for (let i = S.stack.length - 1; i >= 0; i--) {
    const c = S.stack[i], el = c.el, isNew = !el.parentNode;
    el.className = 'sc' + (i === 0 ? ' top-c' : i === 1 ? ' behind1' : ' behind2') + (isNew && !(firstFill && i === 0) ? ' fresh' : '');
    el.style.zIndex = 10 - i; el.style.transform = ''; el.style.opacity = '';
    if (isNew) deck.appendChild(el);
    if (i === 0) {
      el.querySelectorAll('.stamp').forEach(s => s.style.opacity = 0);
      if (enter && firstFill) el.classList.add('enter');
      if (!el._drag) { el._drag = true; attachDrag(el); }
    }
  }
}

/* ───────── swiping ───────── */
async function swipe(dir, by) {      // dir: 'r' match, 'l' pass
  if (S.busy || S.state !== 'live' || !S.stack.length || S.walletPaused || S.netPaused) return;
  const c = S.stack[0];
  /* Manual means manual: a card Grok flagged is aped on the first tap. The card already
     carries the warning — the ✕ / ♥ are the player's call, not a quiz. */
  S.busy = true; hideHint();
  const el = c.el; el.classList.remove('drag', 'enter'); el.style.transform = ''; el.style.opacity = '';
  el.querySelector(dir === 'r' ? '.ape' : '.pass').style.opacity = 1;
  el.classList.add(dir === 'r' ? 'out-r' : 'out-l');
  S.stack.shift(); S.swiped++;
  if (DRY_DEMO && !S.dryDone && S.swiped >= 4) { S.dryDone = true; S.dryUntil = Infinity; }   // the dry spell counts from the moment the deck is empty
  if (dir === 'r') { if (canOpen()) match(c); else { S.waiting.push(c); paintSession(); } }
  else { S.passed++; if (c.kind === 'rug' || (c.kind === 'dip' && Math.random() < .3)) maybeDodged(c); }
  await wait(reduce ? 30 : 230);
  el.remove(); fillStack(true); S.busy = false; paintSession(); resetHint(); paintUpNext();
  pumpNext();                                   // a queued pump lands after the swipe, never mid-swipe
}
function maybeDodged(c) {
  if (Date.now() - S.lastDodge < 9000 || c.kind !== 'rug') return;
  S.lastDodge = Date.now(); S.dodged++;
  toast('🛡', `Dodged $${c.sym}`, `−${ri(78, 96)}% in 24h · pass saved you`, { spark: true, ms: 3600 });
}
function scheduleNext(soon) {
  clearTimeout(S.autoTimer);
  if (S.state !== 'live' || S.mode !== 'auto' || S.walletPaused || S.netPaused) return;
  S.autoTimer = setTimeout(async () => {
    if (S.state !== 'live' || S.mode !== 'auto') return;
    /* the desk keeps working behind the takeover — pausing it was starving the board */
    const c = S.stack[0];
    /* Grok waits for a slot instead of passing a good card, but polls for it —
       a full gap spent waiting was most of why Auto felt slow */
    if (c && !c.risky && S.open.length >= CFG.maxOpen && S.waiting.length >= CFG.maxQueue) { scheduleNext(true); return; }
    if (c) { await grokThink(c); await swipe(c.risky ? 'l' : 'r', 'auto'); }
    scheduleNext();
  }, (soon ? CFG.slotRetry : rnd(...CFG.autoGap)) / CFG.simFast);
}
async function grokThink(c) {       // a short lean toward the answer so Auto does not look like a coin flip
  const el = c.el; if (!el) return; const st = el.querySelector(c.risky ? '.pass' : '.ape');
  el.style.transform = `translateX(${c.risky ? -22 : 22}px) rotate(${c.risky ? -2 : 2}deg)`; st.style.opacity = .85; await wait(reduce ? 10 : CFG.thinkMs / CFG.simFast);
}

/* drag */
function attachDrag(el) {
  let sx = 0, sy = 0, dx = 0, on = false, pid = 0;
  const ape = el.querySelector('.ape'), pas = el.querySelector('.pass');
  el.onpointerdown = e => { if (S.mode !== 'manual' || S.busy) return; on = true; S.dragging = true; pid = e.pointerId; sx = e.clientX; sy = e.clientY; el.setPointerCapture(pid); el.classList.add('drag'); hideHint(); };
  el.onpointermove = e => { if (!on) return; dx = e.clientX - sx; const dy = (e.clientY - sy) * .3; el.style.transform = `translate(${dx}px,${dy}px) rotate(${dx / 22}deg)`; ape.style.opacity = clamp(dx / 120, 0, 1); pas.style.opacity = clamp(-dx / 120, 0, 1); };
  const end = () => { if (!on) return; on = false; S.dragging = false; el.classList.remove('drag'); if (Math.abs(dx) > 120) { const d = dx > 0 ? 'r' : 'l'; dx = 0; swipe(d, 'user'); } else { dx = 0; el.style.transform = ''; ape.style.opacity = pas.style.opacity = 0; resetHint(); } };
  el.onpointerup = end; el.onpointercancel = end;
}

/* ───────── the crew on screen, and the scanner feed ───────── */
const AGENTS = { SCOUT: 'scout', EDGE: 'edge', SIZER: 'sizer', TAKER: 'taker', GUARD: 'guard', CLOSER: 'closer' };
const CREW = Object.keys(AGENTS);
const CREW_LINES = {
  SCOUT: ['pulling new pairs', 'reading the tape', 'sweeping pump.fun'],
  EDGE: ['scoring liquidity', 'checking top 10', 'weighing the setup'],
  SIZER: ['sizing the desk', 'splitting the slots', 'measuring risk'],
  TAKER: ['filling the buy', 'routing through Jupiter', 'taking the ask'],
  GUARD: ['watching drawdown', 'holding the stop', 'minding the floor'],
  CLOSER: ['taking profit', 'closing the lot', 'ringing the bell'],
};
function paintCrew() {
  $('crew-row').innerHTML = CREW.map(n =>
    `<div class="ag" data-a="${n}"><img src="assets/agents/${AGENTS[n]}.png" alt=""><span>${n}</span></div>`).join('');
}
/* Each agent reads the card on top and votes; the bar settles on the Grok score.
   In Manual this is the advice; in Auto it is the reason for the swipe. */
const LEAN = { SCOUT: .06, EDGE: .12, SIZER: 0, TAKER: .08, GUARD: -.18, CLOSER: -.04 };
const conv = { c: null, target: 0, pos: 0, votes: 0, shown: 0, t: 0 };
function voteFor(c, n) { const h = hashStr(c.sym + c.id + n) % 1000 / 1000; return h < clamp(c.score / 100 + LEAN[n] - (c.risky ? .2 : 0), .03, .97); }
async function agentsVote() {
  const live = S.state === 'live', c = live ? S.stack[0] : null;
  if (c === conv.c) return; conv.c = c;
  const ags = [...$('crew-row').querySelectorAll('.ag')];
  ags.forEach((e, i) => { e.classList.remove('on', 'ape', 'pass'); e.querySelector('span').textContent = CREW[i]; });
  if (!c) { conv.target = 0; $('crew-line').textContent = live ? 'reading the deck' : 'standing by'; $('conv-ft').textContent = live ? '' : 'votes on the card on top'; return; }
  $('crew-line').textContent = `$${c.sym} · voting`; conv.target = c.score / 100; conv.votes = 0; $('conv-ft').innerHTML = `Grok score <b>${c.score}</b> · agents voting…`;
  for (let i = 0; i < CREW.length; i++) {
    if (conv.c !== c) return;                     // the card moved on mid-vote
    const e = ags[i], yes = voteFor(c, CREW[i]); e.classList.add('on');
    await wait(reduce ? 0 : 95);
    if (conv.c !== c) return;
    e.classList.remove('on'); e.classList.add(yes ? 'ape' : 'pass'); e.querySelector('span').textContent = yes ? 'APE' : 'PASS';
    if (yes) conv.votes++;
  }
  $('crew-line').textContent = `$${c.sym} · ${conv.votes} of 6 say ape`;
  $('conv-ft').innerHTML = `Grok score <b>${c.score}</b> · ${c.risky ? '<span class="r">Grok says pass</span>' : c.sup ? '<span class="s">Super ape</span>' : '<span class="g">Grok says ape</span>'}`;
}
setInterval(agentsVote, 120);

/* the pixel bar: cells flicker, colour runs Signal Blue → Petal Pink with Sky sparks,
   brightest just behind the thumb; past the thumb the cells go dark */
(function convBar() {
  const cvs = $('conv-c'), g = cvs.getContext('2d'), th = $('conv-th'); let W = 0, H = 0, D = 1, last = 0;
  const CELL = 4, GAP = 1.2;
  const lerp = (a, b, k) => a + (b - a) * k;
  const A = [43, 67, 141], B = [190, 120, 230], P = [255, 188, 249], SKY = [201, 228, 255];
  function size() { const r = cvs.getBoundingClientRect(); D = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; cvs.width = W * D; cvs.height = H * D; }
  new ResizeObserver(size).observe(cvs); size();
  function draw(now) {
    requestAnimationFrame(draw);
    conv.pos += (conv.target - conv.pos) * .09;
    th.style.left = `calc(15px + ${(conv.pos * 100).toFixed(2)}% - ${(conv.pos * 30).toFixed(1)}px)`;
    th.classList.toggle('lo', conv.pos < .45);
    if (now - last < (reduce ? 1e9 : 70) || !W) return; last = now;
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    const cols = Math.floor(W / CELL), rows = Math.floor(H / CELL), fill = (15 + conv.pos * (W - 30)) / CELL;
    for (let x = 0; x < cols; x++) {
      const k = x / Math.max(1, cols - 1);
      const base = k < .6 ? A.map((v, i) => lerp(v, B[i], k / .6)) : B.map((v, i) => lerp(v, P[i], (k - .6) / .4));
      for (let y = 0; y < rows; y++) {
        let a, col = base;
        if (x < fill) {
          const near = clamp(1 - (fill - x) / (cols * .55), 0, 1);           // brighter toward the thumb
          const r = Math.random();
          a = .2 + near * .8 * (r < .4 ? r * 1.5 : 1);
          if (r > .95 - near * .08) { col = SKY; a = 1; }                 // sparks
        } else { a = Math.random() < .05 ? .1 : .035; col = [255, 255, 255]; }
        g.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a.toFixed(2)})`;
        g.fillRect(x * CELL, y * CELL, CELL - GAP, CELL - GAP);
      }
    }
  }
  requestAnimationFrame(draw);
})();

/* A feed of everything Grok looks at, most of which it never matches. It is flavour, but it
   is the flavour that makes the desk feel busy between swipes. */
let scanN = 0;
function scanStep() {
  if (S.state !== 'live' || document.hidden) return;
  const c = makeCoin(); scanN += ri(3, 11);
  $('scan-n').textContent = scanN.toLocaleString('en-US');
  const verdict = c.sup ? ['sup', 'SUPER'] : c.risky ? ['no', 'PASS'] : ['ok', 'WATCH'];
  const row = document.createElement('div'); row.className = 'scan';
  row.innerHTML = `${cv(c)}<b>$${c.sym}</b><span class="sc-n">${c.score}</span><em class="${verdict[0]}">${verdict[1]}</em>`;
  const L = $('scan-list'); L.prepend(row); while (L.children.length > 9) L.lastChild.remove();
}
setInterval(() => { if (Math.random() < .8) scanStep(); }, 850);

/* ───────── agent hints (Manual only) ───────── */
function resetHint() { clearTimeout(S.hintTimer); if (S.state !== 'live' || S.mode !== 'manual') return; S.hintTimer = setTimeout(giveHint, CFG.hintAfter / CFG.simFast); }
function hideHint() { $('hint').classList.remove('show'); $('no').classList.remove('pulse'); $('yes').classList.remove('pulse'); paintUpNext(); }
function paintUpNext() {
  const n = S.stack[1], show = S.state === 'live' && n && !$('hint').classList.contains('show');
  $('upnext').textContent = n ? `Up next · $${n.sym}` : '';
  $('upnext').classList.toggle('show', !!show);
}
function giveHint() {
  const c = S.stack[0]; if (!c || S.state !== 'live' || S.mode !== 'manual' || S.pumpOpen) return;
  let who, text, lean;
  if (c.risky) {
    who = pick(['GUARD', 'EDGE']); lean = 'no';
    text = who === 'GUARD' ? pick([`$${c.sym}: ${c.reason}. This is how rugs look. I'd pass.`, `I'd keep my hands off $${c.sym}. Top 10 hold ${c.top10.toFixed(0)}%.`]) : `Score ${c.score}. The edge isn't there. Pass.`;
  } else if (c.score >= 80) { who = pick(['EDGE', 'TAKER']); lean = 'yes'; text = who === 'EDGE' ? `Score ${c.score}, all checks green. I'd match $${c.sym}.` : `I'm ready to buy $${c.sym}. TP +${c.tp}%, SL −${c.sl}%.`; }
  else { who = pick(['SIZER', 'SCOUT']); lean = 'yes'; text = who === 'SIZER' ? `Position would be ${money(posSize())}. Fits the desk. Your call.` : `Decent liquidity on $${c.sym}. Not perfect, not bad. Your call.`; }
  $('hint-av').src = `assets/agents/${AGENTS[who]}.png`; $('hint-n').textContent = who; $('hint-t').textContent = text;
  $('hint').classList.add('show'); $(lean).classList.add('pulse'); $('upnext').classList.remove('show');
  S.hintTimer = setTimeout(() => { hideHint(); resetHint(); }, 7000);
}

/* ───────── matches and positions ───────── */
const OPEN_LINES = ['hey 👋', 'u up? 🌙', "I'm about to pump fr 😏", 'gm. wanna ape?', 'trust me bro 🤝', 'big things coming 👀'];
const BRAG = ["I'm up +{p}% rn 👀", 'did u see my chart?? 📈', 'babe I\'m at +{p}% 😳', "we're going to the moon 🚀", 'told u 😎'];
const REPLY = ['cool. selling. 😎', 'sold. it was fun 👋', 'screenshot. sold. 📸', 'you go. I\'m cashing out 💸', 'noted. closing. ✅'];
function match(c) {
  const size = Math.min(posSize(), S.cash);
  S.cash -= size;
  /* where the position is headed. Time here is simulated: a 24h run plays out in under a minute. */
  const dur = rnd(7000, 16000) / CFG.simFast;   // slots recycle fast — with only five of them, position life is what caps Auto
  let target, exit;
  if (c.sup) { target = rnd(400, 1800); exit = 'tp'; }                     // moon bag: no stop, let it run
  else if (c.kind === 'pump') { target = pick([rnd(50, 150), rnd(150, 400), rnd(400, 1000)]); exit = 'tp'; }
  else if (c.kind === 'steady') { target = rnd(15, 60); exit = 'tp'; }
  else if (c.kind === 'trap') { target = -rnd(18, 55); exit = 'sl'; }
  else if (c.kind === 'dip') { target = -rnd(5, 14); exit = Math.random() < .5 ? 'sl' : 'tp'; if (exit === 'tp') target = rnd(3, 12); }
  else { target = -15; exit = 'sl'; }
  const pos = { c, size, value: size, pct: 0, target, exit, t: Date.now(), dur, path: [0], boughtAt: new Date(), el: null, last: Date.now() };
  S.open.push(pos);
  addRing(pos); addMessage(pos, pick(OPEN_LINES), false);
  toast('💚', `Matched $${c.sym}`, `Bought ${c.sol} SOL · ${money(size)} on screen`, { ms: 2200 });
  paintSession();
}
function tickPositions() {
  const now = Date.now(); let changed = false;
  for (const p of [...S.open]) {
    const f = clamp((now - p.t) / p.dur, 0, 1);
    const ease = 1 - Math.pow(1 - f, 2);
    const wob = Math.sin(now / 480 + p.c.id) * (p.target > 0 ? 1.4 : .8) + Math.sin(now / 190 + p.c.id * 3) * .7;
    /* amp scales the noise with the size of the move, ramp keeps a freshly opened position
       at the entry price instead of letting a moon-bag target swing it ±30 % on the first frame */
    const amp = clamp(Math.abs(p.target) / 120, 1, 3), ramp = Math.min(1, f * 6);
    p.pct = p.target * ease + wob * (1 - f) * amp * ramp;
    if (p.exit === 'sl') p.pct = Math.max(p.pct, -15 - .01);
    p.value = p.size * (1 + p.pct / 100);
    if (now - p.last > 700) { p.path.push(p.pct); p.last = now; }
    updateRing(p); changed = true;
    if (f >= 1) closePosition(p, p.exit);
  }
  if (changed) {
    const e = equity(); const last = S.hist[S.hist.length - 1];
    if (now - (S._hl || 0) > 900) { S._hl = now; S.hist.push(e); if (S.hist.length > 60) S.hist.shift(); S.history.push({ t: now, v: e }); }
    paintBalance(false); checkMilestone(e);
  }
  requestAnimationFrame(tickPositions);
}
/* requestAnimationFrame does not run in a hidden tab, so the desk also ticks off an
   interval: throttled to about once a second in the background, which is enough to keep
   closing positions while the player is away in another tab. */
setInterval(() => {
  if (S.state !== 'live') return;
  if (document.hidden) tickOnce();
  if (S.shiftEnd && Date.now() >= S.shiftEnd) endShift('day');
  saveShift();
}, 1000);
function tickOnce() {
  const now = Date.now();
  for (const p of [...S.open]) {
    const f = clamp((now - p.t) / p.dur, 0, 1);
    p.pct = p.target * (1 - Math.pow(1 - f, 2));
    if (p.exit === 'sl') p.pct = Math.max(p.pct, -15.01);
    p.value = p.size * (1 + p.pct / 100);
    if (f >= 1) closePosition(p, p.exit, true);
  }
}
function closePosition(p, how, silent) {
  const i = S.open.indexOf(p); if (i < 0) return;
  S.open.splice(i, 1);
  if (how === 'sl') p.pct = Math.min(p.pct, -15 + rnd(-.4, .4)); else if (how === 'tp') p.pct = p.target;
  p.value = p.size * (1 + p.pct / 100); S.cash += p.value;
  p.pnl = p.value - p.size; p.soldAt = new Date(); p.how = how;
  S.closed.push(p); if (p.pnl > 0) S.wins++; else S.losses++;
  const firstWin = p.pnl > 0 && S.wins === 1;
  removeRing(p); updateMessage(p, true); addClose(p); paintBalance(true);
  while (S.waiting.length && canOpen()) match(S.waiting.shift());   // a freed slot takes the next queued card
  paintSession();
  if (silent) return;
  if (firstWin && !(how === 'tp' && p.pct >= CFG.pumpMinPct)) {
    toast('🎉', `First win · $${p.c.sym}`, `${pctS(p.pct)} · ${signed(p.pnl)}`, { ms: 5000, share: true });
  }
  else if (how === 'tp' && p.pct >= 20) {
    S.pumps++;
    /* either big enough on its own, or a new best of the run — the second keeps the
       escalation, the first keeps the screen busy. */
    const worthTheScreen = (p.pct >= CFG.pumpMinPct || p.pct > S.bestPct) && S.takeovers < CFG.pumpMaxPerRun
      && !S.queue.length && !S.pumpOpen && Date.now() - (S.lastTakeover || 0) > CFG.pumpCooldown / CFG.simFast;
    S.bestPct = Math.max(S.bestPct, p.pct);
    if (worthTheScreen) { S.takeovers++; S.queue.push(p); }   // shown after the next swipe
    else toast('🚀', `Sold $${p.c.sym}`, `${pctS(p.pct)} · ${signed(p.pnl)}`, { ms: 2400 });
  }
  else if (how === 'tp') toast('✅', `Sold $${p.c.sym}`, `${pctS(p.pct)} · ${signed(p.pnl)}`, { ms: 2400 });
  else if (how === 'sl') toast('🛑', `Stop loss · $${p.c.sym}`, `${pctS(p.pct)} · ${signed(p.pnl)}`, { bad: true, ms: 2600 });
}
function checkMilestone(e) {
  const m = CFG.milestones[S.milestoneIdx]; if (!m || e < m) return;
  S.milestoneIdx++; fx(document.querySelector('.bnum'), 'flare');
  toast('🏁', `Balance hit ${money(m, 0)}`, `×${(e / S.deposit).toFixed(1)} since the start`, { ms: 4500, share: true });
}

/* rings */
function addRing(p) {
  const c = p.c, circ = 2 * Math.PI * 23;
  const el = document.createElement('div'); el.className = 'ring'; el.title = `$${c.sym}`;
  el.innerHTML = `<div class="rg"><svg viewBox="0 0 54 54"><circle class="tr" cx="27" cy="27" r="23"/><circle class="pg" cx="27" cy="27" r="23" stroke-dasharray="${circ}" stroke-dashoffset="${circ}"/></svg><div class="cv-w">${cv(c, 'cv')}</div></div><em>+0%</em>`;
  el.querySelector('.cv').classList.add('cv'); el.querySelector('.cv-w').firstChild.style.cssText += ';position:absolute;inset:7px;width:auto;height:auto;border-width:1.5px';
  p.ring = el; $('rings').appendChild(el); paintSlots();
}
/* the desk always shows its five places, so the empty ones read as slots waiting to be filled */
function paintSlots() {
  const wrap = $('rings');
  [...wrap.querySelectorAll('.slot')].forEach(e => e.remove());
  const live = wrap.querySelectorAll('.ring:not(.out)').length;
  for (let i = live; i < CFG.maxOpen; i++) wrap.appendChild(Object.assign(document.createElement('i'), { className: 'slot' }));
}
function updateRing(p) {
  if (!p.ring) return; const e = p.ring.querySelector('em'), pg = p.ring.querySelector('.pg'); const circ = 2 * Math.PI * 23;
  const t = pctS(p.pct); if (e.textContent !== t) e.textContent = t; p.ring.classList.toggle('dn', p.pct < 0);
  pg.style.strokeDashoffset = circ * (1 - clamp(Math.abs(p.pct) / (p.target > 0 ? Math.max(15, p.target) : 15), 0.04, 1));
}
function removeRing(p) {
  if (p.ring) { const r = p.ring; p.ring = null; r.style.left = r.offsetLeft + 'px'; r.style.top = r.offsetTop + 'px'; r.classList.add('out'); paintSlots(); setTimeout(() => r.remove(), reduce ? 0 : 290); }
  else paintSlots();
}

/* recent closes */
function addClose(p) {
  const L = $('cl-list'); const e = L.querySelector('.cl-empty'); if (e) e.remove();
  const row = document.createElement('div'); row.className = 'cl fresh' + (p.pct < 0 ? ' loss' : '');
  setTimeout(() => row.classList.remove('fresh'), 2600);
  row.innerHTML = `${cv(p.c)}<b>$${p.c.sym}</b><span class="p${p.pct < 0 ? ' dn' : ''}">${pctS(p.pct)}</span><span class="m">${signed(p.pnl, 0)}</span>`;
  L.prepend(row); while (L.children.length > 8) L.lastChild.remove();
  $('cl-n').textContent = `${S.closed.length} closed`;
}

/* messages */
function addMessage(p, text, mine) {
  const c = p.c; S.msgs.set(c.id, { p, text });
  const row = document.createElement('div'); row.className = 'mrow new'; row.id = 'mr' + c.id;
  row.innerHTML = `<div class="u">${cv(c)}</div><div class="t"><b>$${c.sym}</b><span>${text}</span></div><div class="r"><small>${hhmm(new Date())}</small><em>+0.0%</em></div>`;
  $('msg-list').prepend(row); $('msgs').classList.add('has'); setTimeout(() => row.classList.remove('new'), 6000);
  const list = $('msg-list'); while (list.children.length > 8) list.lastChild.remove();
  paintSession();
}
function updateMessage(p, closed) {
  const row = $('mr' + p.c.id); if (!row) return; const em = row.querySelector('em');
  em.textContent = pctS(p.pct); em.classList.toggle('dn', p.pct < 0);
  if (closed) {
    row.querySelector('.t span').textContent = p.pct < 0 ? 'ouch. stopped out 🪦' : pick(REPLY);
    row.querySelector('.r small').textContent = hhmm(new Date());
    $('msg-list').prepend(row); row.classList.remove('pop'); void row.offsetWidth; row.classList.add('pop', 'new');
    setTimeout(() => row.classList.remove('new'), 6000);
  }
}
setInterval(() => { for (const p of S.open) { const row = $('mr' + p.c.id); if (row) { const em = row.querySelector('em'); em.textContent = pctS(p.pct); em.classList.toggle('dn', p.pct < 0); } } }, 1200);

/* ───────── It's a Pump ───────── */
async function pumpNext() {
  if (S.pumpOpen || !S.queue.length || $('share').classList.contains('show')) return;   // never stack a takeover under the share card
  if (S.busy || S.dragging) { setTimeout(pumpNext, 400); return; }   // never cut into a swipe in progress
  const p = S.queue.shift(); S.pumpOpen = true; S.lastTakeover = Date.now(); S.pumpsSinceShare++; hideHint();
  $('toast').classList.remove('show');            // clear anything already on screen before taking it over
  const c = p.c; $('pm-sub').textContent = `Grok Bot and $${c.sym} matched`;
  $('pm-coin').innerHTML = cv(c); const big = $('pm-big'); big.className = 'pm-big fit';
  $('pm-meta').textContent = `$${c.sym} · sold ${pctS(p.pct)} · 24h run ${pctS(p.pct * rnd(1.05, 1.25))}`;
  $('pm-ct').textContent = `$${c.sym} · last 24h`;
  $('pm-t0').textContent = hhmm(new Date(p.boughtAt.getTime() - 1000 * 60 * 90)); $('pm-t1').textContent = hhmm(new Date());
  drawPumpChart(p); $('pm-chat').innerHTML = '';
  $('pump').classList.add('show'); $('pump').setAttribute('aria-hidden', 'false');
  if (p.pnl >= 0) setTimeout(confetti, 180);
  const t = $('pm-timer'); t.style.setProperty('--d', (CFG.pumpAutoClose / CFG.simFast) + 'ms');
  t.classList.remove('run'); void t.offsetWidth; t.classList.add('run');
  clearTimeout(S.pumpT); S.pumpT = setTimeout(closePump, CFG.pumpAutoClose / CFG.simFast);
  /* count the number up */
  const t0 = performance.now(), D = reduce ? 1 : 900;
  await new Promise(res => { const f = n => { const k = clamp((n - t0) / D, 0, 1), e = 1 - Math.pow(1 - k, 3); big.textContent = signed(p.pnl * e); k < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
  await wait(500); chatBub('l', pick(BRAG).replace('{p}', Math.round(p.pct)), c);
  await wait(900); chatBub('r', pick(REPLY));
}
function chatBub(side, text, c) { const b = document.createElement('div'); b.className = 'bub ' + side; b.textContent = text; $('pm-chat').appendChild(b); }
function closePump() {
  if (!S.pumpOpen) return;
  clearTimeout(S.pumpT); $('pm-timer').classList.remove('run');
  $('pump').classList.remove('show'); $('pump').setAttribute('aria-hidden', 'true'); S.pumpOpen = false; S.lastTakeover = Date.now();
  if (S.pumpsSinceShare >= CFG.shareEveryPumps && S.state === 'live') {
    S.pumpsSinceShare = 0; setTimeout(() => openShare(), 420);     // not the end of the run, just a good moment
    return;
  }
  resetHint();
}
/* a small burst of paper in the brand colours from just above the coins — once, ~1.6s */
function confetti() {
  if (reduce) return;
  const cvs = document.createElement('canvas'); cvs.className = 'confetti'; document.body.appendChild(cvs);
  const D = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; cvs.width = W * D; cvs.height = H * D;
  const g = cvs.getContext('2d'); g.scale(D, D);
  const pair = $('pm-pair').getBoundingClientRect(), ox = pair.left + pair.width / 2, oy = pair.top + pair.height / 2;
  const COL = ['#C9E4FF', '#FFBCF9', '#6F8FE8', '#5BEA9C', '#FFFFFF'];
  const P = Array.from({ length: 56 }, () => {
    const a = -Math.PI / 2 + rnd(-1.15, 1.15), v = rnd(5, 11);
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(0, 6.28), vr: rnd(-.25, .25), w: rnd(5, 9), h: rnd(3, 5), c: pick(COL), round: Math.random() < .3 };
  });
  const t0 = performance.now(), LIFE = 1700; let last = t0;
  (function step(now) {
    const k = (now - t0) / LIFE, f = Math.min(4, (now - last) / 16.67); last = now; g.clearRect(0, 0, W, H);   // time-based: same flight at any frame rate
    if (k >= 1) { cvs.remove(); return; }
    for (const q of P) {
      const drag = Math.pow(.985, f); q.vx *= drag; q.vy = q.vy * drag + .32 * f; q.x += q.vx * f; q.y += q.vy * f; q.r += q.vr * f;
      g.save(); g.globalAlpha = 1 - Math.max(0, (k - .6) / .4); g.translate(q.x, q.y); g.rotate(q.r); g.fillStyle = q.c;
      if (q.round) { g.beginPath(); g.arc(0, 0, q.h * .7, 0, 6.28); g.fill(); } else g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h * Math.abs(Math.cos(q.r * 2)) + .6);
      g.restore();
    }
    requestAnimationFrame(step);
  })(t0);
}
function drawPumpChart(p) {
  /* a plausible 24h path (simulated): quiet, entry, run-up, exit */
  const n = 48, buy = 10, sell = 34; let v = 40; const raw = [];
  for (let i = 0; i < n; i++) {
    if (i < buy) v += rnd(-3, 2.5); else if (i < sell) v += (p.pct > 0 ? rnd(-1, 5.5) : rnd(-4, 1)); else v += rnd(-5, 4.5) * (i > sell + 6 ? 1.1 : .8);
    v = clamp(v, 8, 92); raw.push(v);
  }
  const svg = $('pm-svg'), W = Math.round(svg.clientWidth || 470), H = 132, top = 30, bot = 30;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const lo = Math.min(...raw), hi = Math.max(...raw), span = hi - lo || 1;
  const pts = raw.map((k, i) => [6 + i / (n - 1) * (W - 12), top + (1 - (k - lo) / span) * (H - top - bot)]);
  const win = p.pct >= 0, col = win ? '#5BEA9C' : '#FF6B7A', rgb = hexRgb(col);
  const all = smoothPath(pts), seg = smoothPath(pts.slice(buy, sell + 1)), B = pts[buy], S2 = pts[sell];
  svg.innerHTML = chDefs('pm', col) + chGrid(W, H, top, bot) +
    `<path class="chl" pathLength="1" d="${all}" fill="none" stroke="rgba(255,255,255,.26)" stroke-width="1.6" stroke-linejoin="round"/>
     <path class="cha" d="${seg} L${S2[0].toFixed(1)} ${H} L${B[0].toFixed(1)} ${H} Z" fill="url(#pmA)"/>
     <path class="chl" pathLength="1" style="animation-delay:.35s" d="${seg}" fill="none" stroke="${col}" stroke-width="7" stroke-opacity=".45" filter="url(#pmG)"/>
     <path class="chl" pathLength="1" style="animation-delay:.35s" d="${seg}" fill="none" stroke="url(#pmL)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
     <line class="chm" style="animation-delay:.3s" x1="${B[0]}" x2="${B[0]}" y1="${B[1]}" y2="${H - 4}" stroke="rgba(201,228,255,.35)" stroke-dasharray="2 3"/>
     <circle class="chm" style="animation-delay:.3s" cx="${B[0]}" cy="${B[1]}" r="4.5" fill="#C9E4FF" stroke="#141418" stroke-width="2"/>
     <circle class="chp" cx="${S2[0]}" cy="${S2[1]}" r="5" fill="${col}"/>
     <circle class="chm" style="animation-delay:1.35s" cx="${S2[0]}" cy="${S2[1]}" r="5" fill="${col}" stroke="#141418" stroke-width="2"/>` +
    chPill(B[0], H - 23, `Bought ${hhmm(p.boughtAt)}`, '201,228,255', 'mid', W, .45) +
    chPill(S2[0], Math.max(2, S2[1] - 31), `Sold ${pctS(p.pct)}`, rgb, 'mid', W, 1.4);
}
/* ───────── charts ───────── */
const CH_FONT = getComputedStyle(document.documentElement).getPropertyValue('--font').trim();
function smoothPath(p) {                 // Catmull-Rom → cubic Bézier: a calm line through every point
  if (p.length < 2) return '';
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}
function downsample(a, n) { if (a.length <= n) return a.slice(); const o = []; for (let i = 0; i < n; i++) o.push(a[Math.round(i / (n - 1) * (a.length - 1))]); return o; }
const xFmt = m => m >= 1000 ? '×' + new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(m) : '×' + m.toFixed(1);
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
function chPill(x, y, text, rgb, anchor, W, delay) {    // the badge language, inside the chart
  const w = text.length * 6.9 + 18, h = 21;
  let rx = anchor === 'end' ? x - w : anchor === 'mid' ? x - w / 2 : x;
  rx = clamp(rx, 1, W - w - 1);
  return `<g class="chm" style="animation-delay:${delay}s"><rect x="${rx.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="10.5" fill="rgba(${rgb},.16)" stroke="rgba(${rgb},.55)"/>
    <text x="${(rx + w / 2).toFixed(1)}" y="${(y + 14.6).toFixed(1)}" text-anchor="middle" fill="rgb(${rgb})" font-family="${CH_FONT}" font-size="11.5" font-weight="700">${text}</text></g>`;
}
function chDefs(id, col) {
  return `<defs>
    <linearGradient id="${id}A" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".42"/><stop offset=".7" stop-color="${col}" stop-opacity=".06"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>
    <linearGradient id="${id}L" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset=".55" stop-color="${col}" stop-opacity=".9"/><stop offset="1" stop-color="${col}"/></linearGradient>
    <filter id="${id}G" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="5"/></filter></defs>`;
}
function chGrid(W, H, top, bot) {
  let g = ''; for (let k = 0; k < 4; k++) { const y = top + (H - top - bot) * k / 3; g += `<line x1="0" x2="${W}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,.05)" stroke-dasharray="2 5"/>`; }
  return g;
}

/* ───────── Share P&L ───────── */
function shareData() {
  if (S.state === 'live') {
    const eq = equity(); return { dep: S.deposit, eq, hist: S.hist.slice(), closed: S.closed.slice(), pumps: S.pumps, wins: S.wins, losses: S.losses, dodged: S.dodged, matches: S.closed.length + S.open.length, no: S.runNo, t0: S.t0, live: true };
  }
  return S.final || null;
}
function openShare(data) {
  const recap = !!(data && data.recap);
  const d = recap ? data : shareData(); if (!d) return;
  $('share').classList.toggle('recap', recap);
  $('share').querySelector('h3').textContent = recap
    ? (data.reason === 'away' ? `While you were away` : `Night shift #${d.no} closed`)
    : 'Share P&L';
  $('sc-new').textContent = recap ? (S.leaving ? 'Done' : 'Start a new shift') : 'Close';
  const profit = d.eq - d.dep, mult = d.eq / d.dep;
  $('sc-run').textContent = `Night shift #${d.no} · ${new Date(d.t0).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${d.live ? 'live' : 'closed'}`;
  const big = $('sc-big'); big.textContent = signed(profit); big.classList.toggle('dn', profit < 0);
  $('sc-mult').textContent = xFmt(mult); $('sc-mult').dataset.full = '×' + mult.toLocaleString('en-US', { maximumFractionDigits: 1 }); $('sc-range').textContent = `${money(d.dep, 2)} → ${money(d.eq, 2)}`;
  $('sc-m').textContent = d.matches; $('sc-p').textContent = d.pumps;
  const done = d.wins + d.losses; $('sc-w').textContent = done ? Math.round(d.wins / done * 100) + '%' : '—'; $('sc-r').textContent = d.dodged;
  const top = d.closed.slice().sort((a, b) => b.pnl - a.pnl).slice(0, 3);
  $('sc-top').innerHTML = top.length ? top.map(p => `<li>${cv(p.c)}<b>$${p.c.sym} ${pctS(p.pct)}</b><em style="color:var(${p.pnl < 0 ? '--r' : '--g'})">${signed(p.pnl)}</em></li>`).join('') : '<li style="color:var(--dim)">No closed matches yet</li>';
  drawShareChart(d.hist, d.dep);
  const st = encodeURIComponent(shareStrip(d));
  $('sc-x').href = 'https://x.com/intent/tweet?text=' + st;
  $('sm-tg').href = 'https://t.me/share/url?url=' + encodeURIComponent('GROKBOT') + '&text=' + st;
  $('sm-wa').href = 'https://wa.me/?text=' + st;
  $('sm-rd').href = 'https://www.reddit.com/submit?title=' + encodeURIComponent(`GROKBOT · Night shift #${d.no}`) + '&text=' + st;
  $('sm-sys').hidden = !(navigator.share && window.self === window.top);
  $('sc-more').hidden = true; $('sc-note').textContent = '';
  $('toast').classList.remove('show');            // the heading sits where the toast lands
  $('share').classList.add('show'); $('share').setAttribute('aria-hidden', 'false'); S._share = d;
}
function drawShareChart(h, dep) {
  const svg = $('sc-svg'); if (h.length < 2) { svg.innerHTML = ''; return; }
  const W = Math.round(svg.clientWidth || 460), H = 150, top = 30, bot = 8;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const v = downsample(h, 64), base = dep || v[0];
  const lo = Math.min(...v, base), hi = Math.max(...v, base), span = hi - lo || 1;
  const yv = k => top + (1 - (k - lo) / span) * (H - top - bot);
  const pts = v.map((k, i) => [i / (v.length - 1) * (W - 8), yv(k)]);
  const up = v[v.length - 1] >= base, col = up ? '#5BEA9C' : '#FF6B7A', rgb = hexRgb(col);
  const line = smoothPath(pts), l = pts[pts.length - 1], by = yv(base);
  const mult = xFmt(v[v.length - 1] / base);
  svg.innerHTML = chDefs('sc', col) + chGrid(W, H, top, bot) +
    `<line x1="0" x2="${W}" y1="${by.toFixed(1)}" y2="${by.toFixed(1)}" stroke="rgba(255,255,255,.22)" stroke-dasharray="4 4"/>
     <text x="2" y="${(by - 6).toFixed(1)}" fill="rgba(255,255,255,.4)" font-family="${CH_FONT}" font-size="10.5" font-weight="600">start ${money(base, 0)}</text>
     <path class="cha" d="${line} L${l[0].toFixed(1)} ${H} L0 ${H} Z" fill="url(#scA)"/>
     <path class="chl" pathLength="1" d="${line}" fill="none" stroke="${col}" stroke-width="7" stroke-opacity=".45" filter="url(#scG)"/>
     <path class="chl" pathLength="1" d="${line}" fill="none" stroke="url(#scL)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
     <circle class="chp" cx="${l[0]}" cy="${l[1]}" r="4.5" fill="${col}"/>
     <circle class="chm" style="animation-delay:1.25s" cx="${l[0]}" cy="${l[1]}" r="4.5" fill="${col}" stroke="#141418" stroke-width="2"/>` +
    chPill(l[0] - 10, Math.max(2, l[1] - 30), mult, rgb, 'end', W, 1.3);
}
function closeShare() { $('share').classList.remove('show'); $('share').setAttribute('aria-hidden', 'true'); }
/* Wordle's lesson: the thing people paste has to be small, instantly recognisable and a brag
   about the player, with no payload for the reader. Squares carry the run; the line under it
   leads with judgement (rugs dodged, win rate), not with money, because the money is paper. */
function shareStrip(d) {
  const sq = d.closed.map(p => p.pct >= 0 ? '🟩' : '🟥').join('');
  const done = d.wins + d.losses, wr = done ? Math.round(d.wins / done * 100) + '%' : '—';
  return [`GROKBOT · Night shift #${d.no}`, sq,
    `${d.matches} matched · ${d.pumps} pumps · ${d.dodged} rugs dodged · ${wr} win`,
    `paper money, real taste · GROKBOT`].join('\n');
}
function shareText(d) { return shareStrip(d); }
function renderShareImage(d) {
  const W = 1200, H = 800, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H; const g = cvs.getContext('2d');
  g.fillStyle = '#141414'; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(240, 80, 20, 240, 80, 700); gr.addColorStop(0, 'rgba(201,228,255,.22)'); gr.addColorStop(1, 'rgba(201,228,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#222222'; rr(g, 40, 40, W - 80, H - 80, 44); g.fill(); g.strokeStyle = '#1A1819'; g.lineWidth = 2; g.stroke();
  const F = getComputedStyle(document.documentElement).getPropertyValue('--font').trim(), profit = d.eq - d.dep, up = profit >= 0, col = up ? '#5BEA9C' : '#FF6B7A';
  g.fillStyle = '#F5F4F5'; g.font = `700 30px ${F}`; g.fillText('Grok Bot · Swipe Mode', 100, 112);
  g.fillStyle = '#A9A7AA'; g.font = `500 22px ${F}`; g.fillText(`Night shift #${d.no} · paper simulation`, 100, 148);
  g.fillStyle = '#C9E4FF'; g.beginPath(); g.arc(1080, 110, 26, 0, 7); g.fill();
  g.fillStyle = '#A9A7AA'; g.font = `500 26px ${F}`; g.fillText('Total profit (on screen)', 100, 220);
  g.fillStyle = col; g.font = `700 110px ${F}`; g.fillText(signed(profit), 100, 330);
  g.fillStyle = '#A9A7AA'; g.font = `600 26px ${F}`; g.fillText(`×${(d.eq / d.dep).toFixed(1)}    ${money(d.dep)} → ${money(d.eq)}`, 100, 380);
  const h = d.hist.length > 1 ? d.hist : [d.dep, d.eq], lo = Math.min(...h), hi = Math.max(...h), sp = hi - lo || 1;
  g.beginPath(); h.forEach((v, i) => { const x = 100 + i / (h.length - 1) * 1000, y = 590 - (v - lo) / sp * 160; i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.strokeStyle = col; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  const st = [['Matches', d.matches], ['Pumps', d.pumps], ['Win rate', (d.wins + d.losses) ? Math.round(d.wins / (d.wins + d.losses) * 100) + '%' : '—'], ['Rugs dodged', d.dodged]];
  st.forEach((s, i) => { g.fillStyle = '#A9A7AA'; g.font = `500 22px ${F}`; g.fillText(s[0], 100 + i * 260, 650); g.fillStyle = '#F5F4F5'; g.font = `700 40px ${F}`; g.fillText(String(s[1]), 100 + i * 260, 698); });
  g.fillStyle = '#6F6D71'; g.font = `500 20px ${F}`; g.fillText('Grok Bot · paper simulation · tokens returned in full', 100, 752);
  return cvs;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* Inside the claude.ai viewer the page runs in a sandbox: downloads go through the `downloads`
   capability, Web Share is refused, clipboard writes work from a click. Opened on its own,
   the page falls back to the browser's own download and share. */
let DL = null;
try { if (window.claude && claude.use) claude.use('downloads').then(n => { DL = n; }).catch(() => {}); } catch {}
function scNote(t, bad) { const n = $('sc-note'); n.textContent = t; n.classList.toggle('bad', !!bad); clearTimeout(n._t); n._t = setTimeout(() => { n.textContent = ''; }, 3400); }
function copyFallback(txt) {
  const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(ta); ta.select(); let okc = false; try { okc = document.execCommand('copy'); } catch {} ta.remove(); return okc;
}
async function shareAction(a, btn) {
  const d = S._share || shareData(); if (!d) return; const txt = shareText(d);
  const LBL = { copy: 'Copy', save: 'Save image', more: 'More' };
  const ok = word => { btn.classList.add('done'); btn.querySelector('span').textContent = word; setTimeout(() => { btn.classList.remove('done'); btn.querySelector('span').textContent = LBL[a]; }, 2200); };
  if (a === 'copy') {
    let done = false; try { await navigator.clipboard.writeText(txt); done = true; } catch { done = copyFallback(txt); }
    if (done) { ok('Copied'); scNote('Copied — paste it into any chat'); } else scNote('Your browser blocked copying', true);
    return;
  }
  if (a === 'save') {
    const blob = await new Promise(r => renderShareImage(d).toBlob(r, 'image/png'));
    const name = `grokbot-pnl-shift${d.no}.png`;
    if (DL) {
      try { await DL.save({ filename: name, data: blob }); ok('Saved'); scNote('Image saved'); }
      catch (e) { scNote(e && e.code === 'declined' ? 'Save cancelled' : 'Saving is not available in this view', !(e && e.code === 'declined')); }
    } else if (window.self === window.top) {
      const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove();
      setTimeout(() => URL.revokeObjectURL(u), 2000); ok('Saved'); scNote('Image saved to Downloads');
    } else scNote('Saving is not available in this view', true);
    return;
  }
  if (a === 'more') { const m = $('sc-more'); m.hidden = !m.hidden; return; }
}
$('sm-sys').onclick = async () => { const d = S._share || shareData(); try { await navigator.share({ text: shareText(d) }); } catch {} };

/* ───────── tooltip for numbers cut with … ───────── */
const TIP_SEL = '.fit,.cl .p,.cl .m,.sc-top b,.sc-top em,.ring em';
let tipEl = null;
function cutTarget(t) {
  const el = t && t.closest ? t.closest(TIP_SEL) : null; if (!el) return null;
  const cut = el.scrollWidth > el.clientWidth + 1, full = el.dataset.full;
  return cut || (full && full !== el.textContent) ? el : null;
}
function showTip(el) {
  const tip = $('tip'); tip.textContent = el.dataset.full || el.textContent; tip.classList.add('show'); tipEl = el;
  const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  let y = r.top - th - 8; if (y < 8) y = r.bottom + 8;
  tip.style.left = clamp(r.left, 8, innerWidth - tw - 8) + 'px'; tip.style.top = y + 'px';
}
function hideTip() { const t = $('tip'); if (t) t.classList.remove('show'); tipEl = null; }
document.addEventListener('pointerover', e => {
  if (e.pointerType && e.pointerType !== 'mouse') return;
  const el = cutTarget(e.target);
  if (el) { el.classList.add('is-cut'); if (el !== tipEl) showTip(el); } else if (tipEl && !tipEl.contains(e.target)) hideTip();
});
document.addEventListener('click', e => {           // touch: tap to open, tap again or elsewhere to close
  const el = cutTarget(e.target);
  if (el) { if (el === tipEl) hideTip(); else showTip(el); } else if (tipEl) hideTip();
}, true);
addEventListener('scroll', hideTip, true); addEventListener('resize', hideTip);

/* ───────── return tokens dialog ───────── */
let dlgYes = null;
const DLG_ASK = { h: 'Return your tokens?', p: 'Grok stops swiping and open matches close at their current price. Your tokens are returned in full.', no: 'Keep swiping', yes: 'Return tokens' };
function dlgSet(kind, h, p, no, yes) {           // kind: '' ask · 'wait' · 'ok' · 'bad'
  const d = $('dlg'); d.classList.remove('wait', 'ok', 'bad'); if (kind) d.classList.add(kind);
  $('dlg-ic').hidden = !kind; $('dlg-h').textContent = h; $('dlg-p').textContent = p;
  $('dlg-no').hidden = !no; $('dlg-yes').hidden = !yes; if (no) $('dlg-no').textContent = no; if (yes) $('dlg-yes').textContent = yes;
}
function askReturn(fn) {
  dlgYes = fn; dlgSet('', DLG_ASK.h, DLG_ASK.p, DLG_ASK.no, DLG_ASK.yes);
  $('dlg').classList.add('show'); $('dlg').setAttribute('aria-hidden', 'false');
}
function closeDlg() { if ($('dlg').classList.contains('wait')) return; $('dlg').classList.remove('show', 'wait', 'ok', 'bad'); $('dlg').setAttribute('aria-hidden', 'true'); }
/* Returning tokens is a transaction too: approve in the wallet → returning on Solana → done.
   If it fails, the tokens are still locked for this shift — nothing is lost — and Try again re-sends.
   Demo: #return-fail (the first attempt fails). */
let returnFailOnce = /return-fail/.test(location.hash);
async function returnTokens(after) {
  const w = S.walletPick || WALLETS[0], amt = S.deposit;
  $('dlg-img').src = `assets/wallets/${w.f}`;
  S.walletPaused = true; clearTimeout(S.autoTimer); hideHint();          // the desk stops while the tokens travel
  dlgSet('wait', `Approve in ${w.n}`, 'Confirm the return in your wallet', null, null);
  await wait(reduce ? 200 : 1600);
  dlgSet('wait', 'Returning tokens…', `Sending ${amt.toLocaleString('en-US')} $GROKBOT back to ${w.n} · 9Kx2\u2060…\u2060f4Qa`, null, null);
  await wait(reduce ? 200 : (returnFailOnce ? 3600 : 1600));
  if (returnFailOnce) {
    returnFailOnce = false;
    dlgSet('bad', "Return didn't go through", `Solana didn't confirm it. Your ${amt.toLocaleString('en-US')} $GROKBOT are safe — still locked for this shift, nothing was lost.`, 'Keep swiping', 'Try again');
    dlgYes = () => returnTokens(after); return;
  }
  dlgSet('ok', 'Tokens returned', `${amt.toLocaleString('en-US')} $GROKBOT are back in ${w.n}`, null, null);
  await wait(reduce ? 200 : 1100);
  $('dlg').classList.remove('wait'); closeDlg(); S.walletPaused = false;
  after();
}

/* ───────── mode ───────── */
function setMode(m, silent) {
  S.mode = m; store.set('gb.mode', m); document.body.dataset.mode = m;
  const seg = $('mode'); seg.querySelectorAll('button').forEach(b => { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  const on = seg.querySelector('button.on'), th = seg.querySelector('.thumb'); th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 4}px)`;
  paintSwipedLabel(); hideHint(); clearTimeout(S.autoTimer); clearTimeout(S.hintTimer);
  if (S.state === 'live') { if (m === 'auto') scheduleNext(); else resetHint(); if (!silent) toast(m === 'auto' ? '🤖' : '👆', m === 'auto' ? 'Auto mode' : 'Manual mode', m === 'auto' ? 'Grok swipes for you' : 'You swipe, agents only advise', { ms: 1800 }); }
}
function bump() { resetHint(); }

/* ───────── wiring ───────── */
$('connect').onclick = openWallets;
$('disconnect').onclick = disconnect;
$('empty-cta').onclick = () => {
  if (S.state === 'guest') openWallets();
  else if (S.state === 'nofuel') buy();
  else if (S.state !== 'waiting') openSheet();
};
$('sheet-scrim').onclick = () => { closeWallets(); closeSheet(); };
$('sheet-x').onclick = closeSheet;
$('sh-chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; depAmt = +b.dataset.v; syncSheet(); };
$('sh-get').onclick = () => { closeSheet(); buy(); };
$('sh-go').onclick = deposit;
$('no').onclick = () => swipe('l', 'user');
$('yes').onclick = () => swipe('r', 'user');
$('mode').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); };
$('pm-keep').onclick = closePump;
$('pm-share').onclick = () => { closePump(); openShare(); };
$('pump').onclick = e => { if (e.target === $('pump') || e.target.classList.contains('pump-in')) closePump(); };
$('share-btn').onclick = () => openShare();
function dismissShare() {
  closeShare(); setTimeout(pumpNext, 450);
  if ($('share').classList.contains('recap')) {
    $('share').classList.remove('recap');
    if (S.leaving) { S.leaving = false; return; }                          // disconnected: just close, stay signed out
    if (S.state === 'guest') return;
    if (S.wallet >= CFG.minFuel) { setState('ready'); openSheet(); } else setState('nofuel');
  }
}
$('share-x').onclick = dismissShare;
$('share-close').onclick = dismissShare;
document.querySelectorAll('.sc-act button').forEach(b => b.onclick = () => shareAction(b.dataset.a, b));
$('end').onclick = () => askReturn(() => returnTokens(() => endSession(true)));
$('dlg-no').onclick = () => { closeDlg(); if (S.walletPaused && S.state === 'live') { S.walletPaused = false; if (S.mode === 'auto') scheduleNext(); else resetHint(); } };
$('dlg-yes').onclick = () => { const f = dlgYes; dlgYes = null; if (f) f(); };
addEventListener('keydown', e => {
  if (S.pumpOpen) { e.preventDefault(); closePump(); return; }   // any key skips the celebration
  if (e.key === 'Escape') { if ($('dlg').classList.contains('show')) closeDlg(); else if ($('pump').classList.contains('show')) closePump(); else if ($('share').classList.contains('show')) dismissShare(); else closeSheet(); return; }
  if (S.state !== 'live' || S.mode !== 'manual' || S.pumpOpen || $('share').classList.contains('show') || $('sheet').classList.contains('show')) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); swipe('l', 'user'); } else if (e.key === 'ArrowRight') { e.preventDefault(); swipe('r', 'user'); }
});
addEventListener('resize', () => { setMode(S.mode, true); const b = document.querySelector('.bnum'); if (b) { b._fitLen = -1; fitFont(b, bMax(), 30); } });
/* phone: the wallet pill is compact; a tap opens it to show the address and Disconnect */
/* phones: the Auto/Manual switch moves into the controls row, in place of the counter */
const PHONE = matchMedia('(max-width:760px)');
const TAB = matchMedia('(min-width:761px) and (max-width:1100px) and (orientation:portrait)');
function placeMode() {          // phone: in the controls row · tablet portrait: above the card · else: header
  const seg = $('mode'), ctr = $('controls'), cen = document.querySelector('.center');
  if (PHONE.matches) { if (seg.parentNode !== $('share-btn').parentNode) $('share-btn').before(seg); }   // phone: second row of the fixed header
  else if (TAB.matches) { if (seg.parentNode !== cen) cen.prepend(seg); }
  else if (seg.parentNode !== $('share-btn').parentNode) $('share-btn').before(seg);
  setMode(S.mode, true);
}
let lastY = 0;
addEventListener('scroll', () => {          // phone: hide the mode row when scrolling down, bring it back on the way up
  const y = scrollY; if (!PHONE.matches) return;
  if (y > 60 && y > lastY + 4) document.body.classList.add('scrolled');
  else if (y < lastY - 4 || y < 60) document.body.classList.remove('scrolled');
  lastY = y;
}, { passive: true });
PHONE.addEventListener('change', placeMode); TAB.addEventListener('change', placeMode); placeMode();
document.fonts && document.fonts.ready.then(() => { setMode(S.mode, true); const b = document.querySelector(".bnum"); if (b) { b._fitLen = -1; fitFont(b, bMax(), 30); } });

/* start */
setMode(S.mode, true); setState('guest'); paintBalance(); paintSession(); paintSlots(); paintCrew(); requestAnimationFrame(tickPositions);
const LEFTOVER = loadShift();
if (LEFTOVER) {
  clearShift(); S.runNo = LEFTOVER.no;
  connect();                                    // the wallet is already known at that point
  setTimeout(() => openShare(Object.assign(LEFTOVER, { recap: true, reason: 'away' })), 700);
}
/* Connection lost (no internet, or the desk's server not answering): banner + pause; it retries on its own
   and says "Back online" before swiping resumes. Real browser offline/online events drive it;
   demo: #offline (a few swipes in, ~8 s without a connection). */
let netTry = 0, netTimer = 0;
function netDown() {
  if (S.netPaused) return;
  S.netPaused = true; clearTimeout(S.autoTimer); hideHint(); netTry = 0;
  const b = $('netbanner'); b.classList.remove('ok'); b.hidden = false; document.body.classList.add('paused');
  $('nb-h').textContent = 'Reconnecting…'; $('nb-s').textContent = 'Lost connection. Swiping is paused — your tokens and open matches are safe.';
  clearInterval(netTimer);
  netTimer = setInterval(() => { netTry++; if (netTry > 1) $('nb-h').textContent = `Reconnecting… · attempt ${netTry}`; }, 2500);
}
async function netUp() {
  if (!S.netPaused) return;
  clearInterval(netTimer);
  const b = $('netbanner'); b.classList.add('ok'); $('nb-h').textContent = 'Back online'; $('nb-s').textContent = 'Swiping picks up where it left off.';
  await wait(1400);
  S.netPaused = false; b.hidden = true; b.classList.remove('ok');
  if (!S.walletPaused) { document.body.classList.remove('paused'); if (S.state === 'live') { if (S.mode === 'auto') scheduleNext(); else resetHint(); } }
}
addEventListener('offline', () => { if (S.state === 'live') netDown(); });
addEventListener('online', netUp);
if (/(^|[#&])offline\b/.test(location.hash)) {
  const t = setInterval(() => { if (S.state === 'live' && S.swiped > 2) { clearInterval(t); netDown(); setTimeout(netUp, 8000); } }, 500);
}
window.GB = { S, CFG, confetti, giveHint, walletChanged, connect, buy, openSheet, startSession, swipe, setMode, makeCoin, buildCard, layoutStack, pumpNext, closePump };   // handy for demos and tests
/* ---------------- music: two loops (calm while setting up, drop while Grok swipes) ----------------
   Plain <audio> elements. The desk tries to start the music on entry; where the browser allows autoplay
   it simply plays. Where it doesn't, it starts on the visitor's first touch, click or key, and the sound
   button pulses as a hint. The sound button turns it off. Tracks and make-music.py: assets/audio/. */
const AUDIO_BASE = 'assets/audio/';
function audioInit() {
  if (S.audio) return;
  const mk = k => { const el = new Audio(AUDIO_BASE + k + '.wav'); el.loop = true; el.preload = 'auto'; el.volume = 0; return el; };
  const A = S.audio = { el: { calm: mk('calm'), drop: mk('drop') }, vol: { calm: 0, drop: 0 }, tgt: { calm: 0, drop: 0 }, secs: 1.5, raf: 0, t: 0, live: false, unlockAt: 0 };
  audioSet(S.state === 'live' ? 'run' : 'idle', 1.5);
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev => document.addEventListener(ev, audioUnlock, { capture: true, passive: true }));
}
function audioPlay(k) {   // play one loop; the first one that really starts marks the music as live
  const A = S.audio, el = A.el[k], p = el.play();
  if (p) p.then(() => { if (!A.live) { A.live = true; $('mute').classList.remove('nudge'); }
    if (A.tgt[k] === 0 && A.vol[k] === 0) el.pause(); })
    .catch(() => { if (!A.live) $('mute').classList.add('nudge'); });
}
function audioUnlock() {   // inside a real gesture: start both loops once so later switches are allowed
  const A = S.audio; if (!A || A.live) return;
  A.unlockAt = performance.now();
  for (const k in A.el) audioPlay(k);
  audioFade();
}
function audioFade() {
  const A = S.audio; if (!A || A.raf) return; A.t = performance.now();
  const step = now => {
    const dt = Math.min(.5, (now - A.t) / 1000); A.t = now; let moving = false;
    for (const k in A.el) {
      const el = A.el[k], d = A.tgt[k] - A.vol[k], s = dt / A.secs;
      A.vol[k] = Math.abs(d) <= s ? A.tgt[k] : A.vol[k] + Math.sign(d) * s;
      if (A.vol[k] !== A.tgt[k]) moving = true;
      el.volume = Math.max(0, Math.min(1, A.vol[k] * (S.muted ? 0 : 1)));
      if (A.vol[k] === 0 && A.tgt[k] === 0 && !el.paused) el.pause();
    }
    A.raf = moving ? requestAnimationFrame(step) : 0;
  };
  A.raf = requestAnimationFrame(step);
}
function audioSet(mode, secs = 1.6) {
  const A = S.audio; if (!A) return; A.secs = secs;
  if (mode === 'run') { A.tgt.calm = 0; A.tgt.drop = .9; } else { A.tgt.calm = .7; A.tgt.drop = 0; }
  for (const k in A.el) if (A.tgt[k] > 0 && A.el[k].paused) audioPlay(k);
  audioFade();
}
$('mute').onclick = () => {
  const A = S.audio; if (!A) return;
  if (!A.live || performance.now() - A.unlockAt < 1200) return;   // this press is the one that switched the music on
  S.muted = !S.muted; $('mute').classList.toggle('off', S.muted); audioFade();
};
audioInit();

})();
