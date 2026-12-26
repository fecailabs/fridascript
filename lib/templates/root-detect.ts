import { configHeader, type FridaConfig } from "../config.ts";
import type { TemplateOutput } from "../registry.ts";

const BODY = `
const SU_BINARIES = ['/system/bin/su', '/system/xbin/su', '/sbin/su', '/system/sd/xbin/su', '/vendor/bin/su', '/su/bin/su', '/data/local/xbin/su', '/data/local/bin/su', '/system/app/Superuser.apk'];

const ROOT_PACKAGES = ['com.topjohnwu.magisk', 'com.topjohnwu.magisk.debug', 'eu.chainfire.supersu', 'com.koushikdutta.superuser', 'com.noshufou.android.su', 'com.noshufou.android.su.elite', 'com.thirdparty.superuser', 'com.bitcubate.android.su.unprovided'];

function log(message) {
  console.log('[fridascript][root-detect] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function useClass(className, hook) {
  try {
    hook(Java.use(className));
    log('hooked ' + className);
  } catch (err) {
    logVerbose('class unavailable, skipped: ' + className + ' (' + err + ')');
  }
}

function isSuCommand(text) {
  const tokens = String(text).split(/\\s+/);
  return tokens.some(function (token) {
    return token === 'su' || token.endsWith('/su');
  });
}

function execArgumentsText(args) {
  const parts = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === null || arg === undefined) {
      continue;
    }
    if (typeof arg === 'object' && typeof arg.length === 'number') {
      for (let j = 0; j < arg.length; j++) {
        parts.push(String(arg[j]));
      }
    } else {
      parts.push(String(arg));
    }
  }
  return parts.join(' ');
}

function hookRuntimeExec() {
  useClass('java.lang.Runtime', function (clazz) {
    clazz.exec.overloads.forEach(function (overload) {
      overload.implementation = function () {
        const requested = execArgumentsText(arguments);
        if (isSuCommand(requested)) {
          log('denied su lookup: ' + requested);
          const IOException = Java.use('java.io.IOException');
          throw IOException.$new('permission denied: ' + requested);
        }
        return overload.apply(this, arguments);
      };
    });
  });
}

function hookFileExists() {
  useClass('java.io.File', function (clazz) {
    clazz.exists.implementation = function () {
      const path = String(this.getAbsolutePath());
      if (SU_BINARIES.indexOf(path) !== -1) {
        logVerbose('hid root binary: ' + path);
        return false;
      }
      return this.exists();
    };
  });
}

function hookBuildTags() {
  useClass('android.os.Build', function (clazz) {
    if (String(clazz.TAGS.value) === 'test-keys') {
      clazz.TAGS.value = 'release-keys';
      log('Build.TAGS forced to release-keys');
    } else {
      logVerbose('Build.TAGS already reports ' + clazz.TAGS.value);
    }
  });
}

function hookPackageManager() {
  useClass('android.app.ApplicationPackageManager', function (clazz) {
    clazz.getPackageInfo.overloads.forEach(function (overload) {
      overload.implementation = function () {
        const target = String(arguments[0]);
        if (ROOT_PACKAGES.indexOf(target) !== -1) {
          log('hid root package: ' + target);
          const NotFound = Java.use('android.content.pm.PackageManager$NameNotFoundException');
          throw NotFound.$new(target);
        }
        return overload.apply(this, arguments);
      };
    });
  });
}

function stubRootDetection() {
  Java.perform(function () {
    hookRuntimeExec();
    hookFileExists();
    hookBuildTags();
    hookPackageManager();
    log('root detection stubs active for ' + CONFIG.package);
  });
}

stubRootDetection();
`;

export function buildRootDetect(): TemplateOutput {
  return { name: "root-detect", script: configHeader() + BODY.trimStart() };
}
