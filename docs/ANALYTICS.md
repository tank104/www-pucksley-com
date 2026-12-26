# Analytics

Google Analytics 4, loaded through Google Tag Manager. The site only loads the container; the tag is set up in Tag
Manager, not in this repository.

- **Container:** `GTM-PDTSSM4G`
- **In the code:** `src/consent/trackers.js`, which `src/layouts/BaseLayout.astro` puts on every page with
  `ConsentHead.astro` (first in `<head>`) and `ConsentBanner.astro` (the notice). No `<noscript>` frame.

## Which address is counted where

Tag Manager picks the property from the page's hostname, with a lookup table that has no default.

| Address | Measurement ID | Property ID |
|---|---|---|
| `www.pucksley.com`, `pucksley.com` | `G-WYSH1WZM3S` | 571696129 |
| anything else (`localhost`, a preview) | none: nothing is counted | |

There is no staging site and no staging property. **A merge to `main` is live.** To try the tags before that, use
`npm run dev` or `npm run preview`: the container loads there but sends nothing.

The property records page views, scrolls to near the bottom, links to other sites and engagement time. Its settings for
film plays and forms see nothing here: the film is a plain `<video>` (only YouTube embeds are followed) and there are no
forms. The site pushes no events of its own.

## The notice

In GDPR places (the EU and EEA, the UK, Switzerland) a small notice says that statistics cookies are on, with
**Turn off** and **OK**. "Cookie choices" in the footer brings it back. Elsewhere there is no notice, but the buttons on
the privacy page work for everybody.

![The notice on a desktop](images/cookie-notice-desktop.webp)

| | Tag Manager and Google Analytics |
| :--- | :--- |
| No answer yet, or OK | on, from the first moment, as for everyone else |
| Turned off | stopped at once, without a reload; nothing is sent from then on, and `_ga*` is removed |
| Turned on again | they load at once, or from the next page if they were turned off on this one |

- **The setting** is `beforeAnswer` in `src/consent/trackers.js`. `'on'`: on until declined, the owner's choice.
  `'off'`: nothing loads until accepted. The notice's words follow by themselves; the privacy page has to be rewritten
  by hand.
- **The place** is a guess from the browser's time zone (`mustAsk` in `src/consent/consent.js`), with no lookup. If it
  can't tell, it asks.
- **The answer** is kept in local storage (`pucksley_cookie_choice`), or in a cookie of that name where storage is full.
  Where site data is blocked nothing can be kept, so nothing loads without a yes. A yes holds for six months, a no until
  it is changed. Safari clears local storage after seven days of use without a visit here: that visitor counts as new.
- **Turning off on the open page:** a tag that has run can't be unloaded, so the page gets a Content-Security-Policy that
  refuses every other host, and `stop()` in `trackers.js` also closes `fetch` and `sendBeacon` to them (Safari's second
  try would otherwise go out through the next page). If the site ever calls another host itself, name it in `hosts` and
  let it through in `stop()`.
- **In the numbers**, visitors who turn it off are missing from then on.

**Adding a tracker:** add the cookies it sets on our domain to `cookies` (and `storage`) in `trackers.js`, and name it on
the privacy page. A new measurement ID goes in `stop()`. Never rename `key`: whoever said no would be forgotten.

`consent.js` and `ConsentHead.astro` are the same files as on the sibling sites. Tests: `tests/consent.test.mjs`.
