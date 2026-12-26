import { configHeader, type FridaConfig } from "../config.ts";
import type { TemplateOutput } from "../registry.ts";

const ANDROID_BODY = `
function log(message) {
  console.log('[fridascript][pinning-bypass] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function useClass(className, hook) {
  Java.perform(function () {
    try {
      hook(Java.use(className));
      log('hooked ' + className);
    } catch (err) {
      logVerbose('class unavailable, skipped: ' + className + ' (' + err + ')');
    }
  });
}

function trustedChainList(chain) {
  const ArrayList = Java.use('java.util.ArrayList');
  const Arrays = Java.use('java.util.Arrays');
  const list = ArrayList.$new();
  if (chain !== null) {
    const asList = Arrays.asList(chain);
    for (let i = 0; i < asList.size(); i++) {
      list.add(asList.get(i));
    }
  }
  return list;
}

function registerPermissiveTrustManager() {
  const X509TrustManager = Java.use('javax.net.ssl.X509TrustManager');
  const PermissiveTrustManager = Java.registerClass({
    name: 'labs.fecai.fridascript.PermissiveTrustManager',
    implements: [X509TrustManager],
    methods: {
      checkClientTrusted: function (chain, authType) {},
      checkServerTrusted: function (chain, authType) {},
      getAcceptedIssuers: function () {
        return [];
      }
    }
  });
  return PermissiveTrustManager.$new();
}

function registerPermissiveHostnameVerifier() {
  const HostnameVerifier = Java.use('javax.net.ssl.HostnameVerifier');
  const PermissiveHostnameVerifier = Java.registerClass({
    name: 'labs.fecai.fridascript.PermissiveHostnameVerifier',
    implements: [HostnameVerifier],
    methods: {
      verify: function (hostname, session) {
        logVerbose('hostname verify forced to true: ' + hostname);
        return true;
      }
    }
  });
  return PermissiveHostnameVerifier.$new();
}

function bypassCertificatePinner() {
  useClass('okhttp3.CertificatePinner', function (clazz) {
    clazz.check.overloads.forEach(function (overload) {
      overload.implementation = function () {
        log('okhttp3 CertificatePinner.check bypassed for ' + arguments[0]);
      };
    });
  });
}

function bypassTrustManagerImpl() {
  useClass('com.android.org.conscrypt.TrustManagerImpl', function (clazz) {
    clazz.checkServerTrusted.overloads.forEach(function (overload) {
      overload.implementation = function () {
        log('TrustManagerImpl.checkServerTrusted bypassed for ' + CONFIG.package);
        return trustedChainList(arguments[0]);
      };
    });
  });
}

function bypassSslContext(trustManager) {
  useClass('javax.net.ssl.SSLContext', function (clazz) {
    clazz.init.overload('[Ljavax.net.ssl.KeyManager;', '[Ljavax.net.ssl.TrustManager;', 'java.security.SecureRandom').implementation = function (keyManagers, trustManagers, secureRandom) {
      logVerbose('SSLContext.init forced to the permissive TrustManager');
      this.init(keyManagers, [trustManager], secureRandom);
    };
  });
}

function bypassHttpsURLConnection(hostnameVerifier) {
  useClass('javax.net.ssl.HttpsURLConnection', function (clazz) {
    clazz.setDefaultHostnameVerifier.implementation = function (verifier) {
      logVerbose('HttpsURLConnection.setDefaultHostnameVerifier forced permissive');
      this.setDefaultHostnameVerifier(hostnameVerifier);
    };
    clazz.setHostnameVerifier.implementation = function (verifier) {
      logVerbose('HttpsURLConnection.setHostnameVerifier forced permissive');
      this.setHostnameVerifier(hostnameVerifier);
    };
  });
}

function bypassAndroid() {
  Java.perform(function () {
    const trustManager = registerPermissiveTrustManager();
    const hostnameVerifier = registerPermissiveHostnameVerifier();
    bypassCertificatePinner();
    bypassTrustManagerImpl();
    bypassSslContext(trustManager);
    bypassHttpsURLConnection(hostnameVerifier);
    log('certificate pinning bypass active for ' + CONFIG.package);
  });
}

bypassAndroid();
`;

const IOS_BODY = `
function log(message) {
  console.log('[fridascript][pinning-bypass] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function findExport(name) {
  if (typeof Module.findGlobalExportByName === 'function') {
    return Module.findGlobalExportByName(name);
  }
  return Module.findExportByName(null, name);
}

function successValue(name) {
  if (name === 'SecTrustEvaluateWithError') {
    return 1;
  }
  return 0;
}

function bypassIos() {
  const targets = ['SecTrustEvaluate', 'SecTrustEvaluateWithError'];
  targets.forEach(function (name) {
    const pointer = findExport(name);
    if (pointer === null) {
      logVerbose('export not found: ' + name);
      return;
    }
    Interceptor.attach(pointer, {
      onLeave: function (retval) {
        log(name + ' forced to success for ' + CONFIG.package);
        retval.replace(successValue(name));
      }
    });
  });
  log('certificate pinning bypass active for ' + CONFIG.package);
}

bypassIos();
`;

export function buildPinningBypass(config: FridaConfig): TemplateOutput {
  const body = config.platform === "android" ? ANDROID_BODY : IOS_BODY;
  return { name: "pinning-bypass", script: configHeader() + body.trimStart() };
}
