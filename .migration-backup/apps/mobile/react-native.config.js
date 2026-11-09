// Android autolinking is intentionally ENABLED for every native dependency.
//
// History: through Expo SDK 52 this file excluded the IAP + nitro runtime
// packages from Android autolinking (a null Android platform entry per
// package) because Android billing went through Stripe checkout only. The
// Google Play Billing rail now requires the native Play Billing module
// compiled into the Android binary, so those exclusions are gone — the IAP
// module (openiap Play flavor) and its nitro runtime autolink on BOTH
// platforms.
// Contract-tested by src/__tests__/iap-adapter.test.ts.
module.exports = {
  dependencies: {},
};
