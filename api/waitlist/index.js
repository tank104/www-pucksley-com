// The early access form posts here. One row per address in Azure Table Storage: the address and
// when it was first left. The same Function as the sibling sites' waitlists.
const { TableClient } = require('@azure/data-tables');
const crypto = require('crypto');
const { isFormPost, readFormPost, answerPage } = require('./form-post');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function keep(context, address) {
  const email = String(address ?? '').trim().toLowerCase();

  // Length first: the pattern slows badly on long text
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return { status: 400, jsonBody: { error: 'A valid email is required.' } };
  }

  try {
    const client = TableClient.fromConnectionString(
      process.env.WAITLIST_TABLE_CONNECTION_STRING,
      process.env.WAITLIST_TABLE_NAME || 'waitlist',
    );
    await client.createEntity({
      partitionKey: 'waitlist',
      // Named after the address, so a second press of the button can't make a second row
      rowKey: crypto.createHash('sha256').update(email).digest('hex'),
      email,
      submittedAt: new Date().toISOString(),
    });
  } catch (err) {
    // Already on the list: the address is kept, which is what was asked for
    if (err.details?.odataError?.code !== 'EntityAlreadyExists') {
      context.log.error('early access request failed', err);
      return { status: 500, jsonBody: { error: 'Something went wrong. Please try again.' } };
    }
  }
  return { status: 200, jsonBody: { ok: true } };
}

module.exports = async function (context, req) {
  // The script sends JSON and reads the status. Without it the browser posts the form itself.
  const formPost = isFormPost(req);
  const fields = formPost ? readFormPost(req) : req.body;
  // pk_extra is a field people never see (EarlyAccess.astro). Filled in means a bot: say it
  // worked, and keep nothing.
  const result = fields?.pk_extra ? { status: 200, jsonBody: { ok: true } } : await keep(context, fields?.email);
  context.res = formPost ? answerPage(result.status) : result;
};
