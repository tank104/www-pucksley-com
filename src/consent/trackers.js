// The trackers on this site (docs/ANALYTICS.md). consent.js decides when they run.
// Written into the page as it is here (ConsentHead.astro): no imports.

export const site = {
  // For visitors in GDPR places who haven't answered yet:
  //   'on'   the trackers run until the visitor turns them off (the owner's choice, 23 December 2026)
  //   'off'  nothing loads until the visitor accepts
  // The notice's words follow. "This website" in src/pages/privacy.astro must be changed with it.
  beforeAnswer: 'on',

  // Where the answer is kept: local storage, or a cookie of this name where that is full.
  // Renaming it forgets everyone who said no.
  key: 'pucksley_cookie_choice',
  // A yes holds for six months, then we ask again.
  days: 183,

  // Removed after a no, from our own domain. Google Analytics sets _ga and _ga_<property>;
  // the others are Google's too, should the container ever get a tag that sets them.
  cookies: /^(_ga.*|_gid|_gcl_.*|_dc_gtm_.*|ar_debug)$/,
  storage: /^_gcl_.*$/,

  // Other hosts the site itself needs, such as 'https://api.example.com': after a no, on the
  // page where it was given, the browser refuses every host but our own and these.
  hosts: '',

  gtm: 'GTM-PDTSSM4G',

  /** What consent.js can't know: Google Analytics' own switch, and its last hit in Safari. */
  stop(w) {
    // So that it doesn't set its cookies again as the page closes. There is one environment, so one ID.
    w['ga-disable-G-WYSH1WZM3S'] = true;
    // In Safari the Content-Security-Policy that consent.js adds refuses Google Analytics'
    // first try at an event still waiting, and Google's second try goes out through the next
    // page, which has no such policy. So other hosts are closed to fetch and sendBeacon too.
    const own = w.fetch;
    w.fetch = (to, options) =>
      new URL((to && to.url) || to, w.location.href).origin === w.location.origin
        ? own.call(w, to, options)
        : Promise.reject(new TypeError('Turned off by the visitor'));
    w.navigator.sendBeacon = () => false;
  },

  load(w) {
    // Google Tag Manager, which loads Google Analytics.
    (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
    new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
    j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
    'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
    })(w,w.document,'script','dataLayer',site.gtm);
  },
};
