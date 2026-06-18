/* AddDays — runtime config (loaded before engine.js).
   Two versions from ONE codebase, switched by host:
   - V1 (longevity only)            → adddays.com / adddays.pages.dev
   - V2 (longevity + accident risk) → adddays-v2.pages.dev  (or ?v2 for local testing)
   The engine drops the "Safety & accidents" section + pillar when accidentEnabled is false. */
window.ADDAYS_CONFIG = {
  accidentEnabled: /adddays-v2/i.test(location.hostname) || /[?&]v2(\b|=)/.test(location.search),
  version: (/adddays-v2/i.test(location.hostname) || /[?&]v2(\b|=)/.test(location.search)) ? 'V2' : 'V1'
};
