import { configHeader, type FridaConfig } from "../config.ts";
import type { TemplateOutput } from "../registry.ts";

const BODY = `
function log(message) {
  console.log('[fridascript][method-trace] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function matchesPattern(name) {
  return CONFIG.classes.some(function (pattern) {
    if (pattern.endsWith('*')) {
      return name.indexOf(pattern.slice(0, -1)) === 0;
    }
    return name === pattern;
  });
}

function summarize(value) {
  if (value === null || value === undefined) {
    return String(value);
  }
  let text;
  try {
    text = String(value);
  } catch (err) {
    return '<unprintable>';
  }
  if (text.length > 64) {
    return text.slice(0, 64) + '...';
  }
  return text;
}

function argsSummary(args) {
  const parts = [];
  for (let i = 0; i < args.length; i++) {
    parts.push(summarize(args[i]));
  }
  return parts.join(', ');
}

function hookClass(className) {
  const clazz = Java.use(className);
  const methods = clazz.class.getDeclaredMethods();
  const handled = {};
  for (let i = 0; i < methods.length; i++) {
    const methodName = String(methods[i].getName());
    if (handled[methodName]) {
      continue;
    }
    handled[methodName] = true;
    try {
      clazz[methodName].overloads.forEach(function (overload) {
        overload.implementation = function () {
          log('enter ' + className + '.' + methodName + '(' + argsSummary(arguments) + ')');
          const result = overload.apply(this, arguments);
          logVerbose('exit ' + className + '.' + methodName + ' -> ' + summarize(result));
          return result;
        };
      });
    } catch (err) {
      logVerbose('skip method ' + className + '.' + methodName + ': ' + err);
    }
  }
}

function traceConfiguredClasses() {
  Java.perform(function () {
    if (CONFIG.classes.length === 0) {
      log('no class patterns configured, nothing to trace');
      return;
    }
    const matched = {};
    Java.enumerateLoadedClasses({
      onMatch: function (name) {
        if (matchesPattern(name)) {
          matched[name] = true;
        }
      },
      onComplete: function () {
        const names = Object.keys(matched).sort();
        log('tracing ' + names.length + ' loaded classes for ' + CONFIG.package);
        names.forEach(function (name) {
          try {
            hookClass(name);
            logVerbose('instrumented ' + name);
          } catch (err) {
            logVerbose('skip class ' + name + ': ' + err);
          }
        });
      }
    });
  });
}

traceConfiguredClasses();
`;

export function buildMethodTrace(): TemplateOutput {
  return { name: "method-trace", script: configHeader() + BODY.trimStart() };
}
