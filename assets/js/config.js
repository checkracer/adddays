/* AddDays — runtime config (loaded before engine.js).
   ONE site, two assessment modes the user picks on the home page:
   - 'longevity' → Longevity Score (health & habits only)
   - 'life'      → Life Score (Longevity + accident/external-cause risk)
   The engine drops the "Safety & accidents" section + pillar when accidentEnabled is false.
   Changing mode persists to localStorage; the page reloads so the engine re-reads it. */
window.ADDAYS_CONFIG = (function () {
  var KEY = 'adddays_mode';
  var mode = 'longevity';
  try { var s = localStorage.getItem(KEY); if (s === 'life' || s === 'longevity') mode = s; } catch (e) {}
  // back-compat: the old adddays-v2 host still defaults to Life Score
  try { if (s == null && /adddays-v2/i.test(location.hostname)) mode = 'life'; } catch (e) {}
  return {
    mode: mode,
    accidentEnabled: mode === 'life',
    setMode: function (m) { if (m !== 'life' && m !== 'longevity') return; try { localStorage.setItem(KEY, m); } catch (e) {} },
    // Web Push VAPID public key (safe to embed; the matching private key is a Worker secret).
    vapidPublic: 'BPz1EwtI-j6rsxRRjk8cGXwkuDv5Ok_ztn2sRXIGKi4YvOJqYjX5bRiCIYpnDGN9OloVYK5fpG45UDx0wh4B05c'
  };
})();
