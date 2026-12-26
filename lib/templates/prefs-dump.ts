import { configHeader, type FridaConfig } from "../config.ts";
import type { TemplateOutput } from "../registry.ts";

const BODY = `
function log(message) {
  console.log('[fridascript][prefs-dump] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function dumpFile(file) {
  const path = String(file.getAbsolutePath());
  if (path.indexOf('.xml') === -1) {
    logVerbose('skipped non-xml file: ' + path);
    return;
  }
  const BufferedReader = Java.use('java.io.BufferedReader');
  const InputStreamReader = Java.use('java.io.InputStreamReader');
  const FileInputStream = Java.use('java.io.FileInputStream');
  const reader = BufferedReader.$new(InputStreamReader.$new(FileInputStream.$new(file)));
  const lines = [];
  let line = reader.readLine();
  while (line !== null) {
    lines.push(String(line));
    line = reader.readLine();
  }
  reader.close();
  log('--- ' + path + ' ---');
  lines.forEach(function (text) {
    console.log(text);
  });
}

function dumpSharedPrefs() {
  Java.perform(function () {
    const File = Java.use('java.io.File');
    const prefsDir = File.$new('/data/data/' + CONFIG.package + '/shared_prefs');
    const files = prefsDir.listFiles();
    if (files === null) {
      log('no shared_prefs directory found for ' + CONFIG.package + ' (is the app installed on this device?)');
      return;
    }
    log('found ' + files.length + ' preference files for ' + CONFIG.package);
    for (let i = 0; i < files.length; i++) {
      try {
        dumpFile(files[i]);
      } catch (err) {
        logVerbose('failed to read ' + files[i] + ': ' + err);
      }
    }
  });
}

dumpSharedPrefs();
`;

export function buildPrefsDump(): TemplateOutput {
  return { name: "prefs-dump", script: configHeader() + BODY.trimStart() };
}
