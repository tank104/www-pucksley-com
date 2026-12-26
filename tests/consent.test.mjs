// The notice to turn trackers off (src/consent/), in a browser just big enough for it. The same tests as on the
// sibling sites, with this site's container, key and measurement ID.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { mustAsk, readAnswer, startConsent } from '../src/consent/consent.js';
import { site } from '../src/consent/trackers.js';

const equal = assert.deepEqual;

describe('who is asked', () => {
  const asked = [
    'Europe/Berlin', 'Europe/London', 'Europe/Zurich', 'Europe/Dublin', 'Europe/Oslo', 'Europe/Vaduz', 'Atlantic/Reykjavik',
    // The parts of EU countries outside Europe, and those with a zone of their own.
    'Atlantic/Canary', 'Africa/Ceuta', 'Atlantic/Madeira', 'Atlantic/Azores', 'Asia/Nicosia', 'Asia/Famagusta',
    'America/Guadeloupe', 'America/Martinique', 'America/Cayenne', 'America/Marigot', 'Indian/Reunion', 'Indian/Mayotte',
    'Atlantic/Faroe', 'Arctic/Longyearbyen',
    // Old names browsers still report.
    'Europe/Kiev', 'Europe/Belfast', 'Europe/Nicosia', 'Atlantic/Faeroe', 'GB', 'Eire', 'Iceland', 'Portugal', 'Poland', 'CET', 'WET',
    // One too many is fine.
    'Europe/Kyiv', 'Europe/Belgrade', 'Europe/Sarajevo',
  ];
  for (const zone of asked) it(`${zone}: yes`, () => equal(mustAsk(zone), true));

  for (const zone of ['America/New_York', 'Pacific/Auckland', 'Australia/Sydney', 'Asia/Tokyo', 'Africa/Lagos', 'Asia/Dubai', 'America/Puerto_Rico',
    'Atlantic/Bermuda', 'US/Eastern', 'Europe/Moscow', 'Europe/Istanbul', 'Asia/Istanbul']) {
    it(`${zone}: no`, () => equal(mustAsk(zone), false));
  }

  for (const zone of [undefined, '', 'UTC', 'GMT', 'Etc/UTC', 'Etc/GMT-1', 'Etc/Unknown', 'EST5EDT', 'Nowhere/Known']) {
    it(`${zone}: can't tell, so yes`, () => equal(mustAsk(zone), true));
  }
});

describe('the stored answer', () => {
  const day = 864e5;
  const now = 1000 * day;
  it('a yes holds for the days given, a no until it is changed', () => {
    equal(readAnswer(`yes:${now}`, now, 183), 'yes');
    equal(readAnswer(`yes:${now - 182 * day}`, now, 183), 'yes');
    equal(readAnswer(`yes:${now - 183 * day}`, now, 183), null);
    equal(readAnswer(`no:${now - 900 * day}`, now, 183), 'no');
  });
  it('is no answer when it is missing, damaged or from the future', () => {
    for (const s of [null, '', 'yes', 'yes:', 'maybe:1', '{"yes":1}', `yes:${now + day}`]) equal(readAnswer(s, now, 183), null);
  });
  it('a yes is asked for again after 6 to 12 months', () => {
    assert.ok(site.days >= 180);
    assert.ok(site.days <= 365);
  });
});

// A browser just big enough for the script: tabs of one browser share the store and the cookies.
const newStore = () => ({ items: {}, cookies: new Map() });

function openPage(store, zone, { url = 'https://www.pucksley.com/', referrer = '', setting = site.beforeAnswer, fonts = undefined } = {}) {
  const at = new URL(url);
  const on = {};
  const listen = (type, f) => (on[type] ??= []).push(f);
  const classes = new Set();
  const scripts = [];
  const written = [];
  const head = [];
  const banner = { focus() {}, style: {}, offsetHeight: 0 };
  const localStorage = Object.defineProperties(store.items, {
    getItem: { configurable: true, value: (k) => { if (store.blocked) throw new Error('blocked'); return store.items[k] ?? null; } },
    setItem: { configurable: true, value: (k, v) => { if (store.blocked || store.full) throw new Error('blocked'); store.items[k] = v; } },
    removeItem: { configurable: true, value: (k) => { delete store.items[k]; } },
  });
  const w = {
    localStorage,
    location: { href: at.href, origin: at.origin, hostname: at.hostname, pathname: at.pathname, search: at.search, protocol: at.protocol, reload: mock.fn() },
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: typeof zone === 'string' ? zone : zone() }) }) },
    addEventListener: listen,
    fetch: mock.fn(),
    navigator: { sendBeacon: mock.fn() },
    XMLHttpRequest: class { send() {} },
    document: {
      referrer,
      addEventListener: listen,
      documentElement: { classList: { toggle: (c, yes) => (yes ? classes.add(c) : classes.delete(c)) } },
      getElementById: () => banner,
      fonts,
      head: { appendChild: (e) => head.push(e) },
      createElement: () => ({}),
      getElementsByTagName: () => [{ parentNode: { insertBefore: (s) => scripts.push(s.src) } }],
      // The key is name + domain, as in a browser.
      get cookie() { return [...store.cookies].map(([k, v]) => `${k.split('|')[0]}=${v}`).join('; '); },
      set cookie(c) {
        written.push(c);
        if (store.noCookies) return;
        const [pair, ...attrs] = c.split('; ');
        const [name, value] = pair.split('=');
        const domain = attrs.find((a) => a.startsWith('domain='))?.slice(7) ?? '';
        if (attrs.includes('max-age=0')) store.cookies.delete(`${name}|${domain}`);
        else store.cookies.set(`${name}|${domain}`, value);
      },
    },
  };
  startConsent(w, { ...site, beforeAnswer: setting });
  on.DOMContentLoaded.forEach((f) => f({}));
  const press = (what) => {
    const button = { getAttribute: () => what, focus() {} };
    on.click.forEach((f) => f({ target: { closest: () => button } }));
  };
  return {
    w, press, scripts, written, banner,
    policy: () => head.map((e) => [e.httpEquiv, e.content].join(': ')),
    fire: (type, e) => (on[type] ?? []).forEach((f) => f(e)),
    push: (event) => { w.dataLayer = w.dataLayer || []; w.dataLayer.push({ event }); },
    sent: () => (scripts.length ? w.dataLayer.map((e) => e.event) : []),
    asks: () => classes.has('consent-open'),
    link: () => classes.has('consent-asked'),
    saysOn: () => classes.has('consent-on'),
    cookies: () => [...store.cookies.keys()],
  };
}
const GTM = 'https://www.googletagmanager.com/gtm.js?id=GTM-PDTSSM4G';
const AD = { url: 'https://www.pucksley.com/videos/?utm_source=google&gclid=abc' };

const DAY = 864e5;

let store;
beforeEach(() => { store = newStore(); mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date('2026-12-27T10:00:00Z') }); });
afterEach(() => { mock.timers.reset(); });

const BROKEN = () => { throw new Error('no Intl'); };

for (const setting of ['on', 'off']) describe(`beforeAnswer: ${setting}`, () => {
  const open = (zone, o = {}) => openPage(store, zone, { setting, ...o });

  it('elsewhere: loads at once, asks nothing, shows no link', () => {
    const p = open('America/New_York', AD);
    equal([p.scripts, p.asks(), p.link(), p.cookies()], [[GTM], false, false, []]);
    p.push('cta_click');
    equal(p.sent(), ['gtm.js', 'cta_click']);
  });

  it('a yes loads once, sends what waited, and is remembered', () => {
    const p = open('Europe/Berlin', AD);
    p.push('cta_click');
    p.press('yes');
    p.press('yes');
    equal(p.sent(), ['gtm.js', 'cta_click']);
    equal([p.scripts, p.asks(), p.cookies()], [[GTM], false, []]);
    const next = open('Europe/Berlin');
    equal([next.scripts, next.asks(), next.link()], [[GTM], false, true]);
    mock.timers.setTime(Date.now() + 184 * DAY);
    equal(open('Europe/Berlin').asks(), true);
  });

  it('a no stays: on the next page, next year, and in a place where nobody is asked', () => {
    open('Europe/London').press('no');
    for (const later of [0, 400 * DAY]) {
      mock.timers.setTime(Date.now() + later);
      for (const zone of ['Europe/London', 'America/New_York']) {
        const p = open(zone, AD);
        p.push('purchase');
        equal([p.scripts, p.asks(), p.link(), p.cookies(), p.w.dataLayer.length], [[], false, true, [], 0]);
      }
    }
  });

  it('what was pushed after a no is never sent, also after a later yes', () => {
    open('Europe/London').press('no');
    const p = open('Europe/London');
    p.push('purchase');
    p.press('open');
    equal([p.asks(), p.saysOn()], [true, false]);
    p.press('yes');
    equal(p.sent(), ['gtm.js']);
    p.push('film_opened');
    equal(p.sent(), ['gtm.js', 'film_opened']);
  });

  it('a no after a yes shuts the page to outside hosts and removes the cookies, without a reload', async () => {
    const p = open('Europe/Berlin', AD);
    p.press('yes');
    const { fetch } = p.w;
    const { sendBeacon } = p.w.navigator;
    for (const c of ['_ga', '_ga_WYSH1WZM3S', '_gcl_au']) store.cookies.set(`${c}|.pucksley.com`, 'x');
    for (const c of ['_gid', '_ga', 'session']) store.cookies.set(`${c}|`, 'x');
    Object.assign(store.items, { _gcl_ls: 'x', _gcl_aw: 'x', other: 'x' });
    p.press('open');
    equal(p.policy(), []);
    p.press('no');
    equal(p.w['ga-disable-G-WYSH1WZM3S'], true);
    equal(p.policy().length, 1);
    assert.match(p.policy()[0], /^Content-Security-Policy: default-src 'self' /);
    assert.doesNotMatch(p.policy()[0], /https?:|\*/);
    // What the site asks of itself, such as the flasher's firmware, still arrives. Google gets
    // no try at all: in Safari, one the policy refuses is made again through the next page.
    p.w.fetch('/firmware/manifest.json');
    p.w.fetch(new URL('https://www.pucksley.com/videos/a.vtt'));
    equal(fetch.mock.calls.map((c) => String(c.arguments[0])), ['/firmware/manifest.json', 'https://www.pucksley.com/videos/a.vtt']);
    for (const to of ['https://www.google.com/g/collect', { url: 'https://www.google.com/g/collect' }]) {
      await assert.rejects(p.w.fetch(to), /Turned off/);
    }
    equal(p.w.navigator.sendBeacon('https://www.google.com/g/collect'), false);
    equal([fetch.mock.calls.length, sendBeacon.mock.calls.length], [2, 0]);
    p.push('cta_click');
    equal(p.w.dataLayer.length, 0);
    equal(p.cookies(), ['session|']);
    equal(Object.keys(store.items).sort(), [site.key, 'other'].sort());
    equal(p.w.location.reload.mock.callCount(), 0);
  });

  it('removes what a script that was still on its way sets after a no, but nothing after a later yes', () => {
    const p = open('Europe/Berlin', AD);
    p.press('yes');
    p.press('no');
    const arrive = () => { store.cookies.set('_gid|', 'x'); store.items._gcl_aw = 'x'; };
    arrive();
    mock.timers.tick(1000);
    equal([p.cookies(), Object.keys(store.items)], [[], [site.key]]);
    arrive();
    p.fire('pagehide', {});
    equal(p.cookies(), []);
    p.press('yes');
    arrive();
    mock.timers.tick(5000);
    equal(p.cookies(), ['_gid|']);
  });

  it('a yes on the page where they were turned off counts from the next page', () => {
    const p = open('Europe/Berlin', AD);
    p.press('yes');
    p.press('no');
    p.press('open');
    p.press('yes');
    p.push('cta_click');
    equal([p.scripts, p.w.dataLayer.length, p.saysOn(), p.asks()], [[GTM], 0, false, false]);
    equal(open('Europe/Berlin').scripts, [GTM]);
  });

  it('another tab follows, as does a page from the back/forward cache once it is visible', () => {
    const tab = open('Europe/Berlin');
    const cached = open('Europe/Berlin');
    const here = open('Europe/Berlin');
    const follow = () => { tab.fire('storage', { key: site.key }); cached.fire('visibilitychange', {}); };
    here.press('yes');
    equal(tab.asks(), true);
    follow();
    for (const p of [tab, cached]) equal([p.asks(), p.scripts], [false, [GTM]]);
    here.press('no');
    follow();
    for (const p of [tab, cached]) {
      equal([p.policy().length, p.saysOn(), p.cookies()], [1, false, []]);
      equal(p.w.location.reload.mock.callCount(), 0);
    }
  });

  it('coming back to a tab leaves an open notice alone', () => {
    const p = open('Europe/Berlin');
    p.press('yes');
    p.press('open');
    p.fire('visibilitychange', {});
    equal(p.asks(), true);
  });

  it('with full storage the answer is kept in a cookie, and moves to storage when there is room', () => {
    store.items[site.key] = `yes:${Date.now()}`;
    store.full = true;
    open('Europe/Berlin').press('no');
    equal([store.cookies.get(`${site.key}|`), store.items], [`no:${Date.now()}`, {}]);
    const next = open('Europe/Berlin', AD);
    equal([next.scripts, next.asks(), next.link(), next.cookies()], [[], false, true, [`${site.key}|`]]);
    store.full = false;
    equal(open('Europe/Berlin').scripts, []);
    equal([store.items[site.key], store.cookies.size], [`no:${Date.now()}`, 0]);
  });

  it('when a no cannot be kept at all, the page it was given on stays without trackers', () => {
    store.full = store.noCookies = true;
    const p = open('Europe/Berlin', AD);
    p.press('no');
    for (const type of ['visibilitychange', 'pageshow', 'storage']) p.fire(type, { key: site.key, persisted: true });
    p.push('cta_click');
    equal([p.saysOn(), p.asks(), p.w.dataLayer.length], [false, false, 0]);
    equal(p.w.location.reload.mock.callCount(), 0);
  });

  it('where an answer cannot be kept, waits for a yes on each page', () => {
    store.blocked = store.noCookies = true;
    const p = open('Europe/Berlin');
    equal([p.asks(), p.saysOn(), p.scripts], [true, false, []]);
    p.press('yes');
    equal([p.asks(), p.scripts], [false, [GTM]]);
    equal(open('Europe/Berlin').scripts, []);
    // Elsewhere too: a no given on the privacy page would be forgotten on the next one.
    const elsewhere = open('America/New_York');
    equal([elsewhere.asks(), elsewhere.scripts], [false, []]);
  });
});

describe('on until declined', () => {
  const open = (zone) => openPage(store, zone, { setting: 'on', ...AD });

  for (const zone of ['Europe/Berlin', 'Europe/London', 'UTC', BROKEN]) it(`${zone === BROKEN ? 'no Intl' : zone}: loads as elsewhere, and asks`, () => {
    const p = open(zone);
    p.push('cta_click');
    equal([p.scripts, p.sent(), p.cookies()], [[GTM], ['gtm.js', 'cta_click'], []]);
    equal([p.asks(), p.saysOn(), p.link()], [true, true, true]);
    equal(open(zone).asks(), true);
  });

  it('turning off as the first answer stops them at once', () => {
    const p = open('Europe/Berlin');
    p.press('no');
    equal([p.asks(), p.saysOn(), p.cookies(), p.policy().length], [false, false, [], 1]);
    equal(p.w.location.reload.mock.callCount(), 0);
  });
});

describe('off until accepted', () => {
  const open = (zone) => openPage(store, zone, { setting: 'off', ...AD });

  for (const zone of ['Europe/Berlin', 'Europe/London', 'UTC', BROKEN]) it(`${zone === BROKEN ? 'no Intl' : zone}: nothing loads or is kept before an answer`, () => {
    const p = open(zone);
    p.push('cta_click');
    equal([p.scripts, p.cookies(), Object.keys(store.items)], [[], [], []]);
    equal([p.asks(), p.saysOn(), p.link()], [true, false, true]);
  });

  it('what was pushed before a no is never sent, and the page stays open to a later yes', () => {
    const p = open('Europe/London');
    p.push('cta_click');
    p.press('no');
    p.press('open');
    p.press('yes');
    equal(p.sent(), ['gtm.js']);
    equal(p.policy(), []);
  });
});

describe('the font', () => {
  const settle = () => new Promise((done) => setImmediate(done));

  it('the notice waits for it', async () => {
    let arrive = () => {};
    const p = openPage(store, 'Europe/Berlin', { fonts: { ready: new Promise((done) => { arrive = done; }) } });
    await settle();
    equal(p.asks(), false);
    arrive();
    await settle();
    equal([p.asks(), p.banner.style.fontFamily], [true, undefined]);
  });

  it("when it is late, the notice comes in the system's font and keeps it", async () => {
    const p = openPage(store, 'Europe/Berlin', { fonts: { ready: new Promise(() => {}) } });
    await settle();
    mock.timers.tick(3000);
    equal([p.asks(), p.banner.style.fontFamily], [true, 'system-ui, sans-serif']);
  });
});

describe('this site', () => {
  it('has the trackers on until the visitor turns them off', () => equal(site.beforeAnswer, 'on'));
  it('loads its own container and keeps the answer under its own name', () => {
    equal([site.gtm, site.key, site.hosts], ['GTM-PDTSSM4G', 'pucksley_cookie_choice', '']);
  });
});
