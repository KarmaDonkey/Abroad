/*
  Familjeappar OneDrive module (first used by Abroad).

  Sign-in with a personal Microsoft account (OAuth 2.0 + PKCE, no server, no
  secret) and Microsoft Graph, following the patterns in Ledger and the
  association bookkeeping app:
  - the Client ID is a public identifier of the app registration, not a secret;
  - web-page apps get a 24-hour sign-in, so an expired sign-in is renewed with
    a silent redirect (prompt=none) at most once per 10 minutes;
  - the app registration's own app folder (OneDrive: Apps/<registration name>)
    holds familjeappar.json. Every family app that uses the same registration
    sees the same file, so something set up in one app (the Claude key, the
    family's addresses) is there in the next one after signing in.
*/

export const AUTHORITY = 'https://login.microsoftonline.com/consumers';
// .All is needed to write in a folder someone else has shared with you.
export const SCOPES = 'Files.ReadWrite.All offline_access User.Read';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const FAMILY_FILE = 'familjeappar.json';

export function createOneDrive(opts) {
  const storeKey = opts.storeKey;           // localStorage key for this app's connection
  const sessionPrefix = opts.sessionPrefix; // sessionStorage prefix for the PKCE round trip
  const redirectUri = opts.redirectUri || (location.origin + location.pathname);
  // "Inte min dator": the connection is kept in sessionStorage (dies with the
  // tab) and the refresh token only in memory, never in the browser's storage.
  const storage = opts.storage || localStorage;
  const keepToken = opts.keepToken !== false;

  const cfg = Object.assign({ clientId: null, refreshToken: null, account: null, accountId: null, signInExpired: false }, readCfg());
  const rt = { accessToken: null, expiry: 0, lastError: null };

  function readCfg() { try { return JSON.parse(storage.getItem(storeKey)) || {}; } catch (e) { return {}; } }
  function saveCfg() {
    const out = Object.assign({}, cfg);
    if (!keepToken) delete out.refreshToken;
    try { storage.setItem(storeKey, JSON.stringify(out)); } catch (e) { /* ignore */ }
  }

  function b64url(buf) {
    const bytes = new Uint8Array(buf); let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randomString(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a.buffer).slice(0, n); }

  const SILENT_KEY = storeKey + '.silentAt';
  function lastSilent() { try { return Number(storage.getItem(SILENT_KEY)) || 0; } catch (e) { return 0; } }

  async function startLogin(o) {
    if (!cfg.clientId) throw new Error('no_client_id');
    const silent = !!(o && o.silent);
    if (silent) { try { storage.setItem(SILENT_KEY, String(Date.now())); } catch (e) { /* ignore */ } }
    const verifier = randomString(64);
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const state = randomString(24);
    sessionStorage.setItem(sessionPrefix + 'pkce', verifier);
    sessionStorage.setItem(sessionPrefix + 'state', state);
    const p = new URLSearchParams({
      client_id: cfg.clientId, response_type: 'code', redirect_uri: redirectUri, response_mode: 'query',
      scope: SCOPES, code_challenge: challenge, code_challenge_method: 'S256', state: state
    });
    if (cfg.account && cfg.account.indexOf('@') > 0 && !(o && o.chooseAccount)) p.set('login_hint', cfg.account);
    if (silent) p.set('prompt', 'none');
    else if (o && o.chooseAccount) p.set('prompt', 'select_account'); // a shared computer may remember someone else
    location.assign(AUTHORITY + '/oauth2/v2.0/authorize?' + p.toString());
  }

  async function tokenRequest(params) {
    const res = await fetch(AUTHORITY + '/oauth2/v2.0/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(Object.assign({ client_id: cfg.clientId, scope: SCOPES }, params)).toString()
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(json.error || 'token_error'); e.code = json.error; e.description = json.error_description; throw e; }
    rt.accessToken = json.access_token;
    rt.expiry = Date.now() + (json.expires_in ? json.expires_in * 1000 : 0) - 60000;
    if (json.refresh_token) { cfg.refreshToken = json.refresh_token; cfg.signInExpired = false; }
    saveCfg();
  }

  // Returns null when there was nothing to handle, otherwise { ok } or { error }.
  async function handleRedirect() {
    const url = new URL(location.href);
    const code = url.searchParams.get('code');
    const err = url.searchParams.get('error');
    if (!code && !err) return null;
    const returned = url.searchParams.get('state');
    ['code', 'state', 'session_state', 'error', 'error_description', 'error_uri'].forEach((k) => url.searchParams.delete(k));
    const qs = url.searchParams.toString();
    history.replaceState({}, document.title, url.pathname + (qs ? '?' + qs : '') + url.hash);
    const expected = sessionStorage.getItem(sessionPrefix + 'state');
    const verifier = sessionStorage.getItem(sessionPrefix + 'pkce');
    sessionStorage.removeItem(sessionPrefix + 'state'); sessionStorage.removeItem(sessionPrefix + 'pkce');
    if (err) {
      const wasSilent = Date.now() - lastSilent() < 120000;
      if (wasSilent && /login_required|interaction_required|consent_required|account_selection_required/.test(err)) {
        cfg.signInExpired = true; saveCfg(); return { error: 'expired', silent: true };
      }
      return { error: err };
    }
    if (!verifier || returned !== expected) return { error: 'state_mismatch' };
    try {
      await tokenRequest({ code: code, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier });
      await loadMe();
      return { ok: true };
    } catch (e) { return { error: e.code || 'network', description: e.description }; }
  }

  async function token() {
    if (rt.accessToken && Date.now() < rt.expiry) return rt.accessToken;
    if (!cfg.refreshToken || !cfg.clientId) return null;
    try {
      await tokenRequest({ refresh_token: cfg.refreshToken, grant_type: 'refresh_token' });
      return rt.accessToken;
    } catch (e) {
      rt.lastError = e.code || 'network';
      if (e.code === 'invalid_grant' || e.code === 'interaction_required') {
        cfg.refreshToken = null; rt.accessToken = null; cfg.signInExpired = true; saveCfg();
      }
      return null;
    }
  }

  // At start only: renew an expired sign-in quietly, at most once per 10 minutes.
  // o.afterReload: the token was only in memory ("Inte min dator"), so after a
  // reload try quietly while Microsoft still knows the person. A failed try
  // sets signInExpired, and then the person signs in by hand.
  function maybeSilentSignIn(o) {
    const afterReload = !!(o && o.afterReload);
    if (!cfg.clientId || cfg.refreshToken) return false;
    if (afterReload ? (!cfg.account || cfg.signInExpired) : !cfg.signInExpired) return false;
    if (navigator.onLine === false || Date.now() - lastSilent() < (afterReload ? 3000 : 600000)) return false;
    startLogin({ silent: true });
    return true;
  }

  async function graph(path, o) {
    o = o || {};
    const t = await token();
    if (!t) { const e = new Error('not_signed_in'); e.status = 401; throw e; }
    const headers = Object.assign({}, o.headers || {}, { Authorization: 'Bearer ' + t });
    const res = await fetch(path.indexOf('https://') === 0 ? path : GRAPH + path, Object.assign({}, o, { headers: headers }));
    if (!res.ok && !(o.allow || []).includes(res.status)) {
      const e = new Error('graph_' + res.status); e.status = res.status; throw e;
    }
    return res;
  }

  async function loadMe() {
    const res = await graph('/me');
    const me = await res.json();
    cfg.account = me.mail || me.userPrincipalName || cfg.account;
    cfg.accountId = me.id || cfg.accountId;
    cfg.displayName = me.displayName || cfg.displayName || '';
    saveCfg();
    return me;
  }

  function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }
  function itemPath(ref, rel) { return '/drives/' + ref.driveId + '/items/' + ref.id + (rel ? ':/' + encPath(rel) + ':' : ''); }

  // The family apps keep their folders in FamilyApps (as Ledger does). Older
  // setups have them at the top of OneDrive; both are found.
  const APPS_FOLDER = 'FamilyApps';

  async function ownFolderAt(path) {
    const res = await graph('/me/drive/root:/' + encPath(path), { allow: [404] });
    if (!res.ok) return null;
    const j = await res.json();
    return j.folder ? { driveId: j.parentReference.driveId, id: j.id, mode: 'own', inApps: path.indexOf(APPS_FOLDER + '/') === 0 } : null;
  }
  async function createChild(parent, name) {
    const res = await graph(parent ? '/drives/' + parent.driveId + '/items/' + parent.id + '/children' : '/me/drive/root/children', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }), allow: [409]
    });
    if (res.status === 409) return null; // made in the meantime by another device
    const j = await res.json();
    return { driveId: j.parentReference.driveId, id: j.id, mode: 'own' };
  }
  async function appsFolder() {
    return (await ownFolderAt(APPS_FOLDER)) || (await createChild(null, APPS_FOLDER)) || (await ownFolderAt(APPS_FOLDER));
  }

  // One of my own folders, by name: FamilyApps/<name>, then <name> at the top.
  // Created in FamilyApps only if asked to. Folders others share are never
  // looked up by name: Microsoft has retired that lookup (sharedWithMe), so
  // they are opened by id from an invitation link instead (openFolder).
  async function findFolder(name, o) {
    o = o || {};
    const found = (await ownFolderAt(APPS_FOLDER + '/' + name)) || (await ownFolderAt(name));
    if (found || !o.create) return found;
    const apps = await appsFolder();
    const made = await createChild(apps, name);
    if (made) { made.inApps = true; return made; }
    return ownFolderAt(APPS_FOLDER + '/' + name);
  }

  let myDrive = null;
  async function myDriveId() {
    if (myDrive) return myDrive;
    const res = await graph('/me/drive');
    myDrive = (await res.json()).id;
    return myDrive;
  }

  // A folder from an invitation link. The ids are not a login: the folder only
  // opens for accounts it has been shared with. Throws 'no_access' otherwise.
  async function openFolder(ptr) {
    const res = await graph('/drives/' + encodeURIComponent(ptr.driveId) + '/items/' + encodeURIComponent(ptr.id), { allow: [401, 403, 404] });
    if (!res.ok) { const e = new Error('no_access'); e.code = 'no_access'; e.status = res.status; throw e; }
    const j = await res.json();
    if (!j.folder) { const e = new Error('no_access'); e.code = 'no_access'; throw e; }
    const own = (await myDriveId()) === ptr.driveId;
    const who = (j.createdBy && j.createdBy.user) || {};
    return { driveId: ptr.driveId, id: ptr.id, mode: own ? 'own' : 'shared', owner: own ? '' : String(who.displayName || who.email || ''), name: j.name };
  }

  // Moves one of my folders into FamilyApps. Its id stays the same, so sync,
  // sharing and invitation links carry on unchanged.
  async function moveIntoApps(ref) {
    const apps = await appsFolder();
    const res = await graph('/drives/' + ref.driveId + '/items/' + ref.id, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentReference: { id: apps.id } }), allow: [409]
    });
    return res.ok;
  }

  // The item's eTag comes with its metadata, so a later if-match compares like with like.
  async function readJson(ref, rel) {
    const meta = await graph(itemPath(ref, rel), { allow: [404] });
    if (meta.status === 404) return { data: null, etag: null };
    const m = await meta.json();
    const url = m['@microsoft.graph.downloadUrl'];
    const res = url ? await fetch(url, { cache: 'no-store' }) : await graph(itemPath(ref, rel) + '/content');
    if (!res.ok) { const e = new Error('graph_' + res.status); e.status = res.status; throw e; }
    return { data: await res.json().catch(() => null), etag: m.eTag || null };
  }
  // Returns { conflict: true } when someone else saved since etag.
  async function writeJson(ref, rel, data, etag) {
    const headers = { 'Content-Type': 'application/json' };
    if (etag) headers['if-match'] = etag;
    const res = await graph(itemPath(ref, rel) + '/content', { method: 'PUT', headers: headers, body: JSON.stringify(data), allow: [412] });
    if (res.status === 412) return { conflict: true };
    const j = await res.json().catch(() => ({}));
    return { conflict: false, etag: j.eTag || null };
  }

  async function listChildren(ref, rel) {
    const res = await graph(itemPath(ref, rel) + '/children?$top=200', { allow: [404] });
    if (res.status === 404) return [];
    return ((await res.json()).value || []);
  }

  // Small files in one PUT; bigger ones through an upload session.
  // o.replace: write over a file with the same name instead of adding "name 1".
  async function uploadFile(ref, rel, blob, contentType, o) {
    const behavior = o && o.replace ? 'replace' : 'rename';
    if (blob.size <= 4000000) {
      const res = await graph(itemPath(ref, rel) + '/content?@microsoft.graph.conflictBehavior=' + behavior, {
        method: 'PUT', headers: { 'Content-Type': contentType || 'application/octet-stream' }, body: blob
      });
      return res.json();
    }
    const s = await graph(itemPath(ref, rel) + '/createUploadSession', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': behavior } })
    });
    const url = (await s.json()).uploadUrl;
    const chunk = 327680 * 10;
    let last = null;
    for (let start = 0; start < blob.size; start += chunk) {
      const end = Math.min(start + chunk, blob.size);
      const r = await fetch(url, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + start + '-' + (end - 1) + '/' + blob.size }, body: blob.slice(start, end) });
      if (!r.ok && r.status !== 202) throw new Error('upload_' + r.status);
      last = r;
    }
    return last.json();
  }

  async function downloadBlob(driveId, itemId) {
    const res = await graph('/drives/' + driveId + '/items/' + itemId + '/content');
    return res.blob();
  }
  async function deleteItem(driveId, itemId) {
    await graph('/drives/' + driveId + '/items/' + itemId, { method: 'DELETE', allow: [404] });
  }

  // role 'write' for the family folder, 'read' when sharing your own folder.
  async function invite(ref, email, message, role) {
    await graph(itemPath(ref) + '/invite', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipients: [{ email: email }], message: message, requireSignIn: true, sendInvitation: true, roles: [role || 'write'] })
    });
  }
  async function permissions(ref) {
    const res = await graph(itemPath(ref) + '/permissions');
    return ((await res.json()).value || []).map((p) => {
      const u = (p.grantedToV2 && p.grantedToV2.user) || (p.grantedTo && p.grantedTo.user) || null;
      return { id: p.id, roles: p.roles || [], name: u ? (u.displayName || u.email || '') : '', email: (u && u.email) || (p.invitation && p.invitation.email) || '', pending: !u };
    }).filter((p) => p.roles.indexOf('owner') < 0);
  }
  async function removePermission(ref, permId) {
    await graph(itemPath(ref) + '/permissions/' + permId, { method: 'DELETE', allow: [404] });
  }

  // ---- familjeappar.json in the registration's app folder ----
  let familyQueue = Promise.resolve();
  async function readFamily() {
    const res = await graph('/me/drive/special/approot:/' + FAMILY_FILE + ':/content', { allow: [404] });
    if (res.status === 404) return {};
    return res.json().catch(() => ({}));
  }
  // Read-modify-write, one at a time, so two quick changes do not overwrite each other.
  function updateFamily(change) {
    const step = familyQueue.then(async () => {
      const now = await readFamily();
      const next = change(Object.assign({}, now)) || now;
      next.updatedAt = Date.now();
      await graph('/me/drive/special/approot:/' + FAMILY_FILE + ':/content', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next)
      });
      return next;
    });
    familyQueue = step.catch(() => {});
    return step;
  }

  function disconnect() {
    cfg.refreshToken = null; cfg.account = null; cfg.accountId = null; cfg.displayName = ''; cfg.signInExpired = false;
    cfg.familyRef = null; cfg.personalRef = null; cfg.peopleRefs = []; cfg.pendingFamily = null; cfg.hadShared = false;
    myDrive = null;
    rt.accessToken = null; saveCfg();
  }
  // Forgets everything, in memory too ("Inte min dator").
  function forgetAll() {
    Object.keys(cfg).forEach((k) => { if (k !== 'clientId') delete cfg[k]; });
    rt.accessToken = null; myDrive = null;
    try { storage.removeItem(storeKey); storage.removeItem(SILENT_KEY); } catch (e) { /* ignore */ }
  }

  return {
    cfg: cfg, saveCfg: saveCfg, lastError: () => rt.lastError,
    setClientId(id) { cfg.clientId = id; saveCfg(); },
    isConnected: () => !!cfg.refreshToken,
    startLogin, handleRedirect, token, maybeSilentSignIn, graph, loadMe,
    findFolder, readJson, writeJson, listChildren, uploadFile, downloadBlob, deleteItem,
    invite, permissions, removePermission, readFamily, updateFamily, disconnect, forgetAll, itemPath, openFolder, moveIntoApps, myDriveId
  };
}

// Accepts a bare Client ID, Ledger's setup link, or any text with one in it.
// Signs out of Microsoft in this browser and comes back to the app.
export function logoutUrl(back) {
  return AUTHORITY + '/oauth2/v2.0/logout?post_logout_redirect_uri=' + encodeURIComponent(back);
}

export function clientIdFromText(text) {
  const m = String(text || '').match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);
  return m ? m[0].toLowerCase() : null;
}

// Short Swedish text for the errors people can act on.
export function signInErrorText(code, description) {
  const t = String(code || '') + ' ' + String(description || '');
  if (/AADSTS50011|redirect_uri/i.test(t)) return 'Microsoft känner inte igen Abroads adress. Adressen behöver läggas till i app-registreringen (Authentication → Single-page application).';
  if (/AADSTS700016|unauthorized_client|AADSTS50194|userAudience/i.test(t)) return 'App-registreringen tar inte emot den här sortens konto, eller så är Client ID fel.';
  if (/access_denied|AADSTS65004/i.test(t)) return 'Inloggningen avbröts, eller så godkändes inte behörigheterna. Försök igen och välj Godkänn.';
  if (/state_mismatch/.test(t)) return 'Inloggningen kunde inte slutföras. Försök igen.';
  if (/network/.test(t)) return 'Ingen kontakt med Microsoft. Kontrollera internetanslutningen.';
  return 'Inloggningen misslyckades (' + String(code || 'okänt fel') + ').';
}
