import { configHeader, type FridaConfig } from "../config.ts";
import type { TemplateOutput } from "../registry.ts";

const BODY = `
function log(message) {
  console.log('[fridascript][crypto-capture] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function guard(label, hook) {
  try {
    hook();
  } catch (err) {
    logVerbose('hook unavailable, skipped: ' + label + ' (' + err + ')');
  }
}

function toHex(bytes) {
  if (bytes === null || bytes === undefined) {
    return 'null';
  }
  const digits = [];
  for (let i = 0; i < bytes.length; i++) {
    const value = bytes[i] & 0xff;
    digits.push((value >>> 4).toString(16) + (value & 0xf).toString(16));
  }
  return digits.join('');
}

function preview(bytes) {
  const hex = toHex(bytes);
  if (CONFIG.verbose || hex.length <= 128) {
    return hex;
  }
  return hex.slice(0, 128) + '... (' + (hex.length / 2) + ' bytes)';
}

function hookCipher() {
  const Cipher = Java.use('javax.crypto.Cipher');
  const buffered = Cipher.doFinal.overload();
  buffered.implementation = function () {
    const result = buffered.apply(this, arguments);
    log('Cipher.doFinal algorithm=' + this.getAlgorithm() + ' output=' + preview(result));
    return result;
  };
  const withInput = Cipher.doFinal.overload('[B');
  withInput.implementation = function (input) {
    const result = withInput.apply(this, arguments);
    log('Cipher.doFinal algorithm=' + this.getAlgorithm() + ' input=' + preview(input) + ' output=' + preview(result));
    return result;
  };
}

function hookMac() {
  const Mac = Java.use('javax.crypto.Mac');
  const buffered = Mac.doFinal.overload();
  buffered.implementation = function () {
    const result = buffered.apply(this, arguments);
    log('Mac.doFinal algorithm=' + this.getAlgorithm() + ' output=' + preview(result));
    return result;
  };
  const withInput = Mac.doFinal.overload('[B');
  withInput.implementation = function (input) {
    const result = withInput.apply(this, arguments);
    log('Mac.doFinal algorithm=' + this.getAlgorithm() + ' input=' + preview(input) + ' output=' + preview(result));
    return result;
  };
}

function hookSecretKeySpec() {
  const SecretKeySpec = Java.use('javax.crypto.spec.SecretKeySpec');
  const fromBytes = SecretKeySpec.$init.overload('[B', 'java.lang.String');
  fromBytes.implementation = function (key, algorithm) {
    log('SecretKeySpec algorithm=' + algorithm + ' keyBytes=' + key.length);
    this.$init(key, algorithm);
  };
}

function captureCrypto() {
  Java.perform(function () {
    guard('javax.crypto.Cipher', hookCipher);
    guard('javax.crypto.Mac', hookMac);
    guard('javax.crypto.spec.SecretKeySpec', hookSecretKeySpec);
    log('crypto capture active for ' + CONFIG.package);
  });
}

captureCrypto();
`;

export function buildCryptoCapture(): TemplateOutput {
  return { name: "crypto-capture", script: configHeader() + BODY.trimStart() };
}
