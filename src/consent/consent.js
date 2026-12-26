// The cookie choice, for visitors in GDPR places. The same file on every site: what
// loads, whether it waits for a yes, and what has to be removed, is in trackers.js.
//
// ConsentHead.astro writes both files into a script in the <head>, as they are here, so
// that the trackers start as early as they would without it. No imports, therefore, and
// nothing newer than the browsers we support.

// Outside Europe/: Iceland, the Faroes, Svalbard, Cyprus, and the parts of Spain,
// Portugal and France that lie elsewhere.
const ALSO_ASK = [
  'Atlantic/Reykjavik', 'Atlantic/Faroe', 'Atlantic/Faeroe', 'Atlantic/Jan_Mayen', 'Arctic/Longyearbyen',
  'Asia/Nicosia', 'Asia/Famagusta',
  'Africa/Ceuta', 'Atlantic/Canary', 'Atlantic/Madeira', 'Atlantic/Azores',
  'America/Guadeloupe', 'America/Martinique', 'America/Cayenne', 'America/Marigot', 'America/St_Barthelemy',
  'America/Miquelon', 'Indian/Reunion', 'Indian/Mayotte',
];
const ELSEWHERE = /^(Africa|America|Antarctica|Asia|Atlantic|Australia|Brazil|Canada|Chile|Indian|Mexico|Pacific|US)\//;
const ELSEWHERE_IN_EUROPE = /^Europe\/(Istanbul|Kaliningrad|Kirov|Minsk|Moscow|Samara|Saratov|Ulyanovsk|Volgograd)$/;

/**
 * Whether a visitor in this time zone is asked: the EU and EEA, the UK and Switzerland.
 * A good guess at the place, not proof. Whatever it can't tell (no zone, UTC, a name it
 * doesn't know) is asked, and so are a few neighbours: one too many does no harm.
 * @param {string | undefined} zone
 */
export function mustAsk(zone) {
  if (!zone || ALSO_ASK.includes(zone)) return true;
  return !ELSEWHERE.test(zone) && !ELSEWHERE_IN_EUROPE.test(zone);
}

/**
 * The answer in what we stored ("yes:<time>" or "no:<time>"), or null when there is none
 * or the yes is too old. A no holds until the visitor changes it: if it lapsed, the
 * trackers would come back by themselves.
 * @param {string | null} stored
 * @param {number} now
 * @param {number} days
 * @returns {'yes' | 'no' | null}
 */
export function readAnswer(stored, now, days) {
  const m = /^(yes|no):(\d+)$/.exec(stored || '');
  if (!m) return null;
  if (m[1] === 'no') return 'no';
  const age = now - Number(m[2]);
  return age >= 0 && age < days * 864e5 ? 'yes' : null;
}

/**
 * Loads the site's trackers when they may run, and asks the visitors who are to be asked.
 * @param {any} w the window
 * @param {any} site trackers.js
 */
export function startConsent(w, site) {
  const d = w.document;
  let ask;
  let answer = null;
  let canKeep = true;
  let running = false;
  let stopped = false;
  let open = false;
  let ready = false;
  let opener = null;

  // Local storage, not a cookie: it isn't sent anywhere, and Safari keeps it at least as long.
  // Where it is blocked the trackers wait for a yes on each page, whatever the place.
  function read() {
    let stored = null;
    try { stored = w.localStorage.getItem(site.key); } catch (e) { canKeep = false; }
    try {
      const m = !stored && d.cookie.match('(?:^|; )' + site.key + '=([^;]+)');
      if (m) keep(stored = m[1]);
    } catch (e) {}
    return readAnswer(stored, Date.now(), site.days);
  }

  // Storage can be full or blocked: then a cookie of our own holds the answer, until there
  // is room again. 400 days is the longest a browser allows; each visit starts them anew.
  function keep(stored) {
    let days = 0;
    try { w.localStorage.setItem(site.key, stored); } catch (e) {
      days = 400;
      try { w.localStorage.removeItem(site.key); } catch (e) {}
    }
    if (days || d.cookie.includes(site.key + '=')) {
      d.cookie = site.key + '=' + stored + '; path=/; max-age=' + days * 86400 + '; SameSite=Lax' +
        (w.location.protocol === 'https:' ? '; Secure' : '');
    }
  }

  // Only looked up when it matters: it takes a slow phone about 8 ms, and the trackers
  // of someone who needn't be asked first shouldn't wait for it.
  function toAsk() {
    if (ask === undefined) {
      let zone;
      try { zone = w.Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
      ask = mustAsk(zone);
    }
    return ask;
  }

  // ConsentBanner.astro and the footer's link show and hide on these classes.
  function draw() {
    const c = d.documentElement.classList;
    c.toggle('consent-asked', !!answer || toAsk());
    c.toggle('consent-open', open && ready);
    c.toggle('consent-on', running);
  }

  function removeTraces() {
    const host = w.location.hostname.split('.');
    d.cookie.split('; ').forEach((pair) => {
      const name = pair.split('=')[0];
      if (!site.cookies.test(name)) return;
      const gone = name + '=; path=/; max-age=0';
      d.cookie = gone;
      // A script can't see which domain a cookie is on, so try them all: www.x.com, x.com.
      for (let i = 0; i < host.length - 1; i++) d.cookie = gone + '; domain=.' + host.slice(i).join('.');
    });
    try {
      Object.keys(w.localStorage).forEach((k) => { if (site.storage.test(k)) w.localStorage.removeItem(k); });
    } catch (e) {}
  }

  // The pages push their events to dataLayer whatever the answer. While the trackers wait
  // for one, so do the events; after a no they are dropped, so that a later yes can't send them.
  function dropEvents() {
    w.dataLayer = [];
    w.dataLayer.push = () => 0;
  }

  // A script that has run can't be unloaded, so the browser is told to refuse every request
  // to another host from here on: scripts, pictures, frames, and what is sent as the page
  // closes. The page stays as it is, with the text typed into a form and the form's answer,
  // and the next page comes without the trackers.
  function stop() {
    running = false;
    stopped = true;
    site.stop(w);
    const policy = d.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: " + site.hosts;
    d.head.appendChild(policy);
    // One that was still on its way arrives all the same, and can set its cookies again.
    const clean = () => { if (answer === 'no') removeTraces(); };
    setInterval(clean, 1000);
    w.addEventListener('pagehide', clean);
  }

  function apply() {
    if (answer ? answer === 'yes' : canKeep && (site.beforeAnswer === 'on' || !toAsk())) {
      if (running || stopped) return;
      running = true;
      const waiting = w.dataLayer || [];
      w.dataLayer = [];
      site.load(w);
      waiting.forEach((e) => w.dataLayer.push(e));
      return;
    }
    if (answer === 'no' || running) dropEvents();
    if (running) stop();
    removeTraces();
  }

  function close() {
    open = false;
    if (opener) opener.focus();
    opener = null;
  }

  // Another tab may have answered, also while this page lay in the back/forward cache. Such
  // a page is made visible first and gets its pageshow after that; first in the capture
  // phase, we are ahead of the trackers' own listeners.
  function follow() {
    const now = read();
    if (!now || now === answer) return;
    answer = now;
    apply();
    close();
    draw();
  }

  answer = read();
  apply();
  open = !answer && toAsk();
  draw();
  w.addEventListener('visibilitychange', follow, true);
  w.addEventListener('pageshow', follow, true);
  w.addEventListener('storage', follow);

  d.addEventListener('click', (e) => {
    const button = e.target && e.target.closest && e.target.closest('[data-consent]');
    if (!button) return;
    const what = button.getAttribute('data-consent');
    if (what === 'open') {
      open = true;
      opener = button;
      draw();
      d.getElementById('consent').focus();
      return;
    }
    answer = what;
    try { keep(what + ':' + Date.now()); } catch (e) {}
    apply();
    close();
    draw();
  });
  // LinkedIn's tag reports every press of the mouse. Not the one that turns it off.
  w.addEventListener('mousedown', (e) => {
    if (e.target.closest && e.target.closest('#consent')) e.stopImmediatePropagation();
  }, true);
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && answer) { close(); draw(); } });

  // Room for the banner below the footer, and below a field the browser scrolls to.
  d.addEventListener('DOMContentLoaded', () => {
    const banner = d.getElementById('consent');
    if (!banner) return;
    if (w.ResizeObserver) {
      new w.ResizeObserver(() => {
        d.documentElement.style.setProperty('--consent-height', banner.offsetHeight + 'px');
      }).observe(banner);
    }
    // Safari leaves a field where it is when it is on the screen, though behind the banner.
    d.addEventListener('focusin', (e) => {
      if (!open || banner.contains(e.target) || !e.target.matches(':focus-visible')) return;
      if (e.target.getBoundingClientRect().bottom > w.innerHeight - banner.offsetHeight) e.target.scrollIntoView({ block: 'nearest' });
    });
    // The site's font first, or the words would jump when it arrives. If that takes long,
    // the banner comes in the system's font and keeps it.
    const show = () => { ready = true; draw(); };
    if (!open || !d.fonts) return show();
    d.fonts.ready.then(show);
    setTimeout(() => {
      if (ready) return;
      banner.style.fontFamily = 'system-ui, sans-serif';
      show();
    }, 2000);
  });
}
