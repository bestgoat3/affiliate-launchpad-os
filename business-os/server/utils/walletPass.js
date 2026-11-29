'use strict';

/**
 * Apple Wallet pass for a booked call.
 * Needs an Apple Developer account: a Pass Type ID, its certificate + key, and
 * Apple's WWDR certificate, supplied as base64-encoded PEM in the env vars below.
 */

const fs   = require('fs');
const path = require('path');

const ASSETS = path.join(__dirname, '../assets/wallet');
const pem = (name) => process.env[name] ? Buffer.from(process.env[name], 'base64').toString('utf8') : null;

function walletConfigured() {
  return !!(process.env.APPLE_PASS_TYPE_ID && process.env.APPLE_TEAM_ID &&
    process.env.APPLE_PASS_CERT_B64 && process.env.APPLE_PASS_KEY_B64 && process.env.APPLE_WWDR_CERT_B64);
}

function buildCallPass({ token, firstName, callTime, callMinutes, brand, location, pageUrl }) {
  const { PKPass } = require('passkit-generator');
  const start = new Date(callTime);
  const end   = new Date(start.getTime() + callMinutes * 60000);

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID,
    teamIdentifier: process.env.APPLE_TEAM_ID,
    organizationName: brand,
    description: `Your ${brand} call`,
    logoText: brand,
    serialNumber: `${token}-${start.getTime()}`,
    backgroundColor: 'rgb(12,10,20)',
    foregroundColor: 'rgb(244,242,250)',
    labelColor: 'rgb(61,240,162)',
    // Wallet surfaces the pass on the lock screen around this time
    relevantDate: start.toISOString(),
    expirationDate: new Date(end.getTime() + 24 * 3600 * 1000).toISOString(),
    eventTicket: {
      primaryFields: [{ key: 'who', label: "YOU'RE BOOKED", value: `${firstName}'s call` }],
      secondaryFields: [{
        key: 'when', label: 'WHEN', value: start.toISOString(),
        dateStyle: 'PKDateStyleMedium', timeStyle: 'PKDateStyleShort',
      }],
      auxiliaryFields: [
        { key: 'length', label: 'LENGTH', value: `${callMinutes} min` },
        ...(location ? [{ key: 'where', label: 'WHERE', value: location }] : []),
      ],
      backFields: pageUrl.startsWith('http')
        ? [{ key: 'page', label: 'Your page (watch the video before your call)', value: pageUrl }]
        : [],
    },
  };

  const files = { 'pass.json': Buffer.from(JSON.stringify(passJson)) };
  for (const f of ['icon.png', 'icon@2x.png', 'icon@3x.png']) {
    files[f] = fs.readFileSync(path.join(ASSETS, f));
  }

  const pass = new PKPass(files, {
    wwdr: pem('APPLE_WWDR_CERT_B64'),
    signerCert: pem('APPLE_PASS_CERT_B64'),
    signerKey: pem('APPLE_PASS_KEY_B64'),
    signerKeyPassphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
  });
  return pass.getAsBuffer();
}

module.exports = { walletConfigured, buildCallPass };
