// The form sent without the site's script (blocked, not loaded yet, a dropped connection): the
// browser posts the field itself and shows whatever this Function answers. This reads such a
// post and builds the answer page. Nothing that was typed appears on it.

function isFormPost(req) {
  return /^application\/x-www-form-urlencoded\b/i.test(String(req.headers?.['content-type'] ?? ''));
}

/** The fields of an ordinary form post, as the script's JSON would have had them. */
function readFormPost(req) {
  return Object.fromEntries(new URLSearchParams(String(req.body ?? '')));
}

// The words are the form's own (`access` in src/content/pages/home.json) and the contact address is
// the site's (src/content/settings/site.json). The Function is deployed without those files.
function answerPage(status) {
  const [heading, text] =
    status === 200
      ? ['You are on the list.', 'We will write once, if there is a ready-made puck.']
      : status === 400
        ? ['A valid email is required.', 'Nothing was kept.']
        : [
            'That did not go through.',
            'Please try again, or write to <a href="mailto:hello@nimblehive.com">hello@nimblehive.com</a>.',
          ];
  const back = status === 200 ? '<a href="/">Back to Pucksley</a>' : '<a href="/#early-access">Back to the form</a>';
  return {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    body: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Pucksley</title>
<style>
body { margin: 0; background: #0b0b0d; color: #f5f2ec; font-family: Nunito, system-ui, 'Segoe UI', sans-serif; line-height: 1.55; }
main { max-width: 32rem; margin: 18vh auto 0; padding: 0 1.5rem; text-align: center; }
h1 { font-size: 1.75rem; line-height: 1.25; }
a { color: #ffd60a; }
</style>
</head>
<body>
<main>
<h1>${heading}</h1>
<p>${text}</p>
<p>${back}</p>
</main>
</body>
</html>
`,
  };
}

module.exports = { isFormPost, readFormPost, answerPage };
