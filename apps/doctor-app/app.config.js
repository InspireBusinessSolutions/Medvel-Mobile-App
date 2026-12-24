/**
 * Build-time checks on top of app.json.
 *
 * Android and iOS release builds refuse plain http:// connections. The API
 * address must therefore use https for production. Plain http is allowed, on
 * purpose, only in non-production builds pointed at a test server (e.g. the API
 * on a computer in the same Wi-Fi): then cleartext traffic is enabled for that
 * build and the app knows it (extra.allowHttp).
 *
 * Urgent alerts (critical results):
 * - Android needs Firebase's google-services.json for com.medvel.doctor at the
 *   project root (not committed), or GOOGLE_SERVICES_JSON pointing at it.
 *   Without it the app works, but alerts show only inside the app.
 * - iPhone: IOS_CRITICAL_ALERTS=1 asks for critical alerts, which sound on
 *   silent and in Focus. Set it only after Apple has approved that entitlement
 *   for com.medvel.doctor: a build with it is refused otherwise.
 */
const fs = require('fs');
const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim();
const PROFILE = process.env.EAS_BUILD_PROFILE ?? '';
const isHttp = /^http:\/\//i.test(API_URL);

function withAlerts(base) {
  const file = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  const criticalAlerts = process.env.IOS_CRITICAL_ALERTS === '1';
  return {
    ...base,
    android: { ...base.android, ...(fs.existsSync(file) ? { googleServicesFile: file } : {}) },
    ios: { ...base.ios, entitlements: { ...base.ios?.entitlements, ...(criticalAlerts ? { 'com.apple.developer.usernotifications.critical-alerts': true } : {}) } },
    extra: { ...base.extra, criticalAlerts },
  };
}

module.exports = ({ config: base }) => {
  const config = withAlerts(base);
  if (isHttp && PROFILE === 'production') {
    throw new Error(
      `EXPO_PUBLIC_API_URL is "${API_URL}". Production builds need an https:// API address: phones block plain http in release builds.`,
    );
  }
  if (!isHttp) return { ...config, extra: { ...config.extra, allowHttp: false } };
  return {
    ...config,
    extra: { ...config.extra, allowHttp: true },
    ios: {
      ...config.ios,
      infoPlist: { ...config.ios?.infoPlist, NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } },
    },
    plugins: [...(config.plugins ?? []), './plugins/withAndroidCleartextForTestServer.js'],
  };
};
