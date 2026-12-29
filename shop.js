// Sign-in and buying on this website. Google says who it is, our server asks Dodo Payments what was bought.
// The app asks the same server, so whoever buys here only signs in there with the same Google account.
const shop = {
  open: fetch('app.json').then(r => r.json()),   // names the server and our Google client; without "web" nobody can buy here

  // Who is signed in here. The server checks the pass itself, this is only for the words on the page.
  me() {
    try {
      const who = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(localStorage.pass.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
      return who.exp > Date.now() / 1000 ? who : null;
    } catch { return null; }
  },

  async ask(what, body = {}) {
    const { service } = await this.open, headers = { 'content-type': 'application/json' }, held = localStorage.pass;
    if (held) headers.authorization = 'Bearer ' + held;
    const r = await fetch(service + '/api/' + what, { method: 'POST', headers, body: JSON.stringify(body) }).catch(() => { throw Error('No connection. Check your internet and try again.'); });
    const reply = await r.json().catch(() => ({}));
    const same = held === localStorage.pass;   // else signed out or in again meanwhile, so this answer is about somebody else
    if (r.status === 401 && what !== 'login' && same) delete localStorage.pass;
    if (!r.ok) throw Error(reply.error || 'The server did not answer. Try again in a minute.');
    if (reply.pass && same) localStorage.pass = reply.pass;
    return reply;
  },

  // Off to Google. It sends the visitor back to signin.html with a code that is worth nothing without the verifier kept here.
  async enter(buy) {
    const { web } = await this.open, url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const verifier = url(crypto.getRandomValues(new Uint8Array(48))), state = url(crypto.getRandomValues(new Uint8Array(18)));
    sessionStorage.going = JSON.stringify({ verifier, state, buy });
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      response_type: 'code', scope: 'openid email', prompt: 'select_account', client_id: web, redirect_uri: new URL('signin.html', location).href,
      code_challenge_method: 'S256', code_challenge: url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))), state,
    }));
  },

  // Google first when nobody is signed in, then the payment page. True when everything is paid for already.
  async buy() {
    if (!this.me()) return this.enter(true);
    let to;
    try { to = await this.ask('checkout'); } catch (e) { if (this.me()) throw e; return this.enter(true); }   // the pass is no longer good
    if (!to.url) return true;
    if (!to.url.startsWith('https://')) throw Error('The payment page did not open. Try again in a minute.');
    sessionStorage.paying = 1;   // tells thanks.html that the purchase began here and not in the app
    location.assign(to.url);
  },
};
