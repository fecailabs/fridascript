import type { FridaConfig, Platform } from "./config.ts";
import { buildCryptoCapture } from "./templates/crypto-capture.ts";
import { buildMethodTrace } from "./templates/method-trace.ts";
import { buildPinningBypass } from "./templates/pinning-bypass.ts";
import { buildPrefsDump } from "./templates/prefs-dump.ts";
import { buildRootDetect } from "./templates/root-detect.ts";

export interface TemplateOutput {
  name: string;
  script: string;
}

export interface Template {
  name: string;
  description: string;
  platforms: Platform[];
  build: (config: FridaConfig) => TemplateOutput;
}

export class TemplateNotFoundError extends Error {
  constructor(name: string, available: string[]) {
    super(`unknown template "${name}" (available: ${available.join(", ")})`);
    this.name = "TemplateNotFoundError";
  }
}

export class UnsupportedPlatformError extends Error {
  constructor(templateName: string, platform: string, supported: string[]) {
    super(`template "${templateName}" does not support platform "${platform}" (supported: ${supported.join(", ")})`);
    this.name = "UnsupportedPlatformError";
  }
}

const TEMPLATES: Template[] = [
  {
    name: "pinning-bypass",
    description: "Bypass common TLS certificate pinning: okhttp3 CertificatePinner and conscrypt TrustManagerImpl with a permissive SSLContext trust manager on android, SecTrustEvaluate stubs on ios.",
    platforms: ["android", "ios"],
    build: buildPinningBypass
  },
  {
    name: "root-detect",
    description: "Stub common android root indicators: su binary lookups via Runtime.exec and File.exists, test-keys build tags and root manager package checks.",
    platforms: ["android"],
    build: buildRootDetect
  },
  {
    name: "crypto-capture",
    description: "Capture javax.crypto Cipher and Mac doFinal input and output as hex together with cipher algorithm and key details.",
    platforms: ["android"],
    build: buildCryptoCapture
  },
  {
    name: "method-trace",
    description: "Trace entered and exited methods of classes matching configured patterns found through Java.enumerateLoadedClasses.",
    platforms: ["android"],
    build: buildMethodTrace
  },
  {
    name: "prefs-dump",
    description: "Dump the SharedPreferences xml files of the configured application package through java.io file reads.",
    platforms: ["android"],
    build: buildPrefsDump
  }
];

export function listTemplates(): Template[] {
  return [...TEMPLATES];
}

export function hasTemplate(name: string): boolean {
  return TEMPLATES.some((template) => template.name === name);
}

export function getTemplate(name: string): Template {
  const template = TEMPLATES.find((entry) => entry.name === name);
  if (template === undefined) {
    throw new TemplateNotFoundError(name, TEMPLATES.map((entry) => entry.name));
  }
  return template;
}
