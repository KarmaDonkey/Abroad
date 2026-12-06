/*
  Familjeappar AI module (first used by Abroad).

  A small, self-contained wrapper around the official Anthropic SDK, bundled
  into vendor/anthropic-sdk-1.17.0.mjs so the app needs no build step and no
  CDN. Written to be copied into other family apps as is.

  The API key is never in this file or the repository: the calling app
  passes the key the user typed into the app's own settings.
*/
import Anthropic from './vendor/anthropic-sdk-1.17.0.mjs';

export const MODEL = 'claude-opus-5-5';
export const MODEL_LABEL = 'Claude Opus 5.5';

function makeClient(apiKey) {
  // dangerouslyAllowBrowser: the key belongs to the person using the app and
  // is typed in by them; it is not shipped to anyone else.
  return new Anthropic({ apiKey: apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 240000 });
}

export class AIError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

/* Checks a key without spending tokens. */
export async function testKey(apiKey) {
  const client = makeClient(apiKey);
  await client.models.retrieve(MODEL);
  return true;
}

/*
  One request that must come back as JSON matching `schema`.
  Server-side refusal fallback is on ("default" routing); if the API does not
  accept it together with this request, it is retried once without it.
*/
export async function callStructured({ apiKey, system, user, schema, maxTokens = 16000, effort = 'high' }) {
  const client = makeClient(apiKey);
  const base = {
    model: MODEL,
    max_tokens: maxTokens,
    system: system,
    messages: [{ role: 'user', content: user }],
    output_config: { effort: effort, format: { type: 'json_schema', schema: schema } }
  };
  let res;
  try {
    res = await client.beta.messages.create(Object.assign({}, base, {
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default'
    }));
  } catch (e) {
    if (e instanceof Anthropic.BadRequestError && /fallback/i.test(String(e.message))) {
      res = await client.messages.create(base);
    } else {
      throw e;
    }
  }
  if (res.stop_reason === 'refusal') {
    throw new AIError('refusal', 'Claude avböjde att svara på den här förfrågan.');
  }
  if (res.stop_reason === 'max_tokens') {
    throw new AIError('too_long', 'Svaret blev för långt. Försök med färre uppgifter åt gången.');
  }
  const text = res.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new AIError('bad_json', 'Svaret från Claude gick inte att läsa.');
  }
}

/* Turns any error from the calls above into a short Swedish message. */
export function friendlyError(e) {
  if (e instanceof AIError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return 'Nyckeln godkändes inte. Kontrollera att den är rätt inklistrad och inte spärrad.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'Nyckeln saknar behörighet för den här modellen.';
  if (e instanceof Anthropic.RateLimitError) return 'För många förfrågningar just nu. Vänta en stund och försök igen.';
  if (e instanceof Anthropic.APIConnectionError) return 'Ingen kontakt med Claude. Kontrollera internetanslutningen.';
  const msg = String((e && e.message) || '');
  if (/credit balance/i.test(msg)) return 'Det finns inga krediter kvar på API-kontot. Fyll på i Claude-plattformen.';
  if (e && e.status === 529) return 'Claude är överbelastad just nu. Försök igen om en stund.';
  if (e instanceof Anthropic.APIError) return 'Claude svarade med ett fel (' + (e.status || '?') + '). Försök igen senare.';
  return 'Något gick fel: ' + msg.slice(0, 160);
}
