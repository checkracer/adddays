/* AddDays — auth via Runner ID Clerk (satellite, vanilla hotload).
   SSO with the runner ecosystem; AddDays stores its own profile + score
   history in its own D1 (auth uses only the public JWKS — no secret key). */
window.ADDAUTH = (function () {
  'use strict';
  var PK = 'pk_live_Y2xlcmsucnVubmVyaWQucnVuJA';     // Runner ID public key
  var SIGNIN = 'https://accounts.runnerid.run/sign-in';
  var SIGNUP = 'https://accounts.runnerid.run/sign-up';
  var clerk = null, loadP = null, subs = [];

  function L() { return (window.I18N && window.I18N[window.APP_LANG || 'th']) || {}; }

  function load() {
    if (clerk) return Promise.resolve(clerk);
    if (loadP) return loadP;
    loadP = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.async = true; s.crossOrigin = 'anonymous';
      s.setAttribute('data-clerk-publishable-key', PK);
      s.setAttribute('data-clerk-domain', location.hostname);   // satellite
      s.src = 'https://clerk.runnerid.run/npm/@clerk/clerk-js@5/dist/clerk.browser.js';
      s.onload = function () {
        if (!window.Clerk || typeof window.Clerk.load !== 'function') { reject(new Error('Clerk not ready')); return; }
        window.Clerk.load({ isSatellite: true, signInUrl: SIGNIN, signUpUrl: SIGNUP })
          .then(function () {
            clerk = window.Clerk;
            if (clerk.addListener) clerk.addListener(function () { notify(); });
            resolve(clerk);
          }).catch(reject);
      };
      s.onerror = function () { reject(new Error('Clerk failed to load')); };
      document.head.appendChild(s);
    });
    return loadP;
  }

  function state() { return { signedIn: !!(clerk && clerk.user), user: clerk && clerk.user }; }
  function notify() { updateNav(); subs.forEach(function (fn) { try { fn(state()); } catch (e) {} }); }
  function subscribe(fn) { subs.push(fn); }

  function isSignedIn() { return !!(clerk && clerk.user); }
  function getUser() { return clerk && clerk.user; }

  function getToken() {
    return load().then(function (c) {
      if (!c.session) throw new Error('Not signed in');
      return c.session.getToken();
    });
  }

  // Authenticated fetch to AddDays' own backend.
  function api(path, opts) {
    opts = opts || {};
    return getToken().then(function (t) {
      var headers = Object.assign({ 'Authorization': 'Bearer ' + t }, opts.headers || {});
      if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
      return fetch(path, { method: opts.method || 'GET', headers: headers, body: opts.body }).then(function (r) {
        return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status)); return d; });
      });
    });
  }

  function signIn() {
    load().then(function (c) {
      if (c.redirectToSignIn) c.redirectToSignIn({ redirectUrl: location.href });
      else location.href = SIGNIN + '?redirect_url=' + encodeURIComponent(location.href);
    }).catch(function () { location.href = SIGNIN + '?redirect_url=' + encodeURIComponent(location.href); });
  }
  function signOut() {
    if (!clerk) return;
    clerk.signOut().then(function () { notify(); });
  }

  // ---- nav auth slot ----
  function initials(u) {
    var n = (u && (u.firstName || (u.primaryEmailAddress && u.primaryEmailAddress.emailAddress))) || '?';
    return n.charAt(0).toUpperCase();
  }
  function updateNav() {
    var slot = document.getElementById('auth-slot');
    if (!slot) return;
    var x = L();
    if (isSignedIn()) {
      var u = getUser();
      var name = (u && u.firstName) || (u && u.primaryEmailAddress && u.primaryEmailAddress.emailAddress) || (x.auth_account || 'Account');
      slot.innerHTML = '<button class="auth-chip" type="button" aria-label="' + (x.auth_account || 'My account') + '">' +
        '<span class="auth-av">' + initials(u) + '</span><span class="auth-nm">' + esc(name) + '</span></button>';
      slot.querySelector('.auth-chip').onclick = function () { window.dispatchEvent(new CustomEvent('adddays-open-profile')); };
    } else {
      slot.innerHTML = '<button class="auth-signin" type="button">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/></svg>' +
        '<span>' + (x.auth_signin || 'Sign in') + '</span></button>';
      slot.querySelector('.auth-signin').onclick = signIn;
    }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // Silent session check on load → update nav if already signed in.
  window.addEventListener('load', function () {
    updateNav();
    load().then(function () { notify(); }).catch(function () { /* satellite/domain not ready — site still works */ });
  });

  return { load: load, signIn: signIn, signOut: signOut, getToken: getToken, api: api,
    subscribe: subscribe, isSignedIn: isSignedIn, getUser: getUser, updateNav: updateNav };
})();
