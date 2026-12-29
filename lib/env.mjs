import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const ALLOWED_MODEL = "deepseek-v4.1-flash";

export const BLOCKED_MODELS = new Set([
  "deepseek-v4.1-flash-fast",
  "opencode-go/deepseek-v4.1-flash-fast",
  "deepseek-v4-pro",
  "opencode-go/deepseek-v4-pro"
]);

export function isBlockedModel(model) {
  const normalized = String(model || "").trim().toLowerCase();
  return BLOCKED_MODELS.has(normalized);
}

export function assertAllowedModel(model) {
  if (isBlockedModel(model)) {
    throw new Error(
      `Model "${model}" bị cấm sử dụng. Chỉ cho phép duy nhất "${ALLOWED_MODEL}".`
    );
  }
}

/**
 * Parse simple KEY=VALUE env files (supports export prefix, quotes, comments).
 */
export function parseEnvText(text) {
  const result = {};
  if (typeof text !== "string") return result;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line;
    const eqIdx = normalized.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = normalized.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = normalized.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
        value = value
          .slice(1, -1)
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "\r")
          .replace(/\\t/g, "\t")
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, "\\");
      } else {
        value = value.slice(1, -1);
      }
    } else {
      const hashIdx = value.indexOf(" #");
      if (hashIdx >= 0) {
        value = value.slice(0, hashIdx).trim();
      }
    }
    result[key] = value;
  }
  return result;
}

function readEnvFileSafe(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return parseEnvText(fs.readFileSync(filePath, "utf8"));
    }
  } catch {
    // Ignore unreadable optional env file
  }
  return {};
}

const PICKED_ENV_KEYS = [
  "OPENCODE_API_KEY",
  "OPENCODE_API_BASE",
  "OPENCODE_MODEL",
  "OPENCODE_SESSION",
  "AGY_BYOM_URL",
  "HOST",
  "PORT"
];

/**
 * Resolve runtime configuration.
 * Precedence (lowest -> highest):
 *   1. ~/.config/opencode-deepseek.env (or process.env.OPENCODE_ENV_FILE)
 *   2. <projectRoot>/.env
 *   3. process.env
 *   4. overrides
 */
export function loadConfig(overrides = {}, options = {}) {
  const projectRoot = options.projectRoot || DEFAULT_PROJECT_ROOT;
  const envObj = options.env || process.env;
  const homeDir = options.homeDir || os.homedir();

  const globalEnvPath =
    envObj.OPENCODE_ENV_FILE || path.join(homeDir, ".config", "opencode-deepseek.env");
  const localEnvPath = path.join(projectRoot, ".env");

  const globalFileVars = readEnvFileSafe(globalEnvPath);
  const localFileVars = readEnvFileSafe(localEnvPath);

  const processVars = {};
  for (const key of PICKED_ENV_KEYS) {
    if (envObj[key] !== undefined && String(envObj[key]).trim() !== "") {
      processVars[key] = String(envObj[key]);
    }
  }

  const overrideVars = {};
  const overrideMap = {
    apiKey: "OPENCODE_API_KEY",
    apiBase: "OPENCODE_API_BASE",
    model: "OPENCODE_MODEL",
    session: "OPENCODE_SESSION",
    byomUrl: "AGY_BYOM_URL",
    host: "HOST",
    port: "PORT"
  };
  for (const [prop, envKey] of Object.entries(overrideMap)) {
    if (overrides[prop] !== undefined && overrides[prop] !== null && String(overrides[prop]).trim() !== "") {
      overrideVars[envKey] = String(overrides[prop]);
    }
  }

  const merged = {
    ...globalFileVars,
    ...localFileVars,
    ...processVars,
    ...overrideVars
  };

  let configSource = "none";
  if (overrideVars.OPENCODE_API_KEY) {
    configSource = "overrides";
  } else if (processVars.OPENCODE_API_KEY) {
    configSource = "process.env";
  } else if (localFileVars.OPENCODE_API_KEY) {
    configSource = ".env";
  } else if (globalFileVars.OPENCODE_API_KEY) {
    configSource = envObj.OPENCODE_ENV_FILE ? globalEnvPath : "~/.config/opencode-deepseek.env";
  }

  const model = (merged.OPENCODE_MODEL || ALLOWED_MODEL).trim();
  assertAllowedModel(model);

  const portRaw = merged.PORT ?? "3456";
  const port = Number.parseInt(portRaw, 10);

  return {
    apiKey: (merged.OPENCODE_API_KEY || "").trim(),
    apiBase: (merged.OPENCODE_API_BASE || "https://opencode.ai/inference/go/openai/v1").trim(),
    model,
    session: (merged.OPENCODE_SESSION || "ses_antigravity_byom_01").trim(),
    byomUrl: (merged.AGY_BYOM_URL || "http://127.0.0.1:24180").trim(),
    host: (merged.HOST || "127.0.0.1").trim(),
    port: Number.isFinite(port) && port > 0 ? port : 3456,
    configSource
  };
}
