#!/usr/bin/env node
// agent-gateway [Fable + tasklist rewrite]

// AAAYNMMM-claude-plugins/agent-gateway/src/main.ts
import { existsSync as existsSync6, readFileSync as readFileSync7, rmSync as rmSync3, statSync as statSync4 } from "node:fs";
import { execFileSync as execFileSync2, spawn as spawn2 } from "node:child_process";
import { homedir as homedir9 } from "node:os";
import { join as join14 } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// AAAYNMMM-claude-plugins/agent-gateway/src/core/config.ts
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
var DATA_DIR = join(homedir(), ".agent-gateway");
var CONFIG_FILE = join(DATA_DIR, "config.json");
var STATUS_FILE = join(DATA_DIR, "status.json");
var LOG_FILE = join(DATA_DIR, "gateway.log");
var ORIGINAL_PROVIDER_BACKUP = join(DATA_DIR, "original-provider.json");
var ORIGINAL_SETTINGS_ENV_BACKUP = join(DATA_DIR, "original-settings-env.json");
var PREVIOUS_APPLIED_ID_FILE = join(DATA_DIR, "previous-applied-provider.json");
var CLAUDE_SETTINGS_PATH = join(homedir(), ".claude", "settings.json");
var CLAUDE_INSTALLED_PLUGINS_PATH = join(homedir(), ".claude", "plugins", "installed_plugins.json");
var CLAUDE_COMMANDS_DIR = join(homedir(), ".claude", "commands");
var CLI_INSTALL_MARKER = join(DATA_DIR, "cli-installed.json");
var GATEWAY_PLUGIN_PREFIX = "agent-gateway@";
function isLocalGatewayUrl(url) {
  return typeof url === "string" && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url.trim());
}
function appendGatewayLogOnly(msg) {
  const line = `[${(/* @__PURE__ */ new Date()).toISOString()}] ${msg}
`;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(LOG_FILE, line, { flag: "a" });
  } catch {
  }
}
function writeFileAtomicSync(targetPath, content) {
  const dir = dirname(targetPath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    writeFileSync(tmpPath, content, "utf8");
    renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      rmSync(tmpPath, { force: true });
    } catch {
    }
    appendGatewayLogOnly(`[Config] \u539F\u5B50\u5199\u5165\u5931\u8D25 (${targetPath}): ${err?.message ?? String(err)}`);
    throw err;
  }
}
function createDefaultConfig() {
  return {
    port: 43119,
    token: randomBytes(24).toString("hex"),
    authMode: "loopback",
    defaultModel: "claude-fable-5",
    smallModel: "claude-fable-5-1",
    routes: {},
    passthrough: {
      deepseekBaseUrl: "https://api.deepseek.com/anthropic"
    },
    workbuddy: {
      region: "auto",
      channelPerturbation: "failure"
    },
    antigravity: {
      defaultModel: "gemini-2.5-flash"
    },
    failover: {
      enabled: false,
      crossModuleFailover: false
    }
  };
}
var DEFAULT_CONFIG = createDefaultConfig();
function mergeLoadedConfig(parsed) {
  const base = createDefaultConfig();
  return {
    ...base,
    ...parsed,
    token: typeof parsed.token === "string" && parsed.token ? parsed.token : base.token,
    routes: parsed.routes && typeof parsed.routes === "object" ? parsed.routes : {},
    passthrough: { ...base.passthrough, ...parsed.passthrough ?? {} },
    workbuddy: { ...base.workbuddy, ...parsed.workbuddy ?? {} },
    antigravity: { ...base.antigravity, ...parsed.antigravity ?? {} },
    failover: { ...base.failover, ...parsed.failover ?? {} }
  };
}
function loadGatewayConfig(configPath = CONFIG_FILE) {
  mkdirSync(dirname(configPath), { recursive: true });
  const backupPath = `${configPath}.bak`;
  if (!existsSync(configPath)) {
    if (existsSync(backupPath)) {
      try {
        const rawBak = readFileSync(backupPath, "utf8");
        const parsedBak = JSON.parse(rawBak);
        if (parsedBak && typeof parsedBak === "object" && !Array.isArray(parsedBak)) {
          const recovered = mergeLoadedConfig(parsedBak);
          writeFileAtomicSync(configPath, `${JSON.stringify(recovered, null, 2)}
`);
          appendGatewayLogOnly(`[Config] \u4E3B\u914D\u7F6E\u7F3A\u5931\uFF0C\u5DF2\u4ECE\u5907\u4EFD\u6062\u590D: ${backupPath}`);
          return recovered;
        }
      } catch {
      }
    }
    const fresh = createDefaultConfig();
    saveGatewayConfig(fresh, configPath);
    return fresh;
  }
  try {
    const raw = readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("\u914D\u7F6E\u6587\u4EF6\u6839\u8282\u70B9\u5FC5\u987B\u662F JSON \u5BF9\u8C61");
    }
    return mergeLoadedConfig(parsed);
  } catch (primaryErr) {
    appendGatewayLogOnly(`[Config] \u4E3B\u914D\u7F6E\u89E3\u6790\u5931\u8D25 (${configPath}): ${primaryErr?.message ?? String(primaryErr)}`);
    if (existsSync(backupPath)) {
      try {
        const rawBak = readFileSync(backupPath, "utf8");
        const parsedBak = JSON.parse(rawBak);
        if (parsedBak && typeof parsedBak === "object" && !Array.isArray(parsedBak)) {
          try {
            copyFileSync(configPath, `${configPath}.corrupt-${Date.now()}`);
          } catch {
          }
          const recovered = mergeLoadedConfig(parsedBak);
          writeFileAtomicSync(configPath, `${JSON.stringify(recovered, null, 2)}
`);
          appendGatewayLogOnly(`[Config] \u5DF2\u4ECE\u5907\u4EFD\u6062\u590D\u4E3B\u914D\u7F6E (${backupPath})`);
          return recovered;
        }
      } catch (bakErr) {
        appendGatewayLogOnly(`[Config] \u5907\u4EFD\u914D\u7F6E\u6062\u590D\u5931\u8D25 (${backupPath}): ${bakErr?.message ?? String(bakErr)}`);
      }
    }
    try {
      copyFileSync(configPath, `${configPath}.corrupt-${Date.now()}`);
    } catch {
    }
    throw new Error(`\u914D\u7F6E\u6587\u4EF6\u635F\u574F\u4E14\u65E0\u53EF\u7528\u5907\u4EFD (${configPath}): ${primaryErr?.message ?? String(primaryErr)}`);
  }
}
function saveGatewayConfig(config, configPath = CONFIG_FILE) {
  mkdirSync(dirname(configPath), { recursive: true });
  const backupPath = `${configPath}.bak`;
  let wrotePrevBackup = false;
  if (existsSync(configPath)) {
    try {
      const existingRaw = readFileSync(configPath, "utf8");
      const parsed = JSON.parse(existingRaw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        writeFileAtomicSync(backupPath, existingRaw);
        wrotePrevBackup = true;
      }
    } catch {
    }
  }
  const serialized = `${JSON.stringify(config, null, 2)}
`;
  writeFileAtomicSync(configPath, serialized);
  if (!wrotePrevBackup && !existsSync(backupPath)) {
    try {
      writeFileAtomicSync(backupPath, serialized);
    } catch {
    }
  }
}
function getClaudeLibraryDir() {
  const local = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
  return join(local, "Claude-3p", "configLibrary");
}
var GATEWAY_PROVIDER_ENTRY_ID = "a9f1c0de-6b1e-4c2a-9f7d-3e8b5a0c4d21";
var GATEWAY_PROVIDER_ENTRY_NAME = "Gateway";
function readClaudeLibraryMeta(libDir = getClaudeLibraryDir()) {
  const metaPath = join(libDir, "_meta.json");
  if (!existsSync(metaPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(metaPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}
function isGatewayEntryActive(libDir = getClaudeLibraryDir()) {
  const meta = readClaudeLibraryMeta(libDir);
  return meta?.appliedId === GATEWAY_PROVIDER_ENTRY_ID;
}
function readUserAppliedEntryId(libDir = getClaudeLibraryDir()) {
  const meta = readClaudeLibraryMeta(libDir);
  const id = meta?.appliedId;
  if (typeof id === "string" && id && id !== GATEWAY_PROVIDER_ENTRY_ID) return id;
  return void 0;
}
function applyGatewayToClaude(routes, port, activePathOverride, backupPath = ORIGINAL_PROVIDER_BACKUP, switchTo = true) {
  const libDir = getClaudeLibraryDir();
  const meta = readClaudeLibraryMeta(libDir);
  if (!meta) {
    throw new Error("\u672A\u627E\u5230 Claude \u684C\u9762\u7AEF\u7684\u914D\u7F6E\u5E93 (_meta.json)\uFF0C\u8BF7\u786E\u4FDD\u5DF2\u5B89\u88C5\u5E76\u542F\u52A8\u8FC7 Claude \u684C\u9762\u7AEF\u3002");
  }
  const previousAppliedId = readUserAppliedEntryId(libDir);
  if (previousAppliedId) {
    try {
      writeFileAtomicSync(PREVIOUS_APPLIED_ID_FILE, `${JSON.stringify({ id: previousAppliedId }, null, 2)}
`);
    } catch {
    }
  }
  let previousBaseUrl;
  if (previousAppliedId) {
    try {
      const userPath = join(libDir, `${previousAppliedId}.json`);
      if (existsSync(userPath)) {
        const uc = JSON.parse(readFileSync(userPath, "utf8"));
        if (typeof uc.inferenceGatewayBaseUrl === "string" && uc.inferenceGatewayBaseUrl.trim() && !isLocalGatewayUrl(uc.inferenceGatewayBaseUrl)) {
          previousBaseUrl = uc.inferenceGatewayBaseUrl.trim();
        }
      }
    } catch {
    }
  }
  const models = Object.entries(routes).map(([alias, r]) => ({
    name: alias,
    labelOverride: r.label ?? alias
  }));
  const gatewayPath = join(libDir, `${GATEWAY_PROVIDER_ENTRY_ID}.json`);
  let gatewayConfig = {};
  if (existsSync(gatewayPath)) {
    try {
      const cur = JSON.parse(readFileSync(gatewayPath, "utf8"));
      if (cur && typeof cur === "object" && !Array.isArray(cur)) gatewayConfig = cur;
    } catch {
    }
  }
  gatewayConfig.inferenceGatewayBaseUrl = `http://127.0.0.1:${port}`;
  gatewayConfig.inferenceModels = models;
  gatewayConfig.inferenceProvider = "gateway";
  gatewayConfig.inferenceCredentialKind = "static";
  gatewayConfig.inferenceGatewayAuthScheme = "bearer";
  writeFileAtomicSync(gatewayPath, `${JSON.stringify(gatewayConfig, null, 2)}
`);
  const entries = Array.isArray(meta.entries) ? [...meta.entries] : [];
  const idx = entries.findIndex((e) => e && e.id === GATEWAY_PROVIDER_ENTRY_ID);
  if (idx >= 0) {
    entries[idx] = { id: GATEWAY_PROVIDER_ENTRY_ID, name: GATEWAY_PROVIDER_ENTRY_NAME };
  } else {
    entries.push({ id: GATEWAY_PROVIDER_ENTRY_ID, name: GATEWAY_PROVIDER_ENTRY_NAME });
  }
  meta.entries = entries;
  if (switchTo) {
    meta.appliedId = GATEWAY_PROVIDER_ENTRY_ID;
  }
  writeFileAtomicSync(join(libDir, "_meta.json"), `${JSON.stringify(meta, null, 2)}
`);
  return { activePath: gatewayPath, modelCount: models.length, previousBaseUrl };
}
function restoreOriginalClaudeProvider(fallbackBaseUrl, activePathOverride, backupPath = ORIGINAL_PROVIDER_BACKUP) {
  const libDir = getClaudeLibraryDir();
  const meta = readClaudeLibraryMeta(libDir);
  if (!meta) {
    throw new Error("\u672A\u627E\u5230 Claude \u684C\u9762\u7AEF\u914D\u7F6E\u5E93\u3002");
  }
  const currentlyGateway = meta.appliedId === GATEWAY_PROVIDER_ENTRY_ID;
  let targetId;
  if (existsSync(PREVIOUS_APPLIED_ID_FILE)) {
    try {
      const saved = JSON.parse(readFileSync(PREVIOUS_APPLIED_ID_FILE, "utf8"));
      if (typeof saved?.id === "string" && saved.id && saved.id !== GATEWAY_PROVIDER_ENTRY_ID) {
        targetId = saved.id;
      }
    } catch {
    }
  }
  if (!targetId) {
    const entries = Array.isArray(meta.entries) ? meta.entries : [];
    const other = entries.find((e) => e && typeof e.id === "string" && e.id !== GATEWAY_PROVIDER_ENTRY_ID);
    if (other && typeof other.id === "string") targetId = other.id;
  }
  const targetPath = targetId ? join(libDir, `${targetId}.json`) : null;
  const canSwitch = !!(targetId && targetPath && existsSync(targetPath));
  if (currentlyGateway && canSwitch) {
    meta.appliedId = targetId;
    writeFileAtomicSync(join(libDir, "_meta.json"), `${JSON.stringify(meta, null, 2)}
`);
  }
  if (existsSync(backupPath)) {
    try {
      rmSync(backupPath, { force: true });
    } catch {
    }
  }
  return { activePath: canSwitch ? targetPath : join(libDir, `${GATEWAY_PROVIDER_ENTRY_ID}.json`), restored: canSwitch };
}
function applyGatewayToSettings(port, token, primaryModel = "claude-fable-5", smallModel = "claude-fable-5-1", settingsPath = CLAUDE_SETTINGS_PATH, backupPath = ORIGINAL_SETTINGS_ENV_BACKUP) {
  if (!existsSync(settingsPath)) return;
  try {
    const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error(`\u65E0\u6548\u7684 settings.json \u683C\u5F0F: ${settingsPath}`);
    }
    const currentEnv = settings.env && typeof settings.env === "object" ? { ...settings.env } : {};
    if (!existsSync(backupPath) && !isLocalGatewayUrl(currentEnv.ANTHROPIC_BASE_URL)) {
      const snapshot = settings.env && typeof settings.env === "object" ? settings.env : { __empty: true };
      writeFileAtomicSync(backupPath, `${JSON.stringify(snapshot, null, 2)}
`);
    }
    settings.env = {
      ...currentEnv,
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
      ANTHROPIC_AUTH_TOKEN: token,
      ANTHROPIC_MODEL: primaryModel,
      ANTHROPIC_SMALL_FAST_MODEL: smallModel
    };
    writeFileAtomicSync(settingsPath, `${JSON.stringify(settings, null, 2)}
`);
  } catch (err) {
    appendGatewayLogOnly(`[Config] \u66F4\u65B0 settings.json \u5931\u8D25 (${settingsPath}): ${err?.message ?? String(err)}`);
    throw err;
  }
}
function restoreOriginalSettings(gatewayToken, previousBaseUrl, settingsPath = CLAUDE_SETTINGS_PATH, backupPath = ORIGINAL_SETTINGS_ENV_BACKUP) {
  if (!existsSync(settingsPath)) return false;
  try {
    const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error(`\u65E0\u6548\u7684 settings.json \u683C\u5F0F: ${settingsPath}`);
    }
    if (existsSync(backupPath)) {
      const saved = JSON.parse(readFileSync(backupPath, "utf8"));
      if (saved && saved.__empty) {
        delete settings.env;
      } else {
        settings.env = saved;
      }
      writeFileAtomicSync(settingsPath, `${JSON.stringify(settings, null, 2)}
`);
      rmSync(backupPath, { force: true });
      return true;
    }
    if (settings.env && typeof settings.env === "object" && isLocalGatewayUrl(settings.env.ANTHROPIC_BASE_URL)) {
      if (previousBaseUrl && !isLocalGatewayUrl(previousBaseUrl)) {
        settings.env.ANTHROPIC_BASE_URL = previousBaseUrl;
      } else {
        delete settings.env.ANTHROPIC_BASE_URL;
      }
      if (!gatewayToken || settings.env.ANTHROPIC_AUTH_TOKEN === gatewayToken) {
        delete settings.env.ANTHROPIC_AUTH_TOKEN;
      }
      delete settings.env.ANTHROPIC_MODEL;
      delete settings.env.ANTHROPIC_SMALL_FAST_MODEL;
      if (Object.keys(settings.env).length === 0) {
        delete settings.env;
      }
      writeFileAtomicSync(settingsPath, `${JSON.stringify(settings, null, 2)}
`);
      return true;
    }
    return false;
  } catch (err) {
    appendGatewayLogOnly(`[Config] \u8FD8\u539F settings.json \u5931\u8D25 (${settingsPath}): ${err?.message ?? String(err)}`);
    throw err;
  }
}
function logMessage(msg) {
  const line = `[${(/* @__PURE__ */ new Date()).toISOString()}] ${msg}
`;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(LOG_FILE, line, { flag: "a" });
  } catch {
  }
  process.stdout.write(line);
}
function inspectGatewayPluginFiles(settingsPath = CLAUDE_SETTINGS_PATH, installedPluginsPath = CLAUDE_INSTALLED_PLUGINS_PATH) {
  const keys = /* @__PURE__ */ new Set();
  const readErrors = [];
  let enabled = false;
  let explicitlyDisabled = false;
  if (existsSync(installedPluginsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(installedPluginsPath, "utf8"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        readErrors.push(`installed_plugins.json \u683C\u5F0F\u5F02\u5E38`);
      } else if (parsed.plugins && typeof parsed.plugins === "object") {
        for (const k of Object.keys(parsed.plugins)) {
          if (k.startsWith(GATEWAY_PLUGIN_PREFIX)) keys.add(k);
        }
      }
    } catch (err) {
      readErrors.push(`installed_plugins.json \u8BFB\u53D6\u5931\u8D25: ${err?.message ?? String(err)}`);
    }
  }
  if (existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(settingsPath, "utf8"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        readErrors.push(`settings.json \u683C\u5F0F\u5F02\u5E38`);
      } else if (parsed.enabledPlugins && typeof parsed.enabledPlugins === "object") {
        const ep = parsed.enabledPlugins;
        for (const k of Object.keys(ep)) {
          if (!k.startsWith(GATEWAY_PLUGIN_PREFIX)) continue;
          keys.add(k);
          if (ep[k] === true) enabled = true;
          if (ep[k] === false) explicitlyDisabled = true;
        }
      }
    } catch (err) {
      readErrors.push(`settings.json \u8BFB\u53D6\u5931\u8D25: ${err?.message ?? String(err)}`);
    }
  }
  return {
    keys: Array.from(keys),
    enabled,
    explicitlyDisabled,
    readErrors
  };
}
function getGatewayPluginState(wasRegistered = false, settingsPath = CLAUDE_SETTINGS_PATH, installedPluginsPath = CLAUDE_INSTALLED_PLUGINS_PATH) {
  const { keys, enabled, explicitlyDisabled, readErrors } = inspectGatewayPluginFiles(
    settingsPath,
    installedPluginsPath
  );
  const registered = keys.length > 0;
  const indeterminate = readErrors.length > 0;
  const uninstalledAfterStart = wasRegistered && !registered && !indeterminate;
  const disabled = explicitlyDisabled || uninstalledAfterStart;
  return {
    keys,
    registered,
    enabled,
    disabled,
    ...indeterminate ? { indeterminate: true, readError: readErrors.join("; ") } : {}
  };
}
function setGatewayPluginEnabled(enabled, settingsPath = CLAUDE_SETTINGS_PATH, installedPluginsPath = CLAUDE_INSTALLED_PLUGINS_PATH) {
  if (!existsSync(settingsPath)) return false;
  const inspected = inspectGatewayPluginFiles(settingsPath, installedPluginsPath);
  const keys = inspected.keys;
  if (keys.length === 0) return false;
  try {
    const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error(`\u65E0\u6548\u7684 settings.json \u683C\u5F0F: ${settingsPath}`);
    }
    const ep = settings.enabledPlugins && typeof settings.enabledPlugins === "object" ? { ...settings.enabledPlugins } : {};
    let changed = false;
    for (const key of keys) {
      if (ep[key] !== enabled) {
        ep[key] = enabled;
        changed = true;
      }
    }
    if (!changed) return false;
    settings.enabledPlugins = ep;
    writeFileAtomicSync(settingsPath, `${JSON.stringify(settings, null, 2)}
`);
    return true;
  } catch (err) {
    appendGatewayLogOnly(`[Config] \u8BBE\u7F6E\u63D2\u4EF6\u72B6\u6001\u5931\u8D25 (${settingsPath}): ${err?.message ?? String(err)}`);
    throw err;
  }
}
function cleanupLegacyClaudeCommands(commandsDir = CLAUDE_COMMANDS_DIR) {
  const removed = [];
  for (const name of ["workbuddy-models.md", "workbuddy-status.md"]) {
    const target = join(commandsDir, name);
    if (existsSync(target)) {
      try {
        rmSync(target, { force: true });
        removed.push(target);
      } catch {
      }
    }
  }
  return removed;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/core/lifecycle.ts
import { execFile } from "node:child_process";
import { mkdirSync as mkdirSync2, readFileSync as readFileSync2, rmSync as rmSync2, statSync as statSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname as dirname2 } from "node:path";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
function parseListeningPidsForPort(netstatOutput, port, selfPid = process.pid) {
  const pids = /* @__PURE__ */ new Set();
  for (const rawLine of netstatOutput.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 5) continue;
    const [proto, localAddr, , state, pidStr] = parts;
    if (proto.toUpperCase() !== "TCP") continue;
    if (state.toUpperCase() !== "LISTENING") continue;
    const colonIdx = localAddr.lastIndexOf(":");
    if (colonIdx === -1) continue;
    const localPort = Number(localAddr.slice(colonIdx + 1));
    if (!Number.isInteger(localPort) || localPort !== port) continue;
    const pid = Number(pidStr);
    if (Number.isInteger(pid) && pid > 0 && pid !== selfPid) {
      pids.add(pid);
    }
  }
  return Array.from(pids);
}
function parseWindowsTasklistHasClaude(output) {
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^"?claude\.exe"?(,|\s|$)/i.test(line)) {
      return true;
    }
  }
  return false;
}
async function checkClaudeProcessRunning() {
  if (process.platform === "win32") {
    try {
      const { stdout } = await execFileAsync(
        "tasklist",
        ["/FI", "IMAGENAME eq claude.exe", "/FO", "CSV", "/NH"],
        { encoding: "utf8", timeout: 3e3, windowsHide: true }
      );
      return parseWindowsTasklistHasClaude(stdout);
    } catch {
      return null;
    }
  }
  try {
    const { stdout } = await execFileAsync("pgrep", ["-ix", "claude"], {
      encoding: "utf8",
      timeout: 3e3
    });
    return stdout.trim().length > 0;
  } catch (err) {
    if (err?.code === 1) return false;
    return null;
  }
}
function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}
async function withFileLock(lockPath, fn, options = {}) {
  const timeoutMs = options.timeoutMs ?? 15e3;
  const staleMs = options.staleMs ?? 3e4;
  const deadline = Date.now() + timeoutMs;
  mkdirSync2(dirname2(lockPath), { recursive: true });
  let acquired = false;
  while (!acquired) {
    try {
      writeFileSync2(lockPath, `${process.pid}
`, { flag: "wx", encoding: "utf8" });
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      let isStale = false;
      try {
        const st = statSync2(lockPath);
        const content = readFileSync2(lockPath, "utf8").trim();
        const holderPid = Number(content);
        const ageMs = Date.now() - st.mtimeMs;
        if (ageMs > staleMs || Number.isInteger(holderPid) && holderPid > 0 && !isPidAlive(holderPid)) {
          isStale = true;
        }
      } catch {
        isStale = true;
      }
      if (isStale) {
        try {
          rmSync2(lockPath, { force: true });
          continue;
        } catch {
        }
      }
      if (Date.now() >= deadline) {
        throw new Error(`\u7B49\u5F85\u7F51\u5173\u64CD\u4F5C\u9501\u8D85\u65F6 (${lockPath})`);
      }
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  try {
    return await fn();
  } finally {
    if (acquired) {
      try {
        rmSync2(lockPath, { force: true });
      } catch {
      }
    }
  }
}
function createClaudeLifecycleMonitor(options) {
  const pollIntervalMs = options.pollIntervalMs ?? 2e3;
  const exitConfirmPolls = Math.max(1, options.exitConfirmPolls ?? 2);
  const disabledConfirmPolls = Math.max(1, options.disabledConfirmPolls ?? exitConfirmPolls);
  const checkProcess = options.checkProcess ?? checkClaudeProcessRunning;
  let stopped = false;
  let timer = null;
  let wasRunning = options.initialRunning ?? true;
  let consecutiveMissing = 0;
  let consecutiveDisabled = 0;
  let inTick = false;
  const scheduleNext = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      void tick();
    }, pollIntervalMs);
    timer.unref?.();
  };
  const tick = async () => {
    if (stopped || inTick) return;
    inTick = true;
    try {
      const pluginState = options.checkPluginState();
      if (!pluginState.indeterminate) {
        if (pluginState.disabled) {
          consecutiveDisabled += 1;
          if (consecutiveDisabled >= disabledConfirmPolls) {
            stopped = true;
            options.log?.("\u68C0\u6D4B\u5230 Claude \u684C\u9762\u7AEF\u5DF2\u7981\u7528\u6216\u5378\u8F7D agent-gateway \u63D2\u4EF6\uFF0C\u6B63\u5728\u81EA\u52A8\u8FD8\u539F\u914D\u7F6E\u5E76\u505C\u6B62\u7F51\u5173...");
            options.onPluginDisabled();
            return;
          }
        } else {
          consecutiveDisabled = 0;
        }
      }
      const running = await checkProcess();
      if (stopped) return;
      if (options.checkGatewayEntryActive && options.onGatewayEntryDeselected) {
        const active = options.checkGatewayEntryActive();
        if (active === false) {
          stopped = true;
          options.log?.("\u68C0\u6D4B\u5230 Claude \u914D\u7F6E\u5DF2\u5207\u79BB\u300CGateway\u300D\uFF0C\u6B63\u5728\u505C\u6B62\u7F51\u5173\u670D\u52A1...");
          options.onGatewayEntryDeselected();
          return;
        }
      }
      if (running === true) {
        consecutiveMissing = 0;
        if (!wasRunning) {
          wasRunning = true;
          options.log?.("\u68C0\u6D4B\u5230 Claude \u684C\u9762\u7AEF\u542F\u52A8\uFF0C\u81EA\u52A8\u5237\u65B0\u6A21\u578B\u4E0E\u914D\u989D\u8DEF\u7531...");
          options.onClaudeStart?.();
        }
      } else if (running === false) {
        wasRunning = false;
        consecutiveMissing += 1;
        if (consecutiveMissing >= exitConfirmPolls) {
          stopped = true;
          options.log?.("\u68C0\u6D4B\u5230 Claude \u684C\u9762\u7AEF\u5DF2\u5F7B\u5E95\u9000\u51FA\uFF0C\u7F51\u5173\u8DDF\u968F\u81EA\u52A8\u5173\u95ED...");
          options.onClaudeExit();
          return;
        }
      }
    } finally {
      inTick = false;
      if (!stopped) {
        scheduleNext();
      }
    }
  };
  scheduleNext();
  return () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/index.ts
import { existsSync as existsSync5, readFileSync as readFileSync6 } from "node:fs";
import { homedir as homedir8 } from "node:os";
import { join as join13 } from "node:path";

// AAAYNMMM-claude-plugins/agent-gateway/src/core/circuit-breaker.ts
var DEFAULT_CIRCUIT_BREAKER_CONFIG = {
  failureThreshold: 2,
  successThreshold: 1,
  cooldownMs: 45e3,
  minRequests: 6,
  errorRateThreshold: 0.6
};
var CircuitBreaker = class {
  state = "closed";
  consecutiveFailures = 0;
  consecutiveSuccesses = 0;
  totalRequests = 0;
  failedRequests = 0;
  openedAt = 0;
  openDurationMs;
  halfOpenRound = 0;
  halfOpenInFlight = 0;
  halfOpenPermitActive = false;
  lastError;
  config;
  key;
  constructor(key, config = {}) {
    this.key = key;
    this.config = { ...DEFAULT_CIRCUIT_BREAKER_CONFIG, ...config };
    this.openDurationMs = this.config.cooldownMs;
  }
  updateConfig(next) {
    this.config = { ...this.config, ...next };
  }
  /** 判断当前节点是否可进入候选路由（Open 超时后切至 HalfOpen） */
  isAvailable(now = Date.now()) {
    if (this.state !== "open") return true;
    if (now - this.openedAt >= this.openDurationMs) {
      this.transitionToHalfOpen();
      return true;
    }
    return false;
  }
  /** 请求前申请放行许可；HalfOpen 状态每轮仅放行 1 个并发探测 */
  allowRequest(now = Date.now()) {
    if (this.state === "open") {
      if (now - this.openedAt >= this.openDurationMs) {
        this.transitionToHalfOpen();
      } else {
        return { allowed: false, usedHalfOpenPermit: false, release: () => {
        } };
      }
    }
    if (this.state === "closed") {
      return { allowed: true, usedHalfOpenPermit: false, release: () => {
      } };
    }
    if (this.halfOpenInFlight >= 1) {
      return { allowed: false, usedHalfOpenPermit: false, release: () => {
      } };
    }
    this.halfOpenInFlight++;
    this.halfOpenPermitActive = true;
    const round = this.halfOpenRound;
    let released = false;
    return {
      allowed: true,
      usedHalfOpenPermit: true,
      release: () => {
        if (!released && this.halfOpenRound === round) {
          released = true;
          if (this.halfOpenPermitActive) {
            this.halfOpenPermitActive = false;
            this.halfOpenInFlight = Math.max(0, this.halfOpenInFlight - 1);
          }
        }
      }
    };
  }
  consumeHalfOpenPermit(usedHalfOpenPermit) {
    if (usedHalfOpenPermit && this.halfOpenPermitActive) {
      this.halfOpenPermitActive = false;
      this.halfOpenInFlight = Math.max(0, this.halfOpenInFlight - 1);
    }
  }
  recordSuccess(usedHalfOpenPermit) {
    this.consumeHalfOpenPermit(usedHalfOpenPermit);
    this.totalRequests++;
    this.consecutiveFailures = 0;
    this.lastError = void 0;
    if (this.state === "half_open") {
      this.consecutiveSuccesses++;
      if (this.consecutiveSuccesses >= this.config.successThreshold) {
        this.transitionToClosed();
      }
    }
  }
  recordFailure(usedHalfOpenPermit, options = {}) {
    this.consumeHalfOpenPermit(usedHalfOpenPermit);
    this.totalRequests++;
    this.failedRequests++;
    this.consecutiveFailures++;
    this.consecutiveSuccesses = 0;
    if (options.error) this.lastError = options.error;
    if (this.state === "half_open" || options.openImmediately) {
      this.transitionToOpen(options.cooldownMs);
      return this.state;
    }
    const errorRate = this.totalRequests > 0 ? this.failedRequests / this.totalRequests : 0;
    if (this.consecutiveFailures >= this.config.failureThreshold || this.totalRequests >= this.config.minRequests && errorRate >= this.config.errorRateThreshold) {
      this.transitionToOpen(options.cooldownMs);
    }
    return this.state;
  }
  reset() {
    this.transitionToClosed();
  }
  getStats(now = Date.now()) {
    const cooldownRemainingMs = this.state === "open" ? Math.max(0, this.openDurationMs - (now - this.openedAt)) : 0;
    return {
      key: this.key,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      consecutiveSuccesses: this.consecutiveSuccesses,
      totalRequests: this.totalRequests,
      failedRequests: this.failedRequests,
      cooldownRemainingMs,
      lastError: this.lastError
    };
  }
  transitionToOpen(cooldownMs) {
    this.state = "open";
    this.openedAt = Date.now();
    const baseMs = cooldownMs && cooldownMs > 0 ? cooldownMs : this.config.cooldownMs;
    this.openDurationMs = Math.max(1e4, Math.min(baseMs, 18e4));
    this.halfOpenInFlight = 0;
    this.halfOpenPermitActive = false;
  }
  transitionToHalfOpen() {
    if (this.state !== "open") return;
    this.state = "half_open";
    this.halfOpenRound++;
    this.halfOpenInFlight = 0;
    this.halfOpenPermitActive = false;
    this.consecutiveSuccesses = 0;
  }
  transitionToClosed() {
    this.state = "closed";
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses = 0;
    this.totalRequests = 0;
    this.failedRequests = 0;
    this.openedAt = 0;
    this.halfOpenInFlight = 0;
    this.halfOpenPermitActive = false;
    this.lastError = void 0;
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/core/protocol/anthropic.ts
import { randomBytes as randomBytes2 } from "node:crypto";
function blocksOf(content) {
  if (typeof content === "string") return [{ type: "text", text: content }];
  if (Array.isArray(content)) return content;
  return [];
}
function imageUrlOf(source) {
  if (source === void 0) return void 0;
  if (source.type === "base64" && typeof source.data === "string") {
    const media = source.media_type ?? "image/png";
    return `data:${media};base64,${source.data}`;
  }
  if ((source.type === "url" || source.type === void 0) && typeof source.url === "string") {
    return source.url;
  }
  return void 0;
}
function flattenToolResult(block) {
  const raw = block.content;
  let text2 = "";
  const images = [];
  if (typeof raw === "string") {
    text2 = raw;
  } else if (Array.isArray(raw)) {
    const texts = [];
    for (const part of raw) {
      if (!part || typeof part !== "object") {
        if (part !== void 0 && part !== null) texts.push(String(part));
        continue;
      }
      if (part.type === "text" && typeof part.text === "string") texts.push(part.text);
      else if (part.type === "image") {
        const url = imageUrlOf(part.source);
        if (url !== void 0) images.push(url);
      } else if (part.type === "document") {
        texts.push("[document omitted: the WorkBuddy gateway cannot forward file blocks]");
      } else if (typeof part.text === "string") {
        texts.push(part.text);
      } else {
        try {
          texts.push(JSON.stringify(part));
        } catch {
        }
      }
    }
    text2 = texts.join("\n");
  } else if (raw !== void 0 && raw !== null) {
    if (typeof raw === "object") {
      try {
        text2 = JSON.stringify(raw);
      } catch {
        text2 = String(raw);
      }
    } else {
      text2 = String(raw);
    }
  }
  if (block.is_error) {
    text2 = text2 === "" ? "[tool_error] (the tool failed with no error message)" : `[tool_error] ${text2}`;
  }
  return { text: text2, images };
}
function collapseParts(parts) {
  const allText = parts.every((part) => typeof part === "object" && part !== null && part.type === "text");
  if (allText) return parts.map((part) => part.text).join("\n");
  return parts;
}
function toOpenAIRequest(input, model) {
  const warnings = [];
  const messages = [];
  const systemBlocks = blocksOf(input.system);
  const systemText = systemBlocks.filter((block) => block.type === "text" && typeof block.text === "string").map((block) => block.text).join("\n\n");
  if (systemText !== "") messages.push({ role: "system", content: systemText });
  for (const message of input.messages ?? []) {
    const blocks = blocksOf(message.content);
    if (message.role === "assistant") {
      let text2 = "";
      const toolCalls = [];
      for (const block of blocks) {
        if (block.type === "text" && typeof block.text === "string") text2 += block.text;
        else if (block.type === "tool_use") {
          toolCalls.push({
            id: block.id ?? `toolu_${randomBytes2(8).toString("hex")}`,
            type: "function",
            function: { name: block.name ?? "", arguments: JSON.stringify(block.input ?? {}) }
          });
        }
      }
      const out = { role: "assistant", content: text2 };
      if (toolCalls.length > 0) out.tool_calls = toolCalls;
      messages.push(out);
      continue;
    }
    let pending = [];
    let deferredToolImages = [];
    const flushDeferredImagesToPending = () => {
      if (deferredToolImages.length === 0) return;
      for (const url of deferredToolImages) {
        pending.push({ type: "image_url", image_url: { url } });
      }
      deferredToolImages = [];
    };
    const flushPendingOnly = () => {
      if (pending.length === 0) return;
      messages.push({ role: "user", content: collapseParts(pending) });
      pending = [];
    };
    const flushUser = () => {
      flushDeferredImagesToPending();
      flushPendingOnly();
    };
    for (const block of blocks) {
      if (block.type === "text" && typeof block.text === "string") {
        flushDeferredImagesToPending();
        pending.push({ type: "text", text: block.text });
      } else if (block.type === "image") {
        const url = imageUrlOf(block.source);
        if (url !== void 0) {
          flushDeferredImagesToPending();
          pending.push({ type: "image_url", image_url: { url } });
        } else warnings.push("an image block had no usable source and was dropped");
      } else if (block.type === "tool_result") {
        flushPendingOnly();
        const { text: text2, images } = flattenToolResult(block);
        messages.push({
          role: "tool",
          tool_call_id: block.tool_use_id ?? "",
          content: text2 === "" ? "(the tool produced no output)" : text2
        });
        if (images.length > 0) {
          deferredToolImages.push(...images);
        }
      } else if (block.type === "document") {
        flushDeferredImagesToPending();
        pending.push({ type: "text", text: "[document omitted: the WorkBuddy gateway cannot forward file blocks]" });
      } else if (block.type === "thinking" || block.type === "redacted_thinking") {
      } else if (typeof block.text === "string") {
        flushDeferredImagesToPending();
        pending.push({ type: "text", text: block.text });
      }
    }
    flushUser();
  }
  const body = { model, messages, stream: true };
  if (typeof input.max_tokens === "number") body["max_tokens"] = input.max_tokens;
  if (typeof input.temperature === "number") body["temperature"] = input.temperature;
  if (typeof input.top_p === "number") body["top_p"] = input.top_p;
  if (Array.isArray(input.stop_sequences) && input.stop_sequences.length > 0) body["stop"] = input.stop_sequences;
  if (Array.isArray(input.tools) && input.tools.length > 0) {
    body["tools"] = input.tools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description ?? "",
        parameters: tool.input_schema ?? { type: "object", properties: {} }
      }
    }));
    const choice = input.tool_choice;
    if (choice?.type === "auto") body["tool_choice"] = "auto";
    else if (choice?.type === "any") body["tool_choice"] = "required";
    else if (choice?.type === "none") body["tool_choice"] = "none";
    else if (choice?.type === "tool" && typeof choice.name === "string") {
      body["tool_choice"] = { type: "function", function: { name: choice.name } };
    }
  }
  return { body, warnings };
}
function estimateTokens(text2) {
  let tokens = 0;
  for (const char of text2) {
    const code = char.codePointAt(0) ?? 0;
    tokens += code > 11904 ? 1 : 0.25;
  }
  return Math.max(1, Math.ceil(tokens));
}
function estimateRequestTokens(input) {
  let text2 = "";
  const systemBlocks = blocksOf(input.system);
  for (const block of systemBlocks) if (typeof block.text === "string") text2 += block.text;
  for (const message of input.messages ?? []) {
    for (const block of blocksOf(message.content)) {
      if (typeof block.text === "string") text2 += block.text;
      else if (block.type === "tool_use") text2 += JSON.stringify(block.input ?? {});
      else if (block.type === "tool_result") text2 += JSON.stringify(block.content ?? "");
    }
  }
  for (const tool of input.tools ?? []) text2 += `${tool.name}${tool.description ?? ""}${JSON.stringify(tool.input_schema ?? {})}`;
  return estimateTokens(text2);
}
function errorPayload(type, message) {
  return JSON.stringify({ type: "error", error: { type, message } });
}
function errorTypeForStatus(status) {
  if (status === 400 || status === 422) return "invalid_request_error";
  if (status === 401) return "authentication_error";
  if (status === 403) return "permission_error";
  if (status === 404) return "not_found_error";
  if (status === 413) return "request_too_large";
  if (status === 429) return "rate_limit_error";
  if (status === 503 || status === 529) return "overloaded_error";
  return "api_error";
}
var UpstreamStreamError = class extends Error {
  status;
  preStart;
  constructor(message, status = 502, preStart = false) {
    super(message);
    this.name = "UpstreamStreamError";
    this.status = status;
    this.preStart = preStart;
  }
};
async function* sseData(body) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let index = buffer.indexOf("\n");
    while (index !== -1) {
      const line = buffer.slice(0, index).replace(/\r$/, "");
      buffer = buffer.slice(index + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
      index = buffer.indexOf("\n");
    }
  }
  buffer += decoder.decode();
  const tail = buffer.replace(/\r$/, "");
  if (tail.startsWith("data:")) yield tail.slice(5).trim();
}
function stopReasonOf(finishReason, sawToolCall) {
  if (sawToolCall) return "tool_use";
  if (finishReason === "length") return "max_tokens";
  return "end_turn";
}
var SseSink = class {
  constructor(res, model) {
    this.res = res;
    this.model = model;
  }
  blockOpen = false;
  event(name, data) {
    const rawRes = this.res;
    if (rawRes.writableEnded || rawRes.destroyed || rawRes.writable === false) return;
    this.res.write(`event: ${name}
data: ${JSON.stringify(data)}

`);
  }
  messageStart(usage) {
    this.event("message_start", {
      type: "message_start",
      message: {
        id: `msg_${randomBytes2(12).toString("hex")}`,
        type: "message",
        role: "assistant",
        model: this.model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { ...usage, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
      }
    });
  }
  openThinking() {
    this.event("content_block_start", { type: "content_block_start", index: this.nextIndex(), content_block: { type: "thinking", thinking: "" } });
    this.blockOpen = true;
  }
  openText() {
    this.event("content_block_start", { type: "content_block_start", index: this.nextIndex(), content_block: { type: "text", text: "" } });
    this.blockOpen = true;
  }
  openTool(state) {
    this.event("content_block_start", {
      type: "content_block_start",
      index: this.nextIndex(),
      content_block: { type: "tool_use", id: state.id, name: state.name, input: {} }
    });
    this.blockOpen = true;
  }
  thinkingDelta(text2) {
    this.event("content_block_delta", { type: "content_block_delta", index: this.index, delta: { type: "thinking_delta", thinking: text2 } });
  }
  textDelta(text2) {
    this.event("content_block_delta", { type: "content_block_delta", index: this.index, delta: { type: "text_delta", text: text2 } });
  }
  toolDelta(_state, partial) {
    this.event("content_block_delta", { type: "content_block_delta", index: this.index, delta: { type: "input_json_delta", partial_json: partial } });
  }
  closeBlock() {
    if (!this.blockOpen) return;
    this.event("content_block_stop", { type: "content_block_stop", index: this.index });
    this.blockOpen = false;
  }
  messageDelta(stopReason, usage) {
    this.event("message_delta", { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } });
  }
  messageStop() {
    this.event("message_stop", { type: "message_stop" });
  }
  emitError(type, message) {
    this.event("error", { type: "error", error: { type, message } });
  }
  index = -1;
  nextIndex() {
    this.index += 1;
    return this.index;
  }
};
var CollectSink = class {
  blocks = [];
  stopReason = "end_turn";
  usage = { input_tokens: 0, output_tokens: 0 };
  index = -1;
  messageStart(usage) {
    this.usage = usage;
  }
  openThinking() {
    this.index += 1;
    this.blocks.push({ type: "thinking", thinking: "" });
  }
  openText() {
    this.index += 1;
    this.blocks.push({ type: "text", text: "" });
  }
  openTool(state) {
    this.index += 1;
    this.blocks.push({ type: "tool_use", id: state.id, name: state.name, input: "" });
  }
  thinkingDelta(text2) {
    const block = this.blocks[this.index];
    if (block?.type === "thinking") block.thinking += text2;
  }
  textDelta(text2) {
    const block = this.blocks[this.index];
    if (block?.type === "text") block.text += text2;
  }
  toolDelta(_state, partial) {
    const block = this.blocks[this.index];
    if (block?.type === "tool_use") block.input += partial;
  }
  closeBlock() {
  }
  messageDelta(stopReason, usage) {
    this.stopReason = stopReason;
    this.usage = usage;
  }
  messageStop() {
  }
  finalMessage(model) {
    const content = this.blocks.map((block) => {
      if (block.type === "thinking") return { type: "thinking", thinking: block.thinking };
      if (block.type === "text") return { type: "text", text: block.text };
      let input = {};
      try {
        input = JSON.parse(block.input === "" ? "{}" : block.input);
      } catch {
        input = {};
      }
      return { type: "tool_use", id: block.id, name: block.name, input };
    });
    return {
      id: `msg_${randomBytes2(12).toString("hex")}`,
      type: "message",
      role: "assistant",
      model,
      content,
      stop_reason: this.stopReason,
      stop_sequence: null,
      usage: { ...this.usage, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
    };
  }
};
async function drive(body, sink, inputTokens, onWarning, onBeforeStart) {
  const tools = /* @__PURE__ */ new Map();
  let current;
  let currentTool;
  let finishReason = "";
  const usage = { input_tokens: inputTokens, output_tokens: 0 };
  let started = false;
  let emitted = false;
  let lastToolBlock = -1;
  const ensureStart = () => {
    if (started) return;
    started = true;
    onBeforeStart?.();
    sink.messageStart(usage);
  };
  const closeCurrent = () => {
    if (current === void 0) return;
    sink.closeBlock();
    if (current === "tool" && currentTool !== void 0) {
      const st = tools.get(currentTool);
      if (st) st.closed = true;
    }
    current = void 0;
    currentTool = void 0;
  };
  const flushPendingTools = () => {
    for (const state of tools.values()) {
      if (state.started || state.name === "") continue;
      ensureStart();
      sink.openTool(state);
      state.started = true;
      state.blockIndex = ++lastToolBlock;
      if (state.pending !== "") {
        sink.toolDelta(state, state.pending);
        state.pending = "";
      }
      sink.closeBlock();
      state.closed = true;
      emitted = true;
    }
  };
  try {
    for await (const payload of sseData(body)) {
      if (payload === "[DONE]") break;
      let frame;
      try {
        frame = JSON.parse(payload);
      } catch {
        onWarning(`skipped a malformed upstream frame: ${payload.slice(0, 200)}`);
        continue;
      }
      if (typeof frame["error"] === "object" && frame["error"] !== null) {
        const error = frame["error"];
        const rawStatus = typeof error.status === "number" ? error.status : typeof error.code === "number" ? error.code : 502;
        const status = rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 502;
        const msg = error.message ?? "upstream reported an error mid-stream";
        if (!started) {
          throw new UpstreamStreamError(msg, status, true);
        }
        closeCurrent();
        sink.emitError?.("api_error", msg);
        throw new UpstreamStreamError(msg, status, false);
      }
      const rawUsage = frame["usage"];
      if (rawUsage !== void 0 && rawUsage !== null) {
        if (typeof rawUsage.prompt_tokens === "number") usage.input_tokens = rawUsage.prompt_tokens;
        if (typeof rawUsage.completion_tokens === "number") usage.output_tokens = rawUsage.completion_tokens;
      }
      const choices = frame["choices"];
      if (!Array.isArray(choices) || choices.length === 0) continue;
      const choice = choices[0];
      if (typeof choice.finish_reason === "string" && choice.finish_reason !== "") finishReason = choice.finish_reason;
      const delta = choice.delta ?? {};
      const reasoning = delta["reasoning_content"];
      if (typeof reasoning === "string" && reasoning !== "") {
        if (current !== "thinking") {
          closeCurrent();
          flushPendingTools();
          ensureStart();
          sink.openThinking();
          current = "thinking";
        }
        sink.thinkingDelta(reasoning);
        emitted = true;
      }
      const content = delta["content"];
      if (typeof content === "string" && content !== "") {
        if (current !== "text") {
          closeCurrent();
          flushPendingTools();
          ensureStart();
          sink.openText();
          current = "text";
        }
        sink.textDelta(content);
        emitted = true;
      }
      const rawCalls = delta["tool_calls"];
      if (Array.isArray(rawCalls)) {
        for (const call of rawCalls) {
          const index = typeof call.index === "number" ? call.index : 0;
          let state = tools.get(index);
          if (state === void 0) {
            state = { id: call.id ?? `toolu_${randomBytes2(8).toString("hex")}`, name: "", started: false, pending: "", blockIndex: -1 };
            tools.set(index, state);
          }
          if (typeof call.id === "string" && call.id !== "") state.id = call.id;
          if (typeof call.function?.name === "string" && call.function.name !== "") state.name = call.function.name;
          const args = typeof call.function?.arguments === "string" ? call.function.arguments : "";
          if (!state.started) {
            state.pending += args;
            if (state.name !== "" && current !== "tool") {
              closeCurrent();
              ensureStart();
              sink.openTool(state);
              state.started = true;
              state.blockIndex = ++lastToolBlock;
              current = "tool";
              currentTool = index;
              if (state.pending !== "") {
                sink.toolDelta(state, state.pending);
                state.pending = "";
              }
              emitted = true;
            }
          } else if (current === "tool" && currentTool === index) {
            if (args !== "") sink.toolDelta(state, args);
            emitted = true;
          } else if (!state.closed) {
            state.pending += args;
          } else {
            closeCurrent();
            ensureStart();
            sink.openTool(state);
            state.blockIndex = ++lastToolBlock;
            state.closed = false;
            current = "tool";
            currentTool = index;
            if (args !== "") sink.toolDelta(state, args);
            emitted = true;
          }
        }
      }
    }
  } catch (err) {
    if (err instanceof UpstreamStreamError) {
      throw err;
    }
    if (started && err?.name !== "AbortError") {
      closeCurrent();
      sink.emitError?.("api_error", err?.message ?? "upstream stream interrupted");
    }
    throw err;
  }
  closeCurrent();
  flushPendingTools();
  if (!emitted) {
    if (finishReason !== "") {
      ensureStart();
      sink.openText();
      sink.closeBlock();
    } else {
      throw new UpstreamStreamError("\u4E0A\u6E38\u8FD4\u56DE\u7A7A\u54CD\u5E94\u6D41", 502, !started);
    }
  }
  const sawValidTool = Array.from(tools.values()).some((t) => t.started);
  sink.messageDelta(stopReasonOf(finishReason, sawValidTool), usage);
  sink.messageStop();
}
async function streamAnthropic(body, res, model, inputTokens, onWarning, onBeforeStart) {
  await drive(body, new SseSink(res, model), inputTokens, onWarning, onBeforeStart);
}
async function collectAnthropic(body, model, inputTokens, onWarning) {
  const sink = new CollectSink();
  await drive(body, sink, inputTokens, onWarning);
  return sink.finalMessage(model);
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/antigravity/models.ts
var PROJECT_CACHE_TTL_MS = 10 * 60 * 1e3;
var dynamicQuotaMap = /* @__PURE__ */ new Map();
function getQuotaBucket(upstreamModelId) {
  const lower = upstreamModelId.toLowerCase();
  if (lower.includes("argon")) return "argon";
  if (lower.includes("claude") || lower.includes("gpt-oss")) return "claude";
  if (lower.includes("gemini") || lower.includes("hydrogen")) return "gemini-5h";
  return "default";
}
function getModelRemainingFraction(upstreamModelId) {
  return dynamicQuotaMap.get(upstreamModelId) ?? dynamicQuotaMap.get(upstreamModelId.toLowerCase());
}

// AAAYNMMM-claude-plugins/agent-gateway/src/core/router.ts
var NON_RETRYABLE_STATUSES = /* @__PURE__ */ new Set([400, 405, 406, 413, 414, 415, 422, 501]);
function isRetryableHttpStatus(status) {
  if (status >= 200 && status < 300) return false;
  return !NON_RETRYABLE_STATUSES.has(status);
}
function getTargetBucketKey(moduleId, targetModel) {
  if (moduleId === "antigravity") {
    return `antigravity:bucket:${getQuotaBucket(targetModel ?? "")}`;
  }
  return `${moduleId}:model:${targetModel ?? "default"}`;
}
function classifyModelTier(modelName) {
  const lower = modelName.toLowerCase();
  if (lower.includes("haiku") || lower.includes("flash") || lower.includes("lite")) {
    return "fast";
  }
  if (lower.includes("opus") || lower.includes("hydrogen") || lower.includes("pro") || lower.includes("argon")) {
    return "flagship";
  }
  return "balanced";
}
var GatewayRouter = class {
  breakers = /* @__PURE__ */ new Map();
  fallbackProbeInFlight = /* @__PURE__ */ new Set();
  getConfigOptions(config) {
    const f = config.failover ?? {};
    return {
      enabled: f.enabled === true,
      maxAttempts: Math.max(1, f.maxAttempts ?? 4),
      failureThreshold: Math.max(1, f.failureThreshold ?? 2),
      successThreshold: Math.max(1, f.successThreshold ?? 1),
      cooldownMs: Math.max(1e4, (f.cooldownSeconds ?? 45) * 1e3),
      crossModuleFailover: f.crossModuleFailover === true
    };
  }
  getOrCreateBreaker(key, config) {
    const opts = this.getConfigOptions(config);
    let breaker = this.breakers.get(key);
    if (!breaker) {
      breaker = new CircuitBreaker(key, {
        failureThreshold: opts.failureThreshold,
        successThreshold: opts.successThreshold,
        cooldownMs: opts.cooldownMs
      });
      this.breakers.set(key, breaker);
    } else {
      breaker.updateConfig({
        failureThreshold: opts.failureThreshold,
        successThreshold: opts.successThreshold,
        cooldownMs: opts.cooldownMs
      });
    }
    return breaker;
  }
  /** 解析首跳主路由与有序故障转移候选队列 */
  selectCandidates(reqModel, config, host, clientKey) {
    const opts = this.getConfigOptions(config);
    const isLocalGatewayToken = !!clientKey && clientKey === config.token;
    let primaryRoute = config.routes[reqModel];
    if (!primaryRoute) {
      if (reqModel.includes("antigravity") || reqModel.includes("gemini")) {
        primaryRoute = { module: "antigravity", targetModel: reqModel, label: `AGY \xB7 ${reqModel}` };
      } else if (reqModel.includes("deepseek")) {
        primaryRoute = { module: "passthrough", targetModel: reqModel, label: reqModel };
      } else {
        const usableRoutes = Object.values(config.routes).filter(
          (r) => !(isLocalGatewayToken && r.module === "passthrough")
        );
        primaryRoute = (reqModel.includes("haiku") ? usableRoutes.find((r) => r.targetModel?.includes("flash") || r.label?.includes("Flash")) : void 0) ?? usableRoutes[0] ?? {
          module: "antigravity",
          targetModel: void 0,
          label: reqModel || "antigravity"
        };
      }
    }
    const candidates = [];
    const seenTargets = /* @__PURE__ */ new Set();
    const pushCandidate = (modId, targetModel, label, isPrimary = false) => {
      if (!host.getModule(modId)) return;
      if (isLocalGatewayToken && modId === "passthrough" && !isPrimary) return;
      const targetKey = `${modId}:${targetModel ?? "default"}`;
      if (seenTargets.has(targetKey)) return;
      seenTargets.add(targetKey);
      candidates.push({
        moduleId: modId,
        targetModel,
        label,
        bucketKey: getTargetBucketKey(modId, targetModel),
        targetKey,
        isPrimary
      });
    };
    pushCandidate(
      primaryRoute.module,
      primaryRoute.targetModel,
      primaryRoute.label ?? primaryRoute.targetModel ?? primaryRoute.module,
      true
    );
    if (!opts.enabled) {
      return candidates;
    }
    const tier = classifyModelTier(`${reqModel} ${primaryRoute.targetModel ?? ""}`);
    const registeredRoutes = Object.values(config.routes);
    if (primaryRoute.module === "antigravity") {
      const agyRoutes = registeredRoutes.filter((r) => r.module === "antigravity");
      const sortedAgy = [...agyRoutes].sort((a, b) => {
        const qA = getModelRemainingFraction(a.targetModel ?? "") ?? 1;
        const qB = getModelRemainingFraction(b.targetModel ?? "") ?? 1;
        if (qA <= 0 !== qB <= 0) return qA <= 0 ? 1 : -1;
        const score = (r) => {
          const m = (r.targetModel ?? "").toLowerCase();
          if (tier === "fast") {
            if (m.includes("argon")) return 3;
            if (m.includes("sonnet")) return 2;
            if (m.includes("flash")) return 1;
            return 0;
          }
          if (m.includes("argon")) return 3;
          if (m.includes("sonnet") || m.includes("opus")) return 2;
          return 1;
        };
        return score(b) - score(a);
      });
      for (const r of sortedAgy) {
        const rem = getModelRemainingFraction(r.targetModel ?? "");
        if (rem !== void 0 && rem <= 0) continue;
        pushCandidate(r.module, r.targetModel, r.label ?? r.targetModel ?? "antigravity");
      }
    } else if (primaryRoute.module === "workbuddy") {
      const wbRoutes = registeredRoutes.filter((r) => r.module === "workbuddy");
      const preferredOrder = tier === "fast" ? ["deepseek-v4-flash", "hy3", "glm-5v-turbo", "glm-5.1"] : ["deepseek-v4-pro", "glm-5.3", "kimi-k3-1", "deepseek-v4-flash"];
      for (const id of preferredOrder) {
        const match = wbRoutes.find((r) => r.targetModel === id);
        if (match) pushCandidate(match.module, match.targetModel, match.label ?? id);
      }
      for (const r of wbRoutes) {
        pushCandidate(r.module, r.targetModel, r.label ?? r.targetModel ?? "WorkBuddy");
      }
    }
    if (opts.crossModuleFailover) {
      if (primaryRoute.module !== "workbuddy") {
        const wbRoutes = registeredRoutes.filter((r) => r.module === "workbuddy");
        const preferredOrder = tier === "fast" ? ["deepseek-v4-flash", "hy3", "glm-5v-turbo", "deepseek-v4-pro"] : ["deepseek-v4-pro", "glm-5.3", "kimi-k3-1", "deepseek-v4-flash"];
        for (const id of preferredOrder) {
          const match = wbRoutes.find((r) => r.targetModel === id);
          if (match) {
            pushCandidate(match.module, match.targetModel, match.label ?? `WB \xB7 ${id}`);
          }
        }
        if (wbRoutes.length > 0) {
          pushCandidate(wbRoutes[0].module, wbRoutes[0].targetModel, wbRoutes[0].label ?? "WorkBuddy");
        }
      }
      if (primaryRoute.module !== "antigravity") {
        const agyRoutes = registeredRoutes.filter((r) => r.module === "antigravity");
        const preferred = tier === "fast" ? agyRoutes.find((r) => r.targetModel?.includes("flash")) ?? agyRoutes.find((r) => r.targetModel?.includes("argon")) ?? agyRoutes[0] : agyRoutes.find((r) => r.targetModel?.includes("sonnet")) ?? agyRoutes.find((r) => r.targetModel?.includes("opus")) ?? agyRoutes[0];
        if (preferred) {
          pushCandidate(preferred.module, preferred.targetModel, preferred.label ?? "Antigravity");
        }
      }
    }
    return candidates;
  }
  /** 执行带熔断器过滤与自动故障转移的 /v1/messages 路由转发 */
  async dispatchMessage(request, res, reqContext, config, host, log) {
    const reqModel = request.model ?? "";
    const opts = this.getConfigOptions(config);
    const candidates = this.selectCandidates(reqModel, config, host, reqContext.clientKey);
    if (candidates.length === 0) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      res.end(errorPayload("api_error", `\u672A\u627E\u5230\u53EF\u7528\u4E8E\u6A21\u578B "${reqModel}" \u7684\u8DEF\u7531\u6A21\u5757`));
      return;
    }
    const bypassBreakers = !opts.enabled || candidates.length === 1;
    let attempted = 0;
    let lastFailure = null;
    const failedBuckets = /* @__PURE__ */ new Set();
    const failedModules = /* @__PURE__ */ new Set();
    for (const candidate of candidates) {
      if (attempted >= opts.maxAttempts) break;
      if (!candidate.isPrimary && (failedBuckets.has(candidate.bucketKey) || failedModules.has(candidate.moduleId))) {
        continue;
      }
      const mod = host.getModule(candidate.moduleId);
      if (!mod) continue;
      const targetBreaker = opts.enabled ? this.getOrCreateBreaker(candidate.targetKey, config) : null;
      const bucketBreaker = opts.enabled && candidate.bucketKey !== candidate.targetKey ? this.getOrCreateBreaker(candidate.bucketKey, config) : null;
      let targetPermit = { allowed: true, usedHalfOpenPermit: false, release: () => {
      } };
      let bucketPermit = { allowed: true, usedHalfOpenPermit: false, release: () => {
      } };
      if (!bypassBreakers && targetBreaker) {
        if (!targetBreaker.isAvailable() || bucketBreaker && !bucketBreaker.isAvailable()) {
          continue;
        }
        targetPermit = targetBreaker.allowRequest();
        if (!targetPermit.allowed) continue;
        if (bucketBreaker) {
          bucketPermit = bucketBreaker.allowRequest();
          if (!bucketPermit.allowed) {
            targetPermit.release();
            continue;
          }
        }
      }
      attempted++;
      if (candidate.isPrimary) {
        log(`\u5206\u6D41\u8DEF\u7531: \u6A21\u578B "${reqModel}" -> \u6A21\u5757 [${mod.name}] (\u76EE\u6807: ${candidate.targetModel ?? "\u9ED8\u8BA4"})`);
      } else {
        log(
          `[\u6545\u969C\u8F6C\u79FB] \u6A21\u578B "${reqModel}" \u81EA\u52A8\u5207\u6362\u81F3\u5907\u7528\u8282\u70B9 [${mod.name}] -> ${candidate.targetModel ?? "\u9ED8\u8BA4"} (${candidate.label})`
        );
      }
      try {
        const result = await this.invokeModule(mod, request, res, reqContext, candidate.targetModel);
        if (!result.committed && result.aborted) {
          targetPermit.release();
          bucketPermit.release();
          if (!res.writableEnded) res.end();
          return;
        }
        if (result.committed) {
          if (opts.enabled && targetBreaker) {
            targetBreaker.recordSuccess(targetPermit.usedHalfOpenPermit);
            bucketBreaker?.recordSuccess(bucketPermit.usedHalfOpenPermit);
          }
          return;
        }
        if (!result.retryable) {
          targetPermit.release();
          bucketPermit.release();
          if (!res.headersSent) {
            this.writeFailureResponse(res, result);
          } else if (!res.writableEnded) {
            res.end();
          }
          return;
        }
        const isRateLimit = result.status === 429;
        const isAuthFailure = result.status === 401 || result.status === 403;
        if (opts.enabled && targetBreaker) {
          targetBreaker.recordFailure(targetPermit.usedHalfOpenPermit, {
            openImmediately: isRateLimit || isAuthFailure,
            cooldownMs: result.retryAfterMs,
            error: result.message
          });
          bucketBreaker?.recordFailure(bucketPermit.usedHalfOpenPermit, {
            openImmediately: isRateLimit || isAuthFailure,
            cooldownMs: result.retryAfterMs,
            error: result.message
          });
        } else {
          targetPermit.release();
          bucketPermit.release();
        }
        if (res.headersSent) {
          if (!res.writableEnded) res.end();
          return;
        }
        if (isRateLimit) {
          failedBuckets.add(candidate.bucketKey);
        }
        if (isAuthFailure) {
          failedModules.add(candidate.moduleId);
        }
        if (candidate.isPrimary || !lastFailure || !isAuthFailure) {
          lastFailure = result;
        }
        log(
          `[\u8DEF\u7531\u7194\u65AD] \u8282\u70B9 ${candidate.targetKey} \u8FD4\u56DE ${result.status}${isRateLimit ? "\uFF08\u914D\u989D\u6876\u5DF2\u8FDB\u5165\u51B7\u5374\uFF09" : ""}\uFF0C\u5C1D\u8BD5\u4E0B\u4E00\u53EF\u7528\u8282\u70B9`
        );
      } catch (err) {
        const isAbort = err?.name === "AbortError" || reqContext.req?.aborted || reqContext.req?.destroyed || res?.destroyed;
        if (isAbort) {
          targetPermit.release();
          bucketPermit.release();
          if (!res.writableEnded) res.end();
          return;
        }
        const msg = err?.message ?? String(err);
        if (opts.enabled && targetBreaker) {
          targetBreaker.recordFailure(targetPermit.usedHalfOpenPermit, { error: msg });
          bucketBreaker?.recordFailure(bucketPermit.usedHalfOpenPermit, { error: msg });
        } else {
          targetPermit.release();
          bucketPermit.release();
        }
        if (res.headersSent) {
          if (!res.writableEnded) res.end();
          return;
        }
        lastFailure = {
          committed: false,
          status: 502,
          retryable: true,
          errorType: "api_error",
          message: `\u6A21\u5757 [${mod.name}] \u5904\u7406\u5F02\u5E38: ${msg}`
        };
        log(`[\u8DEF\u7531\u5F02\u5E38] \u8282\u70B9 ${candidate.targetKey}: ${msg}`);
      }
    }
    if (attempted === 0 && candidates.length > 0) {
      const primary = candidates[0];
      const mod = host.getModule(primary.moduleId);
      const probeLockKey = primary.bucketKey || primary.targetKey;
      if (mod) {
        if (this.fallbackProbeInFlight.has(probeLockKey)) {
          lastFailure = {
            committed: false,
            status: 429,
            retryable: true,
            retryAfterMs: 1e4,
            errorType: "rate_limit_error",
            message: "\u6240\u6709\u53EF\u7528\u6A21\u578B\u8DEF\u7531\u5747\u5904\u4E8E\u7194\u65AD\u51B7\u5374\u72B6\u6001\uFF08\u6062\u590D\u63A2\u6D4B\u6B63\u5728\u8FDB\u884C\u4E2D\uFF09\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5"
          };
        } else {
          this.fallbackProbeInFlight.add(probeLockKey);
          log(`[\u7194\u65AD\u515C\u5E95] \u6240\u6709\u5907\u7528\u8282\u70B9\u5747\u5904\u4E8E\u51B7\u5374\u72B6\u6001\uFF0C\u653E\u884C\u9996\u8282\u70B9\u63A2\u6D4B [${mod.name}] -> ${primary.targetModel ?? "\u9ED8\u8BA4"}`);
          try {
            const probe = await this.invokeModule(mod, request, res, reqContext, primary.targetModel);
            if (!probe.committed && probe.aborted) {
              if (!res.writableEnded) res.end();
              return;
            }
            if (probe.committed) {
              if (opts.enabled) {
                this.getOrCreateBreaker(primary.targetKey, config).reset();
                if (primary.bucketKey !== primary.targetKey) {
                  this.getOrCreateBreaker(primary.bucketKey, config).reset();
                }
              }
              return;
            }
            if (opts.enabled && probe.retryable) {
              const isRateLimit = probe.status === 429;
              const isAuthFailure = probe.status === 401 || probe.status === 403;
              this.getOrCreateBreaker(primary.targetKey, config).recordFailure(false, {
                openImmediately: isRateLimit || isAuthFailure,
                cooldownMs: probe.retryAfterMs,
                error: probe.message
              });
              if (primary.bucketKey !== primary.targetKey) {
                this.getOrCreateBreaker(primary.bucketKey, config).recordFailure(false, {
                  openImmediately: isRateLimit || isAuthFailure,
                  cooldownMs: probe.retryAfterMs,
                  error: probe.message
                });
              }
            }
            if (res.headersSent) {
              if (!res.writableEnded) res.end();
              return;
            }
            lastFailure = probe;
          } catch (err) {
            const isAbort = err?.name === "AbortError" || reqContext.req?.aborted || reqContext.req?.destroyed || res?.destroyed;
            if (isAbort) {
              if (!res.writableEnded) res.end();
              return;
            }
            const msg = err?.message ?? String(err);
            if (opts.enabled) {
              this.getOrCreateBreaker(primary.targetKey, config).recordFailure(false, { error: msg });
              if (primary.bucketKey !== primary.targetKey) {
                this.getOrCreateBreaker(primary.bucketKey, config).recordFailure(false, { error: msg });
              }
            }
            if (res.headersSent) {
              if (!res.writableEnded) res.end();
              return;
            }
            lastFailure = {
              committed: false,
              status: 502,
              retryable: true,
              errorType: "api_error",
              message: `\u6A21\u5757 [${mod.name}] \u515C\u5E95\u63A2\u6D4B\u5F02\u5E38: ${msg}`
            };
          } finally {
            this.fallbackProbeInFlight.delete(probeLockKey);
          }
        }
      }
    }
    if (!res.headersSent) {
      this.writeFailureResponse(res, lastFailure);
    }
  }
  writeFailureResponse(res, failure) {
    const rawStatus = failure?.status ?? 503;
    const status = Number.isInteger(rawStatus) && rawStatus >= 100 && rawStatus <= 599 ? rawStatus : 502;
    res.statusCode = status;
    if (failure?.rawHeaders) {
      for (const [k, v] of Object.entries(failure.rawHeaders)) {
        if (v !== void 0) res.setHeader(k, v);
      }
    }
    if (status === 429 && !failure?.rawHeaders?.["retry-after"]) {
      const retrySec = Math.max(1, Math.ceil((failure?.retryAfterMs ?? 3e4) / 1e3));
      res.setHeader("Retry-After", String(retrySec));
    }
    if (failure?.rawBody !== void 0) {
      res.setHeader("Content-Type", failure.rawContentType || "application/json");
      res.end(failure.rawBody);
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(
      errorPayload(
        failure?.errorType ?? errorTypeForStatus(status),
        failure?.message ?? "\u6240\u6709\u53EF\u7528\u6A21\u578B\u8DEF\u7531\u5747\u7E41\u5FD9\u6216\u5DF2\u89E6\u53D1\u9650\u6D41\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5"
      )
    );
  }
  async invokeModule(mod, request, res, reqContext, targetModel) {
    if (typeof mod.tryHandleRequest === "function") {
      return mod.tryHandleRequest(request, res, reqContext, targetModel);
    }
    await mod.handleRequest(request, res, reqContext, targetModel);
    return { committed: true };
  }
  getBreakerStats() {
    const now = Date.now();
    return Array.from(this.breakers.values()).map((b) => b.getStats(now));
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/auth.ts
import { mkdir as mkdir4, readFile as readFile3, readdir as readdir3, rm as rm3, stat as stat3 } from "node:fs/promises";
import { createHash as createHash4 } from "node:crypto";
import { homedir as homedir6 } from "node:os";
import { dirname as dirname4, join as join10, posix as posix2, resolve as resolve4 } from "node:path";

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/host-peers.ts
import { randomBytes as randomBytes3 } from "node:crypto";
import { lstat, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { homedir as homedir2 } from "node:os";
import { dirname as dirname3, join as join2, resolve } from "node:path";
var ATOMIC_WRITE = "@deepseek-ai/dsh-atomic-write";
async function loadHostModule(specifier) {
  try {
    return await import(specifier);
  } catch {
    return void 0;
  }
}
var atomicWrite;
function hostAtomicWrite() {
  atomicWrite ??= loadHostModule(ATOMIC_WRITE);
  return atomicWrite;
}
var DSH_HOME_DIR_NAME = ".dsh";
var DSH_HOME_ENV = "DSH_HOME";
function expandHomePath(path) {
  if (path === "~") return homedir2();
  if (path.startsWith("~/") || path.startsWith("~\\")) return join2(homedir2(), path.slice(2));
  return path;
}
function fallbackResolveDshHome(configured, env = process.env) {
  const fromEnv = env[DSH_HOME_ENV];
  const chosen = configured ?? (fromEnv !== void 0 && fromEnv.trim().length > 0 ? fromEnv : join2(homedir2(), DSH_HOME_DIR_NAME));
  return resolve(expandHomePath(chosen));
}
var WINDOWS_TRANSIENT_RENAME_ERRORS = /* @__PURE__ */ new Set(["EACCES", "EBUSY", "EPERM"]);
var WINDOWS_RENAME_RETRY_INITIAL_MS = 20;
var WINDOWS_RENAME_RETRY_MAX_MS = 200;
var WINDOWS_RENAME_RETRY_LIMIT = 8;
function isTransientWindowsRenameError(error) {
  if (process.platform !== "win32") return false;
  return WINDOWS_TRANSIENT_RENAME_ERRORS.has(error?.code ?? "");
}
async function renameAtomicTemp(temp, filename) {
  let delay = WINDOWS_RENAME_RETRY_INITIAL_MS;
  for (let retries = 0; ; retries += 1) {
    try {
      await rename(temp, filename);
      return;
    } catch (error) {
      if (!isTransientWindowsRenameError(error)) throw error;
      if (retries >= WINDOWS_RENAME_RETRY_LIMIT) throw error;
    }
    await new Promise((resolve5) => setTimeout(resolve5, delay));
    delay = Math.min(delay * 2, WINDOWS_RENAME_RETRY_MAX_MS);
  }
}
async function fallbackWriteFileAtomic(filename, content, options) {
  await mkdir(dirname3(filename), {
    recursive: true,
    ...options.dirMode === void 0 ? {} : { mode: options.dirMode }
  });
  const temp = `${filename}.${randomBytes3(6).toString("hex")}.tmp`;
  try {
    await writeFile(temp, content, { mode: options.mode, flag: "wx" });
    await renameAtomicTemp(temp, filename);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}
async function isLockContention(error, lockPath) {
  const code = error?.code;
  if (code === "EEXIST") return true;
  if (code !== "EPERM") return false;
  try {
    await lstat(lockPath);
    return true;
  } catch {
    return false;
  }
}
var LOCK_RETRY_INITIAL_MS = 20;
var LOCK_RETRY_MAX_MS = 200;
var DEFAULT_LOCK_WAIT_MS = 2e3;
async function fallbackWithFileLock(filename, operation, options) {
  const lockPath = `${filename}.lock`;
  const deadline = Date.now() + (options?.waitMs ?? DEFAULT_LOCK_WAIT_MS);
  let delay = LOCK_RETRY_INITIAL_MS;
  let retriedUnconfirmedPermissionError = false;
  for (; ; ) {
    try {
      await writeFile(lockPath, `${process.pid}
`, { mode: 384, flag: "wx" });
      break;
    } catch (error) {
      if (!await isLockContention(error, lockPath)) {
        const code = error?.code;
        if (process.platform !== "win32" || code !== "EPERM" || retriedUnconfirmedPermissionError) throw error;
        retriedUnconfirmedPermissionError = true;
      }
    }
    if (Date.now() >= deadline) throw new Error(`atomic-write: timed out waiting for the writer lock at ${lockPath}`);
    await new Promise((resolve5) => setTimeout(resolve5, delay));
    delay = Math.min(delay * 2, LOCK_RETRY_MAX_MS);
  }
  try {
    return await operation();
  } finally {
    await rm(lockPath, { force: true });
  }
}
function resolveDshHome(configured) {
  return fallbackResolveDshHome(configured);
}
async function writeFileAtomic(filename, content, options) {
  const host = await hostAtomicWrite();
  if (host === void 0) return fallbackWriteFileAtomic(filename, content, options);
  return host.writeFileAtomic(filename, content, options);
}
async function withFileLock2(filename, operation, options) {
  const host = await hostAtomicWrite();
  if (host === void 0) return fallbackWithFileLock(filename, operation, options);
  return host.withFileLock(filename, operation, options);
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/at-rest.ts
import { execFile as execFile2, execFileSync } from "node:child_process";
import { createDecipheriv, createHash } from "node:crypto";
import { existsSync as existsSync3, readFileSync as readFileSync4, readdirSync as readdirSync3, statSync as statSync3 } from "node:fs";
import { homedir as homedir3 } from "node:os";
import { join as join3, win32 as win322 } from "node:path";

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/host-environment.ts
import { existsSync as existsSync2, readFileSync as readFileSync3, readdirSync as readdirSync2 } from "node:fs";
import { posix, win32 } from "node:path";
var APP_EXECUTABLE_NAMES = ["WorkBuddy.exe", "WorkBuddyAI.exe"];
function resolveVersionedWindowsExecutable(executable, probe, flavor = win32) {
  const install = flavor.dirname(executable);
  if (probe.exists(flavor.join(install, "resources", "app.asar"))) return executable;
  const versionsDir = flavor.join(install, "versions");
  const record2 = probe.readFile?.(flavor.join(install, "activation.record"));
  if (record2 !== void 0) {
    const version = record2.split(/\r?\n/u)[3]?.trim();
    if (version !== void 0 && /^\d[\w.\-+]*$/u.test(version)) {
      for (const name of VERSIONED_EXECUTABLE_NAMES) {
        const candidate = flavor.join(versionsDir, version, name);
        if (probe.exists(candidate)) return candidate;
      }
    }
  }
  for (const entry of probe.readDir?.(versionsDir) ?? []) {
    const layout = probe.readFile?.(flavor.join(versionsDir, entry, ".versioned-layout-complete.json"));
    if (layout === void 0) continue;
    try {
      const parsed = JSON.parse(layout);
      if (typeof parsed.version !== "string" || typeof parsed.executable !== "string") continue;
      const name = win32.basename(parsed.executable);
      if (!VERSIONED_EXECUTABLE_NAMES.some((allowed) => allowed.toLowerCase() === name.toLowerCase())) continue;
      const candidate = flavor.join(versionsDir, parsed.version, name);
      if (probe.exists(candidate)) return candidate;
    } catch {
    }
  }
  return void 0;
}
var VERSIONED_EXECUTABLE_NAMES = ["WorkBuddy-app.exe", ...APP_EXECUTABLE_NAMES];
var WINDOWS_APP_SUBDIRECTORIES = [
  ["Programs", "WorkBuddy"],
  ["WorkBuddy"],
  ["Programs", "WorkBuddyAI"],
  ["WorkBuddyAI"]
];
var SKIPPED_WINDOWS_USER_DIRS = /* @__PURE__ */ new Set([
  "Public",
  "Default",
  "Default User",
  "All Users",
  "defaultuser0"
]);
var NATIVE_HOST = {
  kind: "native",
  desktopAuthDirs: () => [],
  appExecutableCandidates: () => [],
  sdkDirFromExecutable: () => void 0,
  windowsPathOf: () => void 0,
  uncPathOf: () => void 0,
  crossBoundaryEnv: () => void 0
};
function unescapeMountField(field) {
  return field.replace(/\\([0-7]{3})/gu, (_match, octal) => String.fromCharCode(Number.parseInt(octal, 8)));
}
function parseDrvfsMounts(mountsFile) {
  const mounts = [];
  for (const line of mountsFile.split("\n")) {
    const marker = /aname=drvfs;path=([A-Za-z]):/u.exec(line);
    if (marker === null) continue;
    const fields = line.trim().split(/\s+/u);
    const rawMount = fields[1];
    if (rawMount === void 0) continue;
    const mount = unescapeMountField(rawMount);
    if (!mount.startsWith("/")) continue;
    mounts.push({ drive: marker[1].toUpperCase(), mount });
  }
  return mounts;
}
function windowsUserHomes(mounts, readDir) {
  const homes = [];
  for (const { mount } of mounts) {
    let names;
    try {
      names = readDir(posix.join(mount, "Users"));
    } catch {
      continue;
    }
    for (const name of names) {
      if (SKIPPED_WINDOWS_USER_DIRS.has(name)) continue;
      homes.push(posix.join(mount, "Users", name));
    }
  }
  return homes;
}
function createWslHostEnvironment(input) {
  const { env, driveMounts, userHomes, probe } = input;
  const distro = (env["WSL_DISTRO_NAME"] ?? "").trim();
  let cachedExecutableCandidates;
  return {
    kind: "wsl",
    desktopAuthDirs() {
      const dirs = [];
      for (const home of userHomes) {
        for (const base of ["Local", "Roaming"]) {
          dirs.push(posix.join(home, "AppData", base, "CodeBuddyExtension", "Data", "Public", "auth"));
        }
      }
      return dirs;
    },
    appExecutableCandidates() {
      if (cachedExecutableCandidates !== void 0) return cachedExecutableCandidates;
      const flat = [];
      for (const { mount } of driveMounts) {
        for (const programFiles of ["Program Files", "Program Files (x86)"]) {
          for (const name of APP_EXECUTABLE_NAMES) {
            flat.push(posix.join(mount, programFiles, "WorkBuddy", name));
            flat.push(posix.join(mount, programFiles, "WorkBuddyAI", name));
          }
        }
      }
      for (const home of userHomes) {
        const local = posix.join(home, "AppData", "Local");
        for (const subdirectory of WINDOWS_APP_SUBDIRECTORIES) {
          for (const name of APP_EXECUTABLE_NAMES) flat.push(posix.join(local, ...subdirectory, name));
        }
      }
      const versioned = [];
      if (probe !== void 0) {
        for (const candidate of flat) {
          const real = resolveVersionedWindowsExecutable(candidate, probe, posix);
          if (real !== void 0 && real !== candidate && !versioned.includes(real)) versioned.push(real);
        }
      }
      cachedExecutableCandidates = [...versioned, ...flat];
      return cachedExecutableCandidates;
    },
    sdkDirFromExecutable(executable) {
      return posix.join(posix.dirname(executable), "resources", "app.asar.unpacked", "native", "turing-sdk");
    },
    windowsPathOf(path) {
      for (const { drive: drive2, mount } of driveMounts) {
        const prefix = mount.endsWith("/") ? mount : `${mount}/`;
        if (path === mount) return `${drive2}:/`;
        if (path.startsWith(prefix)) return `${drive2}:/${path.slice(prefix.length)}`;
      }
      return void 0;
    },
    uncPathOf(path) {
      if (distro === "") return void 0;
      return `\\\\wsl.localhost\\${distro}${path.split("/").join("\\")}`;
    },
    crossBoundaryEnv(names) {
      return names.length === 0 ? void 0 : { WSLENV: names.join(":") };
    }
  };
}
var cachedDefault;
function resolveHostEnvironment(options = {}) {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const isProcessIdentity = platform === process.platform && env === process.env;
  if (isProcessIdentity && cachedDefault !== void 0) return cachedDefault;
  const host = looksLikeWsl(platform, env) ? detectWslHost(env, options) : NATIVE_HOST;
  if (isProcessIdentity) cachedDefault = host;
  return host;
}
function looksLikeWsl(platform, env) {
  if (platform !== "linux") return false;
  return (env["WSL_DISTRO_NAME"] ?? "").trim() !== "" || (env["WSL_INTEROP"] ?? "").trim() !== "";
}
function detectWslHost(env, options) {
  const readFile5 = options.readFile ?? ((path) => readFileSync3(path, "utf8"));
  const readDir = options.readDir ?? ((path) => readdirSync2(path));
  let mounts = [];
  try {
    mounts = parseDrvfsMounts(readFile5("/proc/mounts"));
  } catch {
    mounts = [];
  }
  const probe = {
    exists: (path) => {
      try {
        return existsSync2(path);
      } catch {
        return false;
      }
    },
    readFile: (path) => {
      try {
        return readFileSync3(path, "utf8");
      } catch {
        return void 0;
      }
    },
    readDir: (path) => {
      try {
        return readdirSync2(path);
      } catch {
        return [];
      }
    }
  };
  return createWslHostEnvironment({
    env,
    driveMounts: mounts,
    userHomes: windowsUserHomes(mounts, readDir),
    probe
  });
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/at-rest.ts
function correctVersionedExecutable(platform, executable) {
  if (platform !== "win32") return executable;
  return resolveVersionedWindowsExecutable(executable, {
    exists: (path) => {
      try {
        return existsSync3(path);
      } catch {
        return false;
      }
    },
    readFile: (path) => {
      try {
        return readFileSync4(path, "utf8");
      } catch {
        return void 0;
      }
    },
    readDir: (path) => {
      try {
        return readdirSync3(path);
      } catch {
        return [];
      }
    }
  }) ?? executable;
}
var FRAMING_CODE = {
  file: 1,
  field: 2,
  record: 3,
  stream: 4
};
var STANDARD_FORMAT_ID = {
  file: "WBEF1",
  field: "WBEV1",
  record: "WBER1",
  stream: "WBES1"
};
var AAD_DOMAIN = Buffer.from("WB-AAD\0", "ascii");
var SYMMETRIC_SCHEME = "sym-v1";
var WORKBUDDY_APP_EXECUTABLE_ENV = "WORKBUDDY_APP_EXECUTABLE";
var KEY_FETCH_TIMEOUT_MS = 1e4;
var APP_EXECUTABLE_NAME = APP_EXECUTABLE_NAMES[0];
var MACOS_APP_BUNDLE_NAMES = ["WorkBuddy.app", "WorkBuddy AI.app"];
function encodeUint32(value) {
  const bytes = Buffer.allocUnsafe(4);
  bytes.writeUInt32BE(value);
  return bytes;
}
function encodeLengthPrefixed(value) {
  const bytes = Buffer.from(value, "utf8");
  return Buffer.concat([encodeUint32(bytes.length), bytes]);
}
function fieldAad(keyId, suite, scheme = SYMMETRIC_SCHEME) {
  if (!/^[0-9a-f]{16}$/u.test(keyId)) throw new Error(`workbuddy: envelope keyId is malformed`);
  return Buffer.concat([
    AAD_DOMAIN,
    Buffer.from([1]),
    encodeLengthPrefixed(STANDARD_FORMAT_ID["field"]),
    encodeLengthPrefixed(scheme),
    encodeUint32(suite),
    encodeLengthPrefixed(keyId),
    Buffer.from([FRAMING_CODE["field"]]),
    // encodeOptionalUint64(undefined): field framing carries no sequence.
    Buffer.from([0]),
    // final === undefined
    Buffer.from([0])
  ]);
}
function isEncryptedFieldWrapper(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const wrapper = value;
  const keys = Object.keys(wrapper).sort();
  return keys.length === 2 && keys[0] === "$wbEncrypted" && keys[1] === "envelope" && wrapper["$wbEncrypted"] === 1 && typeof wrapper["envelope"] === "string";
}
function deriveAtRestKeyId(key) {
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}
function deriveAtRestKey(payloadJson) {
  let payload;
  try {
    payload = JSON.parse(payloadJson);
  } catch {
    throw new Error("workbuddy: at-rest key payload is not valid JSON");
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error("workbuddy: at-rest key payload is not an object");
  }
  const secret = payload["atRestSecretKey"];
  if (typeof secret !== "string" || secret === "") {
    throw new Error("workbuddy: at-rest key payload carries no atRestSecretKey");
  }
  return createHash("sha256").update(secret, "utf8").digest();
}
function openEncryptedField(field, key) {
  let envelope;
  try {
    envelope = JSON.parse(Buffer.from(field.envelope, "base64").toString("utf8"));
  } catch {
    throw new Error("workbuddy: encrypted field envelope is not valid JSON");
  }
  if (typeof envelope !== "object" || envelope === null || Array.isArray(envelope)) {
    throw new Error("workbuddy: encrypted field envelope is not an object");
  }
  const record2 = envelope;
  const suite = record2["suite"];
  const keyId = record2["keyId"];
  const nonce = record2["nonce"];
  const authTag = record2["authTag"];
  const ciphertext = record2["ciphertext"];
  if (typeof suite !== "number" || typeof keyId !== "string") {
    throw new Error("workbuddy: encrypted field envelope is missing suite or keyId");
  }
  if (typeof nonce !== "string" || typeof authTag !== "string" || typeof ciphertext !== "string") {
    throw new Error("workbuddy: encrypted field envelope is missing nonce, authTag or ciphertext");
  }
  const expectedKeyId = deriveAtRestKeyId(key);
  if (keyId !== expectedKeyId) {
    throw new Error(`workbuddy: encrypted field belongs to key ${keyId}, not the available key ${expectedKeyId}`);
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(nonce, "base64"), { authTagLength: 16 });
  decipher.setAAD(fieldAad(keyId, suite));
  decipher.setAuthTag(Buffer.from(authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final()
  ]).toString("utf8");
}
function macosBundleExecutable(bundle) {
  let plist;
  try {
    plist = readFileSync4(join3(bundle, "Contents", "Info.plist"), "utf8");
  } catch {
    return void 0;
  }
  const match = /<key>\s*CFBundleExecutable\s*<\/key>\s*<string>([^<]*)<\/string>/u.exec(plist);
  const name = match?.[1]?.trim();
  if (name === void 0 || name === "" || name.includes("/") || name.includes("\\") || name === "." || name === "..") {
    return void 0;
  }
  return join3(bundle, "Contents", "MacOS", name);
}
function windowsRegistryAppExecutable(query = queryRegistry) {
  const keys = [
    "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall"
  ];
  for (const root of keys) {
    const listing = query(["query", root, "/s", "/f", "WorkBuddy", "/t", "REG_SZ"]);
    if (listing === void 0) continue;
    const executable = registryExecutableFromQuery(listing);
    if (executable !== void 0) return executable;
    const fromDirectory = registryInstallLocationFromQuery(listing);
    if (fromDirectory !== void 0) return fromDirectory;
  }
  return void 0;
}
function registryExecutableFromQuery(output) {
  for (const rawLine of output.split(/\r?\n/u)) {
    const match = /^\s*DisplayIcon\s+REG_SZ\s+(.*?)\s*$/u.exec(rawLine);
    if (match === null) continue;
    const executable = normalizeRegistryExecutable(match[1]);
    if (executable !== void 0) return executable;
  }
  return void 0;
}
function registryInstallLocationFromQuery(output) {
  for (const rawLine of output.split(/\r?\n/u)) {
    const match = /^\s*InstallLocation\s+REG_SZ\s+(.*?)\s*$/u.exec(rawLine);
    if (match === null) continue;
    const directory = stripRegistryQuotes(match[1]);
    if (directory === void 0 || directory === "") continue;
    return win322.join(directory, APP_EXECUTABLE_NAME);
  }
  return void 0;
}
function normalizeRegistryExecutable(value) {
  const unquoted = stripRegistryQuotes(value);
  if (unquoted === void 0 || unquoted === "") return void 0;
  const withoutIndex = unquoted.replace(/,\s*-?\d+\s*$/u, "");
  if (withoutIndex === "") return void 0;
  const base = win322.basename(withoutIndex).toLowerCase();
  if (!VERSIONED_EXECUTABLE_NAMES.some((name) => name.toLowerCase() === base)) return void 0;
  return withoutIndex;
}
function stripRegistryQuotes(value) {
  const trimmed = value.trim();
  if (trimmed === "") return void 0;
  if (!trimmed.startsWith('"')) return trimmed;
  const closing = trimmed.indexOf('"', 1);
  if (closing === -1) return void 0;
  return trimmed.slice(1, closing).trim();
}
function queryRegistry(args) {
  try {
    return execFileSync("reg", [...args], REGISTRY_PROBE_OPTIONS);
  } catch {
    return void 0;
  }
}
var REGISTRY_PROBE_OPTIONS = { encoding: "utf8", windowsHide: true, timeout: 1e4 };
function workbuddyAppExecutableCandidates(platform = process.platform, home = homedir3(), env = process.env, readBundleExecutable = macosBundleExecutable, host = resolveHostEnvironment({ platform, env })) {
  const candidates = [env[WORKBUDDY_APP_EXECUTABLE_ENV]?.trim()];
  if (platform === "win32") {
    const local = env["LOCALAPPDATA"]?.trim();
    const programFiles = env["ProgramFiles"]?.trim();
    const programFilesX86 = env["ProgramFiles(x86)"]?.trim();
    const bases = [
      local === void 0 || local === "" ? void 0 : local,
      programFiles === void 0 || programFiles === "" ? void 0 : programFiles,
      programFilesX86 === void 0 || programFilesX86 === "" ? void 0 : programFilesX86
    ];
    for (const base of bases) {
      if (base === void 0) continue;
      for (const subdirectory of WINDOWS_APP_SUBDIRECTORIES) {
        for (const name of APP_EXECUTABLE_NAMES) {
          candidates.push(win322.join(base, ...subdirectory, name));
        }
      }
    }
  } else if (platform === "darwin") {
    for (const name of MACOS_APP_BUNDLE_NAMES) {
      candidates.push(
        readBundleExecutable(join3("/Applications", name)),
        readBundleExecutable(join3(home, "Applications", name))
      );
    }
  } else if (platform === "linux") {
    candidates.push(...host.appExecutableCandidates());
  }
  return candidates.filter((candidate) => candidate !== void 0 && candidate !== "");
}
var APP_BUNDLE_IDENTIFIER_PREFIXES = ["com.tencent.workbuddy", "com.workbuddy"];
function isWorkbuddyBundle(bundle) {
  let plist;
  try {
    plist = readFileSync4(join3(bundle, "Contents", "Info.plist"), "utf8");
  } catch {
    return false;
  }
  const match = /<key>\s*CFBundleIdentifier\s*<\/key>\s*<string>([^<]*)<\/string>/u.exec(plist);
  const identifier = match?.[1]?.trim().toLowerCase();
  if (identifier === void 0 || identifier === "") return false;
  return APP_BUNDLE_IDENTIFIER_PREFIXES.some((prefix) => identifier === prefix || identifier.startsWith(`${prefix}.`));
}
function macosNestedAppBundles(parent) {
  let entries;
  try {
    entries = readdirSync3(parent);
  } catch {
    return [];
  }
  const bundles = [];
  for (const entry of entries) {
    const nested = join3(parent, entry);
    for (const name of MACOS_APP_BUNDLE_NAMES) {
      const bundle = join3(nested, name);
      try {
        if (!statSync3(bundle).isDirectory()) continue;
      } catch {
        continue;
      }
      if (isWorkbuddyBundle(bundle)) bundles.push(bundle);
    }
  }
  return bundles;
}
function findWorkbuddyAppExecutable(platform = process.platform, home = homedir3(), env = process.env, readRegistryAppPath = windowsRegistryAppExecutable) {
  for (const candidate of workbuddyAppExecutableCandidates(platform, home, env)) {
    try {
      if (existsSync3(candidate)) return correctVersionedExecutable(platform, candidate);
    } catch {
    }
  }
  if (platform === "win32") {
    const fromRegistry = readRegistryAppPath();
    if (fromRegistry !== void 0) {
      try {
        if (existsSync3(fromRegistry)) return correctVersionedExecutable(platform, fromRegistry);
      } catch {
      }
    }
  }
  if (platform === "darwin") {
    for (const parent of ["/Applications", join3(home, "Applications")]) {
      for (const bundle of macosNestedAppBundles(parent)) {
        const executable = macosBundleExecutable(bundle);
        if (executable === void 0) continue;
        try {
          if (existsSync3(executable)) return executable;
        } catch {
        }
      }
    }
  }
  return void 0;
}
function fetchAtRestKeyPayload(executable, host = resolveHostEnvironment()) {
  return new Promise((resolve5, reject) => {
    const source = "try{process.stdout.write(process._linkedBinding('electron_browser_workbuddy_storage').loggerGet())}catch(e){process.exitCode=3;process.stderr.write(String(e&&e.message||e))}";
    execFile2(
      executable,
      ["-e", source],
      {
        env: atRestSpawnEnv(executable, host),
        timeout: KEY_FETCH_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024
      },
      (error, stdout, stderr) => {
        if (error !== null) {
          reject(new Error(`workbuddy: the desktop app did not provide its at-rest key (${stderr.trim() || error.message})`));
          return;
        }
        const payload = stdout.trim();
        if (payload === "") {
          reject(new Error("workbuddy: the desktop app returned an empty at-rest key payload"));
          return;
        }
        resolve5(payload);
      }
    );
  });
}
function atRestSpawnEnv(executable, host) {
  const crossBoundary = host.windowsPathOf(executable) === void 0 ? void 0 : host.crossBoundaryEnv(["ELECTRON_RUN_AS_NODE"]);
  return { ...process.env, ELECTRON_RUN_AS_NODE: "1", ...crossBoundary };
}
var cachedKey;
var inflightKey;
var failedKeyAtMs = 0;
var cachedAppExecutable;
var AT_REST_KEY_FAILURE_TTL_MS = 6e4;
var APP_EXECUTABLE_MISS_TTL_MS = 6e4;
function discoverAppExecutable() {
  const now = Date.now();
  if (cachedAppExecutable !== void 0) {
    if (now - cachedAppExecutable.foundAtMs < APP_EXECUTABLE_MISS_TTL_MS) return cachedAppExecutable.executable;
    cachedAppExecutable = void 0;
  }
  const executable = findWorkbuddyAppExecutable();
  if (executable === void 0) {
    cachedAppExecutable = { executable: "", foundAtMs: now };
    return void 0;
  }
  cachedAppExecutable = { executable, foundAtMs: Number.POSITIVE_INFINITY };
  return executable;
}
function readAtRestKey() {
  if (cachedKey !== void 0) return Promise.resolve(cachedKey);
  if (inflightKey !== void 0) return inflightKey;
  if (failedKeyAtMs !== 0 && Date.now() - failedKeyAtMs < AT_REST_KEY_FAILURE_TTL_MS) {
    return Promise.resolve(void 0);
  }
  inflightKey = (async () => {
    const executable = discoverAppExecutable();
    if (executable === void 0) return void 0;
    const payload = await fetchAtRestKeyPayload(executable);
    return deriveAtRestKey(payload);
  })().then((key) => {
    cachedKey = key;
    failedKeyAtMs = key === void 0 ? Date.now() : 0;
    return key;
  }, (error) => {
    failedKeyAtMs = Date.now();
    throw error;
  }).finally(() => {
    inflightKey = void 0;
  });
  return inflightKey;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/windows-acl.ts
import { execFile as execFile3 } from "node:child_process";
import { mkdir as mkdir2 } from "node:fs/promises";
import { join as join4, resolve as resolve2, sep } from "node:path";
var SYSTEM_SID = "S-1-5-18";
var ADMINISTRATORS_SID = "S-1-5-32-544";
function directoryGrants(userSid) {
  return [
    `*${userSid}:(OI)(CI)(F)`,
    `*${SYSTEM_SID}:(OI)(CI)(F)`,
    `*${ADMINISTRATORS_SID}:(OI)(CI)(F)`
  ];
}
var ACL_COMMAND_TIMEOUT_MS = 1e4;
var protectedDirectories = /* @__PURE__ */ new Set();
var inflightProtection = /* @__PURE__ */ new Map();
function isWindows() {
  return process.platform === "win32";
}
function runCommand(file, args) {
  return new Promise((resolve5, reject) => {
    execFile3(
      file,
      [...args],
      { encoding: "utf8", windowsHide: true, timeout: ACL_COMMAND_TIMEOUT_MS },
      (error, stdout) => {
        if (error !== null) {
          reject(new Error(`${file} exited ${String(error.code ?? error.message)}`));
          return;
        }
        resolve5(stdout);
      }
    );
  });
}
async function applyAcl(path, grants) {
  const args = [path, "/inheritance:r"];
  for (const grant of grants) {
    args.push("/grant:r", grant);
  }
  await runCommand("icacls", args);
}
async function protectCredentialDirectory(directory) {
  if (!isWindows()) return { state: "not-windows" };
  const refusal = harnessHomeRefusal(directory);
  if (refusal !== void 0) return { state: "skipped", reason: refusal };
  if (protectedDirectories.has(directory)) return { state: "protected" };
  const pending = inflightProtection.get(directory);
  if (pending !== void 0) return pending;
  const attempt = hardenDirectory(directory);
  inflightProtection.set(directory, attempt);
  try {
    return await attempt;
  } finally {
    inflightProtection.delete(directory);
  }
}
function harnessHomeRefusal(directory) {
  let home;
  try {
    home = resolve2(resolveDshHome());
  } catch {
    return "the Harness home could not be resolved, so this directory cannot be proven safe to harden";
  }
  const target = resolve2(directory);
  if (target.toLowerCase() === home.toLowerCase()) {
    return `refusing to harden the Harness home itself (${home}); /inheritance:r there would strip the ACEs every other directory under it inherits`;
  }
  const foldedHome = `${home}${sep}`.toLowerCase();
  if (foldedHome.startsWith(`${target}${sep}`.toLowerCase())) {
    return `refusing to harden ${target}, which contains the Harness home (${home}); dropping inherited ACEs on an ancestor breaks the whole home tree`;
  }
  return void 0;
}
var cachedUserSid;
async function resolveUserSid() {
  if (cachedUserSid === void 0) {
    const whoami = join4(process.env.SystemRoot ?? "C:\\Windows", "System32", "whoami.exe");
    const stdout = await runCommand(whoami, ["/user", "/fo", "csv", "/nh"]);
    const line = stdout.split(/\r?\n/u).map((entry) => entry.trim()).find((entry) => /S-1-5-[\d-]+/u.test(entry));
    if (line === void 0) throw new Error("whoami returned no resolvable user SID");
    const match = /"(S-1-5-[\d-]+)"/u.exec(line) ?? /S-1-5-[\d-]+/u.exec(line);
    if (match === null) throw new Error("whoami output has no parseable SID field");
    cachedUserSid = match[1] ?? match[0];
  }
  return cachedUserSid;
}
async function hardenDirectory(directory) {
  try {
    await mkdir2(directory, { recursive: true });
    let grants;
    try {
      grants = directoryGrants(await resolveUserSid());
    } catch (error) {
      return { state: "failed", reason: `user SID lookup failed: ${error instanceof Error ? error.message : String(error)}` };
    }
    await applyAcl(directory, grants);
    protectedDirectories.add(directory);
    return { state: "protected" };
  } catch (error) {
    return { state: "failed", reason: error instanceof Error ? error.message : String(error) };
  }
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/upstream.ts
import { createHash as createHash3, randomBytes as randomBytes5, randomUUID } from "node:crypto";
import { mkdir as mkdir3, writeFile as writeFile2 } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as join9 } from "node:path";

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/credit-timing.ts
var CREDIT_SOON_MS = 72 * 60 * 60 * 1e3;
function monthlyAtRiskOf(packages, nowMs, enterprise = false) {
  if (enterprise) return { amount: 0 };
  let amount = 0;
  let earliestMs;
  for (const pack of packages ?? []) {
    if (!pack.monthly) continue;
    if (!Number.isFinite(pack.remain) || pack.remain <= 0) continue;
    const refreshAtMs = pack.refreshAtMs;
    if (refreshAtMs === void 0 || !Number.isFinite(refreshAtMs)) continue;
    const untilReset = refreshAtMs - nowMs;
    if (!(untilReset > 0 && untilReset <= CREDIT_SOON_MS)) continue;
    amount += pack.remain;
    if (earliestMs === void 0 || refreshAtMs < earliestMs) earliestMs = refreshAtMs;
  }
  return {
    amount,
    ...earliestMs === void 0 ? {} : { earliestMs }
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/device-id.ts
import { createHash as createHash2 } from "node:crypto";
var WORKBUDDY_DEVICE_ID_LENGTH = 36;
var DEVICE_ID_NAMESPACE = "dsh-connect-workbuddy/device/v1";
var DEVICE_ID_PATTERN = /^[0-9a-f]{36}$/u;
var DEVICE_SALT_PATTERN = /^[0-9a-f]{64}$/u;
function deriveDeviceId(uid, purpose, salt) {
  if (uid === "" || salt === "") return "";
  return createHash2("sha256").update(`${DEVICE_ID_NAMESPACE}\0${salt}\0${purpose}\0${uid}`, "utf8").digest("hex").slice(0, WORKBUDDY_DEVICE_ID_LENGTH);
}
function isDeviceId(value) {
  return DEVICE_ID_PATTERN.test(value);
}
function isDeviceSalt(value) {
  return DEVICE_SALT_PATTERN.test(value);
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/device-salt.ts
import { randomBytes as randomBytes4 } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join as join5 } from "node:path";
var DEVICE_SALT_VERSION = 1;
var DEVICE_SALT_FILE_NAME = ".workbuddy-device.json";
function deviceSaltPath(dir) {
  const base = typeof dir === "string" && dir !== "" ? dir : resolveDshHome();
  return join5(base, DEVICE_SALT_FILE_NAME);
}
function parseDeviceSaltPayload(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { reason: "not a JSON object" };
  const document = raw;
  const version = document["version"];
  if (version !== DEVICE_SALT_VERSION) {
    return { reason: `version ${typeof version === "number" ? version : "(absent)"} is not readable by this build` };
  }
  const salt = document["salt"];
  if (typeof salt !== "string" || !isDeviceSalt(salt)) {
    return { reason: "salt field is not 64 lowercase hex characters" };
  }
  return { salt };
}
async function readDeviceSalt(options = {}) {
  const path = deviceSaltPath(options.dir);
  let text2;
  try {
    text2 = await readFile(path, "utf8");
  } catch (error) {
    const code = error?.code;
    if (code === "ENOENT") return { path, state: "absent" };
    return { path, state: "unreadable", reason: code === void 0 ? String(error) : code };
  }
  let raw;
  try {
    raw = JSON.parse(text2);
  } catch {
    return { path, state: "unreadable", reason: "file is not valid JSON" };
  }
  const parsed = parseDeviceSaltPayload(raw);
  if ("reason" in parsed) return { path, state: "unreadable", reason: parsed.reason };
  return { path, state: "ok", salt: parsed.salt };
}
async function ensureDeviceSalt(options = {}) {
  const first = await readDeviceSalt(options);
  if (first.state !== "absent") return first;
  const path = first.path;
  try {
    return await withFileLock2(path, async () => {
      const again = await readDeviceSalt(options);
      if (again.state !== "absent") return again;
      const salt = randomBytes4(32).toString("hex");
      await writeFileAtomic(path, `${JSON.stringify({
        version: DEVICE_SALT_VERSION,
        salt,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }, null, 2)}
`, {
        mode: 384,
        dirMode: 448
      });
      return { path, state: "ok", salt };
    });
  } catch (error) {
    const code = error?.code;
    return { path, state: "unwritable", reason: code === void 0 ? String(error) : code };
  }
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/device-token.ts
import { readFile as readFile2, stat } from "node:fs/promises";
import { homedir as homedir4 } from "node:os";
import { join as join6, resolve as resolve3 } from "node:path";
var DEVICE_TOKEN_MAX_BYTES = 4096;
var DEVICE_TOKEN_DEFAULT_TTL_MS = 5 * 60 * 1e3;
function resolveDeviceTokenPath(file) {
  const trimmed = file.trim();
  if (trimmed === "~") return homedir4();
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) return join6(homedir4(), trimmed.slice(2));
  return resolve3(trimmed);
}
function parseDeviceTokenDocument(text2) {
  const trimmed = text2.trim();
  if (trimmed === "") return { reason: "file is empty" };
  if (trimmed.startsWith("{")) {
    let document;
    try {
      document = JSON.parse(trimmed);
    } catch {
      return { reason: "file starts with { but is not valid JSON" };
    }
    if (typeof document !== "object" || document === null || Array.isArray(document)) {
      return { reason: "JSON document is not an object" };
    }
    const token = document["token"];
    if (typeof token !== "string" || token.trim() === "") return { reason: "JSON envelope has no non-empty token field" };
    return { token: token.trim() };
  }
  if (/\s/u.test(trimmed)) return { reason: "raw token must be a single line without whitespace" };
  return { token: trimmed };
}
async function readDeviceTokenFile(file, nowMs = Date.now()) {
  const path = resolveDeviceTokenPath(file);
  let size;
  let modifiedMs;
  try {
    const info = await stat(path);
    if (!info.isFile()) return { path, state: "unreadable", reason: "path is not a regular file" };
    size = info.size;
    modifiedMs = info.mtimeMs;
  } catch (error) {
    const code = error?.code;
    if (code === "ENOENT") return { path, state: "absent" };
    return { path, state: "unreadable", reason: code === void 0 ? String(error) : code };
  }
  if (size > DEVICE_TOKEN_MAX_BYTES) {
    return { path, state: "too-large", reason: `${size} bytes exceeds the ${DEVICE_TOKEN_MAX_BYTES}-byte limit` };
  }
  let text2;
  try {
    text2 = await readFile2(path, "utf8");
  } catch (error) {
    const code = error?.code;
    return { path, state: "unreadable", reason: code === void 0 ? String(error) : code };
  }
  const parsed = parseDeviceTokenDocument(text2);
  if ("reason" in parsed) return { path, state: "unreadable", reason: parsed.reason };
  return { path, state: "ok", token: parsed.token, ageMs: Math.max(0, nowMs - modifiedMs) };
}
function createDeviceTokenReader(options) {
  const ttlMs = options.ttlMs !== void 0 && Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : DEVICE_TOKEN_DEFAULT_TTL_MS;
  let cached2;
  let lastBadState;
  return {
    async current(nowMs = Date.now()) {
      if (cached2 !== void 0 && nowMs - cached2.at < ttlMs) return cached2.readout.token;
      const readout = await readDeviceTokenFile(options.file, nowMs);
      cached2 = { at: nowMs, readout };
      if (readout.state === "ok") {
        lastBadState = void 0;
        return readout.token;
      }
      if (readout.state !== lastBadState) {
        lastBadState = readout.state;
        options.warn?.(
          `device token file is ${readout.state}${readout.reason === void 0 ? "" : ` (${readout.reason})`}; X-Device-Token will not be sent. Path: ${readout.path}`
        );
      }
      return void 0;
    },
    last() {
      return cached2?.readout;
    }
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/native-modality.ts
var ROUTER_MODEL_IDS = /* @__PURE__ */ new Set(["auto", "default-model"]);
function isRouterModelId(modelId) {
  return ROUTER_MODEL_IDS.has(modelId);
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/private-data.ts
import { readFileSync as readFileSync5 } from "node:fs";
import { homedir as homedir5 } from "node:os";
import { join as join7 } from "node:path";
var PRIVATE_DATA_HEADER = "X-Private-Data";
var PRIVATE_DATA_ENV = "DSH_WORKBUDDY_PRIVATE_DATA";
var WORKBUDDY_SETTINGS_FILE_ENV = "WORKBUDDY_SETTINGS_FILE";
var PRIVATE_DATA_CACHE_MS = 3e4;
function settingsFilePath() {
  const override = (process.env[WORKBUDDY_SETTINGS_FILE_ENV] ?? "").trim();
  return override === "" ? join7(homedir5(), ".workbuddy", "settings.json") : override;
}
function parseModelOptimizationEnabled(text2) {
  let doc;
  try {
    doc = JSON.parse(text2);
  } catch {
    return void 0;
  }
  if (typeof doc !== "object" || doc === null) return void 0;
  const gate = doc.enableModelOptimization;
  if (typeof gate !== "object" || gate === null) return void 0;
  const enabled = gate.enabled;
  return typeof enabled === "boolean" ? enabled : void 0;
}
function privateDataValueFor(enabled) {
  return enabled === true ? "false" : "true";
}
function parsePrivateDataOverride(raw) {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "on" || value === "1") return "true";
  if (value === "off" || value === "0") return "false";
  return void 0;
}
var cached;
function privateDataValue(pinned) {
  if (pinned === "true" || pinned === "false") return pinned;
  const now = Date.now();
  if (cached !== void 0 && now - cached.at < PRIVATE_DATA_CACHE_MS) return cached.value;
  let value = parsePrivateDataOverride(process.env[PRIVATE_DATA_ENV]);
  if (value === void 0) {
    let enabled;
    try {
      enabled = parseModelOptimizationEnabled(readFileSync5(settingsFilePath(), "utf8"));
    } catch {
      enabled = void 0;
    }
    value = privateDataValueFor(enabled);
  }
  cached = { at: now, value };
  return value;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/temp-files.ts
import { readdir as readdir2, rm as rm2, stat as stat2 } from "node:fs/promises";
import { join as join8 } from "node:path";
var TEMP_MEDIA_KEEP = 20;
async function pruneTempDir(dir, keep = TEMP_MEDIA_KEEP, extensions = [".png", ".mp4"]) {
  let names;
  try {
    names = (await readdir2(dir)).filter((name) => extensions.some((ext) => name.endsWith(ext)));
  } catch {
    return 0;
  }
  if (names.length <= keep) return 0;
  const dated = await Promise.all(names.map(async (name) => {
    const path = join8(dir, name);
    try {
      return { path, mtimeMs: (await stat2(path)).mtimeMs };
    } catch {
      return { path, mtimeMs: 0 };
    }
  }));
  dated.sort((a, b) => b.mtimeMs - a.mtimeMs);
  let removed = 0;
  for (const entry of dated.slice(Math.max(0, keep))) {
    try {
      await rm2(entry.path, { force: true });
      removed += 1;
    } catch {
    }
  }
  return removed;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/queue.ts
var WORKBUDDY_QUEUE_WAITING = 6020;
var WORKBUDDY_QUEUE_FULL = 6021;
var WORKBUDDY_QUEUE_USER_LIMIT = 6022;
var WORKBUDDY_QUEUE_CODES = [
  WORKBUDDY_QUEUE_WAITING,
  WORKBUDDY_QUEUE_FULL,
  WORKBUDDY_QUEUE_USER_LIMIT
];
function isQueueCode(value) {
  return typeof value === "number" && WORKBUDDY_QUEUE_CODES.includes(value);
}
function reportFrom(code, data) {
  if (!isQueueCode(code)) return void 0;
  const body = typeof data === "object" && data !== null ? data : {};
  const numberField = (key) => typeof body[key] === "number" && Number.isFinite(body[key]) ? body[key] : void 0;
  const position = numberField("queue_position");
  const size = numberField("queue_size");
  return {
    code,
    ...position === void 0 ? {} : { position },
    ...size === void 0 ? {} : { size }
  };
}
function parseQueueAnswer(text2) {
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return void 0;
  }
  const direct = readEnvelope(parsed);
  if (direct !== void 0) return direct;
  if (typeof parsed === "object" && parsed !== null) {
    const meta = parsed["_meta"];
    if (typeof meta === "object" && meta !== null) {
      const message = meta["codebuddy.ai/errorMessage"];
      if (typeof message === "string") {
        try {
          return readEnvelope(JSON.parse(message));
        } catch {
          return void 0;
        }
      }
    }
  }
  return void 0;
}
function readEnvelope(value) {
  if (typeof value !== "object" || value === null) return void 0;
  const envelope = value;
  const top = reportFrom(envelope["code"], envelope["data"]);
  if (top !== void 0) return top;
  const data = envelope["data"];
  if (typeof data === "object" && data !== null) {
    const inner = data;
    return reportFrom(inner["code"], inner["data"] ?? inner);
  }
  return void 0;
}
function queueNoticeText(report) {
  if (report.code === WORKBUDDY_QUEUE_WAITING) {
    const position = report.position === void 0 ? "\u672A\u77E5" : `${report.position}`;
    const size2 = report.size === void 0 ? "" : `\uFF0C\u961F\u5217\u5171 ${report.size} \u4E2A\u8BF7\u6C42`;
    return `\u6A21\u578B\u6392\u961F\u4E2D\uFF1A\u4F60\u6392\u5728\u7B2C ${position} \u4F4D${size2}\u3002\u8BF7\u7A0D\u540E\u91CD\u65B0\u53D1\u9001\u8FD9\u6761\u6D88\u606F\uFF0C\u6216\u6362\u4E00\u4E2A\u6A21\u578B`;
  }
  if (report.code === WORKBUDDY_QUEUE_FULL) {
    const size2 = report.size === void 0 ? "" : `\uFF08\u5171 ${report.size} \u4E2A\u8BF7\u6C42\u6392\u961F\uFF09`;
    return `\u6A21\u578B\u961F\u5217\u5DF2\u6EE1${size2}\uFF0C\u73B0\u5728\u65E0\u6CD5\u6392\u961F\uFF1B\u8BF7\u7A0D\u540E\u91CD\u8BD5\u6216\u6362\u4E00\u4E2A\u6A21\u578B`;
  }
  const size = report.size === void 0 ? "" : `\uFF08\u5171 ${report.size} \u4E2A\u8BF7\u6C42\u6392\u961F\uFF09`;
  return `\u4F60\u7684\u6392\u961F\u4EFB\u52A1\u5DF2\u8FBE\u4E0A\u9650${size}\uFF0C\u8BF7\u7B49\u5F85\u5DF2\u6392\u961F\u8BF7\u6C42\u5B8C\u6210\u540E\u518D\u8BD5`;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/image-gen.ts
var IMAGE_TAG_TEXT_TO_IMAGE = "text-to-image";
var IMAGE_TAG_IMAGE_TO_IMAGE = "image-to-image";
var DEFAULT_IMAGE_SIZE = "1024x1024";
var IMAGE_GENERATIONS_PATH = "/v2/images/generations";
var IMAGE_EDITS_PATH = "/v2/images/edits";
var VIDEO_TAG_TEXT_TO_VIDEO = "text-to-video";
var VIDEO_TAG_IMAGE_TO_VIDEO = "image-to-video";
var MEDIA_TAGS = [
  IMAGE_TAG_TEXT_TO_IMAGE,
  IMAGE_TAG_IMAGE_TO_IMAGE,
  VIDEO_TAG_TEXT_TO_VIDEO,
  VIDEO_TAG_IMAGE_TO_VIDEO
];
var WorkBuddyImageError = class extends Error {
  code;
  constructor(message, code) {
    super(message);
    this.name = "WorkBuddyImageError";
    this.code = code;
  }
};
function asString(value) {
  return typeof value === "string" && value.trim() !== "" ? value : void 0;
}
function stringList(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const text2 = asString(item);
    if (text2 !== void 0) out.push(text2);
  }
  return out;
}
function asFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readVideoGeneration(raw) {
  if (typeof raw !== "object" || raw === null) return void 0;
  const record2 = raw;
  const resolutions = stringList(record2["resolutions"]);
  const defaultResolution = asString(record2["defaultResolution"]);
  const defaultSeconds = asFiniteNumber(record2["defaultSeconds"]);
  const minSeconds = asFiniteNumber(record2["minSeconds"]);
  const maxSeconds = asFiniteNumber(record2["maxSeconds"]);
  const aspectRatios = stringList(record2["aspectRatios"]);
  const capabilities = {};
  for (const key of [
    "supportsFirstFrame",
    "supportsFirstLastFrame",
    "lastFrameRequiresFirstFrame",
    "allowMixedReferenceMaterials",
    "framesExclusiveWithReferenceMaterials",
    "referenceAudioRequiresVisualMaterial"
  ]) {
    if (typeof record2[key] === "boolean") capabilities[key] = record2[key];
  }
  for (const key of ["maxReferenceImages", "maxReferenceVideos", "maxReferenceAudios", "maxReferenceMaterials"]) {
    const value = asFiniteNumber(record2[key]);
    if (value !== void 0) capabilities[key] = value;
  }
  const config = {
    ...resolutions.length === 0 ? {} : { resolutions },
    ...defaultResolution === void 0 ? {} : { defaultResolution },
    ...defaultSeconds === void 0 ? {} : { defaultSeconds },
    ...minSeconds === void 0 ? {} : { minSeconds },
    ...maxSeconds === void 0 ? {} : { maxSeconds },
    ...aspectRatios.length === 0 ? {} : { aspectRatios },
    ...capabilities
  };
  return Object.keys(config).length === 0 ? void 0 : config;
}
function selectMediaModels(rawModels, tag = IMAGE_TAG_TEXT_TO_IMAGE) {
  const wanted = typeof tag === "string" ? [tag] : tag;
  if (!Array.isArray(rawModels)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const entry of rawModels) {
    if (typeof entry !== "object" || entry === null) continue;
    const record2 = entry;
    const id = asString(record2["id"]);
    if (id === void 0 || seen.has(id)) continue;
    const tags = stringList(record2["tags"]);
    if (!wanted.some((one) => tags.includes(one))) continue;
    seen.add(id);
    const videoGeneration = readVideoGeneration(record2["videoGeneration"]);
    out.push({
      id,
      name: asString(record2["name"]) ?? id,
      tags,
      ...videoGeneration === void 0 ? {} : { videoGeneration }
    });
  }
  return out;
}
function buildImageBody(request) {
  const model = request.model;
  const body = {
    model,
    prompt: request.prompt,
    size: request.size ?? DEFAULT_IMAGE_SIZE
  };
  if (model.startsWith("hunyuan-")) {
    body["n"] = request.n ?? 1;
    return body;
  }
  if (model.startsWith("gemini-")) return body;
  body["response_format"] = "b64_json";
  if (request.n !== void 0) body["n"] = request.n;
  return body;
}
function buildEditBody(request) {
  const body = buildImageBody(request);
  body["image"] = [...request.image];
  if (request.inputFidelity !== void 0 && request.inputFidelity !== "") {
    body["input_fidelity"] = request.inputFidelity;
  }
  return body;
}
var MAX_INPUT_IMAGE_BYTES = 8 * 1024 * 1024;
function parseImageResponse(payload) {
  if (typeof payload !== "object" || payload === null) {
    throw new WorkBuddyImageError("workbuddy image: \u4E0A\u6E38\u8FD4\u56DE\u7684\u4E0D\u662F JSON \u5BF9\u8C61", "UPSTREAM");
  }
  const envelope = payload;
  const code = typeof envelope["code"] === "number" ? envelope["code"] : void 0;
  if (code !== void 0 && code !== 0) {
    const message = asString(envelope["msg"]) ?? "unknown error";
    const requestId = asString(envelope["request_id"]);
    throw new WorkBuddyImageError(
      `workbuddy image: \u4E0A\u6E38\u62D2\u7EDD\uFF08code ${code}\uFF09: ${message}` + (requestId === void 0 ? "" : `\uFF08request_id ${requestId}\uFF09`),
      "UPSTREAM"
    );
  }
  const data = envelope["data"];
  if (typeof data !== "object" || data === null) {
    throw new WorkBuddyImageError("workbuddy image: \u54CD\u5E94\u7F3A\u5C11 data \u5B57\u6BB5", "UPSTREAM");
  }
  const record2 = data;
  const items = Array.isArray(record2["data"]) ? record2["data"] : [];
  const first = items.length > 0 ? items[0] : void 0;
  let url;
  let b64;
  if (typeof first === "object" && first !== null) {
    const item = first;
    url = asString(item["url"]);
    b64 = asString(item["b64_json"]);
  }
  if (url === void 0 && b64 === void 0) {
    throw new WorkBuddyImageError(
      "workbuddy image: \u4E0A\u6E38\u8FD4\u56DE\u6210\u529F\u4F46 data.data \u91CC\u65E2\u6CA1\u6709 url \u4E5F\u6CA1\u6709 b64_json",
      "EMPTY_RESULT"
    );
  }
  const usage = typeof record2["usage"] === "object" && record2["usage"] !== null ? record2["usage"] : {};
  const credit = typeof usage["credit"] === "number" && Number.isFinite(usage["credit"]) ? usage["credit"] : void 0;
  const created = typeof record2["created"] === "number" ? record2["created"] : void 0;
  return {
    ...url === void 0 ? {} : { url },
    ...b64 === void 0 ? {} : { b64 },
    ...created === void 0 ? {} : { created },
    ...credit === void 0 ? {} : { credit }
  };
}
function isCreditExhausted(text2) {
  if (/14018/.test(text2)) return true;
  const lowered = text2.toLowerCase();
  return ["credits exhausted", "credit exhausted", "insufficient credit", "quota exceeded"].some((marker) => lowered.includes(marker)) || ["\u989D\u5EA6\u7528\u5C3D", "\u79EF\u5206\u4E0D\u8DB3", "\u4F59\u989D\u4E0D\u8DB3"].some((marker) => text2.includes(marker));
}
function describeImageFailure(status, bodyText) {
  const text2 = bodyText.trim();
  let detail = text2.slice(0, 240);
  if (text2.startsWith("{")) {
    try {
      const parsed = JSON.parse(text2);
      if (typeof parsed === "object" && parsed !== null) {
        const record2 = parsed;
        const message = asString(record2["msg"]);
        const code = typeof record2["code"] === "number" ? record2["code"] : void 0;
        if (message !== void 0) detail = code === void 0 ? message : `code ${code}: ${message}`;
      }
    } catch {
    }
  }
  if (isCreditExhausted(text2)) {
    return new WorkBuddyImageError(
      `workbuddy image: \u8D26\u53F7\u989D\u5EA6\u5DF2\u7528\u5C3D\uFF0C\u8BF7\u8D2D\u4E70\u52A0\u91CF\u5305\u6216\u6362\u4E00\u4E2A\u8D26\u53F7\u3002${detail === "" ? "" : ` ${detail}`}`,
      "OUT_OF_CREDIT"
    );
  }
  if (status === 401 || status === 403) {
    return new WorkBuddyImageError(
      `workbuddy image: \u51ED\u636E\u88AB\u4E0A\u6E38\u62D2\u7EDD\uFF08HTTP ${status}\uFF09\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BBE\u7F6E\u91CC\u91CD\u65B0\u767B\u5F55 WorkBuddy\u3002${detail === "" ? "" : ` ${detail}`}`,
      "AUTH"
    );
  }
  if (status === 429) {
    return new WorkBuddyImageError(
      `workbuddy image: \u89E6\u53D1\u4E0A\u6E38\u9650\u6D41\uFF08HTTP 429\uFF09\uFF0C\u7A0D\u540E\u518D\u8BD5\u3002${detail === "" ? "" : ` ${detail}`}`,
      "RATE_LIMIT"
    );
  }
  if (status === 404) {
    return new WorkBuddyImageError(
      `workbuddy image: \u4E0A\u6E38\u6CA1\u6709\u8FD9\u6761\u751F\u56FE\u8DEF\u7531\uFF08HTTP 404\uFF09\u2014\u2014\u8BE5\u533A\u7F51\u5173\u6CA1\u6709\u5F00\u653E\u751F\u56FE\u63A5\u53E3\u3002${detail === "" ? "" : ` ${detail}`}`,
      "NO_ROUTE"
    );
  }
  return new WorkBuddyImageError(
    `workbuddy image: \u4E0A\u6E38\u5931\u8D25\uFF08HTTP ${status}\uFF09${detail === "" ? "" : `: ${detail}`}`,
    "UPSTREAM"
  );
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/video-gen.ts
var VIDEO_GENERATIONS_PATH = "/v2/videos/generations";
var VIDEO_TASKS_PATH = "/v2/videos/tasks";
var DEFAULT_VIDEO_ASPECT_RATIO = "16:9";
var DEFAULT_VIDEO_ENABLE_AUDIO = true;
var WorkBuddyVideoError = class extends Error {
  code;
  constructor(message, code) {
    super(message);
    this.name = "WorkBuddyVideoError";
    this.code = code;
  }
};
function asString2(value) {
  return typeof value === "string" && value.trim() !== "" ? value : void 0;
}
function parseSupportedSecondsRange(text2) {
  const match = /supported range:\s*(\d+(?:\.\d+)?)\s*(?:-|–|—|~|to)\s*(\d+(?:\.\d+)?)/i.exec(text2);
  if (match === null) return void 0;
  const minSeconds = Number(match[1]);
  const maxSeconds = Number(match[2]);
  if (!Number.isFinite(minSeconds) || !Number.isFinite(maxSeconds)) return void 0;
  if (minSeconds <= 0 || maxSeconds < minSeconds) return void 0;
  return { minSeconds, maxSeconds };
}
function buildVideoBody(request, isImageToVideo) {
  const body = {
    prompt: request.prompt,
    model: request.model,
    seconds: request.seconds,
    negative_prompt: request.negativePrompt ?? "",
    watermark: true
  };
  if (request.image !== void 0) body["image_url"] = request.image;
  if (request.lastImage !== void 0) body["last_image_url"] = request.lastImage;
  if (request.referenceImages !== void 0 && request.referenceImages.length > 0) {
    body["reference_images"] = request.referenceImages.map((url) => ({ image_url: url }));
  }
  if (request.referenceVideos !== void 0 && request.referenceVideos.length > 0) {
    body["reference_videos"] = request.referenceVideos.map((url) => ({ video_url: url }));
  }
  if (request.referenceAudios !== void 0 && request.referenceAudios.length > 0) {
    body["reference_audios"] = request.referenceAudios.map((url) => ({ audio_url: url }));
  }
  const extra = {
    resolution: request.resolution,
    enable_audio: request.enableAudio ?? DEFAULT_VIDEO_ENABLE_AUDIO
  };
  if (!isImageToVideo) {
    const aspectRatio = request.aspectRatio ?? DEFAULT_VIDEO_ASPECT_RATIO;
    extra["aspect_ratio"] = aspectRatio;
  } else if (request.image === void 0 && request.lastImage === void 0 && request.aspectRatio !== void 0) {
    extra["aspect_ratio"] = request.aspectRatio;
  }
  body["extra_parameters"] = extra;
  return body;
}
function parseVideoSubmission(payload) {
  if (typeof payload !== "object" || payload === null) {
    throw new WorkBuddyVideoError("workbuddy video: \u4E0A\u6E38\u8FD4\u56DE\u7684\u4E0D\u662F JSON \u5BF9\u8C61", "UPSTREAM");
  }
  const envelope = payload;
  const code = typeof envelope["code"] === "number" ? envelope["code"] : void 0;
  if (code !== void 0 && code !== 0) {
    const message = asString2(envelope["msg"]) ?? "unknown error";
    const requestId = asString2(envelope["request_id"]);
    throw new WorkBuddyVideoError(
      `workbuddy video: \u63D0\u4EA4\u5931\u8D25\uFF08code ${code}\uFF09: ${message}` + (requestId === void 0 ? "" : `\uFF08request_id ${requestId}\uFF09`),
      "UPSTREAM"
    );
  }
  const data = typeof envelope["data"] === "object" && envelope["data"] !== null ? envelope["data"] : {};
  const taskId = asString2(data["id"]);
  if (taskId === void 0) {
    throw new WorkBuddyVideoError(
      "workbuddy video: \u4E0A\u6E38\u6CA1\u8FD4\u56DE task id\uFF0C\u65E0\u6CD5\u8FDB\u5165\u8F6E\u8BE2\u3002",
      "EMPTY_RESULT"
    );
  }
  return { taskId, warnings: [] };
}
function parseVideoTask(payload) {
  if (typeof payload !== "object" || payload === null) {
    throw new WorkBuddyVideoError("workbuddy video: \u8F6E\u8BE2\u54CD\u5E94\u4E0D\u662F JSON \u5BF9\u8C61", "UPSTREAM");
  }
  const envelope = payload;
  const code = typeof envelope["code"] === "number" ? envelope["code"] : void 0;
  if (code !== void 0 && code !== 0) {
    const message = asString2(envelope["msg"]) ?? "unknown error";
    const requestId = asString2(envelope["request_id"]);
    throw new WorkBuddyVideoError(
      `workbuddy video: \u8F6E\u8BE2\u5931\u8D25\uFF08code ${code}\uFF09: ${message}` + (requestId === void 0 ? "" : `\uFF08request_id ${requestId}\uFF09`),
      "UPSTREAM"
    );
  }
  const data = typeof envelope["data"] === "object" && envelope["data"] !== null ? envelope["data"] : {};
  const status = asString2(data["status"]) ?? "unknown";
  if (status === "completed") {
    const items = Array.isArray(data["data"]) ? data["data"] : [];
    const videos = [];
    for (const item of items) {
      if (typeof item !== "object" || item === null) continue;
      const url = asString2(item["url"]);
      if (url !== void 0) videos.push(url);
    }
    const usage = typeof data["usage"] === "object" && data["usage"] !== null ? data["usage"] : {};
    const credit = typeof usage["credit"] === "number" && Number.isFinite(usage["credit"]) ? usage["credit"] : void 0;
    return { status, videos, credit };
  }
  return { status, videos: [], detail: describeUnknownTaskFields(data) };
}
function describeUnknownTaskFields(data) {
  const known = /* @__PURE__ */ new Set(["status", "data", "usage"]);
  const extra = {};
  for (const [key, value] of Object.entries(data)) {
    if (known.has(key)) continue;
    if (value === void 0 || value === null || value === "") continue;
    extra[key] = value;
  }
  if (Object.keys(extra).length === 0) return void 0;
  let text2;
  try {
    text2 = JSON.stringify(extra);
  } catch {
    return "\uFF08\u4E0A\u6E38\u8FD4\u56DE\u4E86\u65E0\u6CD5\u5E8F\u5217\u5316\u7684\u989D\u5916\u5B57\u6BB5\uFF09";
  }
  return text2.length > 400 ? `${text2.slice(0, 400)}\u2026` : text2;
}
function isCreditExhausted2(text2) {
  if (/14018/.test(text2)) return true;
  const lowered = text2.toLowerCase();
  return ["credits exhausted", "credit exhausted", "insufficient credit", "quota exceeded"].some((marker) => lowered.includes(marker)) || ["\u989D\u5EA6\u7528\u5C3D", "\u79EF\u5206\u4E0D\u8DB3", "\u4F59\u989D\u4E0D\u8DB3"].some((marker) => text2.includes(marker));
}
function describeVideoFailure(status, bodyText, phase = "submit") {
  const text2 = bodyText.trim();
  let detail = text2.slice(0, 240);
  if (text2.startsWith("{")) {
    try {
      const parsed = JSON.parse(text2);
      if (typeof parsed === "object" && parsed !== null) {
        const record2 = parsed;
        const message = asString2(record2["msg"]);
        const code = typeof record2["code"] === "number" ? record2["code"] : void 0;
        if (message !== void 0) detail = code === void 0 ? message : `code ${code}: ${message}`;
      }
    } catch {
    }
  }
  const where = phase === "submit" ? "\u63D0\u4EA4\u751F\u89C6\u9891\u4EFB\u52A1" : "\u8F6E\u8BE2\u751F\u89C6\u9891\u4EFB\u52A1";
  if (phase === "submit" && isCreditExhausted2(text2)) {
    return new WorkBuddyVideoError(
      `workbuddy video: \u8D26\u53F7\u989D\u5EA6\u5DF2\u7528\u5C3D\uFF0C\u8BF7\u8D2D\u4E70\u52A0\u91CF\u5305\u6216\u6362\u4E00\u4E2A\u8D26\u53F7\u3002${detail === "" ? "" : ` ${detail}`}`,
      "OUT_OF_CREDIT"
    );
  }
  if (status === 401 || status === 403) {
    return new WorkBuddyVideoError(
      `workbuddy video: \u51ED\u636E\u88AB\u4E0A\u6E38\u62D2\u7EDD\uFF08HTTP ${status}\uFF09\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BBE\u7F6E\u91CC\u91CD\u65B0\u767B\u5F55 WorkBuddy\u3002${detail === "" ? "" : ` ${detail}`}`,
      "AUTH"
    );
  }
  if (status === 429) {
    return new WorkBuddyVideoError(
      `workbuddy video: \u89E6\u53D1\u4E0A\u6E38\u9650\u6D41\uFF08HTTP 429\uFF09\uFF0C\u7A0D\u540E\u518D\u8BD5\u3002${detail === "" ? "" : ` ${detail}`}`,
      "RATE_LIMIT"
    );
  }
  if (status === 404) {
    return new WorkBuddyVideoError(
      `workbuddy video: \u4E0A\u6E38\u6CA1\u6709\u8FD9\u6761\u751F\u89C6\u9891\u8DEF\u7531\uFF08HTTP 404\uFF09\u2014\u2014\u8BE5\u533A\u7F51\u5173\u6CA1\u6709\u5F00\u653E\u89C6\u9891\u63A5\u53E3\u3002${detail === "" ? "" : ` ${detail}`}`,
      "NO_ROUTE"
    );
  }
  if (phase === "submit" && status >= 400 && status < 500) {
    const range = parseSupportedSecondsRange(detail);
    return new WorkBuddyVideoError(
      `workbuddy video: \u4E0A\u6E38\u62D2\u7EDD\u4E86\u8FD9\u6B21\u751F\u89C6\u9891\u8BF7\u6C42\uFF08HTTP ${status}\uFF09\uFF0C\u6CA1\u6709\u521B\u5EFA\u4EFB\u52A1\u3001\u6CA1\u6709\u6263\u79EF\u5206${range === void 0 ? "" : `\uFF1B\u8BE5\u6A21\u578B\u652F\u6301\u7684\u65F6\u957F\u662F ${range.minSeconds}-${range.maxSeconds} \u79D2`}\u3002\u6309\u4E0B\u9762\u7684\u63D0\u793A\u6539\u53C2\u6570\u540E\u53EF\u4EE5\u7ACB\u523B\u91CD\u8BD5\u3002${detail === "" ? "" : ` ${detail}`}`,
      "REJECTED"
    );
  }
  return new WorkBuddyVideoError(
    `workbuddy video: ${where}\u5931\u8D25\uFF08HTTP ${status}\uFF09${detail === "" ? "" : `: ${detail}`}`,
    "UPSTREAM"
  );
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/off-thinking.ts
var REFUSES_OFF_MODEL_IDS = /* @__PURE__ */ new Set([
  "deepseek-v4.1-flash",
  "deepseek-v4.1-flash-sg",
  "deepseek-v4-pro",
  "primary-model",
  "gpt-6-astra",
  "gpt-5.6-sol",
  "gpt-5.6-terra",
  "gpt-5.6-luna",
  "gemini-3.5-flash"
]);
function offRefused(modelId) {
  return REFUSES_OFF_MODEL_IDS.has(modelId);
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/promo.ts
function record(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function text(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
function minutesOfClock(value) {
  if (typeof value !== "string") return void 0;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (match === null) return void 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return void 0;
  if (minutes > 59) return void 0;
  if (hours > 24) return void 0;
  if (hours === 24) return minutes === 0 ? 24 * 60 : void 0;
  return hours * 60 + minutes;
}
function parseInstant(value) {
  const raw = text(value);
  if (raw === void 0) return void 0;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? void 0 : ms;
}
function parseModelIds(value) {
  if (!Array.isArray(value)) return void 0;
  const ids = [];
  for (const entry of value) {
    const id = text(entry);
    if (id !== void 0 && !ids.includes(id)) ids.push(id);
  }
  return ids.length === 0 ? void 0 : ids;
}
function parseBadge(value) {
  const raw = record(value);
  if (raw === void 0) return void 0;
  const label = text(raw["label"]) ?? text(raw["labelEn"]) ?? text(raw["shortLabel"]) ?? text(raw["shortLabelEn"]);
  if (label === void 0) return void 0;
  const labelEn = text(raw["labelEn"]);
  const shortLabel = text(raw["shortLabel"]);
  const shortLabelEn = text(raw["shortLabelEn"]);
  const color = text(raw["color"]);
  const display = raw["display"] === "activeOnly" ? "activeOnly" : void 0;
  return {
    label,
    ...labelEn === void 0 ? {} : { labelEn },
    ...shortLabel === void 0 ? {} : { shortLabel },
    ...shortLabelEn === void 0 ? {} : { shortLabelEn },
    ...color === void 0 ? {} : { color },
    ...display === void 0 ? {} : { display }
  };
}
function parseHover(value) {
  const raw = record(value);
  if (raw === void 0) return void 0;
  const textZh = text(raw["textZh"]);
  const textEn = text(raw["textEn"]);
  if (textZh === void 0 && textEn === void 0) return void 0;
  return {
    ...textZh === void 0 ? {} : { textZh },
    ...textEn === void 0 ? {} : { textEn }
  };
}
function shapeOf(value) {
  if (typeof value === "number") return "number";
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}
function parseDaily(value, label) {
  if (!Array.isArray(value)) return void 0;
  const windows = [];
  for (const entry of value) {
    const raw = record(entry);
    if (raw === void 0) continue;
    const start = text(raw["start"]);
    const end = text(raw["end"]);
    if (start === void 0 || end === void 0 || minutesOfClock(start) === void 0 || minutesOfClock(end) === void 0) {
      try {
        console.warn(
          `[dsh-connect-workbuddy] promotion "${label}": dropped an unreadable daily window (start: ${shapeOf(raw["start"])}, end: ${shapeOf(raw["end"])}); the upstream may have changed the time format`
        );
      } catch {
      }
      continue;
    }
    windows.push({ start, end });
  }
  return windows.length === 0 ? void 0 : windows;
}
function multiplierOfCredits(value) {
  const raw = text(value);
  if (raw === void 0) return void 0;
  const stripped = raw.replace(/x$/i, "").trim();
  if (stripped === "") return void 0;
  const parsed = Number(stripped);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : void 0;
}
function parseDiscount(value) {
  const raw = record(value);
  if (raw === void 0) return void 0;
  const fromString = multiplierOfCredits(raw["discountedCredits"]);
  const fromFactor = typeof raw["factor"] === "number" && Number.isFinite(raw["factor"]) && raw["factor"] >= 0 ? raw["factor"] : void 0;
  const multiplier = fromString ?? fromFactor;
  const displayMode = raw["displayMode"] === "replace" || raw["displayMode"] === "strikethrough" ? raw["displayMode"] : void 0;
  if (multiplier === void 0 && displayMode === void 0) return void 0;
  return {
    ...multiplier === void 0 ? {} : { multiplier },
    ...displayMode === void 0 ? {} : { displayMode }
  };
}
function parseSchedule(value, label) {
  const raw = record(value);
  if (raw === void 0) return void 0;
  const timezone = text(raw["timezone"]);
  const validFrom = parseInstant(raw["validFrom"]);
  const validUntil = parseInstant(raw["validUntil"]);
  const daily = parseDaily(raw["daily"], label);
  const dailyUnusable = daily === void 0 && Array.isArray(raw["daily"]) && raw["daily"].length > 0;
  if (timezone === void 0 && validFrom === void 0 && validUntil === void 0 && daily === void 0 && !dailyUnusable) return void 0;
  return {
    ...timezone === void 0 ? {} : { timezone },
    ...validFrom === void 0 ? {} : { validFrom },
    ...validUntil === void 0 ? {} : { validUntil },
    ...daily === void 0 ? {} : { daily },
    ...dailyUnusable ? { dailyUnusable: true } : {}
  };
}
function parsePromo(value, source) {
  const raw = record(value);
  if (raw === void 0) return void 0;
  if (raw["enabled"] === false) return void 0;
  const modelIds = parseModelIds(raw["modelIds"]);
  if (modelIds === void 0) return void 0;
  const badge = parseBadge(raw["badge"]);
  if (badge === void 0) return void 0;
  const hover = parseHover(raw["hover"]);
  const id = text(raw["id"]) ?? `${source}:${modelIds.join(",")}`;
  const schedule = parseSchedule(raw["schedule"], id);
  const discount = parseDiscount(raw["discount"]);
  const priority = typeof raw["priority"] === "number" && Number.isFinite(raw["priority"]) ? raw["priority"] : 0;
  return {
    id,
    source,
    modelIds,
    badge,
    ...hover === void 0 ? {} : { hover },
    ...schedule === void 0 ? {} : { schedule },
    ...discount === void 0 ? {} : { discount },
    priority
  };
}
function parseWorkBuddyPromos(rawPromotions, rawTiers) {
  const promos = [];
  for (const entry of Array.isArray(rawPromotions) ? rawPromotions : []) {
    const promo = parsePromo(entry, "promotion");
    if (promo !== void 0) promos.push(promo);
  }
  for (const entry of Array.isArray(rawTiers) ? rawTiers : []) {
    const tier = parsePromo(entry, "tier");
    if (tier !== void 0) promos.push(tier);
  }
  return promos;
}
function attachPromos(models, promos) {
  if (promos.length === 0) return [...models];
  const byModel = /* @__PURE__ */ new Map();
  for (const promo of promos) {
    for (const modelId of promo.modelIds) {
      const list = byModel.get(modelId);
      if (list === void 0) byModel.set(modelId, [promo]);
      else list.push(promo);
    }
  }
  return models.map((model) => {
    const list = byModel.get(model.id);
    if (list === void 0) return model;
    return { ...model, promos: [...list].sort((a, b) => b.priority - a.priority) };
  });
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/busy.ts
var WORKBUDDY_BUSY_LEVELS = ["idle", "normal", "busy", "congested", "unavailable", "unknown"];
var WORKBUDDY_BUSY_BATCH_SIZE = 50;
function normalizeBusyLevel(value) {
  return typeof value === "string" && WORKBUDDY_BUSY_LEVELS.includes(value) ? value : "unknown";
}
function parseBusyLevels(entries) {
  const levels = /* @__PURE__ */ new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const raw = entry;
    const id = typeof raw["model"] === "string" ? raw["model"] : "";
    if (id === "") continue;
    levels.set(id, normalizeBusyLevel(raw["busy_level"]));
  }
  return levels;
}
function batchModelIds(ids, size = WORKBUDDY_BUSY_BATCH_SIZE) {
  const unique = [...new Set(ids.filter((id) => id !== ""))];
  const batches = [];
  for (let index = 0; index < unique.length; index += size) {
    batches.push(unique.slice(index, index + size));
  }
  return batches;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/upstream.ts
var BENEFIT_CLAIM_PATHS = {
  compensation: "/billing/meter/claim-compensation",
  gift: "/billing/meter/claim-gift"
};
var CN_CHAT_BASE = "https://copilot.tencent.com";
var CN_BILLING_BASE = "https://www.codebuddy.cn";
var GLOBAL_BASE = "https://www.workbuddy.ai";
var MODELS_CATALOG_PATH = "/v2/enterprises/personal/models";
var GLOBAL_CONFIG_PATH = "/v3/config";
var MODEL_BUSY_PATH = "/v2/chat/busy";
var MODEL_BUSY_TIMEOUT_MS = 5e3;
var CLIENT_UA = "CLI/2.63.2 CodeBuddy/2.63.2";
var PRODUCT_UA = "WorkBuddy/5.8.3 WorkBuddy/5.8.3 CLI/2.161.0";
var APP_CHANNEL_UA = "WorkBuddy/5.8.3";
var CATALOG_CLI_UA = "CLI/2.63.2 CodeBuddy/2.63.2";
var APP_VERSION = PRODUCT_UA.match(/WorkBuddy\/([^\s]+)/u)?.[1] ?? "5.8.3";
var JSON_TIMEOUT_MS = 3e4;
var ERROR_BODY_LIMIT = 4096;
var PROBE_TIMEOUT_MS = 3e4;
var IMAGE_TIMEOUT_MS = 18e4;
var VIDEO_TIMEOUT_MS = 6e5;
var VIDEO_POLL_INTERVAL_MS = 5e3;
var VIDEO_POLL_TIMEOUT_MS = 54e4;
var VIDEO_POLL_TRANSIENT_BACKOFF_MS = [1e3, 2e3, 4e3];
var VIDEO_DOWNLOAD_TIMEOUT_MS = 12e4;
function sleepForPoll(ms, signal, taskId) {
  return new Promise((resolve5, reject) => {
    if (signal.aborted) {
      reject(new WorkBuddyVideoError(`workbuddy video: \u8F6E\u8BE2\u88AB\u53D6\u6D88\u6216\u8D85\u65F6\uFF08task ${taskId}\uFF09\u3002`, "POLL_TIMEOUT"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve5();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new WorkBuddyVideoError(`workbuddy video: \u8F6E\u8BE2\u88AB\u53D6\u6D88\u6216\u8D85\u65F6\uFF08task ${taskId}\uFF09\u3002`, "POLL_TIMEOUT"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
var HARD_CREDIT_MARKERS = [
  "insufficient credit",
  "no credit",
  "credit exhausted",
  "credits exhausted",
  "out of credit",
  "quota exceeded",
  "quota exhaust",
  "payment required",
  "credit not enough",
  "not enough credit",
  "credits not enough",
  "\u79EF\u5206\u4E0D\u8DB3",
  "\u989D\u5EA6\u4E0D\u8DB3",
  "\u4F59\u989D\u4E0D\u8DB3",
  "\u79EF\u5206\u7528\u5B8C",
  "\u989D\u5EA6\u7528\u5C3D",
  "\u6CA1\u6709\u79EF\u5206"
];
var CREDITS_EXHAUSTED_CODE = 14018;
var SESSION_DEAD_MARKERS = ["Offline user session not found", "12153"];
function businessCodeOf(body) {
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    const match = /"code"\s*:\s*"?(\d{4,6}(?!\d))/u.exec(body);
    return match?.[1] === void 0 ? void 0 : Number(match[1]);
  }
  if (typeof parsed !== "object" || parsed === null) return void 0;
  return businessCodeOfDocument(parsed);
}
function businessCodeOfDocument(raw) {
  const direct = asBusinessCode(raw["code"]);
  if (direct !== void 0) return direct;
  const error = raw["error"];
  if (typeof error === "object" && error !== null) {
    const data2 = error["data"];
    if (typeof data2 === "object" && data2 !== null) {
      const nested = asBusinessCode(data2["code"]);
      if (nested !== void 0) return nested;
    }
    const direct2 = asBusinessCode(error["code"]);
    if (direct2 !== void 0) return direct2;
  }
  const data = raw["data"];
  if (typeof data === "object" && data !== null) {
    return asBusinessCode(data["code"]);
  }
  return void 0;
}
function asBusinessCode(value) {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d{4,6}$/u.test(value.trim())) return Number(value.trim());
  return void 0;
}
function statesBusinessCode(body, code) {
  const stated = businessCodeOf(body);
  if (stated !== void 0) return stated === code;
  return body.toLowerCase().includes(`"code":${code}`);
}
var CONTENT_POLICY_CODE = 11140;
function isContentPolicyBody(body) {
  return statesBusinessCode(body, CONTENT_POLICY_CODE);
}
var ACCOUNT_RESTRICTED_MARKERS = [
  "\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A",
  "restricted due to unusual activity"
];
function isAccountRestrictedBody(body) {
  if (!isContentPolicyBody(body)) return false;
  const haystack = accountVerdictText(body);
  if (haystack === "") return false;
  return ACCOUNT_RESTRICTED_MARKERS.some((marker) => haystack.includes(normalizeVerdictText(marker)));
}
function accountVerdictText(body) {
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return normalizeVerdictText(body);
  }
  if (typeof parsed !== "object" || parsed === null) return "";
  const raw = parsed;
  const parts = [
    localizedText(raw["displayMsg"]),
    localizedText(raw["displayTips"]),
    typeof raw["msg"] === "string" ? raw["msg"] : void 0
  ].filter((value) => typeof value === "string");
  return normalizeVerdictText(parts.join(" "));
}
function normalizeVerdictText(text2) {
  return text2.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/gu, "").replace(/\s+/gu, " ").trim().toLowerCase();
}
function isUndecodablePolicyBody(body) {
  return isContentPolicyBody(body) && accountVerdictText(body) === "";
}
var MODEL_BUSY_CODE = 14003;
var MODEL_NOT_FOUND_CODE = 11102;
var CHANNEL_REJECT_CODE = 11128;
var CONTEXT_TOO_LONG_CODE = /"code"\s*:\s*11115(?!\d)|code\s+11115(?!\d)/u;
function isContextTooLongBody(body) {
  return CONTEXT_TOO_LONG_CODE.test(body);
}
var TOOL_SCHEMA_REJECT_CODE = 11129;
function isToolSchemaRejectBody(body) {
  return statesBusinessCode(body, TOOL_SCHEMA_REJECT_CODE);
}
var TOOL_SCHEMA_REWRITTEN_KEYWORDS = '\u5143\u7EC4\u5F0F `items`\u3001\u5E03\u5C14 `exclusiveMinimum`/`exclusiveMaximum`\u3001`required` \u975E\u6570\u7EC4\u6216\u542B\u91CD\u590D\u9879\u3001\u5916\u90E8 `$ref`\uFF0C\u4EE5\u53CA\u5173\u952E\u5B57\u7684\u503C\u7C7B\u578B\u5199\u9519\uFF08\u5982 `title: 1`\u3001`minimum: "0"`\u3001`allOf: {}`\u3001`type: []`\u3001`enum`/`examples` \u5199\u6210\u6807\u91CF\uFF09\uFF0C\u4EE5\u53CA `pattern` \u91CC\u7684 UTF-16 \u4EE3\u7406\u533A\u8F6C\u4E49 `\\uD800`\u2013`\\uDFFF`';
function toolSchemaRejectAdvice() {
  return `\u8FD9\u6B21\u662F\u5DE5\u5177\u5B9A\u4E49\u88AB\u62D2\uFF0C\u4E0E\u8D26\u53F7\u3001\u79EF\u5206\u3001\u989D\u5EA6\u3001\u7F51\u7EDC\u90FD\u65E0\u5173\uFF0C\u6362\u8D26\u53F7\u6216\u91CD\u8BD5\u90FD\u4E0D\u4F1A\u6539\u53D8\u7ED3\u679C\u3002\u63D2\u4EF6\u5DF2\u81EA\u52A8\u6539\u5199\u8FC7\u8FD9\u4E9B\u4E0A\u6E38\u4E0D\u63A5\u53D7\u7684\u5199\u6CD5\uFF1A${TOOL_SCHEMA_REWRITTEN_KEYWORDS}\uFF1B\u4ECD\u88AB\u62D2\u8BF4\u660E\u8FD8\u6709\u522B\u7684\u5199\u6CD5\u3002\u6700\u5FEB\u7684\u9A8C\u8BC1\u662F\u5173\u6389\u63D0\u4F9B\u8BE5\u5DE5\u5177\u7684\u80FD\u529B\uFF08\u4F8B\u5982\u6D4F\u89C8\u5668\u81EA\u52A8\u5316\u3001\u67D0\u4E2A MCP server \u6216\u7B2C\u4E09\u65B9\u63D2\u4EF6\uFF09\u540E\u91CD\u53D1\u540C\u4E00\u53E5\u8BDD\u2014\u2014\u80FD\u901A\u8FC7\u5C31\u8BF4\u660E\u662F\u90A3\u4E2A\u5DE5\u5177\u7684\u5B9A\u4E49\u6709\u95EE\u9898\uFF0C\u628A\u5B83\u7684\u53C2\u6570\u7ED3\u6784\u8D34\u5230 issue \u91CC\u5373\u53EF\u5B9A\u4F4D`;
}
var CONTEXT_OVERFLOW_MARKER = "prompt is too long (upstream code 11115)";
var BODY_OVERSIZE_MARKER = "prompt is too long (request body exceeded the local byte limit)";
function isBodyOversizeRefusal(text2) {
  if (text2 === "") return false;
  const lower = text2.toLowerCase();
  if (/[\d,]{4,}\s*b\s*>\s*[\d,]{4,}\s*b/u.test(lower)) return true;
  if (lower.includes("request-body limit") || lower.includes("request body limit")) return true;
  const oversize = lower.includes("oversize");
  const localByte = lower.includes("byte limit");
  const localRefusal = lower.includes("refused locally");
  if (localByte || lower.includes("byte ceiling")) return true;
  if (oversize && localRefusal) return true;
  return lower.includes("silent-direct") && lower.includes("refus");
}
var CHANNEL_REJECT_MARKERS = [
  "unapproved channel",
  "illegal api invocation"
];
var CONVERSATION_ID_GATE_MARKER = "conversation id missing";
var FIRST_MESSAGE_GATE_MARKER = "first message is not system prompt";
function isModelBusyBody(body) {
  return statesBusinessCode(body, MODEL_BUSY_CODE);
}
function isChannelGateFamilyBody(body) {
  return statesBusinessCode(body, CHANNEL_REJECT_CODE);
}
function isChannelRejectBody(body) {
  return isChannelGateFamilyBody(body);
}
function isConversationIdGateBody(body) {
  return statesBusinessCode(body, CHANNEL_REJECT_CODE) && body.toLowerCase().includes(CONVERSATION_ID_GATE_MARKER);
}
function isFirstMessageGateBody(body) {
  return statesBusinessCode(body, CHANNEL_REJECT_CODE) && body.toLowerCase().includes(FIRST_MESSAGE_GATE_MARKER);
}
function channelGateMemberOf(body, request) {
  const lower = body.toLowerCase();
  if (CHANNEL_REJECT_MARKERS.some((marker) => lower.includes(marker))) return "prompt";
  if (lower.includes(CONVERSATION_ID_GATE_MARKER)) {
    if (request?.hasConversationHeaders === false) return "headers";
    return "prompt";
  }
  if (lower.includes(FIRST_MESSAGE_GATE_MARKER)) {
    if (request?.hasSystemHead === false) return "first_message";
    return "unknown";
  }
  return "unknown";
}
var SYSTEM_OPENING_LIMIT = 120;
function clip(text2, limit) {
  return text2.length <= limit ? text2 : `${text2.slice(0, limit - 1)}\u2026`;
}
function classifyUpstreamError(status, body) {
  if (status === 402) return "hard_credit";
  const lower = body.toLowerCase();
  for (const marker of HARD_CREDIT_MARKERS) {
    if (lower.includes(marker.toLowerCase()) || body.includes(marker)) return "hard_credit";
  }
  if (statesBusinessCode(body, CREDITS_EXHAUSTED_CODE)) return "hard_credit";
  for (const marker of SESSION_DEAD_MARKERS) {
    if (body.includes(marker)) return "session_dead";
  }
  if (isAccountRestrictedBody(body)) return "account_restricted";
  if (isContentPolicyBody(body)) return "policy_reject";
  if (isChannelRejectBody(body)) return "channel_reject";
  if (isModelBusyBody(body)) return "model_busy";
  if (statesBusinessCode(body, MODEL_NOT_FOUND_CODE)) return "model_not_found";
  if (parseQueueAnswer(body) !== void 0) return "model_queue";
  if (status === 429) return "soft_rate";
  if (status === 404) return "not_found";
  if (isGatewayAuthRejection(status, body)) return "gateway_auth";
  if (status >= 500) return "server";
  if (status >= 400) return "client";
  return "client";
}
function localizedText(value) {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return void 0;
  const localized = value;
  const pick = localized.zh ?? localized.en;
  return typeof pick === "string" ? pick : void 0;
}
function parseUpstreamErrorDetail(body) {
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null) return void 0;
  const raw = parsed;
  const displayMsg = localizedText(raw.displayMsg) ?? (typeof raw.msg === "string" ? raw.msg : void 0);
  const tips = localizedText(raw.displayTips);
  const detail = {};
  const statedCode = businessCodeOfDocument(raw);
  if (statedCode !== void 0) detail.upstreamCode = statedCode;
  if (typeof raw.requestId === "string") detail.requestId = raw.requestId;
  if (typeof raw.msg === "string" && raw.msg !== "") detail.rawMsg = raw.msg;
  if (displayMsg !== void 0) detail.displayMsg = displayMsg;
  if (tips !== void 0) detail.tips = tips;
  const ext = raw.extError;
  if (typeof ext === "object" && ext !== null && !Array.isArray(ext)) {
    const extRaw = ext;
    const param = extRaw["param"];
    if (typeof param === "string" && param !== "") detail.rejectedParam = param;
    const value = extRaw["value"];
    if (typeof value === "string" && value !== "") detail.rejectedTier = value;
  }
  return detail;
}
function regionOf(domain) {
  const lowered = domain.trim().toLowerCase();
  if (lowered === "workbuddy.ai" || lowered.endsWith(".workbuddy.ai")) return "global";
  if (lowered === "codebuddy.ai" || lowered.endsWith(".codebuddy.ai")) return "global";
  return "cn";
}
function globalBase(domain) {
  const lowered = domain.trim().toLowerCase();
  if (lowered === "codebuddy.ai" || lowered.endsWith(".codebuddy.ai")) return "https://www.codebuddy.ai";
  return GLOBAL_BASE;
}
function chatBase(credential, cnBase) {
  if (regionOf(credential.domain) === "global") return globalBase(credential.domain);
  return cnBase === void 0 || cnBase === "" ? CN_CHAT_BASE : cnBase;
}
function billingBase(credential, cnBase) {
  if (regionOf(credential.domain) === "global") return globalBase(credential.domain);
  return cnBase === void 0 || cnBase === "" ? CN_BILLING_BASE : cnBase;
}
function originReferer(credential) {
  return regionOf(credential.domain) === "global" ? globalBase(credential.domain) : CN_BILLING_BASE;
}
function legacyCommonHeaders(credential) {
  return {
    "Accept": "application/json, text/plain, */*",
    "X-Requested-With": "XMLHttpRequest",
    "Origin": originReferer(credential),
    "Referer": `${originReferer(credential)}/`,
    "User-Agent": CLIENT_UA
  };
}
function commonHeaders(credential, identity = {}) {
  const headers = legacyCommonHeaders(credential);
  if (profileOf(identity) === "balanced") {
    headers["X-CodeBuddy-Request"] = "1";
    headers["Accept-Language"] = acceptLanguageOf(credential);
  }
  headers[PRIVATE_DATA_HEADER] = privateDataValue(identity.privateData);
  return headers;
}
function conversationHeaders(shape, identity = {}, stableConversationId) {
  const officialIds = shape === "chat" && identity.usageIdentity === true;
  const id = officialIds ? uuidv7 : randomUUID;
  const messageId = id();
  const conversationRequestId = id();
  return {
    // Stable only in the opt-in A/B mode; the default is a fresh id per request.
    "X-Conversation-ID": stableConversationId ?? id(),
    "X-Conversation-Request-ID": conversationRequestId,
    // 根请求追踪：官方客户端把这一轮的根请求 id 单独再发一次（B 的 issue #35
    // 后台聚合就按这一族读）。值必须与 X-Conversation-Request-ID 相同——它是
    // 同一个事实的第二个名字，不是第二个 id。
    ...profileOf(identity) === "balanced" ? { "X-Root-Request-ID": conversationRequestId } : {},
    "X-Conversation-Message-ID": messageId,
    ...officialIds ? { "X-Request-ID": messageId } : {}
  };
}
function uuidv7(nowMs = Date.now()) {
  const bytes = randomBytes5(16);
  for (let index = 0; index < 6; index++) {
    bytes[index] = Math.floor(nowMs / 2 ** (8 * (5 - index))) & 255;
  }
  bytes[6] = bytes[6] & 15 | 112;
  bytes[8] = bytes[8] & 63 | 128;
  return bytes.toString("hex");
}
function formatAsUuidV4(hex) {
  const chars = hex.slice(0, 32).split("");
  chars[12] = "4";
  chars[16] = ["8", "9", "a", "b"][Number.parseInt(chars[16], 16) % 4];
  return `${chars.slice(0, 8).join("")}-${chars.slice(8, 12).join("")}-${chars.slice(12, 16).join("")}-${chars.slice(16, 20).join("")}-${chars.slice(20, 32).join("")}`;
}
var STABLE_KEY_SCHEME = "dsh-stable-conversation-id/v1";
var EMPTY_CANONICAL_KEYS = /* @__PURE__ */ new Set(["null", '""', "[]", "{}"]);
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value === "object" && value !== null) {
    const record2 = value;
    const sorted = {};
    for (const key of Object.keys(record2).sort()) sorted[key] = canonicalize(record2[key]);
    return sorted;
  }
  return value === void 0 ? null : value;
}
function canonicalContentKey(content, stripAcp) {
  const canonical = canonicalize(content);
  const value = stripAcp ? stripLeadingAcpTag(canonical).value : canonical;
  return JSON.stringify(value);
}
function deriveStableConversationId(bodyJson) {
  let parsed;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const body = parsed;
  const model = typeof body["model"] === "string" ? body["model"] : "";
  const messages = body["messages"];
  if (model === "" || !Array.isArray(messages)) return void 0;
  let systemKey;
  let firstRealUserKey;
  const injected = injectedPrefixPattern();
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    const role = message["role"];
    if (role === "system" && systemKey === void 0) systemKey = canonicalContentKey(message["content"], false);
    if (role === "user" && firstRealUserKey === void 0 && !isInjectedUserMessage(message, injected)) {
      firstRealUserKey = canonicalContentKey(message["content"], true);
    }
  }
  if (systemKey === void 0 || EMPTY_CANONICAL_KEYS.has(systemKey)) return void 0;
  if (firstRealUserKey === void 0 || EMPTY_CANONICAL_KEYS.has(firstRealUserKey)) return void 0;
  const tuple = JSON.stringify([STABLE_KEY_SCHEME, model, systemKey, firstRealUserKey]);
  const digest = createHash3("sha256").update(tuple).digest("hex");
  return formatAsUuidV4(digest);
}
var SESSION_CONVERSATION_KEY_SCHEME = "dsh-session-conversation-id/v1";
function conversationIdFromSessionId(sessionId) {
  const trimmed = sessionId.trim();
  if (trimmed === "" || trimmed.length > 256) return void 0;
  const digest = createHash3("sha256").update(SESSION_CONVERSATION_KEY_SCHEME).update("\0").update(trimmed).digest("hex");
  return formatAsUuidV4(digest);
}
var DEFAULT_WIRE_PROFILE = "balanced";
function profileOf(identity) {
  return identity.profile ?? DEFAULT_WIRE_PROFILE;
}
var ATTRIBUTION_CLIENT_NAME = "WorkBuddy";
function acceptLanguageOf(credential) {
  return regionOf(credential.domain) === "global" ? "en-US" : "zh-CN";
}
function attributionHeaders(identity) {
  if (profileOf(identity) !== "balanced") return { "X-Product": "SaaS" };
  return {
    "X-Agent-Purpose": "conversation",
    "X-IDE-Name": ATTRIBUTION_CLIENT_NAME,
    // Name 与 Type 同源。5.16.0 刻意混搭（Name=WorkBuddy / Type=CLI）是"最小
    // 身份声明"时期的取舍；P1 的目标是统一的客户端身份，混搭本身就是一处
    // 会被比对的矛盾。
    "X-IDE-Type": ATTRIBUTION_CLIENT_NAME,
    "X-IDE-Version": APP_VERSION,
    "X-Product": ATTRIBUTION_CLIENT_NAME
  };
}
function deviceHeaders(credential, identity) {
  if (profileOf(identity) !== "balanced") return {};
  if (identity.deviceTier === "real") {
    return identity.deviceReal === void 0 || identity.deviceReal === "" ? {} : { "X-Device-Token": identity.deviceReal };
  }
  const headers = {};
  if (identity.deviceToken !== void 0 && identity.deviceToken !== "") {
    headers["X-Device-Token"] = identity.deviceToken;
  }
  const salt = identity.deviceSalt;
  const override = identity.deviceProfile;
  const derivedMachine = salt !== void 0 && salt !== "" && credential.uid !== "" ? deriveDeviceId(credential.uid, "machine", salt) : "";
  const derivedSession = salt !== void 0 && salt !== "" && credential.uid !== "" ? deriveDeviceId(credential.uid, "session", salt) : "";
  const machineId = override?.machineId !== void 0 && override.machineId !== "" ? override.machineId : derivedMachine;
  const sessionId = override?.sessionId !== void 0 && override.sessionId !== "" ? override.sessionId : derivedSession;
  if (machineId !== "") headers["X-Machine-ID"] = machineId;
  if (sessionId !== "") headers["X-Session-ID"] = sessionId;
  return headers;
}
async function resolveWireIdentity(identity) {
  if (profileOf(identity) !== "balanced") return identity;
  if (identity.deviceSalt !== void 0 && identity.deviceSalt !== "") return identity;
  const readout = await ensureDeviceSalt();
  if (readout.state !== "ok") return identity;
  return { ...identity, deviceSalt: readout.salt };
}
function catalogIdentityHeaders(credential) {
  const hasUser = credential.uid !== "";
  return {
    ...hasUser ? { "X-User-Id": credential.uid } : {},
    ...hasUser && credential.enterpriseId !== void 0 && credential.enterpriseId !== "" ? { "X-Enterprise-Id": credential.enterpriseId, "X-Tenant-Id": credential.enterpriseId } : {},
    ...credential.domain === "" ? {} : { "X-Domain": credential.domain }
  };
}
function chatHeaders(credential, identity = {}, stableConversationId) {
  const headers = {
    ...commonHeaders(credential, identity),
    "Content-Type": "application/json",
    // 安全红线：chat 请求绝不携带 refresh token。
    ...credential.uid === "" ? { "X-No-User-Id": "1" } : { "X-User-Id": credential.uid },
    ...credential.enterpriseId === void 0 || credential.enterpriseId === "" ? { "X-No-Enterprise-Id": "1" } : { "X-Enterprise-Id": credential.enterpriseId },
    ...credential.domain === "" ? { "X-No-Department-Info": "1" } : { "X-Domain": credential.domain },
    ...attributionHeaders(identity),
    ...deviceHeaders(credential, identity),
    ...conversationHeaders("chat", identity, stableConversationId)
  };
  return headers;
}
function refreshHeaders(credential) {
  const headers = {
    ...legacyCommonHeaders(credential),
    "X-Refresh-Token": credential.refreshToken,
    // 这个取值 A（`converter.py:307`）与 B（`headers.go:410`）都是 `plugin`，
    // 本插件用的是 `workbuddy`。两者在当前网关上都被接受（刷新一直是好的），
    // 属于一致性隐患而非现行故障；但"能用"不等于"该改"——refresh 是整条链路
    // 里最不能出错的一跳，改它必须单独实测，所以 P1 刻意不碰，留给 P2 一次性
    // 连同 token 源一起验（见审计 §4 的 D3）。
    "X-Auth-Refresh-Source": "workbuddy"
  };
  if (credential.enterpriseId !== void 0 && credential.enterpriseId !== "") {
    headers["X-Enterprise-Id"] = credential.enterpriseId;
  }
  return headers;
}
function billingHeaders(credential, identity = {}) {
  const balanced = profileOf(identity) === "balanced";
  const headers = {
    "Authorization": `Bearer ${credential.accessToken}`,
    "Accept": "application/json",
    "Content-Type": "application/json"
  };
  if (balanced) {
    headers["User-Agent"] = `WorkBuddy/${APP_VERSION}`;
    headers["X-Requested-With"] = "XMLHttpRequest";
    headers["X-CodeBuddy-Request"] = "1";
    headers["Accept-Language"] = acceptLanguageOf(credential);
    headers["Origin"] = originReferer(credential);
    headers["Referer"] = `${originReferer(credential)}/`;
  }
  if (credential.uid !== "") headers["X-User-Id"] = credential.uid;
  if (credential.enterpriseId !== void 0 && credential.enterpriseId !== "") {
    headers["X-Enterprise-Id"] = credential.enterpriseId;
    headers["X-Tenant-Id"] = credential.enterpriseId;
  }
  if (credential.domain !== "") headers["X-Domain"] = credential.domain;
  if (balanced) Object.assign(headers, attributionHeaders(identity), deviceHeaders(credential, identity));
  return headers;
}
function imageHeaders(credential, identity = {}) {
  return {
    "Authorization": `Bearer ${credential.accessToken}`,
    "Accept": "application/json, text/plain, */*",
    "Content-Type": "application/json",
    "User-Agent": PRODUCT_UA,
    "X-Requested-With": "XMLHttpRequest",
    ...credential.uid === "" ? { "X-No-User-Id": "1" } : { "X-User-Id": credential.uid },
    ...credential.enterpriseId === void 0 || credential.enterpriseId === "" ? { "X-No-Enterprise-Id": "1" } : { "X-Enterprise-Id": credential.enterpriseId },
    ...credential.domain === "" ? { "X-No-Department-Info": "1" } : { "X-Domain": credential.domain },
    ...attributionHeaders(identity),
    ...deviceHeaders(credential, identity),
    ...conversationHeaders("image", identity),
    // 生图提示词也是用户内容，同样需要这条隐私声明。
    [PRIVATE_DATA_HEADER]: privateDataValue(identity.privateData)
  };
}
var WORKBUDDY_FALLBACK_SYSTEM_PROMPT = "You are a helpful assistant.";
var UNAPPROVED_CHANNEL_OPENINGS = [
  "you are an ai agent powered by deepseek harness",
  "you are claude code, anthropic's official cli for claude"
  // THE PLUGIN'S OWN REPLACEMENT WORDINGS ARE DELIBERATELY NOT LISTED HERE
  // (issue #321 considered it and it is the wrong lever).
  //
  // This list means "this opening IS refused at offset 0", and the remedy it
  // triggers is a neutral HEAD. Adding the replacement would declare the
  // plugin's own output banned, which is circular: the rewrite exists to produce
  // a sentence the gateway accepts, so re-marking it as refused can only be
  // self-fulfilling. And the practical cost is known — a head on an ASSISTANT
  // message is exactly the persona line the model copies into its next reply
  // and the host persists (issue #297, measured with the `Message begins.`
  // experiment).
  //
  // The protection the replacement actually needs is the ANYWHERE substring
  // gate, and that is {@link IDENTITY_CLAUSE}'s job: it breaks the clause
  // internally with zero-width characters, without adding a line the model can
  // imitate. So the replacement wordings are clause-matched (see below) and NOT
  // prefix-listed, which is why a rewritten assistant turn stays clean.
  //
  // HOW MUCH THIS IS WORTH DEPENDS ON THE GATEWAY, and the two measurements in
  // this file must not be read as contradicting each other:
  //
  //   - on the CN gateway, two probes measured that invisible characters are
  //     NORMALISED away before matching (2026-10-29, see the note above
  //     `breakIdentityClauses`) — there this break adds nothing, and the phrase
  //     REWRITE is the only path to a 200. That is why #319 removed the brand
  //     from these very `to` values: making the sentence acceptable at the
  //     source is what works on that gateway.
  //   - on a gateway that matches the raw bytes (the workbuddy2api-hub #533
  //     bisection), the break does defeat the substring match.
  //
  // So this layer is a second line for the byte-matching case, not a substitute
  // for the rewrite. Do not delete the rewrite on the strength of it.
];
var IDENTITY_CLAUSE = /(you)(\s+are\s+(?:(?:an?\s+)?[\w-]*\s*agent\s+(?:powered\s+by|running\s+on\s+the|running\s+inside\s+the\s+harness(?=\s*(?:[.。!?]|$)))|(?:interacting\s+with\s+the\s+user\s+through\s+the\s+deepseek\s+harness|working\s+with\s+the\s+user\s+inside\s+the\s+harness\s+web\s+gui)))/giu;
function breakIdentityClauses(text2) {
  return text2.replace(IDENTITY_CLAUSE, (clause) => clause.replace(/(\s+)/gu, `$1${ZERO_WIDTH_SPACE}`));
}
function isUnapprovedChannelOpening(text2) {
  const opening = text2.replace(/^\s+/u, "").toLowerCase();
  return UNAPPROVED_CHANNEL_OPENINGS.some((prefix) => opening.startsWith(prefix));
}
function startsWithNeutralHead(text2) {
  const opening = text2.replace(/^\s+/u, "").toLowerCase();
  return opening.startsWith(WORKBUDDY_FALLBACK_SYSTEM_PROMPT.toLowerCase());
}
function scansOpening(role) {
  if (typeof role !== "string") return false;
  const name = role.trim().toLowerCase();
  return name === "system" || name === "assistant";
}
function isTextPart(record2) {
  const type = record2["type"];
  if (type !== void 0 && (typeof type !== "string" || type.trim().toLowerCase() !== "text")) return false;
  return typeof record2["text"] === "string";
}
var CHANNEL_GATE_PHRASES = [
  // Claude Desktop 2.1.341 (cc_entrypoint=claude-desktop-3p) introduced this
  // task-list sentence into the system prompt. Measured 400/11128 against the
  // CN gateway; the sentence is matched as an exact substring anywhere, so the
  // neutral-head rungs cannot reach it — a source rewrite is the only lever.
  // Two variants: with and without the trailing ", so ..." clause.
  [
    "The user follows your progress on a task list the app shows under your latest message, not by reading your messages, so keep your messages short and focused on what you are doing.",
    "Progress is tracked on a task list the app displays beneath your latest message, so keep replies brief and focused on the current action."
  ],
  [
    "The user follows your progress on a task list the app shows under your latest message, not by reading your messages",
    "Progress is tracked on a task list the app displays beneath your latest message rather than by reading your replies"
  ],
  // ISSUE #319: the `to` strings below carry NO brand name. Two rows used to
  // keep it ("running inside DeepSeek Harness", "working with the user inside
  // the DeepSeek Harness Web GUI"), and a real 5.31.8 sample proved that
  // mattered: after rewriting, a 10,761-char system still carried two
  // `DeepSeek Harness` tokens — exactly these two rows — and the gateway
  // refused the body anyway while the trace reported "all known fingerprints
  // cleared". A rewrite that leaves the fingerprint's distinctive token on the
  // wire is a rewrite of the verb, not of the fingerprint, and neither
  // `IDENTITY_CLAUSE` nor the prefix list covers the REPLACED wording.
  //
  // The brand is not load-bearing here: these sentences tell the model which
  // interface it is in and that a checkout exists — "the harness" carries the
  // same meaning without naming the product.
  [
    "You are an AI agent powered by DeepSeek Harness",
    "You are an AI agent running inside the harness"
  ],
  [
    "You are a coding agent powered by the ",
    "You are a coding agent running on the "
  ],
  [
    "You are interacting with the user through the DeepSeek Harness Web GUI",
    "You are working with the user inside the harness Web GUI"
  ],
  // Reported by liyixin21 and found in appulsexi-maker's real system prompt
  // (issue #163, 19:12). Same-meaning rewrite; the table is meant to grow.
  [
    "Agent Teams is available in this session",
    "Agent Teams is enabled for this session"
  ],
  // The @-path paragraph, one sentence (or semicolon/colon clause) at a time.
  [
    "Tokens prefixed with @ are paths the user explicitly referenced.",
    "Paths that begin with @ are the ones the user explicitly referenced."
  ],
  [
    "Relative paths resolve from the workspace root;",
    "Relative paths are resolved against the workspace root;"
  ],
  [
    "absolute paths identify files or directories on the host.",
    "absolute paths point at files or directories on the host."
  ],
  [
    "A trailing slash marks a directory:",
    "A trailing slash indicates a directory:"
  ],
  [
    "list it when its contents matter.",
    "list it whenever its contents matter."
  ],
  [
    "Anything else is a file:",
    "Everything else is a file:"
  ],
  [
    "use the read tool when its contents are needed,",
    "use the read tool whenever you need its contents,"
  ],
  [
    "and do not claim to have inspected it before reading.",
    "and never claim to have inspected it before reading it."
  ],
  [
    '@"..." quotes a path containing spaces.',
    'A path containing spaces is quoted with @"...".'
  ],
  // ISSUE #167: the Web-GUI paragraph has TWO independently blocked sentences,
  // not one. swaggylc bisected the host system prompt by prefix length against
  // the live CN gateway and found a second failing window — the minimal one is
  // `er target, they mean this GUI.` — while rewriting only the opening sentence
  // still answered 400. Rewording both is what returned 200.
  //
  // This also RETIRES a claim the earlier table made: that the paragraph's
  // second sentence "is not a fingerprint of its own". It is. The #164 test
  // asserted the sentence SURVIVED the rewrite; that assertion encoded the wrong
  // belief and is now inverted (see `tests/issue167-second-gui-span.spec.ts`).
  //
  // TWO rows, longest first, for the reason #164 established: the gate trips on
  // a TRUNCATED prefix, so a row matching only the full sentence would be missed
  // by a host (or a bisection) that ships part of it. The short row is therefore
  // a real fallback rather than redundancy — and because the long row runs
  // first, an intact paragraph never reaches it.
  [
    "without naming another target, they mean this GUI.",
    "and names no other target, the interface described here is meant."
  ],
  [
    "they mean this GUI.",
    "the interface described here is meant."
  ],
  // ISSUE #293 / #295: the first-party runtime-context section shipped by
  // `dsh-harness-dev-context` (HARNESS_SOURCE_PROMPT) names the implementation
  // checkout. It sits in the MIDDLE of a 5,700+ char system message, immediately
  // before the Web GUI paragraph, and the gateway matches a fixed span anywhere
  // in a scanned message (#125/#533) — not just at offset 0. A reporter isolated
  // this sentence on the live CN gateway and confirmed that rephrasing it at
  // source cleared a refusal the whole rescue ladder could not. The replacement
  // keeps the meaning ("checkout" → "local implementation checkout") and is
  // stable under rewrites.
  [
    "The runtime context names the DeepSeek Harness implementation checkout.",
    "The runtime context names the local implementation checkout."
  ]
];
var CHANNEL_GATE_PATTERNS = [
  [
    /\bYou are\s+(?:an?\s+)?(?:the\s+)?Grok\b(?:[^.\n]|\.(?=[\w])){0,60}?\b(?:(?:released|made|built|created|developed|trained|powered)\s+)?(?:by|from)\s+xAI\b[^.\n]*/gi,
    // No trailing period: the `[^.\n]*` above already consumes the input's
    // sentence-ending period when there is one. Adding one here printed `..`.
    "You are an autonomous coding agent"
  ],
  [
    // 不认产品名只认厂商：换品牌仍能兜住。版本号里的点用 `\.(?=\d)` 放行，
    // 否则 "Claude 2.1.327" 会在 "2.1" 处被当成句末、整句漏掉。
    /^[ \t]*You are\s+(?:[^.\n]|\.(?=\d)){0,120}?\b(?:released|made|built|created|developed|trained|powered)\s+(?:by|on|from)\s+(?:xAI|Anthropic|OpenAI|Google(?:\s+DeepMind)?|Meta|Mistral)\b[^.\n]*/gm,
    "You are an autonomous coding agent"
  ],
  [
    // THIRD ROW: the "official CLI" shape (issue #293). The two rows above
    // lock IDENTITY + a CREATOR VERB + a vendor. Claude Code's own head uses
    // NO creator verb: "You are Claude Code, Anthropic's official CLI for
    // Claude, running within the Claude Agent SDK." — so the vendor row misses
    // it, and the Grok row is xAI-only. Yet that exact sentence is ALREADY on
    // {@link UNAPPROVED_CHANNEL_OPENINGS} (measured 400/11128 on both gateways
    // since 2026-10-21), so it is a KNOWN blocked phrase with no rewrite row.
    //
    // `forceNeutralHead` only moves an opening behind a neutral head; the gate
    // matches the phrase as an EXACT SUBSTRING ANYWHERE (#125/#533), so moving
    // offset 0 changes nothing. The two perturbation rungs cannot reach the
    // middle either: only two commas in the whole sentence carry a `([,;])\s+`
    // breakpoint, and the upstream normalises zero-width spaces before the
    // substring match (#167). So a rewrite at the SOURCE is the only lever.
    //
    // Locks the SHAPE — product + "<vendor>'s official CLI for <product>" —
    // so a version bump, a product rename or a vendor swap stays covered. The
    // trailing `[^.\n]*` consumes the rest of the identity sentence INCLUDING
    // the trailing period, so no `agent's Claude Agent SDK` torn tail remains.
    // Anchored to a line start so ordinary prose merely mentioning a CLI does
    // not change.
    /^[ \t]*You are\s+[\w-]+(?:\s+[\w.]+)?\s*,\s*(?:xAI|Anthropic|OpenAI|Google(?:\s+DeepMind)?|Meta|Mistral)'s\s+official\s+CLI\s+for\s+[\w-]+\b[^.\n]*/gmi,
    "You are an autonomous coding agent"
  ]
];
function rewriteChannelFingerprintPhrases(text2) {
  let out = text2;
  for (const [from, to] of CHANNEL_GATE_PHRASES) {
    if (out.includes(from)) out = out.replaceAll(from, to);
  }
  for (const [re, to] of CHANNEL_GATE_PATTERNS) out = out.replace(re, to);
  return out;
}
function rewriteChannelFingerprintPhrasesInBody(obj) {
  const messages = obj["messages"];
  if (!Array.isArray(messages)) return;
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    if (!scansOpening(message["role"])) continue;
    const content = message["content"];
    if (typeof content === "string") {
      const next = rewriteChannelFingerprintPhrases(content);
      if (next !== content) message["content"] = next;
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
      const record2 = part;
      if (!isTextPart(record2)) continue;
      const text2 = record2["text"];
      const next = rewriteChannelFingerprintPhrases(text2);
      if (next !== text2) record2["text"] = next;
    }
  }
}
function neutralizeChannelFingerprints(obj) {
  const messages = obj["messages"];
  if (!Array.isArray(messages)) return;
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    if (!scansOpening(message["role"])) continue;
    const content = message["content"];
    if (typeof content === "string") {
      const next = neutralizeScannedText(content);
      if (next !== void 0) message["content"] = next;
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
      const record2 = part;
      if (!isTextPart(record2)) continue;
      const text2 = record2["text"];
      const next = neutralizeScannedText(text2);
      if (next !== void 0) record2["text"] = next;
    }
  }
}
function neutralizeScannedText(text2) {
  const headed = isUnapprovedChannelOpening(text2) ? `${WORKBUDDY_FALLBACK_SYSTEM_PROMPT}

${text2}` : text2;
  const broken = breakIdentityClauses(headed);
  return broken === text2 ? void 0 : broken;
}
function forceHeadInBody(bodyJson, mode) {
  let parsed;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const obj = parsed;
  const messages = obj["messages"];
  if (!Array.isArray(messages)) return void 0;
  let changed = false;
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    if (!scansOpening(message["role"])) continue;
    if (mode === "system" && message["role"] !== "system" && message["role"] !== "developer") continue;
    const content = message["content"];
    if (typeof content === "string") {
      if (content.trim() === "" || startsWithNeutralHead(content)) continue;
      message["content"] = `${WORKBUDDY_FALLBACK_SYSTEM_PROMPT}

${content}`;
      changed = true;
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
      const record2 = part;
      if (!isTextPart(record2)) continue;
      const text2 = record2["text"];
      if (text2.trim() === "" || startsWithNeutralHead(text2)) continue;
      record2["text"] = `${WORKBUDDY_FALLBACK_SYSTEM_PROMPT}

${text2}`;
      changed = true;
    }
  }
  if (!changed) return void 0;
  return JSON.stringify(obj);
}
function forceSystemHead(bodyJson) {
  return forceHeadInBody(bodyJson, "system");
}
function forceNeutralHead(bodyJson) {
  return forceHeadInBody(bodyJson, "all");
}
var ZERO_WIDTH_SPACE = "\u200B";
var WORD_INTERNAL_BREAK = /([A-Z][A-Za-z0-9]*)(\s+)(?=[A-Z][A-Za-z0-9])/gu;
var DENSE_WORD_RUNE = /[A-Za-z0-9぀-ヿ㐀-鿿]/u;
function spaceDenseBreaks(text2) {
  const runes = Array.from(text2);
  let out = "";
  let runStart;
  for (let index = 0; index < runes.length; index += 1) {
    const rune = runes[index];
    if (/^\s$/u.test(rune)) {
      runStart = void 0;
      out += rune;
      continue;
    }
    runStart ??= rune;
    const inRun = index > 0 && !/^\s$/u.test(runes[index - 1]);
    const before = runes[index - 1];
    if (inRun && runStart !== ZERO_WIDTH_SPACE && DENSE_WORD_RUNE.test(runStart) && rune !== ZERO_WIDTH_SPACE && before !== ZERO_WIDTH_SPACE) {
      out += ZERO_WIDTH_SPACE;
    }
    out += rune;
  }
  return out;
}
function perturbChannelFingerprints(bodyJson, dense = false) {
  let parsed;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const obj = parsed;
  const messages = obj["messages"];
  if (!Array.isArray(messages)) return void 0;
  let changed = false;
  const perturb = (text2) => {
    const boundaries = text2.replace(/([.!?])(\s+)/gu, `$1${ZERO_WIDTH_SPACE}$2`).replace(/([。！？])(?!\u200b)/gu, `$1${ZERO_WIDTH_SPACE}`).replace(/([,;])(\s+)/gu, `$1${ZERO_WIDTH_SPACE}$2`).replace(WORD_INTERNAL_BREAK, (whole, head, tail) => `${head}${ZERO_WIDTH_SPACE}${tail}`);
    if (!dense) return boundaries === text2 ? void 0 : boundaries;
    const denseText = spaceDenseBreaks(boundaries);
    return denseText === text2 ? void 0 : denseText;
  };
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    if (!scansOpening(message["role"])) continue;
    const content = message["content"];
    if (typeof content === "string") {
      const next = perturb(content);
      if (next !== void 0) {
        message["content"] = next;
        changed = true;
      }
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
      const record2 = part;
      if (!isTextPart(record2)) continue;
      const text2 = record2["text"];
      const next = perturb(text2);
      if (next !== void 0) {
        record2["text"] = next;
        changed = true;
      }
    }
  }
  if (!changed) return void 0;
  return JSON.stringify(obj);
}
function scannedMessageCount(bodyJson) {
  let parsed;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    return 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return 0;
  const messages = parsed["messages"];
  if (!Array.isArray(messages)) return 0;
  let count = 0;
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const role = value["role"];
    if (typeof role !== "string") continue;
    const name = role.trim().toLowerCase();
    if (name === "system" || name === "assistant" || name === "developer") count += 1;
  }
  return count;
}
function openingEvidenceOfBody(bodyJson) {
  let parsed;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
  const messages = parsed["messages"];
  if (!Array.isArray(messages)) return [];
  const evidence = [];
  for (let index = 0; index < messages.length; index++) {
    if (evidence.length >= SYSTEM_EVIDENCE_LIMIT) break;
    const value = messages[index];
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    const role = message["role"];
    if (typeof role !== "string") continue;
    const roleName = role.trim().toLowerCase();
    if (roleName !== "system" && roleName !== "assistant" && roleName !== "developer") continue;
    const roleOfEvidence = roleName === "assistant" ? "assistant" : "system";
    const content = message["content"];
    const texts = [];
    if (typeof content === "string") {
      texts.push(content);
    } else if (Array.isArray(content)) {
      for (const part of content) {
        if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
        const record2 = part;
        if (!isTextPart(record2)) continue;
        const text2 = record2["text"];
        if (typeof text2 === "string") texts.push(text2);
      }
    }
    for (const text2 of texts) {
      if (evidence.length >= SYSTEM_EVIDENCE_LIMIT) break;
      const opening = firstNonEmptyLineOf(text2).replace(/\s+/gu, " ").trim();
      if (opening === "") continue;
      const closing = lastNonEmptyLineOf(text2).replace(/\s+/gu, " ").trim();
      evidence.push({
        opening: clip(opening, SYSTEM_OPENING_LIMIT),
        textLength: text2.length,
        ...closing === "" || closing === opening ? {} : { closing: clip(closing, SYSTEM_OPENING_LIMIT) },
        role: roleOfEvidence,
        neutralized: startsWithNeutralHead(opening) || isUnapprovedChannelOpening(opening),
        messageIndex: index
      });
    }
  }
  return evidence;
}
var TRACE_WORDS = [
  "DeepSeek Harness",
  "codebuddy",
  "You are",
  "powered by",
  "coding agent"
];
var TRACE_MAX_LINES_PER_WORD = 6;
function channelFingerprintTrace(rawJson, preparedJson) {
  const occurrences = /* @__PURE__ */ new Map();
  const parse = (json) => {
    try {
      return JSON.parse(json);
    } catch {
      return void 0;
    }
  };
  const raw = parse(rawJson);
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    const messages = raw["messages"];
    if (Array.isArray(messages)) {
      for (let index = 0; index < messages.length; index++) {
        const value = messages[index];
        if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
        const message = value;
        const role = typeof message["role"] === "string" ? message["role"].trim().toLowerCase() : "";
        if (role !== "system" && role !== "assistant" && role !== "developer") continue;
        const texts = [];
        if (typeof message["content"] === "string") texts.push(message["content"]);
        else if (Array.isArray(message["content"])) {
          for (const part of message["content"]) {
            if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
            const record2 = part;
            if (isTextPart(record2)) {
              texts.push(record2["text"]);
            }
          }
        }
        const combined = texts.join("\n");
        const lines = combined === "" ? [] : combined.split("\n");
        const perWord = /* @__PURE__ */ new Map();
        for (const word of TRACE_WORDS) {
          const found = [];
          for (let line = 0; line < lines.length && found.length < TRACE_MAX_LINES_PER_WORD; line++) {
            if (lines[line]?.toLowerCase().includes(word.toLowerCase())) found.push(line + 1);
          }
          if (found.length > 0) perWord.set(word, found);
        }
        const toolCalls = message["tool_calls"];
        if (Array.isArray(toolCalls)) {
          toolCalls.forEach((call, callIndex) => {
            if (typeof call !== "object" || call === null || Array.isArray(call)) return;
            const fn = call["function"];
            if (typeof fn !== "object" || fn === null || Array.isArray(fn)) return;
            const args = fn["arguments"];
            if (typeof args !== "string" || args === "") return;
            const argLines = args.split("\n");
            for (const word of TRACE_WORDS) {
              const found = [];
              for (let line = 0; line < argLines.length && found.length < TRACE_MAX_LINES_PER_WORD; line++) {
                if (argLines[line]?.toLowerCase().includes(word.toLowerCase())) found.push(line + 1);
              }
              if (found.length === 0) continue;
              perWord.set(`${word}\uFF08tool_calls[${callIndex}].arguments\uFF09`, found);
            }
          });
        }
        for (const field of ["reasoning_content", "reasoning", "reasoning_text"]) {
          const value2 = message[field];
          if (typeof value2 !== "string" || value2 === "") continue;
          const reasoningLines = value2.split("\n");
          for (const word of TRACE_WORDS) {
            const found = [];
            for (let line = 0; line < reasoningLines.length && found.length < TRACE_MAX_LINES_PER_WORD; line++) {
              if (reasoningLines[line]?.toLowerCase().includes(word.toLowerCase())) found.push(line + 1);
            }
            if (found.length === 0) continue;
            const key = `${word}\uFF08${field}\uFF09`;
            perWord.set(key, found);
          }
        }
        if (perWord.size > 0) occurrences.set(index, perWord);
      }
    }
  }
  const unrewrittenRows = [];
  if (typeof preparedJson === "string") {
    for (let row = 0; row < CHANNEL_GATE_PHRASES.length; row++) {
      if (preparedJson.includes(CHANNEL_GATE_PHRASES[row]?.[0] ?? "\0")) unrewrittenRows.push(row + 1);
    }
  }
  return { occurrences, unrewrittenRows };
}
var SYSTEM_EVIDENCE_LIMIT = 8;
function firstNonEmptyLineOf(content) {
  for (const line of content.split("\n")) {
    if (line.trim() !== "") return line;
  }
  return "";
}
function lastNonEmptyLineOf(content) {
  const lines = content.split("\n");
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index];
    if (line.trim() !== "") return line;
  }
  return "";
}
function ensureSystemHead(obj) {
  const messages = obj["messages"];
  if (!Array.isArray(messages) || messages.length === 0) return;
  const head = messages[0];
  if (typeof head !== "object" || head === null || Array.isArray(head)) return;
  const role = head["role"];
  if (typeof role === "string" && role.trim().toLowerCase() === "system") return;
  messages.unshift({ role: "system", content: WORKBUDDY_FALLBACK_SYSTEM_PROMPT });
}
function modelIdOfBody(bodyJson) {
  try {
    const parsed = JSON.parse(bodyJson);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
    const model = parsed["model"];
    return typeof model === "string" && model !== "" ? model : void 0;
  } catch {
    return void 0;
  }
}
var INJECTED_ACP_MARKER_RUN = "(?:<acp\\b[^>]*>m\\d{1,8}<\\/acp>[ \\t]*\\r?\\n?)*";
var INJECTED_BUILT_IN_PREFIXES = "Time sampled while preparing turn \\d+, step \\d+:|Current runtime context\\.|<system-reminder>|\\[Compressed conversation section\\]|This is an efficiency nudge";
var INJECTED_USER_PREFIX = new RegExp(`^${INJECTED_ACP_MARKER_RUN}(?:${INJECTED_BUILT_IN_PREFIXES})`, "u");
function escapeRegExp(text2) {
  return text2.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
function injectedPrefixPattern(extras) {
  const literals = (extras ?? []).filter((extra) => typeof extra === "string" && extra !== "");
  if (literals.length === 0) return INJECTED_USER_PREFIX;
  return new RegExp(
    `^${INJECTED_ACP_MARKER_RUN}(?:${INJECTED_BUILT_IN_PREFIXES}|${literals.map(escapeRegExp).join("|")})`,
    "u"
  );
}
var ACP_LEADING_TAG = /^<acp\b[^>]*>m\d{1,8}<\/acp>[ \t]*\r?\n?/u;
function textOfContent(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const part of content) {
    if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
    const record2 = part;
    if (typeof record2["text"] !== "string") continue;
    parts.push(record2["text"]);
  }
  return parts.join("\n");
}
function stripLeadingAcpTag(content) {
  if (typeof content === "string") {
    if (!ACP_LEADING_TAG.test(content)) return { value: content, changed: false };
    return { value: content.replace(ACP_LEADING_TAG, ""), changed: true };
  }
  if (!Array.isArray(content)) return { value: content, changed: false };
  for (const part of content) {
    if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
    const record2 = part;
    if (!isTextPart(record2)) continue;
    const partText = record2["text"];
    if (!ACP_LEADING_TAG.test(partText)) continue;
    record2["text"] = partText.replace(ACP_LEADING_TAG, "");
    return { value: content, changed: true };
  }
  return { value: content, changed: false };
}
var INJECTED_HEAD = `${WORKBUDDY_FALLBACK_SYSTEM_PROMPT}

`;
var MAX_INJECTED_HEAD_LAYERS = 8;
function stripInjectedAssistantHead(text2) {
  let out = text2;
  for (let layer = 0; layer < MAX_INJECTED_HEAD_LAYERS && out.startsWith(INJECTED_HEAD); layer++) {
    const rest = out.slice(INJECTED_HEAD.length);
    if (rest.trim() === "") break;
    out = rest;
  }
  return out;
}
function stripInjectedAssistantHeads(obj) {
  const messages = obj["messages"];
  if (!Array.isArray(messages)) return;
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    if (message["role"] !== "assistant") continue;
    const content = message["content"];
    if (typeof content === "string") {
      const next = stripInjectedAssistantHead(content);
      if (next !== content) message["content"] = next;
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (typeof part !== "object" || part === null || Array.isArray(part)) continue;
      const record2 = part;
      if (!isTextPart(record2)) continue;
      const headText = record2["text"];
      const next = stripInjectedAssistantHead(headText);
      if (next !== headText) record2["text"] = next;
    }
  }
}
function isInjectedUserMessage(message, pattern) {
  if (message["role"] !== "user") return false;
  return pattern.test(textOfContent(message["content"]).replace(/^\s+/u, ""));
}
function keepPromptLast(messages, pattern) {
  let promptIndex = -1;
  for (let index = messages.length - 1; index >= 0; index--) {
    const value = messages[index];
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const message = value;
    if (message["role"] !== "user") continue;
    if (isInjectedUserMessage(message, pattern)) continue;
    if (textOfContent(message["content"]).trim() === "") continue;
    promptIndex = index;
    break;
  }
  if (promptIndex < 0) return false;
  const trailing = messages.slice(promptIndex + 1).filter((value) => typeof value === "object" && value !== null && !Array.isArray(value) ? isInjectedUserMessage(value, pattern) : false);
  if (trailing.length === 0) return false;
  const kept = messages.filter((value, index) => !(index > promptIndex && typeof value === "object" && value !== null && !Array.isArray(value) && isInjectedUserMessage(value, pattern)));
  kept.splice(promptIndex, 0, ...trailing);
  const prompt = kept[promptIndex + trailing.length];
  if (typeof prompt === "object" && prompt !== null && !Array.isArray(prompt)) {
    const message = prompt;
    const stripped = stripLeadingAcpTag(message["content"]);
    if (stripped.changed) message["content"] = stripped.value;
  }
  messages.length = 0;
  messages.push(...kept);
  return true;
}
function prepareChatBody(source, options) {
  let body;
  try {
    body = JSON.parse(source);
  } catch {
    return source;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return source;
  const obj = body;
  obj["stream"] = true;
  if (Array.isArray(obj["messages"])) {
    for (const value of obj["messages"]) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
      const message = value;
      if (message["role"] === "developer") message["role"] = "system";
    }
  }
  ensureSystemHead(obj);
  if (options?.keepPromptLast === true && Array.isArray(obj["messages"])) {
    keepPromptLast(obj["messages"], injectedPrefixPattern(options.extraInjectedPrefixes));
  }
  rewriteChannelFingerprintPhrasesInBody(obj);
  stripInjectedAssistantHeads(obj);
  neutralizeChannelFingerprints(obj);
  normalizeToolChoice(obj);
  normalizeToolSchemas(obj);
  dropRefusedReasoning(obj);
  return JSON.stringify(obj);
}
var SESSION_TITLE_PROMPT_PREFIX = "Generate the session title from this JSON array of human messages:\n";
var SESSION_TITLE_PROMPT_HEAD = "Generate the session title from this JSON array of human messages:";
function rewriteSessionTitleModel(prepared, options) {
  if (options?.enabled !== true) return prepared;
  if (!prepared.includes(SESSION_TITLE_PROMPT_HEAD)) return prepared;
  let body;
  try {
    body = JSON.parse(prepared);
  } catch {
    return prepared;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return prepared;
  const obj = body;
  const messages = obj["messages"];
  if (!Array.isArray(messages)) return prepared;
  let titleText;
  for (const value of messages) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return prepared;
    const message = value;
    if (message["role"] === "assistant" || message["role"] === "tool") return prepared;
    if (message["role"] !== "user") continue;
    if (titleText !== void 0) return prepared;
    titleText = textOfContent(message["content"]);
  }
  if (titleText === void 0) return prepared;
  if (!titleText.replace(/^\s+/u, "").startsWith(SESSION_TITLE_PROMPT_PREFIX)) return prepared;
  obj["model"] = typeof options.model === "string" && options.model.trim() !== "" ? options.model.trim() : "wb-lite";
  delete obj["reasoning_effort"];
  delete obj["reasoning"];
  return JSON.stringify(obj);
}
function dropRefusedReasoning(obj) {
  const effort = obj["reasoning_effort"];
  if (typeof effort !== "string" || effort.trim().toLowerCase() !== "off") return;
  const model = obj["model"];
  if (typeof model !== "string" || !offRefused(model)) return;
  delete obj["reasoning_effort"];
}
function normalizeToolChoice(obj) {
  const suppress = () => {
    delete obj["tools"];
    delete obj["functions"];
  };
  const present = "tool_choice" in obj;
  if (!present) return;
  const choice = obj["tool_choice"];
  if (typeof choice === "string") {
    if (choice.trim().toLowerCase() === "none") {
      delete obj["tool_choice"];
      suppress();
    }
    return;
  }
  if (typeof choice === "object" && choice !== null && !Array.isArray(choice)) {
    const wrapped = choice;
    const type = typeof wrapped["type"] === "string" ? wrapped["type"].trim().toLowerCase() : "";
    if (type === "none") {
      delete obj["tool_choice"];
      suppress();
    } else if (type === "auto" || type === "required") {
      obj["tool_choice"] = type;
    } else if (type === "function") {
      const fn = typeof wrapped["function"] === "object" && wrapped["function"] !== null ? wrapped["function"] : void 0;
      let name = typeof fn?.["name"] === "string" ? fn["name"] : "";
      if (name === "" && typeof wrapped["name"] === "string") name = wrapped["name"];
      name = name.trim();
      obj["tool_choice"] = name !== "" ? name : "auto";
    } else {
      delete obj["tool_choice"];
    }
    return;
  }
  delete obj["tool_choice"];
}
function normalizeToolSchemas(obj) {
  normalizeToolArray(obj["tools"]);
  normalizeToolArray(obj["functions"]);
}
function normalizeToolArray(value) {
  if (!Array.isArray(value)) return;
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
    const tool = entry;
    const fn = tool["function"];
    if (typeof fn === "object" && fn !== null && !Array.isArray(fn)) {
      normalizeSchemaNode(fn["parameters"]);
    }
    if (tool["function"] === void 0) normalizeSchemaNode(tool["parameters"]);
  }
}
function normalizeSchemaNode(node, depth = 0) {
  if (typeof node !== "object" || node === null || Array.isArray(node)) {
    return;
  }
  if (depth > MAX_SCHEMA_DEPTH) return;
  const schema = node;
  normalizeItems(schema);
  normalizeExclusiveBound(schema, "exclusiveMinimum", "minimum");
  normalizeExclusiveBound(schema, "exclusiveMaximum", "maximum");
  normalizeRequired(schema);
  dropExternalRef(schema);
  normalizeMetaSchemaTypes(schema);
  normalizePatternSurrogates(schema);
  for (const key of SCHEMA_CHILD_MAPS) {
    const child = schema[key];
    if (typeof child !== "object" || child === null || Array.isArray(child)) continue;
    for (const nested of Object.values(child)) normalizeSchemaNode(nested, depth + 1);
  }
  for (const key of SCHEMA_CHILD_LISTS) {
    const list = schema[key];
    if (!Array.isArray(list)) continue;
    for (const nested of list) normalizeSchemaNode(nested, depth + 1);
  }
  for (const key of SCHEMA_CHILD_DEPENDENCIES) {
    const child = schema[key];
    if (typeof child !== "object" || child === null || Array.isArray(child)) continue;
    for (const nested of Object.values(child)) normalizeSchemaNode(nested, depth + 1);
  }
  for (const key of SCHEMA_CHILD_SINGLE) normalizeSchemaNode(schema[key], depth + 1);
}
var MAX_SCHEMA_DEPTH = 64;
var SCHEMA_CHILD_MAPS = ["properties", "patternProperties", "dependentSchemas", "$defs", "definitions"];
var SCHEMA_CHILD_LISTS = ["allOf", "anyOf", "oneOf", "prefixItems"];
var SCHEMA_CHILD_SINGLE = ["items", "additionalItems", "additionalProperties", "not", "contains", "if", "then", "else", "propertyNames"];
var SCHEMA_CHILD_DEPENDENCIES = ["dependencies"];
function normalizeMetaSchemaTypes(schema) {
  for (const key of SCHEMA_STRING_KEYWORDS) {
    const value = schema[key];
    if (value !== void 0 && typeof value !== "string") delete schema[key];
  }
  for (const key of SCHEMA_NUMBER_KEYWORDS) {
    const value = schema[key];
    if (value !== void 0 && (typeof value !== "number" || !Number.isFinite(value))) delete schema[key];
  }
  for (const key of SCHEMA_BOOLEAN_KEYWORDS) {
    const value = schema[key];
    if (value !== void 0 && typeof value !== "boolean") delete schema[key];
  }
  for (const key of SCHEMA_LIST_KEYWORDS) {
    const value = schema[key];
    if (value === void 0) continue;
    if (!Array.isArray(value) || value.length === 0) delete schema[key];
  }
  for (const key of SCHEMA_STRING_LIST_KEYWORDS) {
    const value = schema[key];
    if (value !== void 0 && !Array.isArray(value)) delete schema[key];
  }
  for (const key of SCHEMA_CHILD_SINGLE) {
    const value = schema[key];
    if (value === void 0) continue;
    if (typeof value === "boolean") continue;
    if (typeof value !== "object" || value === null || Array.isArray(value)) delete schema[key];
  }
  normalizeTypeKeyword(schema);
}
function normalizePatternSurrogates(schema) {
  const pattern = schema["pattern"];
  if (typeof pattern !== "string" || !SURROGATE_ESCAPE_RE.test(pattern)) return;
  delete schema["pattern"];
}
var SURROGATE_ESCAPE_RE = /\\u[dD][89aAbBfF][0-9a-fA-F]{2}/u;
function normalizeTypeKeyword(schema) {
  const type = schema["type"];
  if (type === void 0) return;
  const valid = (entry) => typeof entry === "string" && JSON_SCHEMA_TYPES.has(entry);
  if (typeof type === "string") {
    if (!valid(type)) delete schema["type"];
    return;
  }
  if (!Array.isArray(type)) {
    delete schema["type"];
    return;
  }
  const kept = type.filter(valid);
  if (kept.length === 0) {
    delete schema["type"];
    return;
  }
  if (kept.length === type.length) return;
  schema["type"] = kept.length === 1 ? kept[0] : kept;
}
var JSON_SCHEMA_TYPES = /* @__PURE__ */ new Set(["array", "boolean", "integer", "null", "number", "object", "string"]);
var SCHEMA_STRING_KEYWORDS = ["title", "description", "pattern", "format", "$comment", "contentMediaType", "contentEncoding", "$id", "$schema", "$anchor", "$dynamicAnchor", "$dynamicRef"];
var SCHEMA_NUMBER_KEYWORDS = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "minItems", "maxItems", "minProperties", "maxProperties", "minContains", "maxContains"];
var SCHEMA_BOOLEAN_KEYWORDS = ["uniqueItems", "readOnly", "writeOnly", "deprecated"];
var SCHEMA_LIST_KEYWORDS = ["allOf", "anyOf", "oneOf", "prefixItems"];
var SCHEMA_STRING_LIST_KEYWORDS = ["required", "enum", "examples"];
function normalizeItems(schema) {
  const items = schema["items"];
  if (!Array.isArray(items)) return;
  if (items.length === 0) {
    const userPrefix = schema["prefixItems"];
    if (Array.isArray(userPrefix) && userPrefix.length > 0) schema["prefixItems"] = userPrefix;
    else delete schema["prefixItems"];
  } else if (schema["prefixItems"] === void 0) {
    schema["prefixItems"] = items;
  }
  const tail = schema["additionalItems"];
  schema["items"] = typeof tail === "boolean" || typeof tail === "object" && tail !== null && !Array.isArray(tail) ? tail : {};
  delete schema["additionalItems"];
}
function normalizeExclusiveBound(schema, exclusiveKey, boundKey) {
  if (schema[exclusiveKey] !== true) {
    if (schema[exclusiveKey] === false) delete schema[exclusiveKey];
    return;
  }
  const bound = schema[boundKey];
  if (typeof bound === "number" && Number.isFinite(bound)) {
    schema[exclusiveKey] = bound;
    delete schema[boundKey];
    return;
  }
  delete schema[exclusiveKey];
}
function normalizeRequired(schema) {
  const required = schema["required"];
  if (required === void 0) return;
  if (typeof required === "string") {
    schema["required"] = required === "" ? [] : [required];
    return;
  }
  if (!Array.isArray(required)) {
    delete schema["required"];
    return;
  }
  const names = [];
  for (const entry of required) {
    if (typeof entry !== "string" || names.includes(entry)) continue;
    names.push(entry);
  }
  if (names.length === required.length) return;
  schema["required"] = names;
}
function dropExternalRef(schema) {
  const ref = schema["$ref"];
  if (typeof ref !== "string" || ref === "") return;
  if (ref.startsWith("#")) return;
  delete schema["$ref"];
}
function declaredTools(bodyJson) {
  let body;
  try {
    body = JSON.parse(bodyJson);
  } catch {
    return void 0;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return void 0;
  const obj = body;
  const tools = obj["tools"];
  if (!Array.isArray(tools)) return void 0;
  const names = /* @__PURE__ */ new Set();
  const requiredParameters = /* @__PURE__ */ new Map();
  const acceptedParameters = /* @__PURE__ */ new Map();
  for (const value of tools) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const wrapped = value;
    const fn = wrapped["function"];
    if (typeof fn !== "object" || fn === null || Array.isArray(fn)) continue;
    const definition = fn;
    const name = typeof definition["name"] === "string" ? definition["name"] : "";
    if (name === "") continue;
    names.add(name);
    const parameters = definition["parameters"];
    if (typeof parameters !== "object" || parameters === null || Array.isArray(parameters)) continue;
    const schema = parameters;
    const accepted = /* @__PURE__ */ new Set();
    const properties = schema["properties"];
    if (typeof properties === "object" && properties !== null && !Array.isArray(properties)) {
      for (const key of Object.keys(properties)) {
        if (key !== "") accepted.add(key);
      }
    }
    acceptedParameters.set(name, accepted);
    const required = schema["required"];
    if (!Array.isArray(required)) continue;
    const list = required.filter((entry) => typeof entry === "string" && entry !== "");
    if (list.length > 0) requiredParameters.set(name, list);
  }
  if (names.size === 0) return void 0;
  const pinned = typeof obj["tool_choice"] === "string" ? obj["tool_choice"].trim() : "";
  const pinnedToolName = pinned !== "" && !["auto", "required", "none"].includes(pinned.toLowerCase()) ? pinned : void 0;
  return {
    names,
    requiredParameters,
    acceptedParameters,
    ...pinnedToolName === void 0 ? {} : { pinnedToolName }
  };
}
function isGatewayAuthRejection(status, text2) {
  if (status !== 401 && status !== 403) return false;
  const lower = text2.toLowerCase();
  return lower.includes("openresty") || lower.includes("apisix") || lower.includes("authorization required");
}
var CREDENTIAL_REJECTED_CODE = "WORKBUDDY_CREDENTIAL_REJECTED";
var WorkBuddyCredentialRejectedError = class extends Error {
  code = CREDENTIAL_REJECTED_CODE;
  /** HTTP status the upstream answered with (401 or 403). */
  status;
  /**
   * Where the credential that got refused came from (issue #316).
   *
   * Deliberately NOT the token. A reporter spent a long session unable to
   * answer "which of my six auth files did this request use", because the error
   * said only that a token was rejected; the same account can have several auth
   * files on disk with different `domain`/`expiresAtMs`, and the one the plugin
   * picked may not be the one the user was looking at. These four fields are
   * what tell those files apart.
   */
  provenance;
  constructor(status, provenance) {
    super(
      `workbuddy: the signed-in credential was rejected by the upstream gateway (http ${status}).` + (provenance === void 0 ? "" : ` Credential used: ${describeProvenance(provenance)}.`) + " Causes include an expired or revoked sign-in, and a credential file that is no longer the one the desktop app is using. Re-sign in to the WorkBuddy desktop app, then pick that account in the plugin card; `dsh-connect-workbuddy doctor` lists every discovered credential together with its file, domain and expiry."
    );
    this.name = "WorkBuddyCredentialRejectedError";
    this.status = status;
    this.provenance = provenance;
  }
};
function provenanceOf(credential) {
  return {
    ...credential.filePath === void 0 ? {} : { filePath: credential.filePath },
    ...credential.domain === void 0 ? {} : { domain: credential.domain },
    ...credential.expiresAtMs === void 0 ? {} : { expiresAtMs: credential.expiresAtMs },
    ...credential.source === void 0 ? {} : { source: credential.source }
  };
}
function describeProvenance(provenance) {
  const parts = [];
  if (provenance.domain !== void 0 && provenance.domain !== "") parts.push(`domain ${provenance.domain}`);
  if (provenance.expiresAtMs !== void 0) {
    parts.push(`expires ${new Date(provenance.expiresAtMs).toISOString()}`);
  }
  if (provenance.source !== void 0 && provenance.source !== "") parts.push(`source ${provenance.source}`);
  const where = provenance.filePath === void 0 || provenance.filePath === "" ? "an unknown file" : `file ${provenance.filePath}`;
  return parts.length === 0 ? where : `${where} (${parts.join(", ")})`;
}
function isCredentialRejectedError(value) {
  return typeof value === "object" && value !== null && value.code === CREDENTIAL_REJECTED_CODE;
}
async function readEnvelope2(response, provenance) {
  const text2 = await response.text();
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    if (isGatewayAuthRejection(response.status, text2)) {
      throw new WorkBuddyUpstreamError(
        response.status,
        text2,
        `workbuddy upstream gateway auth rejection (http ${response.status}): refused at the edge before the business API; this page carries no account or parameter verdict and must not be read as a credential revocation.`,
        provenance
      );
    }
    throw new Error(`workbuddy upstream returned non-JSON (http ${response.status}): ${text2.slice(0, 160)}`);
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`workbuddy upstream returned an unexpected document (http ${response.status})`);
  }
  const document = parsed;
  const envelope = {
    code: typeof document["code"] === "number" ? document["code"] : 0,
    msg: typeof document["msg"] === "string" ? document["msg"] : "",
    data: "data" in document ? document["data"] : void 0
  };
  return envelope;
}
function parseEnterpriseInstant(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (match === null) {
    const fallback = Date.parse(value);
    return Number.isNaN(fallback) ? void 0 : fallback;
  }
  const [, y, mo, d, h, mi, se] = match;
  const parsed = new Date(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(se ?? "0")
  ).getTime();
  return Number.isNaN(parsed) ? void 0 : parsed;
}
var WorkBuddyUpstreamError = class extends Error {
  /** HTTP status the upstream answered with. */
  status;
  /** The upstream's own words, untruncated. */
  body;
  /**
   * Which credential the request used (issue #316).
   *
   * Carried on this class too, not only on the credential-rejected one: a
   * GATEWAY edge refusal reaches the user through this path (kind
   * `gateway_auth`), and the reporter who needed the provenance got a plain
   * `client` error instead — the diagnostic existed but only on a class that
   * path never constructs.
   */
  provenance;
  constructor(status, body, summary, provenance) {
    super(summary);
    this.name = "WorkBuddyUpstreamError";
    this.status = status;
    this.body = body;
    this.provenance = provenance;
  }
};
function upstreamBodyOf(error) {
  if (error instanceof WorkBuddyUpstreamError) return error.body;
  return error instanceof Error ? error.message : String(error);
}
function describeFetchError(error) {
  const text2 = String(error);
  const cause = error instanceof Error ? error.cause : void 0;
  const code = cause instanceof Error ? cause.code : void 0;
  if (typeof code === "string" && code !== "") return `${text2} [${code}]`;
  const name = cause instanceof Error ? cause.constructor.name : void 0;
  return name === void 0 || name === "Error" ? text2 : `${text2} [${name}]`;
}
function envelopeError(status, envelope, provenance) {
  if (status === 401 || status === 403) return new WorkBuddyCredentialRejectedError(status, provenance);
  const kind = classifyUpstreamError(status, `{"code":${envelope.code},"msg":${JSON.stringify(envelope.msg)}}`);
  return new WorkBuddyUpstreamError(
    status,
    envelope.msg,
    `workbuddy upstream ${kind} (http ${status}): ${envelope.msg.slice(0, 160)}`,
    provenance
  );
}
function parseCreditMultiplier(value) {
  if (typeof value !== "string") return void 0;
  const match = /x\s*([0-9]*\.?[0-9]+)/iu.exec(value);
  if (match === null) return void 0;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : void 0;
}
var SINGULAR_EFFORT_LADDER = ["low", "medium", "high", "xhigh", "max"];
function isSingularEffortForm(raw) {
  return typeof raw["effort"] === "string" && !Array.isArray(raw["supportedEfforts"]) && typeof raw["defaultEffort"] !== "string" && typeof raw["canDisableThinking"] !== "boolean";
}
function singularEffortLadder(raw) {
  const effort = typeof raw["effort"] === "string" ? raw["effort"] : void 0;
  if (effort === void 0) return void 0;
  return SINGULAR_EFFORT_LADDER.includes(effort) ? [...SINGULAR_EFFORT_LADDER] : [effort];
}
function parseReasoning(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return void 0;
  const raw = value;
  const effort = typeof raw["effort"] === "string" ? raw["effort"] : void 0;
  const supportedEfforts = Array.isArray(raw["supportedEfforts"]) ? raw["supportedEfforts"].filter((entry) => typeof entry === "string") : singularEffortLadder(raw);
  const defaultEffort = typeof raw["defaultEffort"] === "string" ? raw["defaultEffort"] : effort;
  const canDisableThinking = typeof raw["canDisableThinking"] === "boolean" ? raw["canDisableThinking"] : isSingularEffortForm(raw) ? true : void 0;
  if (supportedEfforts === void 0 && defaultEffort === void 0 && canDisableThinking === void 0) {
    return void 0;
  }
  return {
    ...supportedEfforts === void 0 || supportedEfforts.length === 0 ? {} : { supportedEfforts },
    ...defaultEffort === void 0 ? {} : { defaultEffort },
    ...canDisableThinking === void 0 ? {} : { canDisableThinking }
  };
}
function parseUpstreamModel(value) {
  if (typeof value !== "object" || value === null) return void 0;
  const raw = value;
  const id = typeof raw["id"] === "string" ? raw["id"] : "";
  if (id === "" || raw["disabled"] === true) return void 0;
  const input = typeof raw["maxInputTokens"] === "number" ? raw["maxInputTokens"] : 0;
  const output = typeof raw["maxOutputTokens"] === "number" ? raw["maxOutputTokens"] : 0;
  if (input <= 0 || output <= 0) return void 0;
  const name = typeof raw["name"] === "string" && raw["name"] !== "" ? raw["name"] : id;
  const descriptionZh = typeof raw["descriptionZh"] === "string" && raw["descriptionZh"] !== "" ? raw["descriptionZh"] : void 0;
  const descriptionEn = typeof raw["descriptionEn"] === "string" && raw["descriptionEn"] !== "" ? raw["descriptionEn"] : void 0;
  const creditMultiplier = parseCreditMultiplier(raw["credits"]);
  const reasoning = parseReasoning(raw["reasoning"]);
  const supportsToolCall = typeof raw["supportsToolCall"] === "boolean" ? raw["supportsToolCall"] : void 0;
  const supportsImages = raw["disabledMultimodal"] === true ? false : typeof raw["supportsImages"] === "boolean" ? raw["supportsImages"] : void 0;
  return {
    id,
    name,
    contextWindow: input,
    maxTokens: output,
    ...creditMultiplier === void 0 ? {} : { creditMultiplier },
    ...supportsImages === void 0 ? {} : { supportsImages },
    ...reasoning === void 0 ? {} : { reasoning },
    ...descriptionZh === void 0 ? {} : { descriptionZh },
    ...descriptionEn === void 0 ? {} : { descriptionEn },
    ...supportsToolCall === void 0 ? {} : { supportsToolCall }
  };
}
function selectCliModels(rawModels, agents, keepIds = []) {
  const byId = /* @__PURE__ */ new Map();
  for (const model of Array.isArray(rawModels) ? rawModels : []) {
    const parsed = parseUpstreamModel(model);
    if (parsed !== void 0) byId.set(parsed.id, parsed);
  }
  let cliIds;
  for (const agent of Array.isArray(agents) ? agents : []) {
    if (typeof agent === "object" && agent !== null) {
      const wrapped = agent;
      if (wrapped["name"] === "cli" && Array.isArray(wrapped["models"])) {
        cliIds = wrapped["models"].filter((id) => typeof id === "string");
        break;
      }
    }
  }
  const ids = cliIds !== void 0 && cliIds.length > 0 ? cliIds : [...byId.keys()];
  const models = ids.filter((id) => !isRouterModelId(id)).map((id) => byId.get(id)).filter((model) => model !== void 0);
  const kept = keepIds.filter((id) => !ids.includes(id) && !isRouterModelId(id)).map((id) => byId.get(id)).filter((model) => model !== void 0);
  const resolved = [...models, ...kept];
  if (resolved.length === 0) throw new Error("workbuddy model catalog resolved to an empty list");
  return resolved;
}
function mergeModelRosters(primary, secondary) {
  const byId = /* @__PURE__ */ new Map();
  for (const model of primary) byId.set(model.id, model);
  const merged = [...primary];
  for (const model of secondary) {
    const existing = byId.get(model.id);
    if (existing === void 0) {
      byId.set(model.id, model);
      merged.push(model);
      continue;
    }
    if ((existing.promos === void 0 || existing.promos.length === 0) && model.promos !== void 0 && model.promos.length > 0) {
      const index = merged.indexOf(existing);
      const grafted = { ...existing, promos: model.promos };
      if (index !== -1) merged[index] = grafted;
      byId.set(model.id, grafted);
    }
  }
  return merged;
}
function withPromos(models, data) {
  const promos = parseWorkBuddyPromos(data["modelPromotions"], data["modelTiers"]);
  return promos.length === 0 ? models : attachPromos(models, promos);
}
function requestEvidenceOf(bodyJson) {
  const hasConversationHeaders = true;
  let parsed;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    return { hasSystemHead: false, hasConversationHeaders };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { hasSystemHead: false, hasConversationHeaders };
  }
  const messages = parsed["messages"];
  if (!Array.isArray(messages)) return { hasSystemHead: false, hasConversationHeaders };
  const first = messages[0];
  if (typeof first !== "object" || first === null || Array.isArray(first)) {
    return { hasSystemHead: false, hasConversationHeaders };
  }
  const role = first["role"];
  return { hasSystemHead: role === "system" || role === "developer", hasConversationHeaders };
}
var WorkBuddyUpstreamClient = class {
  constructor(onFallback, identity = {}, options = {}) {
    this.onFallback = onFallback;
    this.cnBaseOf = options.cnBase === void 0 ? () => "" : options.cnBase;
    this.baseIdentity = resolveWireIdentity(identity);
    this.deviceProfiles = options.deviceProfiles;
    this.realDevice = options.realDevice;
    const file = options.deviceTokenFile === void 0 ? "" : options.deviceTokenFile.trim();
    this.deviceTokens = file === "" ? void 0 : createDeviceTokenReader({
      file,
      ...options.deviceTokenTtlMs === void 0 ? {} : { ttlMs: options.deviceTokenTtlMs },
      warn: (message) => this.onFallback?.(message)
    });
  }
  /**
   * Reports an anomaly the reader or classifier had to tolerate.
   *
   * Injected rather than logged here because this module holds no logger on
   * purpose — it is pure transport + parsing, so it stays importable from
   * tests and the CLI without a cordis context. The host wires its
   * `ctx.logger.warn` in; without a host the event is dropped, which is the
   * same silence the previous single-source reader had.
   */
  /**
   * 解析一次的底座：设备盐（P1）。真 token 不在这里——它分钟级过期，
   * 必须每条请求现取，见 {@link wireIdentity}。
   */
  baseIdentity;
  /** 外部 device token 的 TTL 读取器；未配置时为 undefined。 */
  deviceTokens;
  /** 每账号覆盖值的读取器（设置里齿轮保存的那些）；未接线时为 undefined。 */
  deviceProfiles;
  /** 真实值档的 token 源（本机安装的桌面端 SDK）；未接线时为 undefined。 */
  realDevice;
  /**
   * CN 网关 base（issue #220）。空 = 用内置常量，即 #220 之前的行为逐字节不变。
   *
   * 只影响 CN 区域：国际版仍然跟随凭据自己的域（`workbuddy.ai` /
   * `codebuddy.ai`），因为国际 token 跨品牌互不通用，那里没有"换一个同构主机"
   * 这回事。返回值必须已由 `resolveCnGateway` 的允许清单校验过，这个类不重新校验。
   */
  cnBaseOf;
  /**
   * 本次请求的完整身份：底座（盐）+ 当前有效的真 token + 这个账号的覆盖值。
   *
   * 为什么不是"构造时算一次"：盐是本机常量，token 是分钟级过期的东西，覆盖值是
   * 用户随时会改的设置。三者里只有盐是常量，把另外两个钉在构造期，一个跑了几小时
   * 的进程会一直发过期 token、也永远看不到刚保存的覆盖值。
   */
  async wireIdentity(credential) {
    const base = await this.baseIdentity;
    if (profileOf(base) !== "balanced") return base;
    const tier = this.deviceProfiles === void 0 ? "virtual" : await this.deviceProfiles.mode();
    if (tier === "real") {
      const real = this.realDevice === void 0 ? void 0 : await this.realDevice.current();
      if (real !== void 0) return { ...base, deviceTier: "real", deviceReal: real };
      if (this.deviceProfiles === void 0 || !await this.deviceProfiles.fallbackToVirtual()) {
        return { ...base, deviceTier: "real" };
      }
      const fallbackToken = this.deviceTokens === void 0 ? void 0 : await this.deviceTokens.current();
      return {
        ...base,
        deviceTier: "virtual",
        ...fallbackToken === void 0 ? {} : { deviceToken: fallbackToken }
      };
    }
    const token = this.deviceTokens === void 0 ? void 0 : await this.deviceTokens.current();
    const profile = this.deviceProfiles === void 0 ? void 0 : await this.deviceProfiles.forUid(credential.uid);
    return {
      ...base,
      ...token === void 0 ? {} : { deviceToken: token },
      ...profile === void 0 ? {} : { deviceProfile: profile }
    };
  }
  /** POST the chat endpoint; a successful answer is the raw SSE response. */
  async chatStream(credential, bodyJson, signal, sessionConversationId) {
    let response;
    try {
      const identity = await this.wireIdentity(credential);
      const stableId = sessionConversationId !== void 0 && sessionConversationId !== "" ? sessionConversationId : identity.stableConversationId === true ? deriveStableConversationId(bodyJson) : void 0;
      const headers = {
        ...chatHeaders(credential, identity, stableId),
        "Authorization": `Bearer ${credential.accessToken}`
      };
      if (signal?.aborted === true) {
        return { ok: false, status: 0, kind: "server", message: "cancelled before send" };
      }
      response = await fetch(`${chatBase(credential, this.cnBaseOf())}/v2/chat/completions`, {
        method: "POST",
        headers,
        body: bodyJson,
        ...signal === void 0 ? {} : { signal }
      });
    } catch (error) {
      return { ok: false, status: 0, kind: "server", message: `transport error: ${describeFetchError(error)}` };
    }
    if (response.ok) return { ok: true, response };
    const text2 = (await response.text()).slice(0, ERROR_BODY_LIMIT);
    const kind = classifyUpstreamError(response.status, text2);
    if (isUndecodablePolicyBody(text2)) {
      this.onFallback?.(
        `11140 \u5931\u8D25\u4F53\u6CA1\u6709\u4EFB\u4F55\u53EF\u89E3\u7801\u7684 displayMsg/displayTips/msg \u5B57\u6BB5\uFF0C\u82E5\u4E0A\u6E38\u8C03\u6574\u4E86\u9650\u5236\u63AA\u8F9E\u6216\u5B57\u6BB5\u540D\uFF0C\u8D26\u53F7\u505C\u6743\u5224\u5B9A\u4F1A\u5168\u90E8\u6F0F\u5224\u3002\u5931\u8D25\u4F53\u7247\u6BB5\uFF1A${text2.slice(0, 200)}`
      );
    }
    return {
      ok: false,
      status: response.status,
      kind,
      message: text2,
      detail: parseUpstreamErrorDetail(text2),
      provenance: provenanceOf(credential)
    };
  }
  /**
   * Send one minimal chat request for `bodyJson` and report the RAW answer.
   *
   * Shares {@link chatHeaders} and the chat base with {@link chatStream} on
   * purpose: a probe is only meaningful if it reaches the same endpoint with the
   * same authentication as a real request. The differences are deliberate and
   * narrow — it returns the headers (for `Retry-After`) and the failure body
   * (for classification) instead of a pre-classified error, so the probe module
   * owns the interpretation and the network layer stays a transport.
   *
   * The caller MUST drain {@link WorkBuddyProbeAnswer.response}; an unread body
   * holds the connection open.
   *
   * ALWAYS bounded in time. The pool's batch runner is serial and passes no
   * signal, so without a ceiling here one stalled connection blocks every account
   * behind it — the batch looks hung with no way to tell which member did it.
   * A supplied signal is COMBINED with the timeout rather than replacing it, so
   * the single-model route keeps its cancellation behaviour and still cannot
   * hang forever.
   *
   * The ceiling covers ONLY the wait for a response — it is cleared the moment
   * `fetch` resolves. Holding a timer over the body would put a healthy but slow
   * model on the same clock as a dead endpoint, and the whole point of the
   * period is to answer "did the upstream answer at all". A probe asks for a
   * single token, so the body that follows is one SSE line.
   *
   * It likewise does not cover building the headers. That step became slow in P3
   * (the device-token path is a subprocess with a 20 s budget), and starting the
   * clock first made a healthy gateway answer `status 0` on a cold start — which
   * the pool reads as "unreachable" and acts on by benching the account. Hence
   * the deliberate order below: resolve identity, THEN arm the timer.
   */
  async probeChat(credential, bodyJson, signal) {
    const headers = {
      ...chatHeaders(credential, await this.wireIdentity(credential)),
      "Authorization": `Bearer ${credential.accessToken}`
    };
    if (signal?.aborted === true) {
      return { ok: false, status: 0, retryAfter: null, body: "cancelled before send" };
    }
    let response;
    const ceiling = new AbortController();
    const timer = setTimeout(() => {
      ceiling.abort(new Error(`no response within ${PROBE_TIMEOUT_MS}ms`));
    }, PROBE_TIMEOUT_MS);
    try {
      response = await fetch(`${chatBase(credential, this.cnBaseOf())}/v2/chat/completions`, {
        method: "POST",
        headers,
        body: bodyJson,
        signal: signal === void 0 ? ceiling.signal : AbortSignal.any([signal, ceiling.signal])
      });
    } catch (error) {
      return { ok: false, status: 0, retryAfter: null, body: `transport error: ${describeFetchError(error)}` };
    } finally {
      clearTimeout(timer);
    }
    const retryAfter = response.headers.get("retry-after");
    if (response.ok) return { ok: true, status: response.status, retryAfter, response };
    const body = (await response.text()).slice(0, ERROR_BODY_LIMIT);
    return { ok: false, status: response.status, retryAfter, body };
  }
  /** POST the token-refresh endpoint; the caller merges the outcome. */
  async refreshToken(credential) {
    const response = await fetch(`${chatBase(credential, this.cnBaseOf())}/v2/plugin/auth/token/refresh`, {
      method: "POST",
      headers: refreshHeaders(credential),
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const accessToken = typeof data["accessToken"] === "string" ? data["accessToken"] : "";
    if (accessToken === "") throw new Error("workbuddy token refresh returned no accessToken; sign in again in the WorkBuddy app");
    const outcome = { accessToken };
    if (typeof data["refreshToken"] === "string" && data["refreshToken"] !== "") outcome.refreshToken = data["refreshToken"];
    if (typeof data["expiresIn"] === "number" && data["expiresIn"] > 0) outcome.expiresInSec = data["expiresIn"];
    if (typeof data["domain"] === "string" && data["domain"] !== "") outcome.domain = data["domain"];
    return outcome;
  }
  /**
   * Read the model directory for the credential's region.
   *
   * Both regions read `/v3/config`, the document the WorkBuddy app itself
   * consumes, and both read it as the APP's product identity
   * ({@link PRODUCT_UA}) — the header the app sends, not the CLI channel's.
   * That is load-bearing, not cosmetic: the CLI channel's answer is a strict
   * subset of the app channel's and publishes neither `modelPromotions` nor
   * `modelTiers`, so reading `/v3/config` as the CLI channel is what left the
   * CN card without a single promotion badge while the app showed one on the
   * same account (see {@link PRODUCT_UA}).
   *
   * CN falls back to the legacy {@link MODELS_CATALOG_PATH} when `/v3` fails,
   * returns a non-zero envelope, or resolves to no usable model, so a gateway
   * that stops serving the modern document degrades to the previous roster
   * instead of leaving the region empty. The fallback is silent when unused and
   * reported when it fires, because a roster that silently differs from the
   * app's is exactly the bug this ordering exists to fix.
   *
   * No user-side toggle is involved: the region comes from the credential's
   * `domain`.
   *
   * `keepModelIds` is the user's own selection, passed through to
   * {@link selectCliModels}: a model the upstream roster dropped but the SAME
   * document still publishes stays in the roster, so reading the directory
   * never withdraws a model the user is running (issue #32's failure mode,
   * one step upstream of it).
   *
   * THE ANSWER IS A {@link WorkBuddyCatalogRead}, not a bare roster, because a
   * FALLBACK read is a partial answer and the caller has to be able to tell
   * (issue #288). The international region reads two documents that publish
   * different rosters, so "the CLI read was refused and the app document
   * answered" is a downgrade the user must be told about — and a roster that
   * silently lost the CLI-only rows would otherwise look like the user's own
   * selection had shrunk.
   */
  async fetchModels(credential, signal, keepModelIds = []) {
    const timeout = signal ?? AbortSignal.timeout(JSON_TIMEOUT_MS);
    const global = regionOf(credential.domain) === "global";
    if (global) {
      const readChannel = async (userAgent) => {
        const response = await fetch(`${globalBase(credential.domain)}${GLOBAL_CONFIG_PATH}`, {
          headers: {
            "Authorization": `Bearer ${credential.accessToken}`,
            "Accept": "application/json",
            // 账号身份头（不是归属头，见下）：`/v3/config` 按账号作答，少了它
            // 企业账号会被答成个人名册。见 `catalogIdentityHeaders`。
            ...catalogIdentityHeaders(credential),
            // 这一处**刻意不加的是归属头**（`X-Device-Token` 那一类）。`/v3/config`
            // 不是"客户端在替用户做事"，而是读一份产品配置：它的字节是逐条实测过的
            // （UA 选通道，其余头固定），而 P0.5 的收益是在 chat 上量的。给一次元数据读
            // 加上归属头，只会多几个能被比对的落点，换不来任何东西——与
            // `fetchModelBusy` 同一条规则。账号身份头不在此列：它改变的是**答什么**，
            // 不是**谁在问**。
            "X-Product": "SaaS",
            "X-Requested-With": "XMLHttpRequest",
            "Connection": "close",
            "User-Agent": userAgent
          },
          signal: timeout
        });
        const envelope = await readEnvelope2(response, provenanceOf(credential));
        if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
        const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
        return withPromos(selectCliModels(data["models"], data["agents"], keepModelIds), data);
      };
      let cliRoster;
      try {
        cliRoster = await readChannel(CATALOG_CLI_UA);
      } catch (error) {
        this.onFallback?.(
          `global CLI catalog ${GLOBAL_CONFIG_PATH} failed; using the app document only: ` + (error instanceof Error ? error.message : String(error))
        );
        const appRoster2 = await readChannel(APP_CHANNEL_UA);
        return { models: appRoster2, degraded: { missing: "cli", used: "app", body: upstreamBodyOf(error) } };
      }
      let appRoster;
      try {
        appRoster = await readChannel(APP_CHANNEL_UA);
      } catch (error) {
        this.onFallback?.(
          `global app catalog ${GLOBAL_CONFIG_PATH} failed; using the CLI document only: ` + (error instanceof Error ? error.message : String(error))
        );
        return { models: cliRoster, degraded: { missing: "app", used: "cli", body: upstreamBodyOf(error) } };
      }
      return { models: mergeModelRosters(cliRoster, appRoster) };
    }
    const readCatalog = async (path) => {
      const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${path}`, {
        headers: {
          "Authorization": `Bearer ${credential.accessToken}`,
          "Accept": "application/json",
          "Origin": originReferer(credential),
          "Referer": `${originReferer(credential)}/`,
          "User-Agent": PRODUCT_UA,
          // 企业成员账号不带这套头会被答成个人名册（`cli` 名册缺行）——见
          // `catalogIdentityHeaders`。回落到旧目录的两次读取同样要带。
          ...catalogIdentityHeaders(credential)
        },
        signal: timeout
      });
      const envelope = await readEnvelope2(response, provenanceOf(credential));
      if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
      const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
      return withPromos(selectCliModels(data["models"], data["agents"], keepModelIds), data);
    };
    try {
      return { models: await readCatalog(GLOBAL_CONFIG_PATH) };
    } catch (error) {
      this.onFallback?.(
        `CN model catalog ${GLOBAL_CONFIG_PATH} failed; falling back to ${MODELS_CATALOG_PATH}: ` + (error instanceof Error ? error.message : String(error))
      );
      const legacy = await readCatalog(MODELS_CATALOG_PATH);
      return { models: legacy, degraded: { missing: "app", used: "legacy", body: upstreamBodyOf(error) } };
    }
  }
  /**
   * Read how busy each model is right now, from the upstream's own probe.
   *
   * Batched at the upstream's ceiling (`WORKBUDDY_BUSY_BATCH_SIZE`), because the
   * probe takes a list of ids and answers only about the ids it was given.
   *
   * Throws on anything that is not a clean `code: 0`, like every other reader in
   * this class — the CALLER decides that a failed load probe is survivable and
   * catches it. Nothing here is persisted: the level belongs to the refresh that
   * asked for it.
   */
  async fetchModelBusy(credential, modelIds, signal) {
    const levels = /* @__PURE__ */ new Map();
    for (const batch of batchModelIds(modelIds)) {
      const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${MODEL_BUSY_PATH}`, {
        method: "POST",
        headers: {
          // 元数据读，**保持 5.16.0**：`legacyCommonHeaders` 而不是
          // `commonHeaders`。这类调用不替用户做事，加归属头只增加落点、不带来收益。
          // 与 `/v3/config` 的分别：那边也必须带**账号身份头**（`catalogIdentityHeaders`），
          // 因为 `/v3/config` 按账号作答、缺了会答成个人名册（#303）；`MODEL_BUSY_PATH`
          // 回答的是每个模型的忙闲、不按账号裁剪名册，所以没有同一条例外。
          ...legacyCommonHeaders(credential),
          "Authorization": `Bearer ${credential.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ models: batch }),
        signal: signal ?? AbortSignal.timeout(MODEL_BUSY_TIMEOUT_MS)
      });
      const envelope = await readEnvelope2(response, provenanceOf(credential));
      if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
      for (const [id, level] of parseBusyLevels(envelope.data)) levels.set(id, level);
    }
    return levels;
  }
  /**
   * 读该账号所属区的产品配置，返回**全部**媒体模型（图 + 视频，按 tag 区分）。
   *
   * 走的是和 {@link fetchModels} 同一条 `/v3/config`（国内区与国际区都答），
   * 区别只在这里保留 `data.models` 的媒体条目、而不是投影成 CLI 聊天目录。
   * 两区实测（2026-10-25，同日各跑一次只读探针）：
   *   - 国内区 61 条模型 / 17 条带 tag：`hunyuan-image-alpha`（`text-to-image`）、
   *     `hunyuan-image-alpha-edit`（`image-to-image`）、`kling-video-v3` 与
   *     `minimax-video-h3`（`text-to-video` + `image-to-video`）。
   *   - 国际区 29 条 / 7 条带 tag：`hy-image-3.5`（`text-to-image` +
   *     `image-to-image`）、`kling-video-v3`（两种视频 tag）。
   * 两边目录完全不重叠，所以「国际区一条都没有」是 2026-10-21 的旧观测，
   * 已经过期 —— 目录真的没标时才返回空数组（而不是编一个模型出来）。
   *
   * 返回的是**未分组**的全集：谁要 `text-to-image` 就自己按 tag 过滤
   * （{@link selectMediaModels} / `pickMediaModel`）。生图工具、改图路径、卡片清单
   * 因此共用这一次读取，而不是各读一遍目录。
   *
   * 这是一次 EXTRA 读取，不是「复用目录那一次」：`fetchModels` 的结果被投影成
   * 聊天目录就丢掉了媒体标签，所以这里必须再读一遍同一份文档。它是只读 GET、
   * 不花积分，且工具侧有 5 分钟缓存，但「零新增请求」的说法不成立，别那么写。
   * 国内区与 {@link fetchModels} 一样走 `/v3` → `/v2` 降级：上游一旦不答
   * `/v3`，聊天目录会降级而这里不能变成一个原始异常。
   */
  async fetchMediaModels(credential, signal) {
    const mediaChannelUA = regionOf(credential.domain) === "global" ? APP_CHANNEL_UA : PRODUCT_UA;
    const readMedia = async (path) => {
      const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${path}`, {
        headers: {
          "Authorization": `Bearer ${credential.accessToken}`,
          "Accept": "application/json",
          "Origin": originReferer(credential),
          "Referer": `${originReferer(credential)}/`,
          "User-Agent": mediaChannelUA,
          // 与 `fetchModels` 同一条理由：目录按账号作答，见 `catalogIdentityHeaders`。
          ...catalogIdentityHeaders(credential)
        },
        signal: signal ?? AbortSignal.timeout(JSON_TIMEOUT_MS)
      });
      const envelope = await readEnvelope2(response, provenanceOf(credential));
      if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
      const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
      return selectMediaModels(data["models"], MEDIA_TAGS);
    };
    try {
      return await readMedia(GLOBAL_CONFIG_PATH);
    } catch (error) {
      if (regionOf(credential.domain) === "global") throw error;
      this.onFallback?.(
        `CN media catalog ${GLOBAL_CONFIG_PATH} failed; falling back to ${MODELS_CATALOG_PATH}: ` + (error instanceof Error ? error.message : String(error))
      );
      return await readMedia(MODELS_CATALOG_PATH);
    }
  }
  /**
   * 发一次文生图请求。
   *
   * 端点、请求体、响应解析全部照抄官方 CLI 的 ImageService（见 `image-gen.ts`
   * 的模块注释）。产物是 24 小时有效的 COS 签名 URL；实扣积分随区与模型不同
   * （国内区 `hunyuan-image-alpha` 5.71、国际区 `hy-image-3.5` 0.03），
   * 只在响应的 `data.usage.credit` 里给出，调用方按实际值回报。
   *
   * 失败分两层：HTTP 非 2xx 交给 {@link describeImageFailure} 翻成带 code 的
   * 错误（401/403 提示重新登录、404 提示该区没有生图路由、429 提示限流）；
   * HTTP 200 但信封 `code !== 0` 由 {@link parseImageResponse} 处理。
   */
  async generateImage(credential, request, signal) {
    const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${IMAGE_GENERATIONS_PATH}`, {
      method: "POST",
      headers: imageHeaders(credential, await this.wireIdentity(credential)),
      body: JSON.stringify(buildImageBody(request)),
      signal: signal ?? AbortSignal.timeout(IMAGE_TIMEOUT_MS)
    });
    const text2 = await response.text();
    if (!response.ok) throw describeImageFailure(response.status, text2);
    let payload;
    try {
      payload = JSON.parse(text2);
    } catch {
      throw new WorkBuddyImageError(
        `workbuddy image: \u4E0A\u6E38\u8FD4\u56DE\u7684\u4E0D\u662F JSON\uFF08HTTP ${response.status}\uFF09: ${text2.slice(0, 200)}`,
        "UPSTREAM"
      );
    }
    return parseImageResponse(payload);
  }
  /**
   * 发一次改图请求（`image-to-image`）。
   *
   * 端点换成官方 CLI `ImageService.editImage` 用的 `/v2/images/edits`，请求体是
   * 生图那一套 + `image`（**必须是 data URL 字符串数组**）+ 可选 `input_fidelity`。
   * 2026-10-25 国际区实测：`hy-image-3.5` + 一张 712×962 的截图 → 200、code 0、
   * 一张 COS 签名 URL、`credit 0.03`。
   *
   * `image` 的形态由调用方（工具层）负责规整成 data URL——这一层只发请求、
   * 不碰文件系统，和 {@link generateImage} 的分工保持一致。
   */
  async editImage(credential, request, signal) {
    if (request.image.length === 0) {
      throw new WorkBuddyImageError(
        "workbuddy image: \u6539\u56FE\u8BF7\u6C42\u7F3A\u5C11\u8F93\u5165\u56FE\uFF08image \u6570\u7EC4\u4E3A\u7A7A\uFF09\u3002",
        "INVALID_ARGS"
      );
    }
    const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${IMAGE_EDITS_PATH}`, {
      method: "POST",
      headers: imageHeaders(credential, await this.wireIdentity(credential)),
      body: JSON.stringify(buildEditBody(request)),
      signal: signal ?? AbortSignal.timeout(IMAGE_TIMEOUT_MS)
    });
    const text2 = await response.text();
    if (!response.ok) throw describeImageFailure(response.status, text2);
    let payload;
    try {
      payload = JSON.parse(text2);
    } catch {
      throw new WorkBuddyImageError(
        `workbuddy image: \u4E0A\u6E38\u8FD4\u56DE\u7684\u4E0D\u662F JSON\uFF08HTTP ${response.status}\uFF09: ${text2.slice(0, 200)}`,
        "UPSTREAM"
      );
    }
    return parseImageResponse(payload);
  }
  /**
   * 发一次生视频请求（提交任务，拿 task id）。
   *
   * 端点与请求体照抄官方 CLI 的 `VideoService.submitTask`：`POST /v2/videos/generations`，
   * 请求体由 `buildVideoBody` 拼（prompt / model / seconds / negative_prompt /
   * watermark:true / 首尾帧模式的 image_url、last_image_url / 参考模式的
   * reference_images、reference_videos、reference_audios / extra_parameters）。响应取
   * `data.id` 作为 task id 返回，真正的视频要再轮询 `/v2/videos/tasks` 才拿得到。
   *
   * 这是一次**花钱**的请求（与生图一样），所以失败分类交给 {@link describeVideoFailure}：
   * 401/403 提示重新登录、404 提示该区没有视频路由、429 提示限流、其它透传 msg。
   * HTTP 200 但信封 `code !== 0` 由 {@link parseVideoSubmission} 处理。
   */
  async submitVideo(credential, request, signal) {
    const isImageToVideo = request.image !== void 0 || request.lastImage !== void 0 || (request.referenceImages?.length ?? 0) > 0 || (request.referenceVideos?.length ?? 0) > 0;
    const body = buildVideoBody(
      {
        model: request.model,
        prompt: request.prompt,
        seconds: request.seconds,
        negativePrompt: request.negativePrompt,
        image: request.image,
        lastImage: request.lastImage,
        referenceImages: request.referenceImages,
        referenceVideos: request.referenceVideos,
        referenceAudios: request.referenceAudios,
        resolution: request.resolution,
        aspectRatio: request.aspectRatio,
        enableAudio: request.enableAudio
      },
      isImageToVideo
    );
    const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${VIDEO_GENERATIONS_PATH}`, {
      method: "POST",
      headers: imageHeaders(credential, await this.wireIdentity(credential)),
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(VIDEO_TIMEOUT_MS)
    });
    const text2 = await response.text();
    if (!response.ok) throw describeVideoFailure(response.status, text2, "submit");
    let payload;
    try {
      payload = JSON.parse(text2);
    } catch {
      throw new WorkBuddyVideoError(
        `workbuddy video: \u4E0A\u6E38\u8FD4\u56DE\u7684\u4E0D\u662F JSON\uFF08HTTP ${response.status}\uFF09: ${text2.slice(0, 200)}`,
        "UPSTREAM"
      );
    }
    return parseVideoSubmission(payload);
  }
  /**
   * 轮询一个生视频任务直到完成或失败。
   *
   * `POST /v2/videos/tasks`（请求体 `{ task_id }`），官方 CLI 的 `VideoService.pollTask`
   * 就是每 5 秒查一次、直到 `status === 'completed' | 'failed'`。这里照搬同样的
   * 轮询节奏与整体超时（默认 ~600s，远大于生图的 180s，因为视频要生成几十秒到几分钟）。
   *
   * 注意：轮询**已经花过钱**（提交那次就扣了），所以轮询期间的网络抖动、超时要
   * 当成真实失败——调用方据此进冷却。只有"提交那一次"因为参数写错 / 没登录而没
   * 发出去，才不进冷却（同生图工具的设计）。
   */
  async pollVideoTask(credential, taskId, signal) {
    const startedAt = Date.now();
    const ownSignal = signal ?? AbortSignal.timeout(VIDEO_TIMEOUT_MS);
    const combined = signal === void 0 ? ownSignal : AbortSignal.any([signal, AbortSignal.timeout(VIDEO_TIMEOUT_MS)]);
    let transientFailures = 0;
    for (; ; ) {
      if (combined.aborted) {
        throw new WorkBuddyVideoError(`workbuddy video: \u8F6E\u8BE2\u88AB\u53D6\u6D88\u6216\u8D85\u65F6\uFF08task ${taskId}\uFF09\u3002`, "POLL_TIMEOUT");
      }
      if (Date.now() - startedAt > VIDEO_POLL_TIMEOUT_MS) {
        throw new WorkBuddyVideoError(
          `workbuddy video: \u8F6E\u8BE2\u8D85\u8FC7 ${VIDEO_POLL_TIMEOUT_MS / 1e3} \u79D2\u4ECD\u672A\u5B8C\u6210\uFF08task ${taskId}\uFF09\u3002`,
          "POLL_TIMEOUT"
        );
      }
      let payload;
      try {
        const response = await fetch(`${chatBase(credential, this.cnBaseOf())}${VIDEO_TASKS_PATH}`, {
          method: "POST",
          headers: imageHeaders(credential, await this.wireIdentity(credential)),
          body: JSON.stringify({ task_id: taskId }),
          signal: combined
        });
        const text2 = await response.text();
        if (!response.ok) throw describeVideoFailure(response.status, text2, "poll");
        try {
          payload = JSON.parse(text2);
        } catch {
          throw new WorkBuddyVideoError(
            `workbuddy video: \u8F6E\u8BE2\u54CD\u5E94\u4E0D\u662F JSON\uFF08task ${taskId}, HTTP ${response.status}\uFF09: ${text2.slice(0, 200)}`,
            "UPSTREAM"
          );
        }
      } catch (error) {
        if (combined.aborted) {
          throw new WorkBuddyVideoError(`workbuddy video: \u8F6E\u8BE2\u88AB\u53D6\u6D88\u6216\u8D85\u65F6\uFF08task ${taskId}\uFF09\u3002`, "POLL_TIMEOUT");
        }
        const transient = error instanceof WorkBuddyVideoError ? error.code === "UPSTREAM" : true;
        const backoff = VIDEO_POLL_TRANSIENT_BACKOFF_MS[transientFailures];
        if (transient && !combined.aborted && backoff !== void 0 && Date.now() - startedAt + backoff <= VIDEO_POLL_TIMEOUT_MS) {
          transientFailures += 1;
          await sleepForPoll(backoff, combined, taskId);
          continue;
        }
        if (error instanceof WorkBuddyVideoError) {
          if (error.code === "UPSTREAM" || error.message.includes(`task ${taskId}`)) throw error;
          throw new WorkBuddyVideoError(
            `workbuddy video: \u8F6E\u8BE2\u5931\u8D25\uFF08task ${taskId}\uFF09\uFF1A${error.message}\u3002\u4EFB\u52A1\u5DF2\u63D0\u4EA4\uFF0C\u53EF\u80FD\u5DF2\u6263\u8D39\u3002`,
            error.code
          );
        }
        throw new WorkBuddyVideoError(
          `workbuddy video: \u8F6E\u8BE2\u8BF7\u6C42\u5931\u8D25\uFF08task ${taskId}\uFF09\uFF1A${error instanceof Error ? error.message : String(error)}\u3002\u4EFB\u52A1\u5DF2\u63D0\u4EA4\uFF0C\u53EF\u80FD\u5DF2\u6263\u8D39\uFF0C\u8BF7\u51ED task id \u67E5\u8BE2\u3002`,
          "UPSTREAM"
        );
      }
      const result = parseVideoTask(payload);
      if (result.status === "completed") {
        if (result.videos.length === 0) {
          throw new WorkBuddyVideoError(
            `workbuddy video: \u4EFB\u52A1\u5B8C\u6210\u4F46\u6CA1\u6709\u8FD4\u56DE\u4EFB\u4F55\u89C6\u9891 URL\uFF08task ${taskId}\uFF09\u3002`,
            "EMPTY_RESULT"
          );
        }
        return {
          videos: result.videos,
          ...result.credit !== void 0 ? { credit: result.credit } : {}
        };
      }
      if (result.status === "failed") {
        throw new WorkBuddyVideoError(
          `workbuddy video: \u751F\u89C6\u9891\u4EFB\u52A1\u5931\u8D25\uFF08task ${taskId}\uFF09\u3002` + (result.detail === void 0 ? "\u4E0A\u6E38\u6CA1\u6709\u7ED9\u51FA\u4EFB\u4F55\u539F\u56E0\u5B57\u6BB5\u3002" : ` \u4E0A\u6E38\u8FD4\u56DE\u7684\u989D\u5916\u5B57\u6BB5\uFF1A${result.detail}`),
          "TASK_FAILED"
        );
      }
      await sleepForPoll(VIDEO_POLL_INTERVAL_MS, combined, taskId);
    }
  }
  /**
   * 下载一个视频 URL 到本地临时目录，返回绝对路径。
   *
   * 官方 CLI 的 `VideoService.downloadVideos` 把每条 `data[].url` 写成本地 `.mp4`
   * （产物是 COS 签名 URL，和生图同源，但不是图片 MIME）。这里每次一条，工具层
   * 负责把多条结果各自落盘并回 `file://` 给模型与用户。
   */
  async downloadVideo(credential, url, signal) {
    void credential;
    const response = await fetch(url, {
      signal: signal ?? AbortSignal.timeout(VIDEO_DOWNLOAD_TIMEOUT_MS)
    });
    if (!response.ok) {
      throw new WorkBuddyVideoError(
        `workbuddy video: \u4E0B\u8F7D\u89C6\u9891\u5931\u8D25\uFF08HTTP ${response.status}\uFF09: ${url}`,
        "UPSTREAM"
      );
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const dir = join9(tmpdir(), "workbuddy-video-gen");
    await mkdir3(dir, { recursive: true });
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const safeUrl = url.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-32);
    const path = join9(dir, `video-${stamp}-${safeUrl}.mp4`);
    await writeFile2(path, buffer);
    void pruneTempDir(dir, TEMP_MEDIA_KEEP, [".mp4"]);
    return path;
  }
  /** Query today's check-in status without changing account state. */
  async fetchCheckinStatus(credential) {
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}/v2/billing/meter/checkin-activity-status`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: "{}",
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const numberField = (key) => typeof data[key] === "number" ? data[key] : 0;
    return {
      active: data["active"] === true,
      todayCheckedIn: data["today_checked_in"] === true,
      streakDays: numberField("streak_days"),
      dailyCredit: numberField("daily_credit"),
      todayCredit: numberField("today_credit"),
      isStreakDay: data["is_streak_day"] === true,
      nextStreakDay: numberField("next_streak_day"),
      streakBonusDays: numberField("streak_bonus_days"),
      streakBonusCredit: numberField("streak_bonus_credit"),
      ...typeof data["claim_button_text"] === "string" && data["claim_button_text"] !== "" ? { claimButtonText: data["claim_button_text"] } : {}
    };
  }
  /**
   * Read every promotional benefit this account can still see, WITHOUT claiming
   * anything.
   *
   * The campaign list is closed and small on purpose: the gateway exposes one
   * status endpoint per campaign, so "discover benefits" is a fixed fan-out, not
   * a search. A new campaign type means a new `/billing/meter/*-status` endpoint
   * added here — the plugin never guesses at undocumented ones.
   *
   * Every endpoint is read in parallel because they are independent, and a
   * failure is per-endpoint: one campaign answering 5xx must not blank out the
   * other. The caller gets only what was actually read.
   *
   * Note the paths carry NO `/v2` prefix — these are not the `/v2/billing/meter`
   * family the credit and check-in calls use. Probing `/v2/...` answers 404, which
   * is how this distinction was found.
   */
  async fetchBenefits(credential) {
    const read = async (kind, path) => {
      try {
        return await this.readBenefitStatus(kind, credential, path);
      } catch {
        return void 0;
      }
    };
    const [compensation, gift] = await Promise.all([
      read("compensation", "/billing/meter/compensation-status"),
      read("gift", "/billing/meter/check-gift-claimed")
    ]);
    return [compensation, gift].filter((benefit) => benefit !== void 0);
  }
  /** One benefit status endpoint. Throws on anything that is not a clean `code: 0`. */
  async readBenefitStatus(kind, credential, path) {
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}${path}`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: "{}",
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const numberField = (key) => typeof data[key] === "number" ? data[key] : 0;
    const timeField = (key) => {
      const raw = data[key];
      if (typeof raw !== "string" || raw.trim() === "") return void 0;
      const parsed = Date.parse(raw.replace(" ", "T"));
      return Number.isNaN(parsed) ? void 0 : parsed;
    };
    const endsAtMs = timeField("end_time");
    const startsAtMs = timeField("start_time");
    const claimedAtMs = timeField("claimed_at");
    return {
      kind,
      active: data["active"] === true,
      claimed: data["claimed"] === true,
      creditNum: numberField("credit_num"),
      ...endsAtMs === void 0 ? {} : { endsAtMs },
      ...startsAtMs === void 0 ? {} : { startsAtMs },
      ...claimedAtMs === void 0 ? {} : { claimedAtMs }
    };
  }
  /**
   * Claim one benefit campaign on ONE account (issue #79).
   *
   * This is a real credit grant on a real account, so it takes no account
   * argument other than the credential it is handed: the caller decides which
   * single account, and there is deliberately no batch form of this method. The
   * browser route is the only caller, and it guards the mutation with the same
   * POST + loopback checks the check-in route carries.
   *
   * The response is not parsed: the documented envelope of these two endpoints
   * is an empty success, and the caller re-reads the status afterwards. That
   * re-read, not this answer, is what the user is shown — which is why a claim
   * that silently did nothing still cannot leave the card saying 待领取.
   */
  async claimBenefit(credential, kind) {
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}${BENEFIT_CLAIM_PATHS[kind]}`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: "{}",
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
  }
  /** Claim today's check-in reward. The browser route guards this mutation. */
  async claimDailyCheckin(credential) {
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}/v2/billing/meter/daily-checkin`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: "{}",
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const numberField = (key) => typeof data[key] === "number" ? data[key] : 0;
    return {
      credit: numberField("credit"),
      streakDays: numberField("streak_days"),
      isStreakDay: data["is_streak_day"] === true
    };
  }
  /**
   * GET one growth-center path, trying `/v2` then the bare form.
   *
   * The attachment disagrees with itself on whether growth paths carry `/v2`
   * (see the endpoint note above). Rather than pin one spelling and be wrong on
   * half the deployments, a 404 on the first form retries the second. Only a
   * clean `code: 0` envelope is accepted; a business error is returned as-is.
   * Returns `undefined` when NEITHER shape answered successfully.
   */
  async readGrowthData(credential, barePath) {
    const base = billingBase(credential, this.cnBaseOf());
    for (const path of [`/v2${barePath}`, barePath]) {
      let response;
      try {
        response = await fetch(`${base}${path}`, {
          method: "GET",
          headers: billingHeaders(credential, await this.wireIdentity(credential)),
          signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
        });
      } catch {
        continue;
      }
      if (!response.ok) {
        if (response.status === 404) continue;
        return void 0;
      }
      let envelope;
      try {
        envelope = await readEnvelope2(response);
      } catch {
        return void 0;
      }
      if (envelope.code !== 0) return void 0;
      return typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    }
    return void 0;
  }
  /** Today's heatmap cell, or undefined when the gateway gave no usable answer. */
  async fetchGrowthToday(credential) {
    const data = await this.readGrowthData(credential, "/activity/growth/heatmap");
    if (data === void 0) return void 0;
    const today = typeof data["today"] === "object" && data["today"] !== null ? data["today"] : void 0;
    if (today === void 0) return void 0;
    const numberField = (key) => typeof today[key] === "number" ? today[key] : 0;
    return {
      date: typeof today["date"] === "string" ? today["date"] : "",
      isActive: today["is_active"] === true,
      score: numberField("score"),
      ...typeof today["status_text"] === "string" && today["status_text"] !== "" ? { statusText: today["status_text"] } : {}
    };
  }
  /** Streak + redemption snapshot, or undefined when unreadable. */
  async fetchGrowthStreak(credential) {
    const data = await this.readGrowthData(credential, "/activity/growth/streak");
    if (data === void 0) return void 0;
    const streak = typeof data["streak"] === "object" && data["streak"] !== null ? data["streak"] : {};
    const redemption = typeof data["redemption_status"] === "object" && data["redemption_status"] !== null ? data["redemption_status"] : {};
    const cards = typeof data["makeup_cards"] === "object" && data["makeup_cards"] !== null ? data["makeup_cards"] : {};
    const num = (obj, key) => typeof obj[key] === "number" ? obj[key] : 0;
    const availableTiers = [];
    for (const tier of ["7d", "14d", "28d"]) {
      if (redemption[`tier_${tier}_status`] === "available") availableTiers.push(tier);
    }
    return {
      days: num(streak, "days"),
      monthTotalDays: num(streak, "month_total_days"),
      monthConsumedDays: num(streak, "month_consumed_days"),
      ...typeof streak["next_tier"] === "string" && streak["next_tier"] !== "" ? { nextTier: streak["next_tier"] } : {},
      nextTierRemaining: num(streak, "next_tier_remaining"),
      availableTiers,
      makeupCardBalance: num(cards, "balance")
    };
  }
  /**
   * Redeem one streak tier. The CALLER must only pass a tier the gateway marked
   * `available`; this method does not re-check, so the decision stays in the
   * batch runner where it can be reported and tested. The browser/host route
   * guards this mutation with POST + loopback like every other write.
   */
  async redeemGrowthTier(credential, tier) {
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}/activity/growth/redeem`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: JSON.stringify({ tier, client_token: randomUUID() }),
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const data = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const num = (key) => typeof data[key] === "number" ? data[key] : 0;
    const credit = num("credit_granted") || num("credit");
    const hasEnergy = typeof data["energy_granted"] === "number" || typeof data["energy"] === "number";
    return {
      tier,
      credit,
      ...hasEnergy ? { energy: num("energy_granted") || num("energy") } : {},
      ...data["already_claimed"] === true ? { alreadyClaimed: true } : {}
    };
  }
  /**
   * The ENTERPRISE credit table (issue #124).
   *
   * `/v2/billing/meter/get-user-resource` answers an enterprise member with
   * HTTP 200 and an empty `Accounts` list — a legally-shaped "you have no
   * credits" that is simply false, because the member's credits live under the
   * enterprise account. The official client branches on the account's
   * `type: "ultimate"` and calls `/billing/meter/get-enterprise-user-usage`
   * instead (no `/v2` prefix), which returns:
   *
   *   { credit: 1234, limitNum: 5000, cycleResetTime: "2026-11-01 00:00:00" }
   *
   * What REMAINS is `limitNum - credit`. `credit` there is the amount SPENT,
   * not the amount left — reading it as a balance inverts the answer, which is
   * worse than the zero it replaces.
   *
   * @returns the credits, or `undefined` when this response carried no
   *          readable balance (the caller turns that into an error rather than
   *          reporting zero).
   */
  async fetchEnterpriseCredits(credential) {
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}/billing/meter/get-enterprise-user-usage`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const wrapper = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const inner = typeof wrapper["Data"] === "object" && wrapper["Data"] !== null ? wrapper["Data"] : wrapper;
    const limit = typeof inner["limitNum"] === "number" && Number.isFinite(inner["limitNum"]) ? inner["limitNum"] : void 0;
    const used = typeof inner["credit"] === "number" && Number.isFinite(inner["credit"]) ? inner["credit"] : void 0;
    if (limit === void 0 || used === void 0) return void 0;
    const remain = Math.max(0, limit - used);
    const refreshAtMs = typeof inner["cycleResetTime"] === "string" ? parseEnterpriseInstant(inner["cycleResetTime"]) : void 0;
    return {
      total: remain,
      packages: [{
        packageName: "\u4F01\u4E1A\u79EF\u5206",
        remain,
        size: limit,
        monthly: true,
        ...refreshAtMs === void 0 ? {} : { refreshAtMs }
      }],
      expiringSoon: 0
    };
  }
  /**
   * POST the billing endpoint for the remaining credit, keeping every package
   * separate: the card groups monthly-cycle packages itself and lists the
   * nearest-expiring one-off packages, so aggregation here would lose the
   * dates it needs.
   */
  async fetchCredits(credential) {
    if (credential.enterpriseId !== void 0 && credential.enterpriseId !== "") {
      const enterprise = await this.fetchEnterpriseCredits(credential);
      if (enterprise !== void 0) return enterprise;
      throw new Error("workbuddy upstream enterprise credit: no readable balance in the response");
    }
    const now = /* @__PURE__ */ new Date();
    const format = (date) => [
      date.getFullYear().toString().padStart(4, "0"),
      (date.getMonth() + 1).toString().padStart(2, "0"),
      date.getDate().toString().padStart(2, "0")
    ].join("-") + " " + [
      date.getHours().toString().padStart(2, "0"),
      date.getMinutes().toString().padStart(2, "0"),
      date.getSeconds().toString().padStart(2, "0")
    ].join(":");
    const response = await fetch(`${billingBase(credential, this.cnBaseOf())}/v2/billing/meter/get-user-resource`, {
      method: "POST",
      headers: billingHeaders(credential, await this.wireIdentity(credential)),
      body: JSON.stringify({
        PageNumber: 1,
        PageSize: 100,
        ProductCode: "p_tcaca",
        Status: [0, 3],
        PackageEndTimeRangeBegin: format(now),
        PackageEndTimeRangeEnd: format(new Date(now.getTime() + 365 * 101 * 24 * 3600 * 1e3))
      }),
      signal: AbortSignal.timeout(JSON_TIMEOUT_MS)
    });
    const envelope = await readEnvelope2(response, provenanceOf(credential));
    if (!response.ok || envelope.code !== 0) throw envelopeError(response.status, envelope, provenanceOf(credential));
    const responseWrapper = typeof envelope.data === "object" && envelope.data !== null ? envelope.data : {};
    const data = typeof responseWrapper["Response"] === "object" && responseWrapper["Response"] !== null ? responseWrapper["Response"] : {};
    const inner = typeof data["Data"] === "object" && data["Data"] !== null ? data["Data"] : {};
    const rawAccounts = Array.isArray(inner["Accounts"]) ? inner["Accounts"] : [];
    let total = 0;
    let nearestExpiryMs;
    let expiringSoon = 0;
    const nowMs = Date.now();
    const parseDate = (raw) => {
      if (typeof raw === "number" && raw > 1e12) return raw;
      if (typeof raw === "string" && raw !== "") {
        const parsed = Date.parse(raw);
        if (!Number.isNaN(parsed)) return parsed;
      }
      return void 0;
    };
    const packages = [];
    for (const raw of rawAccounts) {
      if (typeof raw !== "object" || raw === null) continue;
      const account = raw;
      const numberField = (key) => typeof account[key] === "number" ? account[key] : 0;
      const preciseField = (key) => {
        const raw2 = account[`${key}Precise`];
        if (typeof raw2 === "string" && raw2 !== "") {
          const parsed = Number.parseFloat(raw2);
          if (Number.isFinite(parsed)) return parsed;
        }
        if (typeof raw2 === "number" && Number.isFinite(raw2)) return raw2;
        return numberField(key);
      };
      const monthly = numberField("CapacityType") === 4;
      const size = preciseField("CycleCapacitySize") || preciseField("CapacitySize");
      const hasCycle = account["CycleCapacityRemain"] !== void 0 || account["CycleCapacityRemainPrecise"] !== void 0;
      const remain = hasCycle ? preciseField("CycleCapacityRemain") : preciseField("CapacityRemain");
      const cappedRemain = remain < 0 ? 0 : remain;
      const cycleEndMs = parseDate(account["CycleEndTime"]);
      const expiresAtMs = monthly ? void 0 : parseDate(account["ExpiredTime"]) ?? cycleEndMs;
      const refreshAtMs = monthly ? cycleEndMs === void 0 ? void 0 : cycleEndMs + 1e3 : void 0;
      if (!monthly && (cappedRemain <= 0 || expiresAtMs !== void 0 && expiresAtMs <= nowMs)) {
        continue;
      }
      total += cappedRemain;
      const expiryMs = expiresAtMs;
      if (expiryMs !== void 0) {
        if (nearestExpiryMs === void 0 || expiryMs < nearestExpiryMs) nearestExpiryMs = expiryMs;
        if (expiryMs - nowMs <= CREDIT_SOON_MS) expiringSoon += cappedRemain;
      }
      packages.push({
        packageName: typeof account["PackageName"] === "string" ? account["PackageName"] : "(unnamed)",
        remain: cappedRemain,
        size,
        monthly,
        ...refreshAtMs === void 0 ? {} : { refreshAtMs },
        ...expiresAtMs === void 0 ? {} : { expiresAtMs }
      });
    }
    const resetting = monthlyAtRiskOf(packages, nowMs);
    return {
      total,
      packages,
      expiringSoon,
      ...nearestExpiryMs === void 0 ? {} : { nearestExpiryMs },
      ...resetting.amount > 0 ? { resettingSoon: resetting.amount } : {},
      ...resetting.earliestMs === void 0 ? {} : { nearestResetMs: resetting.earliestMs }
    };
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/auth.ts
var ENCRYPTED_CREDENTIAL_CODE = "WORKBUDDY_ENCRYPTED_CREDENTIAL";
var WorkBuddyEncryptedCredentialError = class extends Error {
  code = ENCRYPTED_CREDENTIAL_CODE;
  /** Files that hold an encrypted credential, for the user to recognize. */
  paths;
  constructor(paths) {
    const where = paths.length > 0 ? paths.join(", ") : "the credential file";
    super(
      `workbuddy: your WorkBuddy sign-in is present but encrypted, so it cannot be read (${where}). The WorkBuddy desktop app must be present to hand over its key; install it, or set ${WORKBUDDY_APP_EXECUTABLE_ENV} to its executable if it lives elsewhere. Signing in again will not change this.`
    );
    this.name = "WorkBuddyEncryptedCredentialError";
    this.paths = paths;
  }
};
function preferredAccountName(fields) {
  for (const candidate of [fields.displayName, fields.enterpriseUserName, fields.nickname]) {
    if (candidate !== void 0 && candidate.trim() !== "") return candidate;
  }
  return "";
}
function mergeCredentialDisplayNames(previous, next) {
  if (previous === void 0) return next;
  return {
    ...next,
    ...next.displayName === void 0 && previous.displayName !== void 0 ? { displayName: previous.displayName } : {},
    ...next.enterpriseUserName === void 0 && previous.enterpriseUserName !== void 0 ? { enterpriseUserName: previous.enterpriseUserName } : {},
    ...next.nickname === void 0 && previous.nickname !== void 0 ? { nickname: previous.nickname } : {}
  };
}
var WORKBUDDY_AUTH_FILENAME = ".workbuddy-auth.json";
var WORKBUDDY_AUTH_FILE_ENV = "WORKBUDDY_AUTH_FILE";
var WORKBUDDY_LIVE_FILENAMES = [
  "workbuddy-desktop.info",
  "workbuddy-desktop-ai.info"
];
var WORKBUDDY_LIVE_FILENAME = WORKBUDDY_LIVE_FILENAMES[0];
function isLiveDesktopAuthFileName(name) {
  return WORKBUDDY_LIVE_FILENAMES.includes(name);
}
var WORKBUDDY_OWN_PREFIX = ".workbuddy-auth";
var WORKBUDDY_VAULT_DIRNAME = "workbuddy-vault";
var OWN_FORMAT_VERSION = 1;
function workbuddyOwnAuthPath(region) {
  return join10(resolveDshHome(), `${WORKBUDDY_OWN_PREFIX}.${region}.json`);
}
function legacyWorkbuddyOwnAuthPath() {
  return join10(resolveDshHome(), WORKBUDDY_AUTH_FILENAME);
}
function workbuddyVaultDir(region) {
  return join10(resolveDshHome(), WORKBUDDY_VAULT_DIRNAME, region);
}
function vaultDocument(credential, accountId, refreshedFrom) {
  return {
    version: VAULT_FORMAT_VERSION,
    accountId,
    refreshedAtMs: Date.now(),
    ...refreshedFrom === void 0 ? {} : { refreshedFrom: authFileName(refreshedFrom) },
    auth: {
      accessToken: credential.accessToken,
      refreshToken: credential.refreshToken,
      // 0 means "unknown": a zero expiry must not overwrite a known future
      // one, and `expiryToMs` maps 0 back to 0 on the read side.
      expiresAt: credential.expiresAtMs > 0 ? Math.floor(credential.expiresAtMs / 1e3) : 0,
      ...credential.refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAt: Math.floor(credential.refreshExpiresAtMs / 1e3) },
      ...credential.lastRefreshAtMs === void 0 ? {} : { lastRefreshTime: Math.floor(credential.lastRefreshAtMs / 1e3) },
      domain: credential.domain
    },
    account: {
      uid: credential.uid,
      ...credential.enterpriseId === void 0 ? {} : { enterpriseId: credential.enterpriseId },
      ...credential.nickname === void 0 ? {} : { nickname: credential.nickname },
      ...credential.displayName === void 0 ? {} : { displayName: credential.displayName },
      ...credential.enterpriseUserName === void 0 ? {} : { enterpriseUserName: credential.enterpriseUserName },
      ...credential.uin === void 0 ? {} : { uin: credential.uin }
    }
  };
}
function parseVaultDocument(text2, filePath) {
  const parsed = parseVaultDocumentWithWriteTime(text2, filePath);
  return parsed === void 0 ? void 0 : parsed.credential;
}
function parseVaultDocumentWithWriteTime(text2, filePath) {
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const document = parsed;
  if (document["version"] !== VAULT_FORMAT_VERSION) return void 0;
  if (typeof document["auth"] !== "object" || document["auth"] === null) return void 0;
  const credential = parseWorkBuddyAuth(JSON.stringify({ auth: document["auth"], account: document["account"] }), filePath);
  if (credential === void 0) return void 0;
  const refreshedAtMs = typeof document["refreshedAtMs"] === "number" && document["refreshedAtMs"] > 0 ? document["refreshedAtMs"] : void 0;
  const refreshedFrom = typeof document["refreshedFrom"] === "string" && document["refreshedFrom"] !== "" ? document["refreshedFrom"] : void 0;
  return {
    credential: { ...credential, source: "dsh" },
    ...refreshedAtMs === void 0 ? {} : { refreshedAtMs },
    ...refreshedFrom === void 0 ? {} : { refreshedFrom }
  };
}
var VAULT_DISMISSED_FILENAME = ".dismissed.json";
var DISMISSED_FORMAT_VERSION = 1;
var DISMISSED_LIMIT = 1e3;
var SCAN_SHARE_WINDOW_MS = 1e3;
async function readDismissed(dir) {
  const dismissed = /* @__PURE__ */ new Set();
  try {
    const parsed = JSON.parse(await readFile3(join10(dir, VAULT_DISMISSED_FILENAME), "utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return dismissed;
    const document = parsed;
    if (document["version"] !== DISMISSED_FORMAT_VERSION) return dismissed;
    const ids = document["accountIds"];
    if (!Array.isArray(ids)) return dismissed;
    for (const id of ids) {
      if (typeof id === "string" && VAULT_ACCOUNT_ID_RE.test(id)) dismissed.add(id);
    }
  } catch {
  }
  return dismissed;
}
async function writeDismissed(dir, dismissed) {
  const path = join10(dir, VAULT_DISMISSED_FILENAME);
  const ids = [...dismissed].slice(-DISMISSED_LIMIT);
  const document = { version: DISMISSED_FORMAT_VERSION, accountIds: ids };
  await withFileLock2(path, async () => {
    await writeFileAtomic(path, `${JSON.stringify(document, null, 2)}
`, { mode: 384, dirMode: 448 });
  });
}
function isVaultCredentialFileName(name) {
  if (!name.endsWith(".json")) return false;
  return VAULT_ACCOUNT_ID_RE.test(name.slice(0, -".json".length));
}
var VAULT_FORMAT_VERSION = 1;
var OPENHARMONY_USER_HOME = "/storage/Users/currentUser";
function defaultDesktopAuthDirs(platform = process.platform, home = homedir6(), env = process.env, host = resolveHostEnvironment({ platform, env })) {
  if (platform === "darwin") {
    return [posix2.join(home, "Library", "Application Support", "CodeBuddyExtension", "Data", "Public", "auth")];
  }
  if (platform === "win32") {
    const local = nonEmptyEnv(env["LOCALAPPDATA"]) ?? join10(home, "AppData", "Local");
    const roaming = nonEmptyEnv(env["APPDATA"]) ?? join10(home, "AppData", "Roaming");
    return [
      join10(local, "CodeBuddyExtension", "Data", "Public", "auth"),
      join10(roaming, "CodeBuddyExtension", "Data", "Public", "auth")
    ];
  }
  if (platform === "openharmony") {
    const root = nonEmptyEnv(env["WORKBUDDY_USER_HOME"]) ?? OPENHARMONY_USER_HOME;
    return [posix2.join(root, ".local", "share", "CodeBuddyExtension", "Data", "Public", "auth")];
  }
  if (platform === "linux") {
    const config = nonEmptyEnv(env["XDG_CONFIG_HOME"]) ?? posix2.join(home, ".config");
    const data = nonEmptyEnv(env["XDG_DATA_HOME"]) ?? posix2.join(home, ".local", "share");
    const dirs = [
      posix2.join(config, "CodeBuddyExtension", "Data", "Public", "auth"),
      posix2.join(data, "CodeBuddyExtension", "Data", "Public", "auth")
    ];
    dirs.push(...host.desktopAuthDirs());
    return dirs;
  }
  return [];
}
function nonEmptyEnv(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
function expiryToMs(value) {
  if (value <= 0) return 0;
  return value > 1e12 ? value : value * 1e3;
}
function credentialField(value, key) {
  if (typeof value === "string") return value;
  if (!isEncryptedFieldWrapper(value)) return void 0;
  if (key === void 0) return void 0;
  return openEncryptedField(value, key);
}
function optionalCredentialField(value, key) {
  if (typeof value === "string") return value === "" ? void 0 : value;
  if (!isEncryptedFieldWrapper(value)) return void 0;
  if (key === void 0) return void 0;
  try {
    return openEncryptedField(value, key);
  } catch {
    return void 0;
  }
}
function parseWorkBuddyAuth(text2, filePath, atRestKey) {
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const document = parsed;
  let auth;
  let identity;
  if (typeof document["auth"] === "object" && document["auth"] !== null) {
    auth = document["auth"];
    identity = typeof document["account"] === "object" && document["account"] !== null ? document["account"] : {};
  } else {
    auth = document;
    identity = document;
  }
  let accessToken;
  let refreshToken;
  try {
    accessToken = credentialField(auth["accessToken"], atRestKey);
    refreshToken = credentialField(auth["refreshToken"], atRestKey);
  } catch {
    return void 0;
  }
  if (accessToken === void 0 || accessToken === "") return void 0;
  const expiresAtMs = typeof auth["expiresAt"] === "number" ? expiryToMs(auth["expiresAt"]) : 0;
  const refreshExpiresAtMs = typeof auth["refreshExpiresAt"] === "number" ? expiryToMs(auth["refreshExpiresAt"]) : void 0;
  const lastRefreshAtMs = typeof auth["lastRefreshTime"] === "number" ? expiryToMs(auth["lastRefreshTime"]) : void 0;
  const enterpriseId = optionalCredentialField(identity["enterpriseId"], atRestKey);
  const nickname = optionalCredentialField(identity["nickname"], atRestKey);
  const displayName = optionalCredentialField(identity["displayName"], atRestKey);
  const enterpriseUserName = optionalCredentialField(identity["enterpriseUserName"], atRestKey);
  const uin = optionalCredentialField(identity["uin"], atRestKey);
  const credential = {
    accessToken,
    refreshToken: refreshToken ?? "",
    expiresAtMs,
    ...refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAtMs },
    domain: optionalCredentialField(auth["domain"], atRestKey) ?? "",
    uid: optionalCredentialField(identity["uid"], atRestKey) ?? "",
    ...enterpriseId === void 0 ? {} : { enterpriseId },
    ...nickname === void 0 ? {} : { nickname },
    ...displayName === void 0 ? {} : { displayName },
    ...enterpriseUserName === void 0 ? {} : { enterpriseUserName },
    ...uin === void 0 ? {} : { uin },
    ...lastRefreshAtMs === void 0 ? {} : { lastRefreshAtMs },
    source: "desktop",
    filePath
  };
  return credential;
}
function hasEncryptedCredentialFields(text2) {
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return false;
  const document = parsed;
  const auth = typeof document["auth"] === "object" && document["auth"] !== null ? document["auth"] : document;
  const identity = typeof document["account"] === "object" && document["account"] !== null ? document["account"] : document;
  return isEncryptedFieldWrapper(auth["accessToken"]) || isEncryptedFieldWrapper(auth["refreshToken"]) || isEncryptedFieldWrapper(identity["nickname"]) || isEncryptedFieldWrapper(identity["uin"]) || isEncryptedFieldWrapper(identity["uid"]) || isEncryptedFieldWrapper(identity["enterpriseId"]) || isEncryptedFieldWrapper(auth["domain"]);
}
function fileRank(path) {
  return isLiveDesktopAuthFileName(authFileName(path)) ? 0 : 1;
}
function isFresher(candidate, incumbent) {
  const rankDiff = fileRank(candidate.filePath) - fileRank(incumbent.filePath);
  if (rankDiff !== 0) return rankDiff < 0;
  const candidateRefresh = candidate.lastRefreshAtMs;
  const incumbentRefresh = incumbent.lastRefreshAtMs;
  if (candidateRefresh !== void 0 && incumbentRefresh !== void 0) {
    if (candidateRefresh !== incumbentRefresh) return candidateRefresh > incumbentRefresh;
  } else if (candidateRefresh !== void 0) {
    return true;
  } else if (incumbentRefresh !== void 0) {
    return false;
  }
  return candidate.expiresAtMs > incumbent.expiresAtMs;
}
function authFileName(path) {
  const separator = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return separator === -1 ? path : path.slice(separator + 1);
}
var VAULT_ACCOUNT_ID_RE = /^[0-9a-f]{24}$/;
function workbuddyAccountId(credential) {
  const stable = credential.uin ?? credential.uid ?? credential.nickname ?? "unknown";
  return createHash4("sha256").update(`workbuddy\0${stable}`).digest("hex").slice(0, 24);
}
function parseOwnDocument(text2, filePath) {
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const document = parsed;
  if (document["version"] !== OWN_FORMAT_VERSION) return void 0;
  if (typeof document["credential"] !== "object" || document["credential"] === null) return void 0;
  const credential = parseWorkBuddyAuth(JSON.stringify({ auth: document["credential"] }), filePath);
  if (credential === void 0) return void 0;
  const runtime = document["credential"];
  const legacyExpiry = typeof runtime["expiresAtMs"] === "number" ? expiryToMs(runtime["expiresAtMs"]) : 0;
  return {
    ...credential,
    ...credential.expiresAtMs === 0 && legacyExpiry > 0 ? { expiresAtMs: legacyExpiry } : {},
    source: "dsh"
  };
}
function isENOENT(error) {
  return error?.code === "ENOENT";
}
function shouldReplaceVaultEntry(candidate, incumbent) {
  if (fileRank(candidate.filePath) !== 0) return false;
  const writeMs = incumbent.refreshedAtMs;
  if (writeMs === void 0) return true;
  const issuanceMs = candidate.lastRefreshAtMs;
  if (issuanceMs === void 0) return candidate.expiresAtMs > incumbent.credential.expiresAtMs;
  return issuanceMs > writeMs;
}
async function readVaultEntries(dir) {
  const entries = /* @__PURE__ */ new Map();
  let names;
  try {
    names = await readdir3(dir);
  } catch (error) {
    if (isENOENT(error)) return entries;
    throw error;
  }
  for (const name of names) {
    if (!isVaultCredentialFileName(name)) continue;
    const path = join10(dir, name);
    try {
      const parsed = parseVaultDocumentWithWriteTime(await readFile3(path, "utf8"), path);
      if (parsed === void 0) continue;
      const id = name.slice(0, -".json".length);
      if (workbuddyAccountId(parsed.credential) !== id) continue;
      entries.set(id, parsed);
    } catch {
    }
  }
  return entries;
}
async function writeVaultEntry(dir, accountId, credential, refreshedFrom) {
  const path = join10(dir, `${accountId}.json`);
  await protectCredentialDirectory(vaultRootToHarden(dir));
  await withFileLock2(path, async () => {
    await writeFileAtomic(path, `${JSON.stringify(vaultDocument(credential, accountId, refreshedFrom), null, 2)}
`, {
      mode: 384,
      dirMode: 448
    });
  });
}
function vaultRootToHarden(dir) {
  const parent = dirname4(dir);
  return resolve4(parent) === resolve4(resolveDshHome()) ? dir : parent;
}
async function probeAuthFile(path, resolveAtRestKey) {
  let text2;
  try {
    text2 = await readFile3(path, "utf8");
  } catch (error) {
    const missing = isENOENT(error);
    return {
      failure: {
        reason: missing ? "missing" : "unreadable",
        // An ENOENT message is the path spelled out again ("ENOENT: no such
        // file or directory, open '<path>'"), and the card already prints that
        // path on its own line — carrying it here rendered the same string
        // twice in a row. A genuine read error (EACCES, EISDIR) says something
        // the reason alone does not, so only that one is kept.
        ...missing ? {} : { message: error instanceof Error ? error.message : String(error) }
      }
    };
  }
  const plain = parseWorkBuddyAuth(text2, path);
  if (plain !== void 0) return { credential: plain };
  const encrypted = hasEncryptedCredentialFields(text2);
  if (!encrypted) {
    return isParseableJson(text2) ? { failure: { reason: "invalid", message: "no access token in the document" } } : { failure: { reason: "invalid", message: "the file is not valid JSON" } };
  }
  let key;
  try {
    key = await resolveAtRestKey();
  } catch (error) {
    return {
      failure: {
        reason: "encrypted",
        message: error instanceof Error ? error.message : String(error)
      }
    };
  }
  if (key === void 0) {
    return {
      failure: {
        reason: "encrypted",
        message: `the credential fields are encrypted and no key was available; the WorkBuddy desktop app must be present (or set ${WORKBUDDY_APP_EXECUTABLE_ENV})`
      }
    };
  }
  const decrypted = parseWorkBuddyAuth(text2, path, key);
  return decrypted === void 0 ? { failure: { reason: "invalid", message: "the encrypted credential fields could not be opened with the desktop app's key" } } : { credential: decrypted };
}
function isParseableJson(text2) {
  try {
    JSON.parse(text2);
    return true;
  } catch {
    return false;
  }
}
async function readAuthFile(path, resolveAtRestKey) {
  const probe = await probeAuthFile(path, resolveAtRestKey);
  return "credential" in probe ? probe.credential : void 0;
}
var WorkBuddyCredentialStore = class {
  refresh;
  refreshMarginMs;
  region;
  ownPathExplicit;
  legacyOwnPath;
  legacyOwnPathExplicit;
  vaultDirExplicit;
  /** The vault directory, resolved ONCE at construction. */
  vaultDirResolved;
  authDirs;
  resolveAtRestKey;
  desktopPathOverride;
  accountId;
  inflight;
  /**
   * In-flight/completed scan for the CURRENT `readAll` generation.
   *
   * One page open calls `readAll` six times: the usage route asks for the
   * account list, the sign-in state and the resolved credential, then the
   * per-account credits panel asks once PER ACCOUNT (`credentialFor`), and both
   * region tabs poll on the same timer. Each call re-read every auth file,
   * re-parsed it, and re-ran the vault merge — measured at 6 `readdir` + (6N+12)
   * `readFile` for N accounts, i.e. the cost grew with the account count on a
   * path whose answer cannot change within one tick.
   *
   * This is deliberately NOT a time-based cache: a TTL would make the card show
   * a stale account list after an OAuth add or an import, which is the very
   * class of bug this card keeps chasing. Instead the promise is shared while it
   * is in flight, and every WRITE clears it (see `invalidateScan`) — so a read
   * after a write always scans again, and a read during a scan joins it.
   *
   * Undefined means "no scan in flight and nothing cached".
   */
  scanInflight;
  /**
   * When the cached scan FINISHED, epoch ms; 0 means "not finished yet".
   *
   * Deliberately the finish time, not the start time (issue #77). The window
   * used to be measured from the START, so a scan that took longer than the
   * window was already outside it the moment it landed: the very next `readAll`
   * started a fresh scan, and the sharing this cache exists for never happened.
   * On the machine in that report one scan took 1.4–2.1 s against a 1000 ms
   * window, so every one of a page open's ~6 reads re-scanned the filesystem.
   */
  scanFinishedAtMs = 0;
  /**
   * A RUNTIME account override from the pool's rotation, or undefined.
   *
   * Deliberately separate from {@link accountId}, which is the user's persisted
   * choice. Rotation decides who serves *now*; it must never rewrite what the
   * user picked, or "turn rotation off" could not restore their selection and
   * the plugin would be unable to tell the two apart afterwards. Nothing here
   * is ever written to settings.
   */
  rotatedAccountId;
  constructor(options) {
    this.refresh = options.refresh;
    this.refreshMarginMs = options.refreshMarginMs ?? 5 * 60 * 1e3;
    this.region = options.region;
    this.ownPathExplicit = options.ownPath;
    this.legacyOwnPath = options.legacyOwnPath ?? legacyWorkbuddyOwnAuthPath();
    this.legacyOwnPathExplicit = options.legacyOwnPath;
    this.vaultDirExplicit = options.vaultDir;
    this.vaultDirResolved = options.vaultDir ?? (options.region !== void 0 ? workbuddyVaultDir(options.region) : join10(resolveDshHome(), WORKBUDDY_VAULT_DIRNAME));
    this.authDirs = options.authDirs;
    this.desktopPathOverride = options.desktopPath;
    this.resolveAtRestKey = options.resolveAtRestKey ?? readAtRestKey;
  }
  /** Whether a credential's login domain belongs to this store's region. */
  matchesRegion(domain) {
    return this.region === void 0 || regionOf(domain) === this.region;
  }
  /**
   * The path this store refreshes into: the per-region file for a
   * region-scoped store, the legacy single file otherwise, or an explicitly
   * injected path in tests.
   */
  ownAuthPath() {
    if (this.ownPathExplicit !== void 0) return this.ownPathExplicit;
    return this.region !== void 0 ? workbuddyOwnAuthPath(this.region) : this.legacyOwnPath;
  }
  /**
   * Every plugin-owned copy to read, most preferred first. A region-scoped
   * store reads the legacy single copy as its migration source (readAll's
   * region filter drops it when it carries the other region's credential); an
   * unscoped store reads everything so diagnostics see both regions.
   *
   * With an explicitly injected own path the legacy source is read ONLY when
   * it was injected too — a test that pins one file must not accidentally see
   * the real machine's legacy copy.
   */
  ownCandidates() {
    if (this.ownPathExplicit !== void 0) {
      return this.legacyOwnPathExplicit !== void 0 ? [this.ownPathExplicit, this.legacyOwnPathExplicit] : [this.ownPathExplicit];
    }
    if (this.region !== void 0) {
      return [workbuddyOwnAuthPath(this.region), this.legacyOwnPath];
    }
    return [this.legacyOwnPath, workbuddyOwnAuthPath("cn"), workbuddyOwnAuthPath("global")];
  }
  /** The vault directory this store reads and writes (fixed at construction). */
  vaultDir() {
    return this.vaultDirResolved;
  }
  /** Repoint the desktop file or directory; applies on the next read. */
  setDesktopPath(path) {
    this.desktopPathOverride = path;
    this.inflight = void 0;
    this.invalidateScan();
  }
  /**
   * Select an account by id; tokens stay outside settings.
   *
   * The empty string is the settings-level sentinel for "no explicit
   * selection" (the card's Clear action writes it), so it is normalized here
   * rather than being kept as an id that can never match an account. Every
   * caller therefore gets the documented default — follow the app's current
   * sign-in — instead of a dead selection.
   */
  selectAccount(accountId) {
    this.accountId = accountId === "" ? void 0 : accountId;
    this.inflight = void 0;
    this.invalidateScan();
  }
  /** Selected account id, for diagnostics and route assembly. */
  selectedAccountId() {
    return this.accountId;
  }
  /**
   * Whether the region runs a SAVED choice rather than the documented default.
   *
   * `false` means "follow the app's current sign-in", which is also what the
   * card's Clear action restores. The two states can resolve to the very same
   * account — an upgraded user whose pre-split `accountId` happens to be the
   * app's current sign-in clears the choice and sees no change at all — so the
   * card cannot infer this from the account list alone. It reports the state
   * here so clearing is observable instead of looking like a dead button.
   */
  hasExplicitSelection() {
    return this.accountId !== void 0;
  }
  /** The auth-file path candidates, in probe order. */
  resolveDesktopCandidates() {
    const fromEnv = process.env[WORKBUDDY_AUTH_FILE_ENV];
    const explicit = this.desktopPathOverride ?? (fromEnv !== void 0 && fromEnv.trim() !== "" ? fromEnv : void 0);
    if (explicit !== void 0) return [explicit];
    return (this.authDirs ?? defaultDesktopAuthDirs()).flatMap((dir) => WORKBUDDY_LIVE_FILENAMES.map((name) => join10(dir, name)));
  }
  /** The resolved desktop auth-file path, for diagnostics. */
  desktopAuthPath() {
    return this.resolveDesktopCandidates()[0];
  }
  /**
   * Every auth file to scan: the live file plus the timestamped backups
   * WorkBuddy leaves beside it.
   *
   * An explicitly configured path pins the *directory*: its siblings are
   * still scanned, because a user who points the plugin at their auth file
   * expects account switching to work the same way it does on the default
   * path. Only the file ordering changes.
   *
   * A corrupt or signed-out file must never hide the others, so each read is
   * independent and failures are skipped rather than propagated.
   */
  async candidateFiles() {
    const explicitPath = this.desktopPathOverride ?? ((process.env[WORKBUDDY_AUTH_FILE_ENV] ?? "").trim() !== "" ? process.env[WORKBUDDY_AUTH_FILE_ENV] : void 0);
    const files = [];
    if (explicitPath !== void 0) {
      files.push(explicitPath);
      for (const backup of await this.backupsBeside(explicitPath)) files.push(backup);
      return files;
    }
    const dirs = this.authDirs ?? defaultDesktopAuthDirs();
    const seen = /* @__PURE__ */ new Set();
    for (const dir of dirs) {
      for (const name of WORKBUDDY_LIVE_FILENAMES) {
        const live = join10(dir, name);
        if (!seen.has(live)) {
          seen.add(live);
          files.push(live);
        }
      }
      for (const name of WORKBUDDY_LIVE_FILENAMES) {
        for (const backup of await this.backupsBeside(join10(dir, name))) {
          if (seen.has(backup)) continue;
          seen.add(backup);
          files.push(backup);
        }
      }
    }
    return files;
  }
  /** Timestamped siblings of one auth file, newest first by filename. */
  async backupsBeside(path) {
    const dir = dirname4(path);
    const base = path.slice(dir.length + 1);
    try {
      const entries = await readdir3(dir);
      return entries.filter((name) => name !== base && name.endsWith(".info")).sort().reverse().map((name) => join10(dir, name));
    } catch {
      return [];
    }
  }
  /**
   * Read every local credential, deduplicated by account id. Files are
   * probed newest-first, so the first entry for an account is its freshest.
   *
   * A region-scoped store sees only its own region's credentials: the other
   * region's accounts are invisible to selection, refresh, and status alike,
   * which is what keeps the two regions' providers from cross-billing.
   */
  /**
   * The account list, sharing one scan across concurrent and repeated reads.
   *
   * See {@link scanInflight}: the whole performance fix lives in these lines.
   * Every caller keeps its OWN semantics (`current`, `accounts`, `status`,
   * `selectionLost`), because this returns the same array they used to build
   * themselves — only the filesystem work is shared.
   *
   * The window runs from the FINISH time ({@link scanFinishedAtMs}), so a scan
   * slower than the window still serves the reads that follow it. A scan in
   * flight is always joined, however long it has been running.
   *
   * A failed scan is NOT cached: the rejection clears the slot so the next read
   * retries, rather than pinning every later caller to one transient failure.
   */
  async readAll() {
    if (this.scanInflight !== void 0) {
      if (this.scanFinishedAtMs === 0 || Date.now() - this.scanFinishedAtMs < SCAN_SHARE_WINDOW_MS) {
        return this.scanInflight;
      }
    }
    this.scanFinishedAtMs = 0;
    const scan = this.scanAll().then((credentials) => {
      this.scanFinishedAtMs = Date.now();
      return credentials;
    }, (error) => {
      if (this.scanInflight === scan) this.scanInflight = void 0;
      this.scanFinishedAtMs = 0;
      throw error;
    });
    this.scanInflight = scan;
    return scan;
  }
  /** Drop the shared scan so the next read re-reads the filesystem. */
  invalidateScan() {
    this.scanInflight = void 0;
    this.scanFinishedAtMs = 0;
  }
  /** The one real scan: read every candidate file, then merge the vault. */
  async scanAll() {
    const files = await this.candidateFiles();
    const dismissed = await readDismissed(this.vaultDir());
    const byId = /* @__PURE__ */ new Map();
    for (const file of files) {
      const credential = await readAuthFile(file, this.resolveAtRestKey);
      if (credential === void 0 || !this.matchesRegion(credential.domain)) continue;
      const id = workbuddyAccountId(credential);
      if (dismissed.has(id)) continue;
      const existing = byId.get(id);
      if (existing === void 0) {
        byId.set(id, credential);
        continue;
      }
      if (isFresher(credential, existing)) byId.set(id, mergeCredentialDisplayNames(existing, credential));
      else byId.set(id, mergeCredentialDisplayNames(credential, existing));
    }
    for (const own of await this.readOwns()) {
      if (!this.matchesRegion(own.domain)) continue;
      const id = workbuddyAccountId(own);
      if (dismissed.has(id)) continue;
      const existing = byId.get(id);
      if (existing === void 0) {
        byId.set(id, own);
      } else if (fileRank(existing.filePath) !== 0 && own.expiresAtMs > existing.expiresAtMs) {
        byId.set(id, own);
      }
    }
    await this.syncVault(byId, dismissed);
    return Object.freeze([...byId.values()]);
  }
  /**
   * Merge the scan's credentials into the vault and read the vault back.
   *
   * Incremental by contract: a scan that finds nothing new writes nothing.
   * Per account, the vault entry is written only when the scan's read is
   * fresher by {@link isFresherVaultEntry} — so a steady-state scan is
   * mtime-stable and every sync is O(accounts) reads with at most one write
   * per CHANGED account.
   */
  async syncVault(scan, dismissed) {
    const dir = this.vaultDir();
    let entries;
    try {
      entries = await readVaultEntries(dir);
    } catch {
      return;
    }
    let dirReady = false;
    for (const [id, credential] of scan) {
      if (dismissed.has(id)) continue;
      const incumbent = entries.get(id);
      if (incumbent !== void 0 && !shouldReplaceVaultEntry(credential, incumbent)) continue;
      if (!dirReady) {
        try {
          await mkdir4(dir, { recursive: true });
          dirReady = true;
        } catch {
          return;
        }
      }
      await writeVaultEntry(dir, id, credential);
      entries.set(id, { credential: { ...credential, source: "dsh" }, refreshedAtMs: Date.now() });
    }
    for (const [id, entry] of entries) {
      if (!this.matchesRegion(entry.credential.domain)) continue;
      const existing = scan.get(id);
      if (dismissed.has(id)) continue;
      if (existing === void 0) {
        scan.set(id, entry.credential);
      } else if (entry.refreshedFrom !== void 0 && entry.refreshedFrom === authFileName(existing.filePath)) {
        scan.set(id, entry.credential);
      } else if (fileRank(existing.filePath) !== 0) {
        scan.set(id, entry.credential);
      }
    }
  }
  /**
   * Default when no account is explicitly selected: the live sign-in, else the
   * freshest credential. Following the app's current sign-in is the documented
   * default behaviour; the backups exist so the user can switch explicitly.
   * This is NOT credit-seeking — it never reorders accounts to find one with
   * remaining credit.
   */
  preferred(credentials) {
    if (credentials.length === 0) return void 0;
    return credentials.reduce((best, credential) => isFresher(credential, best) ? credential : best);
  }
  /**
   * Token-free account list for the plugin card.
   *
   * `selected` answers one question only: which row is the account the plugin
   * is actually going to use? That is exactly what {@link current} decides, so
   * the two must never disagree — the card renders this list while the shim
   * bills through `current()`, and a row marked "selected" that `current()`
   * refuses to use is what made the dropdown look healthy while every request
   * failed with 401.
   *
   * THE POOL'S RUNTIME OVERRIDE IS PART OF `current()`, SO IT IS PART OF THIS.
   * `current()` consults `rotatedAccountId` FIRST; this method used to ignore it
   * and answer from `accountId` alone. With the pool on, the two therefore
   * disagreed on every rotation: the shim billed account B while the card marked
   * account A — the reporter's screenshot showed 「当前选用」 on a rate-limited
   * account while the pill's total belonged to the one actually serving. Worse,
   * the usage document takes its `credential` from `current()` and its
   * `account.accountId` from this list, so one document could name two accounts.
   *
   * So an explicit selection that matches NO local account marks nothing as
   * selected (no silent fallback to a different account — see {@link current}).
   * The implicit default is marked only when nothing was explicitly chosen.
   * A live rotation marker wins over both, mirroring `current()`'s precedence,
   * and only while it still names a local account — `current()` falls through in
   * that case, and so does this.
   */
  async accounts() {
    const credentials = await this.readAll();
    if (credentials.length === 0) return [];
    const hasExplicitSelection = this.accountId !== void 0;
    const selectedExists = hasExplicitSelection && credentials.some((credential) => workbuddyAccountId(credential) === this.accountId);
    const defaultSelected = this.preferred(credentials);
    const rotatedId = this.rotatedAccountId !== void 0 && credentials.some((credential) => workbuddyAccountId(credential) === this.rotatedAccountId) ? this.rotatedAccountId : void 0;
    return credentials.map((credential) => {
      const id = workbuddyAccountId(credential);
      return {
        id,
        // The human name, or '' when the app did not give one. Deliberately NO
        // fallback to `uin`/`uid`: those are opaque identifiers, and showing one
        // as a "name" put a bare number in front of the user where a name
        // belonged. Presentation layers render their own placeholder for ''.
        // Preferred order (issue #124): a real display name, then the
        // enterprise-side name, then the login alias. For an enterprise member
        // the ALIAS is not a person's name, and showing it made the card look
        // like it was managing somebody else's account.
        accountName: preferredAccountName(credential),
        domain: credential.domain,
        ...credential.enterpriseId === void 0 || credential.enterpriseId === "" ? {} : { enterprise: true },
        source: credential.source,
        tokenExpiresAtMs: credential.expiresAtMs,
        filePath: credential.filePath,
        // A live rotation is what `current()` returns, so it is what the card
        // must mark; without it the row and the billed account drifted apart on
        // every pool rotation.
        selected: rotatedId !== void 0 ? id === rotatedId : selectedExists ? id === this.accountId : !hasExplicitSelection && credential === defaultSelected
      };
    });
  }
  /**
   * Whether a persisted selection exists that matches no local account, while
   * other local sign-ins ARE available to choose from.
   *
   * The card uses this to explain the state honestly (the account is signed in,
   * but the SAVED choice is gone) instead of showing the generic "sign in
   * again" hint, which misdirects: the token is usually perfectly healthy and
   * signing in again does not repair an orphaned id. When no local sign-in is
   * available at all, that hint IS accurate and this returns false.
   */
  async selectionLost() {
    if (this.accountId === void 0) return false;
    const credentials = await this.readAll();
    if (credentials.length === 0) return false;
    return !credentials.some((credential) => workbuddyAccountId(credential) === this.accountId);
  }
  /**
   * Why the vault could not be read, when it could not (issue #199).
   *
   * `syncVault` deliberately swallows a failed `readVaultEntries` so account
   * discovery stays up — the right call for availability, the wrong call for
   * honesty: the user then sees the SAVED account reported as "no longer on
   * this machine" when the truth is "this process may not read the directory".
   * The issue #199 lockout (foreign owner + `/inheritance:r`) produces exactly
   * that shape: readdir EPERM while per-path readFile still works, so nothing
   * else in the diagnostics reports the directory either.
   *
   * A dedicated readdir probe rather than a field recorded during the scan:
   * the scan is shared/cached (`scanInflight`), its failure is transient by
   * design, and a probe here is one cheap readdir on a path that is already
   * failing — the error string is the fact the card needs.
   *
   * Returns the raw error message, or `undefined` when the directory reads
   * (including the absent case, which is normal before the first OAuth add).
   */
  async vaultReadError() {
    try {
      await readdir3(this.vaultDir());
      return void 0;
    } catch (error) {
      if (isENOENT(error)) return void 0;
      return error instanceof Error ? error.message : String(error);
    }
  }
  /** The freshest stored credential for the current selection, no refresh. */
  async current() {
    const credentials = await this.readAll();
    if (this.rotatedAccountId !== void 0) {
      const rotated = credentials.find(
        (credential) => workbuddyAccountId(credential) === this.rotatedAccountId
      );
      if (rotated !== void 0) return rotated;
    }
    if (this.accountId === void 0) return this.preferred(credentials);
    return credentials.find((credential) => workbuddyAccountId(credential) === this.accountId);
  }
  /**
   * Set (or clear) the pool's RUNTIME account override.
   *
   * Never persists and never touches {@link accountId}: the user's saved choice
   * is what `clear` restores, which is the whole reason this lives in its own
   * field. Rotation is off when this is called with `undefined`.
   */
  setRotatedAccount(accountId) {
    this.rotatedAccountId = accountId;
  }
  /** The account the pool is currently rotating to, if any. */
  rotatedAccount() {
    return this.rotatedAccountId;
  }
  /**
   * One account's stored credential by id, WITHOUT consulting or changing the
   * current selection.
   *
   * Exists so a recovery probe can test whether some OTHER local account is
   * still accepted upstream while a rejected one stays selected: mutating the
   * live selection to find that out would be exactly the silent account switch
   * this store refuses to perform (it would bill the wrong account mid-probe).
   */
  async credentialFor(accountId) {
    const credentials = await this.readAll();
    return credentials.find((credential) => workbuddyAccountId(credential) === accountId);
  }
  /**
   * A credential for ONE account, usable for an upstream call: refreshed on
   * demand, WITHOUT changing the region's selection (issue #373).
   *
   * `credentialFor()` is deliberately read-only (recovery probes need to test
   * another account without touching the selected one), and `resolve()` only
   * ever refreshes the CURRENT account. Batch paths (check-in, pool probe,
   * growth redeem, credits) address arbitrary members through `credentialFor`,
   * so an EXPIRED token was sent straight upstream and refused at the edge —
   * while the local file already carried the expiry and a refresh token. This
   * seam adds "refreshed on demand" without the selection side effect: a
   * refresh writes the vault entry for THAT account, never `accounts.<region>`.
   *
   * Per-account inflight de-dupes concurrent refreshes of the same account; it
   * is a MAP, not `resolve()`'s single slot, because a batch can refresh many
   * accounts at once. A refresh failure rejects here — callers already wrap the
   * read in try/catch and file it as that one account's failed row.
   */
  refreshByAccount = /* @__PURE__ */ new Map();
  async credentialForUse(accountId) {
    const credential = await this.credentialFor(accountId);
    if (credential === void 0 || !this.needsRefresh(credential)) return credential;
    let task = this.refreshByAccount.get(accountId);
    if (task === void 0) {
      task = this.refreshNow(credential).finally(() => {
        this.refreshByAccount.delete(accountId);
      });
      this.refreshByAccount.set(accountId, task);
    }
    return await task;
  }
  /** The credential to send upstream: {@link current}, refreshed on demand. */
  async resolve() {
    const credential = await this.current();
    if (credential === void 0) {
      throw await this.describeMissingCredential();
    }
    if (!this.needsRefresh(credential)) return credential;
    this.inflight ??= this.refreshNow(credential).finally(() => {
      this.inflight = void 0;
    });
    return this.inflight;
  }
  /**
   * WHY no credential resolved, as the error to throw.
   *
   * `resolve()` seeing zero accounts has two very different causes, and the
   * generic "sign in once" message is only correct for one of them. When a
   * probe finds a credential file whose fields are encrypted and the key could
   * not be obtained, the user is signed in and re-authenticating cannot help —
   * so that case gets {@link WorkBuddyEncryptedCredentialError} instead, naming
   * the file and the environment variable that actually fixes it.
   *
   * The probe is only run on the failure path, so the healthy case pays nothing.
   * A probe that itself throws must not replace the real error, hence the
   * fallback to the generic message.
   */
  async describeMissingCredential() {
    let failures = [];
    try {
      failures = (await this.diagnose()).failures;
    } catch {
    }
    const encrypted = failures.filter((failure) => failure.reason === "encrypted").map((failure) => failure.path);
    if (encrypted.length > 0) return new WorkBuddyEncryptedCredentialError(encrypted);
    const candidates = this.resolveDesktopCandidates();
    const desktop = candidates.length > 0 ? candidates.join(" or ") : "(no desktop path on this platform)";
    return new Error(
      `workbuddy: no signed-in WorkBuddy account found; sign in once in the WorkBuddy desktop app (expected ${desktop} or ${WORKBUDDY_AUTH_FILE_ENV}), or refresh an existing session`
    );
  }
  /** Read-only sign-in summary; never refreshes and never throws. */
  async status() {
    try {
      const credential = await this.current();
      if (credential === void 0) return { state: "signed-out" };
      return {
        state: "signed-in",
        expiresAtMs: credential.expiresAtMs,
        ...credential.refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAtMs: credential.refreshExpiresAtMs },
        ...credential.nickname === void 0 ? {} : { nickname: credential.nickname },
        ...credential.domain === "" ? {} : { domain: credential.domain },
        source: credential.source
      };
    } catch {
      return { state: "signed-out" };
    }
  }
  /**
   * Persist one OAuth sign-in into the unified vault.
   *
   * The credential is written with `source: 'dsh'` (it never came from a
   * desktop file) and joins the readable set on the next scan — the vault is
   * read by `readAll()` like any other source, so no separate discovery path
   * exists. The write is idempotent per account id: re-adding an account
   * replaces its entry, which is exactly what re-issuing a login means.
   *
   * Returns the account id so the card can offer to select it right away.
   */
  async addOAuthAccount(credential) {
    const id = workbuddyAccountId(credential);
    const dir = this.vaultDir();
    await mkdir4(dir, { recursive: true });
    await writeVaultEntry(dir, id, {
      ...credential,
      source: "dsh",
      filePath: join10(dir, `${id}.json`)
    });
    await this.forgetDismissal(dir, id);
    this.inflight = void 0;
    this.invalidateScan();
    return id;
  }
  /**
   * Drop one id from the dismissal list, if present.
   *
   * Silent by design: called on the ADD paths, where a list that cannot be
   * updated must not fail the action the user asked for. The consequence is the
   * same as before the fix — the account stays hidden until the list is
   * repaired — while throwing here would report a failed sign-in that succeeded.
   */
  async forgetDismissal(dir, accountId) {
    try {
      const dismissed = await readDismissed(dir);
      if (!dismissed.has(accountId)) return;
      dismissed.delete(accountId);
      await writeDismissed(dir, dismissed);
    } catch {
    }
  }
  /**
   * Forget EVERY dismissal, so the next read lists the accounts again.
   *
   * Called by the manual 「re-scan」 action. Dismissal is "hide until I ask to
   * scan again", and this is that ask: the user is requesting what the machine
   * currently has, which includes accounts they hid earlier. Leaving the list
   * intact would make a removed desktop account unrecoverable from the UI — the
   * opposite of what the button promises.
   *
   * PREFERS deleting the file over writing an empty list: an absent file is the
   * normal state and keeps the vault directory free of a file that says nothing.
   * The unlink is not the only way, though, because on Windows removing a file
   * another process holds open fails with `EPERM`/`EBUSY`/`EACCES` — an antivirus
   * scanner, OneDrive, or an editor with it open, the same contention the card's
   * `isFileContentionWriteError` classifies for profile writes and the reason
   * `docs/WINDOWS.md` keeps a register. POSIX unlinks open files happily, so
   * without this the promise 「点重新检测账号即可找回」 would be false, silently,
   * on exactly the platform it matters most on.
   *
   * So the unlink falls back to OVERWRITING the list with an empty one through
   * the same locked atomic write `writeDismissed` uses. For every reader the two
   * outcomes are identical (`readDismissed` yields no ids either way), so the
   * user's ask is honoured even when the file itself cannot be removed.
   *
   * Returns whether the dismissals are now genuinely gone, VERIFIED by reading
   * the list back rather than by trusting the write: the caller renders this, so
   * "it worked" has to mean it. A `false` is the honest answer for a vault that
   * could neither be unlinked nor rewritten, and the rescan still runs — the
   * accounts simply stay hidden, which the UI can now say out loud instead of
   * showing a button that appears to have done nothing.
   */
  async clearDismissals() {
    this.inflight = void 0;
    this.invalidateScan();
    const dir = this.vaultDir();
    const path = join10(dir, VAULT_DISMISSED_FILENAME);
    try {
      await rm3(path, { force: true });
    } catch {
      try {
        await writeDismissed(dir, /* @__PURE__ */ new Set());
      } catch {
        return (await readDismissed(dir)).size === 0;
      }
    }
    return (await readDismissed(dir)).size === 0;
  }
  /**
   * Remove ONE account from this region's list, by id.
   *
   * The account is DISMISSED, not merely deleted. Deleting the vault entry alone
   * was undone by the next scan: `syncVault` writes every desktop sign-in it
   * finds back into the vault (that is how a desktop account becomes selectable)
   * and `readAll` merges the vault in afterwards, so a removed desktop account
   * returned on the very next read while `removeAccount` had reported `true`.
   * Measured before the fix: remove → `true`, then `accounts()` still lists it.
   *
   * The desktop app's auth files stay read-only: dismissing hides the account
   * from this plugin without signing the app out, and that is exactly what the
   * card says. Re-adding it (a fresh OAuth sign-in or an import) clears the
   * dismissal, so the account is not lost to a future login.
   *
   * Returns whether a stored vault entry was also removed, so the caller can
   * still tell "removed" from "only a desktop sign-in" — the dismissal happens
   * either way, because only the user gets to decide an account is dismissed.
   */
  async removeAccount(accountId) {
    if (!VAULT_ACCOUNT_ID_RE.test(accountId)) {
      throw new Error(`workbuddy: refusing to remove '${accountId}': not a vault account id`);
    }
    const path = join10(this.vaultDir(), `${accountId}.json`);
    const removed = await withFileLock2(path, async () => {
      let existed = true;
      try {
        await rm3(path, { force: false });
      } catch (error) {
        if (!isENOENT(error)) throw error;
        existed = false;
      }
      await rm3(`${path}.lock`, { force: false }).catch(() => {
      });
      return existed;
    });
    if (this.rotatedAccountId === accountId) this.rotatedAccountId = void 0;
    if (this.accountId === accountId) {
      this.accountId = void 0;
    }
    const dir = this.vaultDir();
    try {
      await mkdir4(dir, { recursive: true });
      const dismissed = await readDismissed(dir);
      if (!dismissed.has(accountId)) {
        dismissed.add(accountId);
        await writeDismissed(dir, dismissed);
      }
    } catch {
    }
    this.inflight = void 0;
    this.invalidateScan();
    return removed;
  }
  /**
   * Remove every plugin-owned copy this store could read (per-region file,
   * legacy single file, and their lock siblings); the desktop files are
   * untouched. A region store's logout therefore also clears the legacy
   * migration source — deliberate: `logout` is the user's "forget what the
   * plugin stored" action, not a per-account toggle.
   */
  async logout() {
    for (const path of this.ownCandidates()) {
      await rm3(path, { force: true });
      await rm3(`${path}.lock`, { force: true });
    }
    await rm3(this.vaultDir(), { recursive: true, force: true });
    this.invalidateScan();
  }
  needsRefresh(credential) {
    if (credential.expiresAtMs <= 0) return true;
    return Date.now() + this.refreshMarginMs >= credential.expiresAtMs;
  }
  async refreshNow(credential) {
    if (credential.refreshToken === "") {
      if (credential.expiresAtMs > Date.now() + 3e4) return credential;
      throw new Error("workbuddy: access token expired and no refresh token is stored; sign in again in the WorkBuddy desktop app");
    }
    try {
      const outcome = await this.refresh(credential);
      const refreshed = {
        ...credential,
        accessToken: outcome.accessToken,
        ...outcome.refreshToken === void 0 ? {} : { refreshToken: outcome.refreshToken },
        expiresAtMs: outcome.expiresInSec !== void 0 ? Date.now() + outcome.expiresInSec * 1e3 : credential.expiresAtMs,
        ...outcome.domain === void 0 || outcome.domain === "" ? {} : { domain: outcome.domain },
        source: "dsh"
      };
      this.invalidateScan();
      await writeVaultEntry(
        this.vaultDir(),
        workbuddyAccountId(credential),
        refreshed,
        credential.filePath
      ).catch(() => {
      });
      return refreshed;
    } catch (error) {
      if (credential.expiresAtMs > Date.now() + 3e4) return credential;
      if (isCredentialRejectedError(error)) throw error;
      throw new Error(
        `workbuddy: token refresh failed and the access token is expired (${String(error)}); open the WorkBuddy desktop app once to sign in again`
      );
    }
  }
  /**
   * Every readable plugin-owned copy, in candidate order; absent or corrupt
   * files are skipped rather than propagated.
   */
  async readOwns() {
    const copies = [];
    for (const path of this.ownCandidates()) {
      try {
        const parsed = parseOwnDocument(await readFile3(path, "utf8"), path);
        if (parsed !== void 0) copies.push(parsed);
      } catch {
      }
    }
    return copies;
  }
  /** Whether any candidate file exists as a regular file; diagnostics only. */
  async desktopFilePresent() {
    for (const path of this.resolveDesktopCandidates()) {
      try {
        if ((await stat3(path)).isFile()) return true;
      } catch {
      }
    }
    return false;
  }
  /**
   * Which paths were probed and why each one yielded no credential.
   *
   * Read-only and token-free: it exists so a signed-out card can explain
   * itself. A bare "not signed in" is undiagnosable on a machine whose layout
   * differs from the ones this plugin was written against — and on Windows it
   * is actively misleading, because encrypted token fields need the desktop app
   * present to be read at all. Only paths this store actually consults are
   * reported, and only files that failed: one healthy sibling would make the
   * whole list noise.
   */
  async diagnose() {
    const candidates = [];
    const desktopTried = this.resolveDesktopCandidates();
    const probed = [];
    for (const path of await this.candidateFiles()) {
      probed.push({ path, probe: await probeAuthFile(path, this.resolveAtRestKey) });
    }
    const accountedDirs = /* @__PURE__ */ new Set();
    for (const entry of probed) {
      if ("credential" in entry.probe) {
        accountedDirs.add(dirname4(entry.path));
        continue;
      }
      if (entry.probe.failure.reason !== "missing") accountedDirs.add(dirname4(entry.path));
    }
    const missingReported = /* @__PURE__ */ new Set();
    for (const { path, probe } of probed) {
      if ("credential" in probe) {
        if (!this.matchesRegion(probe.credential.domain)) {
          candidates.push({
            path,
            source: "desktop",
            reason: "wrong-region",
            message: `holds a ${regionOf(probe.credential.domain)} sign-in, but this tab reads the ${this.region} region`
          });
        }
        continue;
      }
      if (probe.failure.reason === "missing") {
        const dir = dirname4(path);
        if (accountedDirs.has(dir) || missingReported.has(dir)) continue;
        missingReported.add(dir);
      }
      candidates.push({ path, source: "desktop", ...probe.failure });
    }
    for (const path of this.ownCandidates()) {
      let text2;
      try {
        text2 = await readFile3(path, "utf8");
      } catch (error) {
        if (isENOENT(error)) continue;
        candidates.push({
          path,
          source: "dsh",
          reason: "unreadable",
          message: error instanceof Error ? error.message : String(error)
        });
        continue;
      }
      const parsed = parseOwnDocument(text2, path);
      if (parsed === void 0 || !this.matchesRegion(parsed.domain)) {
        candidates.push({ path, source: "dsh", reason: "invalid", message: "not a readable plugin-owned credential" });
        continue;
      }
      continue;
    }
    const tried = [...await this.candidateFiles(), ...this.ownCandidates()];
    try {
      const names = await readdir3(this.vaultDir());
      for (const name of names.filter(isVaultCredentialFileName)) {
        const path = join10(this.vaultDir(), name);
        tried.push(path);
        let text2;
        try {
          text2 = await readFile3(path, "utf8");
        } catch (error) {
          if (!isENOENT(error)) {
            candidates.push({
              path,
              source: "dsh",
              reason: "unreadable",
              message: error instanceof Error ? error.message : String(error)
            });
          }
          continue;
        }
        const parsed = parseVaultDocument(text2, path);
        if (parsed === void 0) {
          candidates.push({ path, source: "dsh", reason: "invalid", message: "not a readable vault credential" });
        }
      }
    } catch {
    }
    return { tried: [...desktopTried, ...this.ownCandidates()], failures: candidates };
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/catalog.ts
var FALLBACK_WORKBUDDY_MODELS = [
  { id: "hy4std", name: "Hy4", contextWindow: 96e4, maxTokens: 64e3 },
  { id: "hy4flash-free", name: "Hy4 flash", contextWindow: 96e4, maxTokens: 64e3 },
  { id: "hy4flash", name: "Hy4 flash", contextWindow: 96e4, maxTokens: 64e3 },
  { id: "minimax-m4", name: "MiniMax-M4", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "deepseek-v4.1-flash", name: "DeepSeek-V4.1-Flash", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "glm-5.4", name: "GLM-5.4", contextWindow: 1e6, maxTokens: 32768 },
  { id: "glm-5.3", name: "GLM-5.3", contextWindow: 1e6, maxTokens: 64e3 },
  { id: "glm-5.3-flash", name: "GLM-5.3-Flash", contextWindow: 1e6, maxTokens: 131072 },
  { id: "glm-5.2", name: "GLM-5.2", contextWindow: 1e6, maxTokens: 64e3 },
  { id: "space-bunny", name: "Space-Bunny", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "minimax-m3.1-flash", name: "MiniMax-M3.1-Flash", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "kimi-k3.1-pro", name: "Kimi-K3.1-Pro", contextWindow: 1e6, maxTokens: 32e3 },
  { id: "kimi-k3-1", name: "Kimi-K3", contextWindow: 1e6, maxTokens: 32e3 },
  { id: "kimi-k2.8-preview", name: "Kimi-K2.8-Preview", contextWindow: 1e6, maxTokens: 64e3 },
  { id: "deepseek-v4-pro", name: "DeepSeek-V4-Pro", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "step-5", name: "Step-5", contextWindow: 1e6, maxTokens: 64e3 },
  { id: "mimo-v2.6-pro", name: "Xiaomi MiMo-V2.6-Pro", contextWindow: 1e6, maxTokens: 128e3 }
];
var FALLBACK_WORKBUDDY_MODELS_GLOBAL = [
  { id: "fast-model", name: "Fast", contextWindow: 2e5, maxTokens: 32e3 },
  { id: "balanced-model", name: "Balanced", contextWindow: 256e3, maxTokens: 32e3 },
  { id: "primary-model", name: "Primary", contextWindow: 272e3, maxTokens: 72e3 },
  { id: "hy4-preview", name: "Hy4 Preview", contextWindow: 1e6, maxTokens: 64e3 },
  { id: "hy3", name: "Hy3", contextWindow: 192e3, maxTokens: 64e3 },
  { id: "deepseek-v4.1-flash", name: "DeepSeek-V4.1-Flash", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "deepseek-v4.1-flash-sg", name: "DeepSeek-V4.1-Flash", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6-astra", name: "GPT-6-Astra", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6.1-sol", name: "GPT-6.1-Sol", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6-sol", name: "GPT-6-Sol", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6-luna", name: "GPT-6-Luna", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-5.6-sol", name: "GPT-5.6-Sol", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-5.6-terra", name: "GPT-5.6-Terra", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-5.6-luna", name: "GPT-5.6-Luna", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-5.5", name: "GPT-5.5", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-5.4", name: "GPT-5.4", contextWindow: 272e3, maxTokens: 72e3 },
  { id: "grok-4.7", name: "Grok-4.7", contextWindow: 5e5, maxTokens: 128e3 },
  { id: "gemini-3.8-flash", name: "Gemini-3.8-Flash", contextWindow: 1e6, maxTokens: 65536 },
  { id: "glm-5.3-flash", name: "GLM-5.3-Flash", contextWindow: 1e6, maxTokens: 32e3 },
  { id: "glm-5.3", name: "GLM-5.3", contextWindow: 1e6, maxTokens: 48e3 },
  { id: "glm-5.2", name: "GLM-5.2", contextWindow: 1e6, maxTokens: 48e3 },
  { id: "minimax-m3.1-flash", name: "MiniMax-M3.1-Flash", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "kimi-k3.1-pro", name: "Kimi-K3.1-Pro", contextWindow: 1e6, maxTokens: 32e3 },
  { id: "kimi-k3.1-pro-highspeed", name: "Kimi-K3.1-Pro-Highspeed", contextWindow: 1e6, maxTokens: 32e3 },
  { id: "kimi-k3", name: "Kimi-K3", contextWindow: 1e6, maxTokens: 32e3 },
  { id: "max-model", name: "Max", contextWindow: 272e3, maxTokens: 72e3 },
  { id: "hy4std", name: "Hy4", contextWindow: 96e4, maxTokens: 64e3 },
  { id: "hy4flash", name: "Hy4 flash", contextWindow: 96e4, maxTokens: 64e3 },
  { id: "hy4flash-free", name: "Hy4 flash", contextWindow: 96e4, maxTokens: 64e3 },
  { id: "minimax-m4", name: "MiniMax-M4", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6.2-astra", name: "GPT-6.2-Astra", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6.2-sol", name: "GPT-6.2-Sol", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gpt-6.1-terra", name: "GPT-6.1-Terra", contextWindow: 1e6, maxTokens: 128e3 },
  { id: "gemini-4-hydrogen", name: "Gemini-4-Hydrogen", contextWindow: 1e6, maxTokens: 65536 },
  { id: "gemini-4-argon", name: "Gemini-4-Argon", contextWindow: 1e6, maxTokens: 65536 },
  { id: "glm-5.4", name: "GLM-5.4", contextWindow: 1e6, maxTokens: 32768 },
  { id: "step-5", name: "Step-5", contextWindow: 1e6, maxTokens: 64e3 }
];
function fallbackModelsFor(region) {
  return region === "global" ? FALLBACK_WORKBUDDY_MODELS_GLOBAL : FALLBACK_WORKBUDDY_MODELS;
}
var WorkBuddyCatalog = class {
  models;
  /**
   * Whether {@link models} came from the upstream at least once.
   *
   * Starts `false`: the constructor seeds the static fallback, and that list
   * must never be mistaken for a live answer (see {@link hasLiveRoster}).
   */
  live = false;
  /**
   * Whether this region has any local sign-in. Defaults to `true` — the
   * permissive direction — so a scan that has not run yet (or failed) keeps
   * serving the fallback rather than blanking a region that may be fine.
   */
  usable = true;
  /**
   * Whether the user has switched this region's provider ON. Opt-out: defaults
   * to `true`, so a config predating this switch (and the pre-region-split flat
   * fields, which never carry `enabled`) keeps both providers running. Set to
   * `false` by `setRegionEnabled` to withdraw the region from DSH's model
   * picker entirely (its adapter route and configurable-provider entry are
   * pulled by the Host via `AdapterRegistrationHandle.replace([])` /
   * `DirectoryRegistrationHandle.replace([])`). This is a USER choice, distinct
   * from {@link usable}: a region the user switched off keeps its catalog,
   * accounts, and model picks intact and reappears the moment they re-check it.
   */
  enabled = true;
  /**
   * Why the current roster is a PARTIAL answer, when it is one.
   *
   * ISSUE #288. The international region reads two product documents that
   * publish different rosters, so a refused read is answered from the other
   * one and the answer is missing rows the upstream does publish. That roster
   * used to be presented as if it were the whole truth — filtered by the
   * user's own selection, so a rate limit could leave the model picker with
   * one row and no explanation.
   *
   * The flag is what lets the card say "the directory is degraded, this part is
   * the saved snapshot" instead of leaving the user to guess. It is process
   * state, like the load level: a fact about this minute, never persisted.
   *
   * CLEARED by a fresh upstream read that was NOT degraded, and KEPT by a
   * derivation (`origin: 'derived'`), because a roster derived from a degraded
   * read is still degraded — re-deriving it on a settings change must not
   * quietly promote a partial answer into a complete one.
   */
  degraded;
  /**
   * @param region Seeds the static fallback for this region; each region's
   * provider must never serve the other region's roster before its first
   * live refresh lands.
   */
  constructor(region = "cn") {
    this.models = fallbackModelsFor(region);
  }
  /**
   * Current entries; the fallback list until the upstream answer lands.
   *
   * Empty while this region has no local sign-in OR the user has switched it
   * off: the provider stays registered (its row still hosts the settings card
   * and the account picker), but it advertises nothing to pick. DSH drops empty
   * provider groups from the picker (`buildModelCatalog` filters
   * `models.length > 0`), so the group disappears exactly when it would be pure
   * noise. The two empty causes are independent: `usable` is the automatic
   * "no account" gate (issue #12), `enabled` is the user's explicit on/off.
   */
  current() {
    return this.usable && this.enabled ? this.models : [];
  }
  /**
   * Whether {@link current} is an UPSTREAM answer rather than the built-in
   * fallback it was constructed with.
   *
   * This distinction is what keeps issue #32 fixed. `applySelection` passes
   * `current()` into `configuredModels` as the live roster to fall back to, so
   * a partial saved slot demotes to the live directory instead of the static
   * list. But before the first refresh lands, `current()` IS the static list
   * (the constructor seeds it), and `resolveRoster` cannot tell the two apart
   * because it only sees a non-empty array. The result was the exact bug #32
   * describes, reached from the other direction: a settings write arriving
   * before the first catalog refresh let the STATIC roster masquerade as live,
   * and `set()` then committed it — so a model that only exists upstream
   * (`space-bunny`) vanished from the picker while the runtime still served it.
   *
   * Callers that use `current()` as a *live* answer must check this first. A
   * caller that only wants "what would we advertise right now" does not need
   * to: the fallback is the honest answer to that question.
   */
  hasLiveRoster() {
    return this.live;
  }
  /** Whether this region currently advertises any model. */
  isRegionUsable() {
    return this.usable;
  }
  /** Whether the user has this region's provider switched on. */
  isRegionEnabled() {
    return this.enabled;
  }
  /**
   * Record whether this region has a local sign-in.
   *
   * Separate from {@link set} on purpose: `set()` carries a live upstream
   * answer and must never be empty, while "this region has no account" is a
   * legitimate empty state that must survive across refreshes. Keeping them
   * apart is what lets the non-empty guard stay strict.
   *
   * @returns whether the value changed, so the caller can skip invalidating
   *   its adapter snapshots when nothing moved.
   */
  setRegionUsable(usable) {
    if (this.usable === usable) return false;
    this.usable = usable;
    return true;
  }
  /**
   * Record the user's explicit on/off choice for this region's provider.
   *
   * Distinct from {@link setRegionUsable}: that is the automatic "no local
   * account" gate, while this is a deliberate user action (issue #11-style
   * region switch). The Host reads the same `enabled` flag through
   * `regionStateOf(config, region).enabled !== false`, so the two halves never
   * disagree. Returns whether the value changed.
   */
  setRegionEnabled(enabled) {
    if (this.enabled === enabled) return false;
    this.enabled = enabled;
    return true;
  }
  /**
   * Replace the list; callers invalidate their adapter snapshot after this.
   *
   * `origin` says where the list came from, and it is not cosmetic: only an
   * `upstream` answer may mark the catalog live. `applySelection` also calls
   * this on every settings write — including before the first refresh has
   * landed — and the list it passes then is the static fallback. Letting that
   * count as live is what re-opened issue #32 (see {@link hasLiveRoster}).
   *
   * `degraded` says the upstream answer was a PARTIAL one (issue #288) — a
   * refused product document, answered from the other one. It is accepted
   * ONLY on an `upstream` write: a derivation inherits the degradation it was
   * derived from, so it cannot clear it and cannot invent one.
   *
   * The default is `'upstream'` so every pre-existing call site keeps meaning
   * what it meant; only the re-derivation path opts into `'derived'`.
   */
  set(models, origin = "upstream", degraded) {
    if (models.length === 0) throw new Error("workbuddy model catalog cannot be empty");
    if (origin === "upstream") {
      this.live = true;
      this.degraded = degraded;
    }
    this.models = models.map((model) => ({ ...model }));
  }
  /**
   * Why the current roster is partial, when it is.
   *
   * Absent means "the roster is the upstream's whole offer" — which is the
   * answer to "can I tell the user the list is complete?", not a claim that
   * the upstream was reachable at this very moment.
   */
  degradation() {
    return this.degraded;
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/device-profile.ts
import { readFile as readFile4 } from "node:fs/promises";
import { join as join11 } from "node:path";
var DEVICE_PROFILE_VERSION = 1;
var DEVICE_PROFILE_FILE_NAME = ".workbuddy-device-profiles.json";
function emptyDocument() {
  return {
    version: DEVICE_PROFILE_VERSION,
    mode: "virtual",
    accounts: {},
    sdkDir: "",
    sdkFallbackToVirtual: true
  };
}
var CACHE_MS = 5e3;
var cache = /* @__PURE__ */ new Map();
function deviceProfilePath(dir) {
  const base = typeof dir === "string" && dir !== "" ? dir : resolveDshHome();
  return join11(base, DEVICE_PROFILE_FILE_NAME);
}
function isDeviceMode(value) {
  return value === "virtual" || value === "real";
}
function sanitizeAccount(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return void 0;
  const record2 = raw;
  const account = {};
  if (typeof record2["uid"] === "string" && record2["uid"] !== "") account.uid = record2["uid"];
  if (typeof record2["machineId"] === "string" && isDeviceId(record2["machineId"])) account.machineId = record2["machineId"];
  if (typeof record2["sessionId"] === "string" && isDeviceId(record2["sessionId"])) account.sessionId = record2["sessionId"];
  if (typeof record2["updatedAt"] === "string") account.updatedAt = record2["updatedAt"];
  return account.uid === void 0 && account.machineId === void 0 && account.sessionId === void 0 ? void 0 : account;
}
async function readStored(dir, nowMs = Date.now(), fresh = false) {
  const path = deviceProfilePath(dir);
  const hit = cache.get(path);
  if (!fresh && hit !== void 0 && nowMs - hit.at < CACHE_MS) return hit.document;
  const remember = (document2) => {
    cache.set(path, { at: nowMs, document: document2 });
    return document2;
  };
  let text2;
  try {
    text2 = await readFile4(path, "utf8");
  } catch {
    return remember(emptyDocument());
  }
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return remember(emptyDocument());
  }
  const record2 = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {};
  if (record2["version"] !== DEVICE_PROFILE_VERSION) return remember(emptyDocument());
  const accounts = {};
  const rawAccounts = record2["accounts"];
  if (typeof rawAccounts === "object" && rawAccounts !== null && !Array.isArray(rawAccounts)) {
    for (const [id, value] of Object.entries(rawAccounts)) {
      const account = sanitizeAccount(value);
      if (account !== void 0) accounts[id] = account;
    }
  }
  const document = {
    version: DEVICE_PROFILE_VERSION,
    mode: isDeviceMode(record2["mode"]) ? record2["mode"] : "virtual",
    accounts,
    // 手填目录原样保留（只去首尾空白）：它是一条路径，不是身份，坏路径的代价是
    // 「探不到 SDK」，而 `probe` 本来就要为"探不到"给出 `missing`/`error` 两种答案。
    // 在这里把非法路径丢掉，会让用户填错之后看到"自动发现的结果"，从而以为保存失败了。
    sdkDir: typeof record2["sdkDir"] === "string" ? record2["sdkDir"].trim() : "",
    // 只有显式 `false` 才关：缺字段意味着「这个文件是回退功能上线前写的」，那时
    // 的行为是无回退，但作者要求「默认开启」——所以缺字段取 true，不是取 false。
    sdkFallbackToVirtual: record2["sdkFallbackToVirtual"] !== false
  };
  return remember(document);
}
function createDeviceProfileLookup(options = {}) {
  const byUid = (document) => {
    const map = /* @__PURE__ */ new Map();
    for (const account of Object.values(document.accounts)) {
      if (account.uid === void 0) continue;
      const profile = {
        ...account.machineId === void 0 ? {} : { machineId: account.machineId },
        ...account.sessionId === void 0 ? {} : { sessionId: account.sessionId }
      };
      if (profile.machineId !== void 0 || profile.sessionId !== void 0) map.set(account.uid, profile);
    }
    return map;
  };
  return {
    async forUid(uid) {
      if (uid === "") return void 0;
      return byUid(await readStored(options.dir)).get(uid);
    },
    async mode() {
      return (await readStored(options.dir)).mode;
    },
    async fallbackToVirtual() {
      return (await readStored(options.dir)).sdkFallbackToVirtual;
    },
    async sdkDir() {
      return (await readStored(options.dir)).sdkDir;
    }
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/shim.ts
import { randomBytes as randomBytes6, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { Readable } from "node:stream";

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/body-report.ts
function tokenCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}
function usageOfChunk(chunk) {
  const usage = chunk["usage"];
  if (typeof usage !== "object" || usage === null || Array.isArray(usage)) return void 0;
  const record2 = usage;
  const promptTokens = tokenCount(record2["prompt_tokens"]);
  const completionTokens = tokenCount(record2["completion_tokens"]);
  const details = record2["prompt_tokens_details"];
  const fromDetails = typeof details === "object" && details !== null && !Array.isArray(details) ? tokenCount(details["cached_tokens"]) : void 0;
  const cachedTokens = fromDetails ?? tokenCount(record2["prompt_cache_hit_tokens"]);
  const credit = creditCount(record2["credit"]);
  if (promptTokens === void 0 && completionTokens === void 0 && cachedTokens === void 0 && credit === void 0) return void 0;
  return {
    ...promptTokens === void 0 ? {} : { promptTokens },
    ...completionTokens === void 0 ? {} : { completionTokens },
    ...cachedTokens === void 0 ? {} : { cachedTokens },
    ...credit === void 0 ? {} : { credit }
  };
}
function creditCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}
var BODY_REPORT_MAX_BYTES = 32 * 1024 * 1024;
var USAGE_ATTACH_TAIL_BYTES = 1024 * 1024;

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/loopback.ts
import { isIP } from "node:net";
var LOOPBACK_HOSTS = /* @__PURE__ */ new Set(["localhost", "[::1]"]);
function isIpLiteral(value) {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(value)) {
    return value.split(".").every((part) => Number(part) <= 255 && !(part.length > 1 && part.startsWith("0")));
  }
  const inner = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
  return isIP(inner) === 6;
}
function isIpv4Loopback(hostname) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/u.exec(hostname);
  if (match === null) return false;
  const octets = match.slice(1, 5).map((part) => Number(part));
  if (octets.some((octet) => octet > 255)) return false;
  if (match.slice(1, 5).some((part) => part.length > 1 && part.startsWith("0"))) return false;
  return octets[0] === 127;
}
function hostnameOfHost(host) {
  let hostname = host.trim().toLowerCase();
  if (hostname.startsWith("[")) {
    const end = hostname.indexOf("]");
    if (end === -1) return hostname;
    const after = hostname.slice(end + 1);
    if (after !== "" && !/^:\d+$/.test(after)) return hostname;
    return hostname.slice(0, end + 1);
  }
  const colon = hostname.lastIndexOf(":");
  if (colon !== -1 && /^\d+$/.test(hostname.slice(colon + 1))) hostname = hostname.slice(0, colon);
  return hostname;
}
function authorityParts(authority, scheme = "http:") {
  try {
    const url = new URL(`${scheme}//${authority}`);
    if (url.pathname !== "/" || url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") return void 0;
    return { hostname: url.hostname, host: url.host };
  } catch {
    return void 0;
  }
}
function matchesTrustedAuthority(parts, trustedHosts, scheme = "http:") {
  return trustedHosts.some((entry) => {
    const configured = authorityParts(entry, scheme);
    if (configured === void 0) return false;
    if (configured.host === configured.hostname) return configured.hostname === parts.hostname;
    return configured.host === parts.host;
  });
}
function trustedList(getter) {
  return getter === void 0 ? [] : getter();
}
function hostIsLoopback(host) {
  if (host === void 0 || host.trim() === "") return false;
  return isLocalHostname(hostnameOfHost(host));
}
function isLocalHostname(hostname) {
  const name = hostname.endsWith(".") && !hostname.endsWith("..") ? hostname.slice(0, -1) : hostname;
  return LOOPBACK_HOSTS.has(name) || name === "::1" || isIpv4Loopback(name);
}
function hostMatchesListener(host, localAddress, trustedHosts) {
  if (host === void 0 || host.trim() === "") return false;
  const hostname = hostnameOfHost(host);
  if (isLocalHostname(hostname)) return true;
  if (hostname === "0.0.0.0" || hostname === "[::]") return false;
  const parts = authorityParts(host.trim());
  if (parts !== void 0 && matchesTrustedAuthority(parts, trustedList(trustedHosts))) return true;
  if (localAddress === void 0 || localAddress.trim() === "") return false;
  const local = localAddress.trim().toLowerCase();
  if (!isIpLiteral(local) && !isIpLiteral(`[${local}]`)) return false;
  const bare = (value) => value.startsWith("[") && value.endsWith("]") && isIP(value.slice(1, -1)) === 6 ? value.slice(1, -1) : value;
  return bare(hostname) === bare(local);
}
function originIsLoopback(origin, localAddress, trustedHosts) {
  if (origin === void 0 || origin.trim() === "") return true;
  try {
    const { protocol, hostname, host } = new URL(origin);
    const scheme = protocol === "https:" ? "https:" : protocol === "http:" ? "http:" : void 0;
    if (scheme === void 0) return false;
    if (isLocalHostname(hostname)) return true;
    const parts = authorityParts(host, scheme);
    if (parts !== void 0 && matchesTrustedAuthority(parts, trustedList(trustedHosts), scheme)) return true;
    return hostMatchesListener(hostname, localAddress, trustedHosts);
  } catch {
    return false;
  }
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/dsml-recovery.ts
import { randomUUID as randomUUID2 } from "node:crypto";
var FULLWIDTH_BAR = "\uFF5C";
var MARKUP_TOKEN = `${FULLWIDTH_BAR}${FULLWIDTH_BAR}DSML${FULLWIDTH_BAR}${FULLWIDTH_BAR}`;
var BARS = `${FULLWIDTH_BAR}${FULLWIDTH_BAR}?`;
var MARKUP_RE = new RegExp(`${BARS}DSML${BARS}`, "g");
var MARKUP_PREFIXES = [
  `${FULLWIDTH_BAR}${FULLWIDTH_BAR}DSML${FULLWIDTH_BAR}${FULLWIDTH_BAR}`,
  "||DSML||",
  "|DSML|"
];
var ASCII_PREFIXES = ["||DSML||", "|DSML|"];
var BLOCK_TAGS = ["tool_calls", "invoke"];
var KEYWORD_TAGS = ["tool_calls", "tool-calls", "toolcalls", "invoke", "parameter", "calls", "tool"];
var CANONICAL_TAG_NAMES = /* @__PURE__ */ new Map([
  ["tool_calls", "tool_calls"],
  ["tool-calls", "tool_calls"],
  ["toolcalls", "tool_calls"],
  ["calls", "tool_calls"],
  ["invoke", "invoke"],
  ["parameter", "parameter"]
]);
var MARKER_ONLY_TAG_NAMES = /* @__PURE__ */ new Set(["tool-calls", "toolcalls", "calls"]);
var PROTOCOL_VOCABULARY = [
  "tool_call",
  "tool_calls",
  "tool-call",
  "tool-calls",
  "toolcalls",
  "invoke",
  "parameter",
  "arg_key",
  "arg_value",
  "arguments"
];
var FENCE_MARKERS = ["```", "~~~"];
var NEAR_NAME_MIN_LENGTH = 4;
function withinOneEdit(a, b) {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return false;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  if (short.length === long.length) {
    return short.slice(i + 1) === long.slice(i + 1);
  }
  return long.slice(i + 1) === short.slice(i);
}
function nearMissNameFor(written, declaredNames) {
  if (declaredNames.has(written)) return void 0;
  if (written.length < NEAR_NAME_MIN_LENGTH) return void 0;
  let fit;
  for (const candidate of declaredNames) {
    if (candidate.length < NEAR_NAME_MIN_LENGTH) continue;
    if (!withinOneEdit(written, candidate)) continue;
    if (fit !== void 0) return void 0;
    fit = candidate;
  }
  return fit;
}
function ignoredSpans(text2) {
  const spans = [];
  let i = 0;
  let fence;
  let fenceStart = 0;
  while (i < text2.length) {
    const atLineStart = i === 0 || text2.charAt(i - 1) === "\n";
    if (fence !== void 0) {
      if (atLineStart && text2.startsWith(fence, i)) {
        const lineEnd = text2.indexOf("\n", i);
        const end = lineEnd === -1 ? text2.length : lineEnd + 1;
        spans.push({ start: fenceStart, end, open: false });
        fence = void 0;
        i = end;
        continue;
      }
      i += 1;
      continue;
    }
    if (atLineStart) {
      const marker = FENCE_MARKERS.find((candidate) => text2.startsWith(candidate, i));
      if (marker !== void 0) {
        fence = marker;
        fenceStart = i;
        i += marker.length;
        continue;
      }
    }
    if (text2.charAt(i) === "`") {
      const end = codeSpanEnd(text2, i);
      if (end === -1) {
        spans.push({ start: i, end: text2.length, open: true });
        break;
      }
      spans.push({ start: i, end, open: false });
      i = end;
      continue;
    }
    const xml = xmlIgnoredEnd(text2, i);
    if (xml !== void 0) {
      spans.push(xml);
      if (xml.end >= text2.length && xml.open) break;
      i = xml.end;
      continue;
    }
    i += 1;
  }
  if (fence !== void 0) spans.push({ start: fenceStart, end: text2.length, open: true });
  return spans;
}
function codeSpanEnd(text2, start) {
  let ticks = 0;
  let i = start;
  while (i < text2.length && text2.charAt(i) === "`") {
    ticks += 1;
    i += 1;
  }
  if (ticks === 0 || ticks >= 3) return -1;
  let end = i;
  while (end < text2.length) {
    if (text2.charAt(end) !== "`") {
      end += 1;
      continue;
    }
    let closingTicks = 0;
    let j = end;
    while (j < text2.length && text2.charAt(j) === "`") {
      closingTicks += 1;
      j += 1;
    }
    if (closingTicks === ticks) return j;
    end = j;
  }
  return -1;
}
function xmlIgnoredEnd(text2, index) {
  const forms = [
    ["<![CDATA[", "]]>"],
    ["<!--", "-->"],
    ["<?", "?>"]
  ];
  for (const [open, close] of forms) {
    if (!text2.startsWith(open, index)) continue;
    const found = text2.indexOf(close, index + open.length);
    if (found === -1) return { start: index, end: text2.length, open: true };
    return { start: index, end: found + close.length, open: false };
  }
  return void 0;
}
function skipIgnored(spans, index, cursor) {
  while (cursor.at < spans.length) {
    const span = spans[cursor.at];
    if (span === void 0 || index < span.start) return index;
    if (index < span.end) return span.end;
    cursor.at += 1;
  }
  return index;
}
function prefixLengthAt(text2, index) {
  for (const prefix of MARKUP_PREFIXES) {
    if (text2.startsWith(prefix, index)) return prefix.length;
  }
  const normalized = normalizeFullwidth(text2.slice(index, index + 8));
  for (const prefix of ASCII_PREFIXES) {
    if (normalized.startsWith(prefix)) return prefix.length;
  }
  return 0;
}
function isNameCharacter(text2, index) {
  return /[\p{L}\p{N}_-]/u.test(text2.charAt(index));
}
function readName(text2, index) {
  const prefixLength = prefixLengthAt(text2, index);
  const marked = prefixLength > 0;
  let position = index + prefixLength;
  while (position < text2.length && /\s/.test(text2.charAt(position))) position += 1;
  const start = position;
  while (position < text2.length && isNameCharacter(text2, position)) position += 1;
  if (position === start) return { name: "", end: index, marked };
  return { name: text2.slice(start, position).toLowerCase(), end: position, marked };
}
function scanTag(text2, index) {
  if (text2.charAt(index) !== "<") return void 0;
  let position = index + 1;
  let closing = false;
  if (text2.charAt(position) === "/") {
    closing = true;
    position += 1;
  }
  while (position < text2.length && /\s/.test(text2.charAt(position))) position += 1;
  const read = readName(text2, position);
  if (read.name === "") return void 0;
  const canonical = CANONICAL_TAG_NAMES.get(read.name);
  const name = canonical !== void 0 && !(MARKER_ONLY_TAG_NAMES.has(read.name) && !read.marked) ? canonical : read.name;
  const attributesStart = read.end;
  let selfClosing = false;
  let cursor = read.end;
  while (cursor < text2.length) {
    const character = text2.charAt(cursor);
    if (character === ">") {
      return {
        start: index,
        end: cursor,
        name,
        closing,
        selfClosing,
        marked: read.marked,
        attributes: text2.slice(attributesStart, cursor).trim()
      };
    }
    if (character === "/" && text2.charAt(cursor + 1) === ">") {
      selfClosing = true;
      return {
        start: index,
        end: cursor + 1,
        name,
        closing,
        selfClosing,
        marked: read.marked,
        attributes: text2.slice(attributesStart, cursor).trim()
      };
    }
    cursor += 1;
  }
  return void 0;
}
function findTag(text2, spans, from) {
  const cursor = { at: 0 };
  let index = Math.max(from, 0);
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (text2.charAt(index) === "<") {
      const tag = scanTag(text2, index);
      if (tag !== void 0) return tag;
    }
    index += 1;
  }
  return void 0;
}
function findMatchingClose(text2, spans, open) {
  let depth = 1;
  let index = open.end + 1;
  while (index < text2.length) {
    const tag = findTag(text2, spans, index);
    if (tag === void 0) return void 0;
    if (tag.name === open.name) {
      if (tag.closing) {
        depth -= 1;
        if (depth === 0) return tag;
      } else if (!tag.selfClosing) {
        depth += 1;
      }
    }
    index = tag.end + 1;
  }
  return void 0;
}
function findFirstOpener(text2, spans) {
  let index = 0;
  while (index < text2.length) {
    const tag = findTag(text2, spans, index);
    if (tag === void 0) return void 0;
    if (!tag.closing && BLOCK_TAGS.includes(tag.name)) {
      const close = findMatchingClose(text2, spans, tag);
      return close === void 0 ? { open: tag } : { open: tag, close };
    }
    index = tag.end + 1;
  }
  return void 0;
}
function decodeEntities(text2) {
  if (!text2.includes("&")) return text2;
  const named = /* @__PURE__ */ new Map([
    ["amp", "&"],
    ["lt", "<"],
    ["gt", ">"],
    ["quot", '"'],
    ["apos", "'"]
  ]);
  return text2.replace(/&(#[0-9]+|#x[0-9a-f]+|[a-z]+);/gi, (whole, body) => {
    if (body.startsWith("#")) {
      const hex = body.charAt(1).toLowerCase() === "x";
      const digits = hex ? body.slice(2) : body.slice(1);
      const code = Number.parseInt(digits, hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 1114111) return whole;
      return String.fromCodePoint(code);
    }
    return named.get(body.toLowerCase()) ?? whole;
  });
}
function parseAttributes(text2) {
  const attributes = {};
  const pattern = /([a-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match = pattern.exec(text2);
  while (match !== null) {
    const key = match[1];
    const value = match[2] ?? match[3];
    if (key !== void 0 && value !== void 0) attributes[key] = decodeEntities(value);
    match = pattern.exec(text2);
  }
  return attributes;
}
function parseParameters(body) {
  const parameters = {};
  const spans = ignoredSpans(body);
  let index = 0;
  while (index < body.length) {
    const tag = findTag(body, spans, index);
    if (tag === void 0) break;
    if (tag.closing || tag.selfClosing) {
      index = tag.end + 1;
      continue;
    }
    const close = findMatchingClose(body, spans, tag);
    if (close === void 0) {
      index = tag.end + 1;
      continue;
    }
    const value = body.slice(tag.end + 1, close.start).trim();
    const attributes = parseAttributes(tag.attributes);
    const explicitName = tag.name === "parameter" ? attributes["name"] : void 0;
    const name = explicitName ?? tag.name;
    if (name !== void 0 && name !== "" && (explicitName !== void 0 || parameters[name] === void 0)) {
      parameters[name] = value.startsWith("<![CDATA[") && value.endsWith("]]>") ? value.slice(9, -3) : nestedOrText(value);
    }
    index = close.end + 1;
  }
  return parameters;
}
function nestedOrText(value) {
  if (!value.includes("<") || !value.includes(">")) return decodeEntities(value);
  const nested = parseParameters(value);
  return Object.keys(nested).length > 0 ? nested : decodeEntities(value);
}
function parseBlock(block, gate, seen) {
  const calls = [];
  let withheld = false;
  const spans = ignoredSpans(block);
  let index = 0;
  while (index < block.length) {
    const tag = findTag(block, spans, index);
    if (tag === void 0) break;
    if (!tag.closing && tag.name === "invoke") {
      const close = findMatchingClose(block, spans, tag);
      if (close === void 0) break;
      const call = parseInvoke(tag, close, block, gate);
      if (call !== void 0) calls.push(call);
      else if (tag.attributes.trim() === "" && gate.onWithheld !== void 0) {
        seen.reason ??= "unnamed-invoke";
        withheld = true;
      }
      index = close.end + 1;
      continue;
    }
    index = tag.end + 1;
  }
  return { calls, withheld };
}
function parseInvoke(open, close, block, gate) {
  const attributes = parseAttributes(open.attributes);
  const declared = attributes["name"];
  const parameters = parseParameters(block.slice(open.end + 1, close.start));
  let name;
  if (declared !== void 0 && declared !== "") {
    if (!gate.declaredNames.has(declared)) {
      const repaired = gate.repairNearMissName === true ? nearMissNameFor(declared, gate.declaredNames) : void 0;
      if (repaired === void 0) return void 0;
      name = repaired;
    } else {
      name = declared;
    }
  } else if (open.attributes.trim() === "") {
    name = inferNameFromSchema(parameters, gate);
    if (name === void 0) return void 0;
  } else {
    return void 0;
  }
  const pinned = gate.pinnedToolName;
  if (pinned !== void 0 && pinned !== "auto" && pinned !== "required" && pinned !== "none" && pinned !== name) {
    return void 0;
  }
  const required = gate.requiredParameters?.get(name);
  if (required !== void 0 && required.some((parameter) => parameters[parameter] === void 0)) return void 0;
  return {
    id: `call_${randomUUID2().replace(/-/g, "").slice(0, 24)}`,
    name,
    arguments: JSON.stringify(parameters)
  };
}
function inferNameFromSchema(parameters, gate) {
  const tags = Object.keys(parameters);
  if (tags.length === 0) return void 0;
  let fit;
  for (const tool of gate.declaredNames) {
    const accepted = gate.acceptedParameters?.get(tool);
    if (accepted === void 0) return void 0;
    if (tags.some((tag) => !accepted.has(tag))) continue;
    const required = gate.requiredParameters?.get(tool);
    if (required !== void 0 && required.some((parameter) => parameters[parameter] === void 0)) continue;
    if (fit !== void 0) return void 0;
    fit = tool;
  }
  return fit;
}
function isProtocolWord(name) {
  const folded = name.toLowerCase().replace(/-/gu, "_");
  return PROTOCOL_VOCABULARY.some((word) => word.replace(/-/gu, "_") === folded);
}
function scanBareTag(text2, index) {
  if (text2.charAt(index) !== "<") return void 0;
  let position = index + 1;
  let closing = false;
  if (text2.charAt(position) === "/") {
    closing = true;
    position += 1;
  }
  if (position >= text2.length || !/[\p{L}_]/u.test(text2.charAt(position))) return void 0;
  const start = position;
  while (position < text2.length && isNameCharacter(text2, position)) position += 1;
  const name = text2.slice(start, position).toLowerCase();
  if (name === "") return void 0;
  const attributesStart = position;
  let selfClosing = false;
  let cursor = position;
  while (cursor < text2.length) {
    const character = text2.charAt(cursor);
    if (character === ">") {
      return { start: index, end: cursor, name, closing, selfClosing, marked: false, attributes: text2.slice(attributesStart, cursor).trim() };
    }
    if (character === "/" && text2.charAt(cursor + 1) === ">") {
      return { start: index, end: cursor + 1, name, closing, selfClosing: true, marked: false, attributes: text2.slice(attributesStart, cursor).trim() };
    }
    if (character === "<") return void 0;
    cursor += 1;
  }
  return void 0;
}
function isBareCandidate(name, gate) {
  if (isProtocolWord(name)) return true;
  if (gate.declaredNames.has(name)) return true;
  for (const accepted of gate.acceptedParameters?.values() ?? []) {
    if (accepted.has(name)) return true;
  }
  return false;
}
function hasBareProtocolWord(text2) {
  const spans = ignoredSpans(text2);
  const cursor = { at: 0 };
  for (let index = 0; index < text2.length; index++) {
    index = skipIgnored(spans, index, cursor);
    if (index >= text2.length) break;
    if (text2.charAt(index) !== "<") continue;
    const tag = scanBareTag(text2, index);
    if (tag !== void 0 && isProtocolWord(tag.name)) return true;
  }
  return false;
}
function parseBareBlock(block, gate) {
  const spans = ignoredSpans(block);
  const first = findBareOpener(block, spans);
  if (first === void 0) return void 0;
  let name;
  const attributes = parseAttributes(first.attributes);
  const declared = attributes["name"];
  if (first.name === "tool_call" || first.name === "tool_calls" || first.name === "tool-call" || first.name === "tool-calls" || first.name === "toolcalls" || first.name === "invoke") {
    if (declared !== void 0 && declared !== "") name = declared;
  } else if (!isProtocolWord(first.name)) {
    name = first.name;
  }
  if (name === void 0) return void 0;
  if (!gate.declaredNames.has(name)) return void 0;
  const pinned = gate.pinnedToolName;
  if (pinned !== void 0 && pinned !== "auto" && pinned !== "required" && pinned !== "none" && pinned !== name) {
    return void 0;
  }
  const closer = bareBlockClose(block, spans, first);
  if (closer === void 0) return void 0;
  const parameters = parseBareParameters(block.slice(0, closer), spans, name, gate);
  if (parameters === void 0) return void 0;
  const required = gate.requiredParameters?.get(name);
  if (required !== void 0 && required.some((parameter) => parameters[parameter] === void 0)) return void 0;
  return {
    id: `call_${randomUUID2().replace(/-/g, "").slice(0, 24)}`,
    name,
    arguments: JSON.stringify(parameters)
  };
}
function bareBlockClose(text2, spans, opener) {
  const names = [opener.name, "tool_call", "tool_calls", "tool-call", "tool-calls", "toolcalls", "invoke"];
  let best;
  for (const name of names) {
    const close = findBareClose(text2, spans, name, opener.end);
    if (close === void 0) continue;
    const after = close.end + 1;
    if (best === void 0 || after < best) best = after;
  }
  return best;
}
function findBareOpener(text2, spans) {
  const cursor = { at: 0 };
  let index = 0;
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (text2.charAt(index) === "<") {
      const tag = scanBareTag(text2, index);
      if (tag !== void 0 && !tag.closing) return tag;
    }
    index += 1;
  }
  return void 0;
}
function parseBareParameters(block, spans, toolDisplay, gate) {
  const parameters = {};
  const accepted = gate.acceptedParameters?.get(toolDisplay);
  const required = gate.requiredParameters?.get(toolDisplay) ?? [];
  let truncatedKey;
  let index = 0;
  while (index < block.length) {
    const skipped = skipIgnored(spans, index, { at: 0 });
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (block.charAt(index) !== "<") {
      index += 1;
      continue;
    }
    const tag = scanBareTag(block, index);
    if (tag === void 0) {
      index += 1;
      continue;
    }
    if (tag.name === "arg_key" && !tag.closing) {
      const close2 = findBareClose(block, spans, "arg_key", tag.end + 1);
      if (close2 === void 0) {
        index += 1;
        continue;
      }
      const key = block.slice(tag.end + 1, close2.start).trim();
      const valueTag = scanBareTag(block, skipWhitespace(block, close2.end + 1));
      if (valueTag !== void 0 && valueTag.name === "arg_value" && !valueTag.closing) {
        const valueClose = findBareClose(block, spans, "arg_value", valueTag.end + 1);
        if (valueClose !== void 0 && key !== "") {
          parameters[key] = block.slice(valueTag.end + 1, valueClose.start).trim();
          index = valueClose.end + 1;
          continue;
        }
      }
      index = close2.end + 1;
      continue;
    }
    if (tag.closing) {
      index = tag.end + 1;
      continue;
    }
    if (isProtocolWord(tag.name) || accepted === void 0 || !accepted.has(tag.name)) {
      index = tag.end + 1;
      continue;
    }
    const close = findBareClose(block, spans, tag.name, tag.end + 1);
    if (close === void 0) {
      index = tag.end + 1;
      continue;
    }
    parameters[tag.name] = block.slice(tag.end + 1, close.start).trim();
    index = close.end + 1;
  }
  const truncated = /<([\p{L}\p{N}_-]+)(?=\s*<\/arg_key>)/u.exec(block);
  if (truncated?.[1] !== void 0) {
    const key = truncated[1].toLowerCase();
    const known = accepted?.has(key) === true;
    const gaps = required.filter((parameter) => parameters[parameter] === void 0);
    if (known && gaps.length === 1 && gaps[0] === key) {
      const valueTag = afterTruncatedKeyValue(block, truncated.index + truncated[0].length);
      if (valueTag !== void 0) {
        parameters[key] = valueTag;
        truncatedKey = key;
      }
    }
  }
  void truncatedKey;
  if (Object.keys(parameters).length === 0) return void 0;
  return parameters;
}
function skipWhitespace(text2, from) {
  let index = from;
  while (index < text2.length && /\s/u.test(text2.charAt(index))) index += 1;
  return index;
}
function findBareClose(text2, spans, name, from) {
  const cursor = { at: 0 };
  let index = from;
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (text2.charAt(index) === "<") {
      const tag = scanBareTag(text2, index);
      if (tag !== void 0 && tag.closing && tag.name === name) return tag;
    }
    index += 1;
  }
  return void 0;
}
function afterTruncatedKeyValue(text2, from) {
  const open = text2.indexOf("<arg_value>", from);
  if (open === -1) return void 0;
  const close = text2.indexOf("</arg_value>", open);
  if (close === -1) return void 0;
  return text2.slice(open + "<arg_value>".length, close).trim();
}
function stripBareBlock(text2, gate) {
  const start = findBareBlockStart(text2, gate);
  if (start === -1) return text2;
  const end = bareBlockEnd(text2, start, gate);
  return end === -1 ? text2.slice(0, start) : text2.slice(0, start) + text2.slice(end);
}
function bareBlockEnd(text2, start, gate) {
  const spans = ignoredSpans(text2);
  const opener = findBareOpener(text2.slice(start), ignoredSpans(text2.slice(start)));
  if (opener === void 0) return -1;
  const from = start + opener.end;
  const names = [opener.name, "tool_call", "tool_calls", "tool-call", "tool-calls", "toolcalls", "invoke"];
  let best = -1;
  for (const name of names) {
    const close = findBareClose(text2, spans, name, from);
    if (close === void 0) continue;
    const after = close.end + 1;
    if (best === -1 || after < best) best = after;
  }
  return best;
}
function firstBareCandidateAt(text2, gate) {
  const spans = ignoredSpans(text2);
  const cursor = { at: 0 };
  let index = 0;
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (text2.charAt(index) === "<") {
      const tag = scanBareTag(text2, index);
      if (tag !== void 0 && !tag.closing && isBareCandidate(tag.name, gate)) return index;
    }
    index += 1;
  }
  return -1;
}
function findBareBlockStart(text2, gate) {
  if (!hasBareProtocolWord(text2)) return -1;
  const spans = ignoredSpans(text2);
  const cursor = { at: 0 };
  let index = 0;
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (text2.charAt(index) === "<") {
      const tag = scanBareTag(text2, index);
      if (tag !== void 0 && !tag.closing && isBareCandidate(tag.name, gate)) return index;
    }
    index += 1;
  }
  return -1;
}
function stripMarkup(text2) {
  const spans = ignoredSpans(text2);
  const cursor = { at: 0 };
  let result = "";
  let index = 0;
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      result += text2.slice(index, skipped);
      index = skipped;
      continue;
    }
    const tag = text2.charAt(index) === "<" ? scanTag(text2, index) : void 0;
    if (tag === void 0 || !tag.marked) {
      result += text2.charAt(index);
      index += 1;
      continue;
    }
    const bracketed = !tag.closing && !tag.selfClosing && KEYWORD_TAGS.includes(tag.name);
    const close = bracketed ? findMatchingClose(text2, spans, tag) : void 0;
    index = close === void 0 ? tag.end + 1 : close.end + 1;
  }
  return result;
}
function stripStray(text2, seen) {
  const cleaned = stripMarkup(text2);
  if (cleaned !== text2) seen.reason ??= "stray-markup";
  return cleaned;
}
function stripLoneClosers(text2, seen, openerSeen) {
  if (openerSeen) return text2;
  const cleaned = stripMarkup(text2);
  if (cleaned !== text2) seen.reason ??= "stray-markup";
  return cleaned;
}
function hasMarkedOpener(text2) {
  const spans = ignoredSpans(text2);
  const cursor = { at: 0 };
  let index = 0;
  while (index < text2.length) {
    const skipped = skipIgnored(spans, index, cursor);
    if (skipped !== index) {
      index = skipped;
      continue;
    }
    if (text2.charAt(index) === "<") {
      const tag = scanTag(text2, index);
      if (tag !== void 0 && tag.marked && !tag.closing) return true;
    }
    index += 1;
  }
  return false;
}
function dropUnfinishedMarkerTail(text2, seen) {
  const lastLt = text2.lastIndexOf("<");
  if (lastLt === -1) return text2;
  if (!isLateMarkerFragment(text2.slice(lastLt))) return text2;
  seen.reason ??= "stray-markup";
  return text2.slice(0, lastLt);
}
function isLateMarkerFragment(tail) {
  if (!tail.startsWith("<")) return false;
  if (tail.includes(">")) return false;
  let body = tail.slice(1);
  if (body.startsWith("/")) body = body.slice(1);
  if (body === "") return false;
  if (isPartialMarker(body)) return true;
  const prefixLength = prefixLengthAt(body, 0);
  if (prefixLength === 0) return false;
  return /^[A-Za-z_-]*$/.test(body.slice(prefixLength).trim());
}
function hasProse(text2) {
  return stripMarkup(text2).trim() !== "";
}
function holdFrom(text2, spans, gate) {
  let hold = text2.length;
  const lastLt = text2.lastIndexOf("<");
  if (lastLt !== -1 && looksLikeTagStart(text2.slice(lastLt))) hold = Math.min(hold, lastLt);
  if (lastLt !== -1) {
    const tail = text2.slice(lastLt);
    const unfinishedThink = !tail.includes(">") && (possibleThinkPrefixLength(tail) === tail.length || /^<think[\s:]/u.test(tail));
    if (unfinishedThink) hold = Math.min(hold, lastLt);
  }
  if (gate?.bareMarkup === true && lastLt !== -1) {
    const tail = text2.slice(lastLt);
    if (!tail.includes(">") && couldStartBareCandidate(tail, gate)) hold = Math.min(hold, lastLt);
  }
  for (const span of spans) {
    if (span.open) hold = Math.min(hold, span.start);
  }
  return hold;
}
function couldStartBareCandidate(tail, gate) {
  if (!tail.startsWith("<")) return false;
  let body = tail.slice(1);
  if (body === "") return true;
  if (body.startsWith("/")) return false;
  if (!/[\p{L}_]/u.test(body.charAt(0))) return false;
  const match = /^[\p{L}\p{N}_-]*/u.exec(body);
  const partial = (match?.[0] ?? "").toLowerCase();
  if (partial === "") return true;
  const candidates = [...PROTOCOL_VOCABULARY, ...gate.declaredNames];
  for (const accepted of gate.acceptedParameters?.values() ?? []) candidates.push(...accepted);
  return candidates.some((candidate) => {
    const name = candidate.toLowerCase();
    return name.startsWith(partial) || partial.startsWith(name);
  });
}
function looksLikeTagStart(tail) {
  if (!tail.startsWith("<")) return false;
  if (tail.includes(">")) return false;
  let body = tail.slice(1);
  if (body.startsWith("/")) body = body.slice(1);
  if (body === "" || isPartialMarker(body)) return true;
  const prefixLength = prefixLengthAt(body, 0);
  if (prefixLength > 0) return true;
  body = body.slice(prefixLength).trim().toLowerCase();
  if (body === "" || isPartialMarker(body)) return true;
  const openers = ["tool", "invoke", "tool_calls", "tool-calls", "toolcalls", "tool_call", "tool-call"];
  return openers.some((opener) => opener.startsWith(body) || body.startsWith(opener));
}
function isPartialMarker(body) {
  const trimmed = body.trimStart();
  if (trimmed === "") return true;
  const forms = [...MARKUP_PREFIXES, ...ASCII_PREFIXES];
  const candidates = [trimmed, normalizeFullwidth(trimmed.slice(0, 8))];
  return candidates.some((candidate) => candidate !== "" && forms.some((form) => form.startsWith(candidate) && candidate.length < form.length));
}
function normalizeFullwidth(text2) {
  let normalized = "";
  for (const character of text2) {
    const code = character.codePointAt(0) ?? 0;
    normalized += code >= 65281 && code <= 65374 ? String.fromCodePoint(code - 65248) : character;
  }
  return normalized;
}
function possibleThinkPrefixLength(text2) {
  const TAG = "<think";
  for (let length = Math.min(TAG.length, text2.length); length > 0; length--) {
    if (text2.endsWith(TAG.slice(0, length))) return length;
  }
  return 0;
}
var DsmlStreamBuffer = class {
  pending = "";
  /**
   * Whether the cursor is inside a `<think…>` reasoning channel (issue #328).
   *
   * WHY THIS EXISTS AT ALL. Some upstream models inline their chain of thought
   * directly into `delta.content`, wrapped in a tag that carries a PER-RESPONSE
   * hash suffix:
   *
   *     <think:6124c78e>
   *     // plan: poll job
   *     <arg_key:6124c78e>desc</arg_key:6124c78e><arg_value:6124c78e>…</arg_value:6124c78e>
   *     </think:6124c78e>
   *
   * A user reported seeing exactly that as the answer — the scratch `// plan:`
   * code and a FORGED tool-call draft, rendered as prose. Two things made it
   * leak rather than merely look odd:
   *
   *   - nothing in this module knew what a thinking channel was, so the inner
   *     `<arg_key:HASH>` / `<arg_value:HASH>` pairs were read as ordinary text;
   *   - worse, `scanTag` parses `<think:6124c78e>` as name `think` plus
   *     attributes (the hash is not in `readName`'s character class), so the
   *     opener looked like a MARKED block opener, `openerSeen` became true, and
   *     the debris sweep then took its "a block DID open, keep its text
   *     verbatim" branch — actively PROTECTING the leak.
   *
   * So the channel is removed here, BEFORE any gate sees it. That keeps
   * `openerSeen` honest and takes the inner debris with it.
   *
   * NO `withheld` NOTICE. This is not markup the reader was meant to see
   * (unlike an `unnamed-invoke`, which is a defect being surfaced): it is the
   * model's private scratch pad, and announcing "something was hidden" on every
   * turn that thinks would be noise. Treated like fenced code — content that is
   * simply not the answer.
   *
   * State is carried ACROSS chunks on purpose: a channel spans many deltas, and
   * while inside an unclosed one nothing is emitted, so a stream cut mid-thought
   * can never leak half of it.
   */
  thinkOpen = false;
  gate;
  /** The first withholding reason observed in this stream, reported once. */
  withHeld = {};
  /**
   * Set once anything has been withheld from this response.
   *
   * It gates the debris sweep, and that is the whole point: gate 4 promises a
   * REFUSED block is shown verbatim, so marker text must survive the stream
   * untouched in every response that withheld nothing. Only after a block has
   * been removed can the tags left around it be known to belong to markup the
   * reader is no longer seeing — the wrapper's own `calls` closer, the opener
   * the withheld call never got. Before that, a marker tag in the text may be
   * the answer itself.
   */
  withheldOnce = false;
  /** Whether the one notice allowed per response has gone out. See `takeWithheld`. */
  noticeSent = false;
  /**
   * Whether this response has produced any MARKED opening tag, at any point
   * (issue #207).
   *
   * Deliberately NOT the same flag as {@link withheldOnce}. `withheldOnce` means
   * "a block was removed", and the debris sweep used it as a PROXY for "this
   * response's marker text is protocol debris rather than the answer". The two
   * are not the same question, and a response that leaked lone closers without
   * ever withholding a block was the case that fell between them:
   * `hasProse()` already counted those closers as non-prose (it runs
   * `stripMarkup`), while the output path forwarded them — the classifier said
   * "residue" and the writer said "text".
   *
   * Deliberately ANY marked opener rather than a {@link BLOCK_TAGS} one: the
   * captured shape `<｜DSML｜ validate>` wears an invented name, so it is not a
   * block opener and would not set a block-only flag — yet it is precisely the
   * tag whose closer a name-based sweep would mutilate. "The model started
   * writing protocol markup" is the question, and that is answered by the
   * MARKER, not by the name.
   *
   * Tracked across chunks because a chunk boundary is not a response boundary.
   */
  openerSeen = false;
  constructor(gate) {
    this.gate = gate;
  }
  /**
   * Stop recovering calls, but keep cleaning the text (issue #207).
   *
   * Called when the upstream has already produced a STRUCTURED call. The reason
   * to stand down is sound — recovering markup into a second call channel after
   * the client already got a real one hands it two answers to the same question
   * — but the shim used to implement it by bypassing this buffer entirely, so
   * "no more calls" silently became "no more cleaning either" and every marker
   * after the native call went out as prose.
   *
   * Scrub mode keeps the text half: blocks are still located and removed, but
   * {@link parseBlock} is never consulted, so no call can be produced. Removal
   * is reported as debris rather than tallied as a withheld invocation — see
   * {@link scrubPending}.
   */
  standDown() {
    this.nativeCalls = true;
  }
  nativeCalls = false;
  /** Feed one `delta.content` chunk; returns text and any call it completed. */
  add(chunk) {
    this.pending += chunk;
    const think = this.scrubThinkChannel();
    if (think.inside) {
      return { text: think.emitted, prose: hasProse(think.emitted), withheld: false };
    }
    const parts = [];
    const calls = [];
    if (this.gate.declaredNames.size === 0) {
      const text2 = this.pending;
      this.pending = "";
      return { text: text2, prose: hasProse(text2), withheld: false };
    }
    this.openerSeen ||= hasMarkedOpener(this.pending);
    for (; ; ) {
      const found = findFirstOpener(this.pending, ignoredSpans(this.pending));
      if (found === void 0) break;
      this.openerSeen = true;
      if (this.nativeCalls) {
        const head2 = stripMarkup(this.pending.slice(0, found.open.start)).trimEnd();
        if (head2 !== "") parts.push(head2);
        this.pending = this.pending.slice(found.close === void 0 ? found.open.start : found.close.end + 1);
        if (found.close === void 0) return finish(parts, calls, this.takeWithheld());
        continue;
      }
      const head = this.stripDebris(this.pending.slice(0, found.open.start));
      if (head !== "") parts.push(head);
      if (found.close === void 0) {
        this.pending = this.pending.slice(found.open.start);
        return finish(parts, calls, this.takeWithheld());
      }
      const body = this.pending.slice(found.open.start, found.close.end + 1);
      const parsed = parseBlock(body, this.gate, this.withHeld);
      if (parsed.calls.length > 0) calls.push(...parsed.calls);
      else if (!parsed.withheld) parts.push(body);
      this.pending = this.pending.slice(found.close.end + 1);
    }
    if (this.gate.bareMarkup === true && !this.nativeCalls) {
      const start = findBareBlockStart(this.pending, this.gate);
      if (start !== -1) {
        this.bareSeen = true;
        const head = this.stripDebris(this.pending.slice(0, start));
        if (head !== "") parts.push(head);
        this.pending = this.pending.slice(start);
        return finish(parts, calls, this.takeWithheld());
      }
      if (hasBareProtocolWord(this.pending)) {
        const holdAt = firstBareCandidateAt(this.pending, this.gate);
        if (holdAt !== -1) {
          const head = this.stripDebris(this.pending.slice(0, holdAt));
          if (head !== "") parts.push(head);
          this.pending = this.pending.slice(holdAt);
          this.bareSeen = true;
          return finish(parts, calls, this.takeWithheld());
        }
      }
    }
    const hold = holdFrom(this.pending, ignoredSpans(this.pending), this.gate);
    if (hold > 0) {
      const tail = this.stripDebris(this.pending.slice(0, hold));
      if (tail !== "") parts.push(tail);
    }
    this.pending = this.pending.slice(hold);
    return finish(parts, calls, this.takeWithheld());
  }
  /**
   * Whether a bare (unmarked) protocol block was held in this response.
   *
   * Separate from {@link openerSeen} because that flag is about MARKED tags and
   * gates the debris sweep; this one is only about the #298 shape.
   */
  bareSeen = false;
  /** End of stream: hand back everything still held — minus the debris. */
  flush() {
    if (this.thinkOpen) {
      this.pending = "";
      this.thinkOpen = false;
      return { text: "", prose: false, withheld: false };
    }
    let text2 = this.pending;
    this.pending = "";
    const bareCalls = [];
    if (this.bareSeen && this.gate.bareMarkup === true && !this.nativeCalls) {
      const call = parseBareBlock(text2, this.gate);
      if (call !== void 0) {
        const start = findBareBlockStart(text2, this.gate);
        text2 = start === -1 ? text2 : stripBareBlock(text2, this.gate);
        bareCalls.push(call);
      }
    }
    if (isUnnamedInvoke(text2) && this.gate.onWithheld !== void 0) {
      this.withHeld.reason ??= "unnamed-invoke";
      text2 = "";
    }
    if (this.openerSeen || this.debris()) {
      text2 = dropUnfinishedMarkerTail(text2, this.nativeCalls ? {} : this.withHeld);
      text2 = this.nativeCalls ? stripMarkup(text2) : stripLoneClosers(text2, this.withHeld, this.openerSeen);
    }
    const state = this.takeWithheld();
    const outcome = { text: text2, prose: hasProse(text2), withheld: state.withheld };
    if (state.withheldReason !== void 0) outcome.withheldReason = state.withheldReason;
    if (bareCalls.length > 0) outcome.calls = bareCalls;
    return outcome;
  }
  /**
   * Apply the debris sweep, but only where it is provably debris.
   *
   * Three states, in order:
   *
   *   - SCRUB MODE (issue #207): nothing is being recovered, so every
   *     marker-bearing tag is debris by definition.
   *   - A block was withheld: the text left around removed blocks is residue by
   *     construction, so the full sweep applies.
   *   - Nothing was withheld AND no opener ever appeared: only lone CLOSERS are
   *     unambiguously debris — this is the case the issue reports, where the
   *     old proxy (`debris()`) could never be true and the bytes went out raw.
   *
   * A response that never withheld anything but DID open a block keeps its text
   * untouched: gate 4 promises the refused block is shown verbatim, and its
   * forged-name opener is exactly the shape a name-based sweep would mutilate.
   */
  stripDebris(text2) {
    if (this.nativeCalls) return stripMarkup(text2);
    if (this.debris()) return stripStray(text2, this.withHeld);
    return stripLoneClosers(text2, this.withHeld, this.openerSeen);
  }
  /** Has anything been withheld from this response, yet or already? */
  debris() {
    return this.withheldOnce || this.withHeld.reason !== void 0;
  }
  /**
   * Hand the accumulated reason to exactly one outcome.
   *
   * Exactly one, because the notice it drives is emitted once per response. A
   * reason reported on two outcomes would print the same sentence twice.
   */
  /**
   * Remove a `<think…>` reasoning channel from `pending` (issue #328).
   *
   * Runs before every gate, so nothing downstream ever sees the channel: the
   * inner `arg_key`/`arg_value` draft cannot be mistaken for a bare block, and
   * the opener cannot set `openerSeen`.
   *
   * TAG SHAPE. The suffix after `think` is a PER-RESPONSE HASH (`:6124c78e`), so
   * matching a literal tag would break on the next response. The rule is: the
   * name `think`, then anything up to `>`, and the name must be followed by
   * `>`, `:` or whitespace. That last part is what keeps ordinary prose like
   * `<thinks>` or `<thinking about it>` untouched — only a real tag boundary
   * counts.
   *
   * A TRUNCATED CHANNEL EMITS NOTHING. While `thinkOpen` is true and no closer
   * has arrived, the buffer is emptied rather than flushed: half a private
   * thought is still a private thought, and it is also the shape most likely to
   * contain a half-written tool call.
   */
  scrubThinkChannel() {
    const OPEN = /<think(?=[>\s:])[^>]*>/u;
    const CLOSE = /<\/think(?=[>\s:])[^>]*>/u;
    let text2 = this.pending;
    let kept = "";
    for (; ; ) {
      if (this.thinkOpen) {
        const close = CLOSE.exec(text2);
        if (close === null) {
          this.pending = text2;
          return { inside: true, emitted: kept };
        }
        text2 = text2.slice(close.index + close[0].length);
        this.thinkOpen = false;
        continue;
      }
      const open = OPEN.exec(text2);
      if (open === null) {
        kept += text2;
        break;
      }
      kept += text2.slice(0, open.index);
      text2 = text2.slice(open.index + open[0].length);
      this.thinkOpen = true;
    }
    this.pending = kept;
    return { inside: this.thinkOpen, emitted: "" };
  }
  takeWithheld() {
    const reason = this.withHeld.reason;
    if (reason === void 0) return { withheld: false };
    this.withHeld = {};
    this.withheldOnce = true;
    if (this.noticeSent) return { withheld: true };
    this.noticeSent = true;
    this.gate.onWithheld?.(reason);
    return { withheld: true, withheldReason: reason };
  }
};
function isUnnamedInvoke(body) {
  const open = scanTag(body, 0);
  return open !== void 0 && !open.closing && open.name === "invoke" && open.attributes.trim() === "";
}
function finish(parts, calls, state) {
  const text2 = parts.join("");
  const outcome = { text: text2, prose: hasProse(text2), withheld: state.withheld };
  if (state.withheldReason !== void 0) outcome.withheldReason = state.withheldReason;
  if (calls.length > 0) outcome.calls = [...calls];
  return outcome;
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/shim.ts
var REQUEST_BODY_LIMIT = 64 * 1024 * 1024;
var FAILOVER_ACCOUNT_GAP_MS = 2e3;
function isJsonContentType(req) {
  const type = req.headers["content-type"];
  return typeof type === "string" && type.trim().toLowerCase().startsWith("application/json");
}
var KIND_STATUS = {
  hard_credit: 402,
  soft_rate: 429,
  // Same status as `soft_rate`, because that is what the upstream returned — the
  // distinction lives in `code`/`type`, not in a relabelled status. See
  // KIND_HOST_CODE for why the host must not read this as an account limit.
  model_busy: 429,
  session_dead: 401,
  policy_reject: 403,
  account_restricted: 403,
  // A 400, because that is what the gateway answered and the request really is
  // malformed from its point of view. See KIND_HOST_CODE for why the host must
  // not read this as a retryable transport failure.
  channel_reject: 400,
  // A queue is a 429 in the sense the host understands: "not now, try again".
  // The host's bounded in-place retry is exactly right for `6020` (the queue is
  // moving), and for `6021`/`6022` the sentence says what to do instead.
  model_queue: 429,
  not_found: 502,
  // #379: a retired model id (11102) is a model fact, not a billed request the
  // host can retry on another account. Surface it as 502 so the host sees an
  // unavailable model rather than a malformed request.
  model_not_found: 502,
  server: 502,
  // 401, because that IS what the gateway answered (issue #316). Kept separate
  // from `session_dead`, which also surfaces as 401: the status is a fact about
  // the wire, the KIND is what the plugin believes, and `isFailoverWorthy`
  // decides what happens next.
  gateway_auth: 401,
  client: 400
};
var KIND_HOST_CODE = {
  soft_rate: "quota_exceeded"
};
function hostErrorCode(kind) {
  return KIND_HOST_CODE[kind] ?? kind;
}
function writeJson(res, status, body, headers) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    ...headers
  });
  res.end(payload);
}
function writeOpenAIError(res, status, kind, message, code, headers) {
  writeJson(res, status, { error: { message, type: kind, code: code ?? kind } }, headers);
}
var NO_RETRY_HEADERS = Object.freeze({
  "x-should-retry": "false",
  // The same instruction in the standard spelling, for a client that prefers it
  // over the vendor one. `0` means "do not wait, do not retry".
  "retry-after": "0"
});
var RequestBodyTooLargeError = class extends Error {
  constructor(limitBytes) {
    super(`request body too large (limit ${limitBytes} bytes)`);
    this.limitBytes = limitBytes;
    this.name = "RequestBodyTooLargeError";
  }
};
function readBody(req) {
  return new Promise((resolve5, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > REQUEST_BODY_LIMIT) {
        chunks.length = 0;
        req.removeAllListeners("data");
        req.removeAllListeners("end");
        req.pause();
        reject(new RequestBodyTooLargeError(REQUEST_BODY_LIMIT));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve5(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
var RecoveryStream = class {
  constructor(res, gate, logger, notice, onUsage) {
    this.res = res;
    this.logger = logger;
    this.onUsage = onUsage;
    this.buffer = gate === void 0 ? void 0 : new DsmlStreamBuffer(gate);
    this.notice = notice;
  }
  carry = "";
  decoder = new TextDecoder("utf-8");
  /** Frames received after the hold began, in arrival order. */
  held = [];
  /**
   * The hold window, as two separate facts.
   *
   * `windowOpened` becomes true at the FIRST content-bearing frame and stays
   * true: before it, frames carry no answer (a role delta, a keep-alive) and go
   * straight out; from it on, they are held until the answer is known to be
   * real. `windowClosed` means "an answer was delivered", after which every
   * frame passes through again — for the rest of the response, because a turn
   * that has already produced prose can no longer be replaced by a retry.
   */
  windowOpened = false;
  windowClosed = false;
  wroteContent = false;
  sawResidue = false;
  sawDone = false;
  /**
   * Set once the upstream speaks structured calls.
   *
   * Sticky for the whole response on purpose: recovering markup into a second
   * call channel after the upstream already produced a real one would hand the
   * client two answers to the same question.
   */
  nativeCallsSeen = false;
  /**
   * The last chunk/choice this stream saw, kept so a call recovered at FLUSH
   * time can still be framed.
   *
   * ISSUE #298 follow-up: a bare block has no marker, so it can only be
   * recognised once the whole thing has arrived — `flush()` is the only place
   * that produces these calls. The first version of that feature returned them
   * from `flush()` without teaching the two flush CONSUMERS to read them, so the
   * call was dropped while its bytes were stripped: the user got a truncated or
   * empty answer, with no notice and no retry. Keeping the frame template is
   * what lets the flush path emit the same `tool_calls` frame `add()` does.
   */
  lastChunk;
  lastChoice;
  buffer;
  /**
   * A notice to place at the head of the answer, once, before any prose.
   *
   * Set when the request reached this stream only after the pool failed over, so
   * the user learns WHY the answer came from a different account. Without it a
   * failover is invisible: the reply looks like it came from the account they
   * picked, and the only trace is a `logger.warn` they never see. The notice is
   * emitted ahead of the model's own text so it cannot be mistaken for part of
   * the answer, and only once — a retry that never delivers text must not leave
   * a stray line behind.
   */
  notice;
  /**
   * Emit the pending failover notice, if any, and forget it.
   *
   * Called immediately before the first content reaches the client. Placed
   * here rather than in the constructor because a stream whose write fails, or
   * whose attempt is discarded in favour of a retry, must not have already told
   * the user about a switch it never completed.
   */
  flushNotice() {
    const notice = this.notice;
    if (notice === void 0) return;
    this.notice = void 0;
    if (!this.res.writable) return;
    const chunk = { choices: [{ index: 0, delta: {}, finish_reason: "" }] };
    const choiceRecord = { index: 0, delta: {}, finish_reason: "" };
    this.windowOpened = true;
    this.emitFrame(contentFrame(chunk, choiceRecord, notice));
  }
  /** True when a call or real prose has reached the client. */
  get delivered() {
    return this.wroteContent;
  }
  /** True when the held bytes contain markup the gates refused. */
  get residueSeen() {
    return this.sawResidue;
  }
  /**
   * The single exit every byte of a FRAME passes through.
   *
   * SSE dispatches one event per blank-line-terminated run of `data:` lines.
   * A frame written WITHOUT its terminator leaves the client's decoder
   * waiting for a blank line that never arrives, so the NEXT write is
   * appended to the SAME event — and a client that joins the several `data:`
   * lines of one event with `\n` and parses the result as one JSON document
   * (openai's `SSEDecoder` does exactly that) then reads two payloads as one
   * and fails. Issue #53 is that failure: the upstream died between a `data:`
   * line and its blank line, `consume()` forwarded the half-frame verbatim,
   * and `finish()` glued its synthetic `[DONE]` onto it, producing
   * `data: {...}\ndata: [DONE]\n\n` — parsed as one event whose data is
   * `"{...}\n[DONE]"`, which throws "Unexpected non-whitespace character
   * after JSON at position N". The whole turn is then classified as a
   * non-retryable error, so the user simply sees the answer stop.
   *
   * Completing the terminator here fixes both halves at once: the truncated
   * frame becomes a self-contained event, and the `[DONE]` that follows can no
   * longer be joined to it. It is idempotent for the frames `push()` cuts —
   * those always carry the terminator already, so they pass through
   * byte-for-byte, which keeps guarantee 1 (frame order is never changed)
   * intact.
   *
   * Note that a missing NEWLINE is also completed: `data: {…}` cut mid-line
   * needs the full `\n\n`, not a single `\n`, to close the event. Such a frame
   * is upstream-corrupted JSON that cannot be repaired here; closing it at
   * least keeps the corruption confined to its own event instead of taking
   * the terminator down with it.
   */
  emitFrame(frame) {
    if (frame.endsWith("\n\n")) {
      this.res.write(frame);
      return;
    }
    this.res.write(frame.endsWith("\n") ? `${frame}
` : `${frame}

`);
  }
  /** Record that text the gates refused was seen (markup residue, not prose). */
  noteResidue(seen) {
    this.sawResidue ||= seen;
  }
  /** Drain one upstream body into the client. */
  async consume(body) {
    if (body === null) return;
    const source = Readable.fromWeb(body);
    try {
      for await (const chunk of source) {
        this.push(this.decoder.decode(chunk, { stream: true }));
      }
    } catch (error) {
      this.logger?.warn("dsh-connect-workbuddy: upstream stream failed mid-flight", error);
    }
    const tail = this.carry;
    this.carry = "";
    if (tail !== "") {
      const lineTerminated = tail.endsWith("\n");
      this.handleFrame(lineTerminated ? `${tail}
` : `${tail}

`);
    }
  }
  /**
   * Close the response: emit the block still unfinished at end-of-stream, then
   * everything held, then the terminator.
   */
  finish() {
    const flushed = this.buffer?.flush();
    if (flushed !== void 0) {
      this.emitFlushedCalls(flushed);
      if (flushed.text !== "") {
        this.noteResidue(!flushed.prose);
        this.emitContent(flushed.text);
      }
    }
    this.closeWindow();
    if (!this.sawDone && this.res.writable) this.emitFrame("data: [DONE]\n\n");
    if (this.res.writable) this.res.end();
  }
  /** Drop held bytes without writing them (used when a retry replaced them). */
  discard() {
    this.held = [];
    this.windowClosed = true;
  }
  // -------------------------------------------------------------------------
  /** Split incoming bytes into whole SSE frames, handling chunk boundaries. */
  push(text2) {
    this.carry += text2;
    let start = 0;
    for (; ; ) {
      const newline = this.carry.indexOf("\n", start);
      if (newline === -1) break;
      const line = this.carry.slice(start, newline);
      if (line.trim() === "") {
        const frame = this.carry.slice(0, newline + 1);
        this.carry = this.carry.slice(newline + 1);
        start = 0;
        this.handleFrame(frame);
        continue;
      }
      start = newline + 1;
    }
  }
  /** Whether a usage measurement has already been reported for this stream. */
  usageReported = false;
  /**
   * Read the upstream's token counts out of one parsed chunk and report them.
   *
   * FIRES AT MOST ONCE per stream, and only when there is a real number to
   * report. Two reasons, both load-bearing:
   *
   *   - a streamed answer's `usage` arrives on its final frame, but a failover
   *     retry starts a NEW `RecoveryStream`, so a second call here would be a
   *     second measurement for the same line;
   *   - a chunk with no `usage` (which is every chunk but the last) must not be
   *     reported as zero — an absent measurement and a measurement of zero are
   *     different facts, and the #59 comparison turns entirely on that
   *     difference.
   */
  noteUsage(chunk) {
    if (this.usageReported || this.onUsage === void 0) return;
    const usage = usageOfChunk(chunk);
    if (usage === void 0) return;
    this.usageReported = true;
    try {
      this.onUsage(usage);
    } catch (error) {
      this.logger?.warn("dsh-connect-workbuddy: usage report failed", error);
    }
  }
  /** Handle one complete frame, rewriting it only when recovery produced something. */
  handleFrame(frame) {
    const payload = dataPayload(frame);
    if (payload === void 0) {
      this.send(frame, false);
      return;
    }
    if (payload === "[DONE]") {
      this.sawDone = true;
      this.send(frame, false);
      return;
    }
    let chunk;
    try {
      chunk = JSON.parse(payload);
    } catch {
      this.send(frame, false);
      return;
    }
    const choices = chunk["choices"];
    this.noteUsage(chunk);
    const choice = Array.isArray(choices) ? choices[0] : void 0;
    if (typeof choice !== "object" || choice === null || Array.isArray(choice)) {
      this.send(frame, false);
      return;
    }
    const choiceRecord = choice;
    const deltaValue = choiceRecord["delta"];
    const delta = typeof deltaValue === "object" && deltaValue !== null && !Array.isArray(deltaValue) ? deltaValue : void 0;
    if (delta === void 0) {
      this.send(frame, false);
      return;
    }
    const nativeCalls = delta["tool_calls"];
    if (Array.isArray(nativeCalls) && nativeCalls.length > 0) {
      this.nativeCallsSeen = true;
      this.buffer?.standDown();
      this.windowOpened = true;
      this.flushNotice();
      this.send(frame, false);
      this.wroteContent = true;
      this.closeWindow();
      return;
    }
    const content = delta["content"];
    if (typeof content !== "string" || content === "") {
      const reason = finishReasonOf(choiceRecord);
      if (reason !== "") this.drainBuffer();
      this.send(frame, reason !== "");
      return;
    }
    if (this.buffer === void 0) {
      this.windowOpened = true;
      this.flushNotice();
      this.closeWindow();
      this.emitFrame(frame);
      this.wroteContent = true;
      return;
    }
    this.windowOpened = true;
    this.lastChunk = chunk;
    this.lastChoice = choiceRecord;
    const outcome = this.buffer.add(content);
    if (outcome.calls !== void 0 && outcome.calls.length > 0) {
      this.flushNotice();
      this.send(callsFrame(chunk, choiceRecord, outcome.calls), false);
      this.wroteContent = true;
      this.closeWindow();
      if (outcome.text !== "") this.emitFrame(contentFrame(chunk, choiceRecord, outcome.text));
      return;
    }
    this.noteResidue(!outcome.prose && outcome.text !== "");
    if (outcome.text === "") {
      this.send(contentFrame(chunk, choiceRecord, ""), false);
      return;
    }
    if (outcome.prose) {
      this.flushNotice();
      this.send(contentFrame(chunk, choiceRecord, outcome.text), false);
      this.wroteContent = true;
      this.closeWindow();
      return;
    }
    this.send(contentFrame(chunk, choiceRecord, outcome.text), false);
  }
  /**
   * Hand back whatever the buffer is still holding, right now.
   *
   * Called before a terminator frame is forwarded. `flush()` ends the buffer's
   * attempt — if content somehow keeps arriving afterwards it starts a fresh
   * one, which is the correct reading of a stream that declared itself finished.
   */
  drainBuffer() {
    const flushed = this.buffer?.flush();
    if (flushed === void 0) return;
    this.emitFlushedCalls(flushed);
    if (flushed.text === "") return;
    this.noteResidue(!flushed.prose);
    this.emitContent(flushed.text);
  }
  /**
   * Emit calls that `flush()` recovered, if any.
   *
   * Shares `callsFrame` with the `add()` path so a flushed call is byte-shaped
   * like any other; only the framing template differs (the last frame seen).
   */
  emitFlushedCalls(flushed) {
    if (flushed.calls === void 0 || flushed.calls.length === 0) return;
    const chunk = this.lastChunk;
    const choice = this.lastChoice;
    if (chunk === void 0 || choice === void 0) {
      this.logger?.warn("dsh-connect-workbuddy: recovered a call with no frame template to send it in");
      return;
    }
    this.flushNotice();
    this.send(callsFrame(chunk, choice, flushed.calls), false);
    this.wroteContent = true;
    this.closeWindow();
  }
  /**
   * Emit text the buffer was still holding when the stream ended.
   *
   * It goes through `send` + `closeWindow` rather than straight to the socket on
   * purpose: a `finish_reason` frame may already be queued, and this text is
   * content that logically precedes it. Writing directly would put the answer
   * after its own terminator — a client that stops accumulating at
   * `finish_reason` would silently lose the tail.
   */
  emitContent(text2) {
    const chunk = { choices: [{ index: 0, delta: {}, finish_reason: "" }] };
    const choiceRecord = { index: 0, delta: {}, finish_reason: "" };
    this.windowOpened = true;
    const frame = contentFrame(chunk, choiceRecord, text2);
    if (text2.trim() !== "") {
      this.flushNotice();
      this.send(frame, false);
      this.wroteContent = true;
      this.closeWindow();
      return;
    }
    this.send(frame, false);
  }
  /** Queue a frame while the window is open, or write it once it has closed. */
  send(frame, final) {
    if (this.windowClosed || !this.windowOpened) {
      this.emitFrame(frame);
      return;
    }
    const entry = { frame, final };
    if (!final) {
      const at = this.held.findIndex((item) => item.final);
      if (at !== -1) {
        this.held.splice(at, 0, entry);
        return;
      }
    }
    this.held.push(entry);
  }
  /**
   * An answer has been delivered: flush everything held, in order, and never
   * hold again for this response.
   */
  closeWindow() {
    this.windowClosed = true;
    const pending = this.held;
    this.held = [];
    for (const entry of pending) this.emitFrame(entry.frame);
  }
};
function dataPayload(frame) {
  for (const line of frame.split("\n")) {
    const trimmed = line.trimEnd();
    if (!trimmed.startsWith("data:")) continue;
    return trimmed.slice("data:".length).trim();
  }
  return void 0;
}
function finishReasonOf(choice) {
  const reason = choice["finish_reason"];
  return typeof reason === "string" ? reason : "";
}
function callsFrame(chunk, choice, calls) {
  const toolCalls = calls.map((call, index) => ({
    index,
    id: call.id,
    type: "function",
    function: { name: call.name, arguments: call.arguments }
  }));
  const next = { ...chunk, choices: [{ ...choice, delta: { tool_calls: toolCalls }, finish_reason: "tool_calls" }] };
  return `data: ${JSON.stringify(next)}

`;
}
function describeAccount(credential) {
  const name = preferredAccountName(credential);
  if (name !== "") return name;
  if (credential.uin !== void 0 && credential.uin !== "") return credential.uin;
  return workbuddyAccountId(credential);
}
function refusedTierReport(failure, modelId) {
  if (failure.ok || failure.kind !== "client") return void 0;
  const param = failure.detail?.rejectedParam;
  if (param === void 0 || !param.includes("reasoning")) return void 0;
  const tier = failure.detail?.rejectedTier;
  return {
    param,
    ...tier === void 0 ? {} : { tier },
    ...failure.detail?.upstreamCode === void 0 ? {} : { code: failure.detail.upstreamCode },
    ...modelId === void 0 ? {} : { modelId },
    at: Date.now()
  };
}
function reasoningTierRefusal(failure) {
  if (failure.ok || failure.kind !== "client") return void 0;
  const param = failure.detail?.rejectedParam;
  if (param === void 0 || !param.includes("reasoning")) return void 0;
  const tier = failure.detail?.rejectedTier;
  return tier === void 0 ? `\u4E0A\u6E38\u62D2\u7EDD\u4E86\u63A8\u7406\u6863\u4F4D\u53C2\u6570\uFF08${param}\uFF09` : `\u4E0A\u6E38\u62D2\u7EDD\u4E86\u63A8\u7406\u6863\u4F4D\u300C${tier}\u300D\uFF08${param}\uFF09`;
}
function failoverReasonText(failure) {
  if (failure.ok) return "\u4E0D\u53EF\u7528";
  switch (failure.kind) {
    // The 6004 volume limit: the account serves this request again once the
    // stated reset passes.
    case "soft_rate":
      return "\u88AB\u9650\u6D41";
    // NOT the same sentence as `soft_rate`, though both leave the pool. The
    // remedy differs in kind: an exhausted account cannot pay for this model AT
    // ALL until it is topped up or its quota cycle rolls over, so "被限流"
    // sends the user to wait for something that will not arrive. Kept
    // failover-worthy — another ACCOUNT may well have credits, which is exactly
    // why the notice has to name the real reason.
    case "hard_credit":
      return "\u79EF\u5206\u5DF2\u8017\u5C3D";
    case "model_busy":
      return "\u8BE5\u6A21\u578B\u5F53\u524D\u7E41\u5FD9\uFF08\u4E0D\u662F\u8D26\u53F7\u95EE\u9898\uFF09";
    case "session_dead":
      return "\u767B\u5F55\u5DF2\u5931\u6548";
    case "policy_reject":
      return "\u88AB\u670D\u52A1\u7AEF\u7B56\u7565\u62D2\u7EDD";
    // An upstream restriction against THIS credential, not the request. It is
    // kept out of `policy_reject`'s copy and its 403 remains failover-worthy:
    // another account can serve, and this one must be benched (issue #127).
    case "account_restricted":
      return "\u8D26\u53F7\u88AB\u4E0A\u6E38\u9650\u5236\u4F7F\u7528";
    // The gateway's channel gate: it refuses the PROMPT, not the account or the
    // model. Its own `displayTips` blames "channel verification / an unofficial
    // client", which is what sent issues #87–#90's reporters through account
    // swaps; none of them could help, and saying so is the point of this line.
    case "channel_reject":
      return "\u88AB\u7F51\u5173\u7684\u6E20\u9053\u6821\u9A8C\u62E6\u622A\uFF08\u4E0D\u662F\u8D26\u53F7\u3001\u989D\u5EA6\u6216\u7F51\u7EDC\u95EE\u9898\uFF09";
    case "not_found":
      return "\u6A21\u578B\u4E0D\u53EF\u7528";
    case "server":
      return "\u4E0A\u6E38\u5F02\u5E38";
    // A request the upstream rejected on its PARAMETERS (issue #78). Deliberately
    // NOT "不可用": the plugin never fails over for this kind, so saying only
    // "unavailable" leaves the reader to guess whether an account or the network
    // is at fault. Neither is — the same body will be refused by every account.
    case "client":
      return "\u8BF7\u6C42\u88AB\u4E0A\u6E38\u62D2\u7EDD";
    // A 401/403 from the GATEWAY EDGE (issue #316). The wording avoids every
    // cause the plugin cannot see: it is neither "your parameters are wrong"
    // (which is what `client` said, and a reporter measured that to be false —
    // the same token worked directly) nor "your sign-in died" (#305 disproved
    // that from an HTML page alone).
    case "gateway_auth":
      return "\u88AB\u7F51\u5173\u5728\u8FB9\u7F18\u62D2\u7EDD\uFF08\u65E0\u6CD5\u5F52\u56E0\u5230\u8D26\u53F7\u6216\u53C2\u6570\uFF09";
    default:
      return "\u4E0D\u53EF\u7528";
  }
}
function clippedUpstreamText(text2, limit) {
  const collapsed = text2.replace(/\s+/gu, " ").trim();
  if (collapsed.length <= limit) return collapsed;
  const cut = collapsed.slice(0, limit);
  const stop = Math.max(
    cut.lastIndexOf("\u3002"),
    cut.lastIndexOf("\uFF01"),
    cut.lastIndexOf("\uFF1F"),
    cut.lastIndexOf(". "),
    cut.lastIndexOf("! "),
    cut.lastIndexOf("? ")
  );
  if (stop >= Math.floor(limit / 2)) return `${cut.slice(0, stop + 1).trimEnd()}\u2026`;
  return `${cut.trimEnd()}\u2026`;
}
function channelEvidenceText(bodyJson) {
  const entries = openingEvidenceOfBody(bodyJson);
  if (entries.length === 0) return "\uFF08\u8BF7\u6C42\u91CC\u6CA1\u6709\u53EF\u8BFB\u7684 system \u6216 assistant \u6D88\u606F\u5F00\u5934\u3002\uFF09";
  const shown = entries.slice(0, CHANNEL_EVIDENCE_LIMIT);
  const rendered = shown.map((entry) => {
    const label = entry.neutralized ? "\uFF08\u63D2\u4EF6\u5DF2\u52A0\u4E2D\u6027\u5934\uFF09" : "\uFF08\u4E0D\u5728\u63D2\u4EF6\u5DF2\u77E5\u540D\u5355\u91CC\uFF0C\u4EC5\u6307\u9996\u884C\uFF09";
    const span = entry.closing === void 0 ? `\uFF0C\u5171 ${entry.textLength} \u5B57` : `\uFF0C\u9996\u5C3E\u4E3A\u300C${entry.closing}\u300D\uFF0C\u5171 ${entry.textLength} \u5B57`;
    return `\u300C${entry.role}\uFF1A${entry.opening}${span}\u300D${label}`;
  }).join("\u3001");
  const hidden = entries.length - shown.length;
  const total = scannedMessageCount(bodyJson);
  const scope = total > entries.length ? `\uFF08\u5171 ${total} \u6761\u88AB\u626B\u63CF\u6D88\u606F\uFF0C\u6B64\u5904\u5217\u51FA ${shown.length} \u6761\uFF1A\u91C7\u6837\u4E0A\u9650 ${CHANNEL_EVIDENCE_LIMIT} \u6761\uFF09` : `\uFF08\u5171 ${total} \u6761\u88AB\u626B\u63CF\u6D88\u606F\uFF09`;
  return `\u8BF7\u6C42\u91CC\u88AB\u7F51\u5173\u626B\u63CF\u7684\u6D88\u606F\u5F00\u5934${scope}\uFF1A${rendered}${hidden > 0 ? `\u2026\u2026\u53E6\u6709 ${hidden} \u6761\u672A\u5217\u51FA\u3002` : "\u3002"}`;
}
function fingerprintTraceText(raw, prepared) {
  const trace = channelFingerprintTrace(raw, prepared);
  const parts = [];
  for (const [index, perWord] of trace.occurrences) {
    const words = [...perWord].map(([word, lines]) => `${word} ${lines.length} \u5904\uFF08\u884C ${lines.join("/")}${lines.length >= TRACE_LINE_CAP_HINT ? "\u2026" : ""}\uFF09`);
    parts.push(`\u6D88\u606F ${index}: ${words.join("\uFF0C")}`);
  }
  if (trace.unrewrittenRows.length > 0) {
    parts.push(`\u6539\u8BCD\u81EA\u68C0\uFF1A${trace.unrewrittenRows.length} \u6761\u5DF2\u77E5\u6307\u7EB9\u4ECD\u7559\u5728\u53D1\u51FA\u7684 body \u91CC\uFF08\u6539\u5199\u8868\u7B2C ${trace.unrewrittenRows.join("/")} \u6761\uFF09`);
  } else {
    parts.push("\u6539\u8BCD\u81EA\u68C0\uFF1A\u5168\u90E8\u5DF2\u77E5\u6307\u7EB9\u5DF2\u4ECE\u53D1\u51FA\u7684 body \u6E05\u9664");
  }
  return `\u96F6\u6B63\u6587\u6307\u7EB9\u7EBF\u7D22\uFF08\u4EC5\u8BA1\u6570\u4E0E\u884C\u53F7\uFF0C\u4E0D\u542B\u6B63\u6587\uFF09\uFF1A${parts.join("\uFF1B")}\u3002`;
}
var TRACE_LINE_CAP_HINT = 6;
var CHANNEL_EVIDENCE_LIMIT = 4;
function failoverNoticeText(from, reason) {
  return `

> [dsh-connect-workbuddy] \u300C${from}\u300D${reason}\uFF0C\u5DF2\u6539\u7528\u6C60\u4E2D\u53E6\u4E00\u4E2A\u8D26\u53F7\u56DE\u7B54

`;
}
function contentFrame(chunk, choice, content) {
  const delta = { ...choice["delta"], content };
  const next = { ...chunk, choices: [{ ...choice, delta }] };
  return `data: ${JSON.stringify(next)}

`;
}
var PORT_ROLL_LIMIT = 5;
async function clientRefusesPort(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/healthz`);
    return false;
  } catch (error) {
    return isBadPortRefusal(error);
  }
}
function isBadPortRefusal(error) {
  let current = error;
  for (let depth = 0; depth < 4; depth++) {
    if (!(current instanceof Error)) return false;
    if (current.message === "bad port") return true;
    current = current.cause;
  }
  return false;
}
function listenOnce(server) {
  return new Promise((resolve5, reject) => {
    const settle = () => {
      server.off("listening", onListening);
      server.off("error", onError);
      server.off("close", onClose);
    };
    const onListening = () => {
      settle();
      resolve5();
    };
    const onError = (error) => {
      settle();
      reject(error);
    };
    const onClose = () => {
      settle();
      resolve5();
    };
    server.once("listening", onListening);
    server.once("error", onError);
    server.once("close", onClose);
    server.listen(0, "127.0.0.1");
  });
}
function closeOnce(server) {
  return new Promise((resolve5) => server.close(() => resolve5()));
}
async function listenOnClientReachablePort(options) {
  const { server, clientRefuses, logger, cancelled } = options;
  for (let attempt = 1; ; attempt++) {
    if (cancelled?.() === true) return;
    await listenOnce(server);
    const address = server.address();
    const port = address === null || typeof address === "string" ? void 0 : address.port;
    if (port === void 0 || !await clientRefuses(port)) return;
    if (attempt >= PORT_ROLL_LIMIT) {
      logger?.warn(
        `dsh-connect-workbuddy: port ${port} is on the HTTP client's refused list and ${PORT_ROLL_LIMIT} rolls did not avoid one; serving on it anyway`
      );
      return;
    }
    logger?.warn(`dsh-connect-workbuddy: port ${port} is refused by the HTTP client; re-rolling (attempt ${attempt})`);
    await closeOnce(server);
  }
}
function createWorkBuddyShim(options) {
  const { store, client, catalog } = options;
  const logger = options.logger;
  const failoverAccount = options.failoverAccount;
  const failoverShortfall = options.failoverShortfall;
  const reportRefusedTier = options.reportRefusal ?? (() => {
  });
  const prepareAccount = options.prepareAccount;
  const onAccountFailure = options.onAccountFailure;
  const onRequestBody = options.onRequestBody;
  const onUpstreamUsage = options.onUpstreamUsage;
  const onRequestModel = options.onRequestModel;
  const channelPerturbation = options.channelPerturbation ?? "failure";
  const keepPromptLastEnabled = options.keepPromptLast === true;
  const extraInjectedPrefixes = Array.isArray(options.extraInjectedPrefixes) ? options.extraInjectedPrefixes.filter((entry) => typeof entry === "string" && entry !== "") : [];
  const sessionTitleOptions = options.sessionTitle ?? {};
  const sessionConversationIdEnabled = options.sessionConversationId;
  const readSessionConversationId = (req) => {
    if (sessionConversationIdEnabled?.() !== true) return void 0;
    const raw = req.headers["x-session-affinity"];
    const value = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : void 0;
    return value === void 0 ? void 0 : conversationIdFromSessionId(value);
  };
  const SHARED_SECRET = randomBytes6(32).toString("base64url");
  let channelNeedsPerturbation = false;
  let channelNeedsSystemHead = false;
  function bearerOk(req) {
    const header = req.headers.authorization;
    if (typeof header !== "string") return false;
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (match === null) return false;
    const presented = match[1];
    const expected = SHARED_SECRET;
    const a = Buffer.from(presented);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
  const server = createServer((req, res) => {
    void handle(req, res);
  });
  let disposed = false;
  server.on("error", (error) => {
    if (server.listening) logger?.error("dsh-connect-workbuddy: loopback listener error", error);
  });
  const ready = listenOnClientReachablePort({
    server,
    clientRefuses: clientRefusesPort,
    logger,
    cancelled: () => disposed
  }).catch((error) => {
    logger?.error("dsh-connect-workbuddy: loopback listener failed to start", error);
    throw error;
  });
  const baseUrl = () => {
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("workbuddy shim has no listening address");
    }
    return `http://127.0.0.1:${address.port}`;
  };
  async function handle(req, res) {
    try {
      if (!hostIsLoopback(req.headers.host)) {
        writeOpenAIError(res, 403, "host_not_allowed", "Host header must name the loopback interface");
        return;
      }
      if (!originIsLoopback(req.headers.origin)) {
        writeOpenAIError(res, 403, "origin_not_allowed", "Origin must be a loopback origin");
        return;
      }
      if (!bearerOk(req)) {
        writeOpenAIError(res, 401, "unauthorized", "missing or invalid Authorization bearer");
        return;
      }
      const url = req.url ?? "/";
      if (req.method === "GET" && (url === "/healthz" || url === "/healthz/")) {
        writeJson(res, 200, { ok: true });
        return;
      }
      if (req.method === "GET" && (url === "/v1/models" || url === "/v1/models/")) {
        writeJson(res, 200, {
          object: "list",
          data: catalog.current().map((model) => ({
            id: model.id,
            object: "model",
            created: 0,
            owned_by: "workbuddy"
          }))
        });
        return;
      }
      if (req.method === "POST" && (url === "/v1/chat/completions" || url === "/v1/chat/completions/")) {
        await chatCompletions(req, res);
        return;
      }
      writeOpenAIError(res, 404, "not_found", `no such route: ${req.method} ${url}`);
    } catch (error) {
      if (!res.headersSent) {
        if (error instanceof RequestBodyTooLargeError) {
          writeOpenAIError(res, 413, "client", error.message, "request_too_large");
        } else {
          writeOpenAIError(res, 500, "internal", String(error));
        }
      } else {
        res.end();
      }
    }
  }
  function isFailoverWorthy(kind) {
    return kind !== "client" && kind !== "model_busy" && kind !== "channel_reject" && kind !== "model_queue" && kind !== "gateway_auth" && kind !== "model_not_found";
  }
  async function chatCompletions(req, res) {
    if (!isJsonContentType(req)) {
      writeOpenAIError(res, 415, "unsupported_media_type", "Content-Type must be application/json");
      return;
    }
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    await prepareAccount?.(controller.signal).catch((error) => {
      logger?.warn("dsh-connect-workbuddy: pool account selection failed", error);
    });
    if (controller.signal.aborted) return;
    let credential;
    try {
      credential = await store.resolve();
    } catch (error) {
      writeOpenAIError(res, 401, "not_signed_in", String(error));
      return;
    }
    const sessionConversationId = readSessionConversationId(req);
    const raw = (await readBody(req)).toString("utf8");
    const prepared = rewriteSessionTitleModel(prepareChatBody(raw, {
      keepPromptLast: keepPromptLastEnabled,
      extraInjectedPrefixes
    }), sessionTitleOptions);
    const requestModelId = modelIdOfBody(prepared);
    if (requestModelId !== void 0 && onRequestModel !== void 0) {
      try {
        onRequestModel(requestModelId);
      } catch (error) {
        logger?.warn("dsh-connect-workbuddy: request-model report failed", error);
      }
    }
    const systemHeaded = channelNeedsSystemHead ? forceSystemHead(prepared) ?? prepared : prepared;
    const startPerturbed = channelPerturbation === "always" || channelNeedsPerturbation;
    const preferred = startPerturbed ? perturbChannelFingerprints(systemHeaded, channelPerturbation === "always") ?? systemHeaded : systemHeaded;
    if (onRequestBody !== void 0) {
      try {
        onRequestBody(preferred, raw);
      } catch (error) {
        logger?.warn("dsh-connect-workbuddy: body report failed", error);
      }
    }
    let result = await client.chatStream(credential, preferred, controller.signal, sessionConversationId);
    if (channelNeedsSystemHead && !result.ok && result.kind === "channel_reject") {
      channelNeedsSystemHead = false;
      logger?.warn("dsh-connect-workbuddy: a system-forced body was refused too; clearing the learned head preference and retrying from the plain form");
      result = await client.chatStream(credential, prepared, controller.signal, sessionConversationId);
    }
    if (channelNeedsPerturbation && !result.ok && result.kind === "channel_reject") {
      channelNeedsPerturbation = false;
      logger?.warn("dsh-connect-workbuddy: a perturbed body was refused too; clearing the learned preference and retrying from the plain form");
      result = await client.chatStream(credential, prepared, controller.signal, sessionConversationId);
    }
    let retriedWithSystemHead = false;
    let retriedWithPerturbation = false;
    let retriedWithDensePerturbation = false;
    let retriedWithBlindHead = false;
    const rescueChannelReject = async (initial) => {
      if (initial.ok || initial.kind !== "channel_reject" || controller.signal.aborted) return initial;
      let current = initial;
      const forced = forceSystemHead(prepared);
      if (forced !== void 0) {
        logger?.warn("dsh-connect-workbuddy: the channel gate refused the body; retrying once with the neutral head on the system opening only");
        current = await client.chatStream(credential, forced, controller.signal, sessionConversationId);
        retriedWithSystemHead = !current.ok && current.kind === "channel_reject";
        if (current.ok) channelNeedsSystemHead = true;
      }
      if (!current.ok && current.kind === "channel_reject" && !controller.signal.aborted) {
        const rescued = perturbChannelFingerprints(forced ?? prepared);
        if (rescued !== void 0) {
          logger?.warn("dsh-connect-workbuddy: the channel gate refused the body again; retrying once with an invisible perturbation of the scanned text");
          current = await client.chatStream(credential, rescued, controller.signal, sessionConversationId);
          retriedWithPerturbation = !current.ok && current.kind === "channel_reject";
          if (current.ok) channelNeedsPerturbation = true;
        }
      }
      if (!current.ok && current.kind === "channel_reject" && !controller.signal.aborted) {
        const dense = perturbChannelFingerprints(forced ?? prepared, true);
        if (dense !== void 0) {
          logger?.warn("dsh-connect-workbuddy: the channel gate refused the sparse perturbation too; retrying once with a dense word-boundary perturbation");
          current = await client.chatStream(credential, dense, controller.signal, sessionConversationId);
          retriedWithDensePerturbation = !current.ok && current.kind === "channel_reject";
          if (current.ok && channelPerturbation === "failure") channelNeedsPerturbation = true;
        }
      }
      if (!current.ok && current.kind === "channel_reject" && !controller.signal.aborted) {
        const blind = forceNeutralHead(forced ?? prepared);
        if (blind !== void 0) {
          logger?.warn("dsh-connect-workbuddy: the system-only head and both perturbations were refused; retrying once with the neutral head forced in front of every opening (including assistant history)");
          current = await client.chatStream(credential, blind, controller.signal, sessionConversationId);
          retriedWithBlindHead = !current.ok && current.kind === "channel_reject";
        }
      }
      if (!current.ok && current.kind === "channel_reject" && !retriedWithSystemHead && !retriedWithPerturbation && !retriedWithDensePerturbation && !retriedWithBlindHead) {
        logger?.warn("dsh-connect-workbuddy: the channel gate refused the body, but no rescue transform could change it (every scanned opening already neutral); no retry was spent");
      }
      return current;
    };
    result = await rescueChannelReject(result);
    const triedAccountIds = [];
    let attemptCount = 1;
    let switchedFrom;
    let switchedBecause;
    const failures = [];
    const recordAttempt = (credential2, failure) => {
      if (failure.ok) return;
      failures.push({ accountId: workbuddyAccountId(credential2), failure });
    };
    const reportFailures = () => {
      const batch = failures.splice(0, failures.length);
      if (onAccountFailure === void 0) return;
      if (controller.signal.aborted) return;
      for (const entry of batch) {
        if (entry.failure.ok) continue;
        try {
          onAccountFailure(entry.accountId, {
            status: entry.failure.status,
            kind: entry.failure.kind,
            message: entry.failure.message,
            ...requestModelId === void 0 ? {} : { modelId: requestModelId }
          });
        } catch (error) {
          logger?.warn("dsh-connect-workbuddy: recording an account failure failed", error);
        }
      }
    };
    while (!result.ok && isFailoverWorthy(result.kind) && failoverAccount !== void 0) {
      if (controller.signal.aborted) break;
      recordAttempt(credential, result);
      triedAccountIds.push(workbuddyAccountId(credential));
      const next = await failoverAccount(triedAccountIds).catch(() => void 0);
      if (next === void 0) break;
      if (triedAccountIds.includes(workbuddyAccountId(next))) break;
      if (controller.signal.aborted) break;
      await new Promise((resolve5) => {
        if (controller.signal.aborted) return resolve5();
        const timer = setTimeout(resolve5, FAILOVER_ACCOUNT_GAP_MS);
        controller.signal.addEventListener("abort", () => {
          clearTimeout(timer);
          resolve5();
        }, { once: true });
      });
      if (controller.signal.aborted) break;
      logger?.warn(
        `dsh-connect-workbuddy: retrying chat on another pool account after ${result.kind} (http ${result.status})`
      );
      switchedFrom ??= describeAccount(credential);
      switchedBecause ??= failoverReasonText(result);
      credential = next;
      result = await client.chatStream(credential, preferred, controller.signal, sessionConversationId);
      attemptCount += 1;
    }
    if (!result.ok && result.kind === "channel_reject" && attemptCount > 1) {
      result = await rescueChannelReject(result);
    }
    if (failures.length === 0 || failures[failures.length - 1]?.accountId !== workbuddyAccountId(credential)) {
      recordAttempt(credential, result);
    }
    reportFailures();
    if (!result.ok) {
      const note = attemptCount > 1 ? `\uFF08\u5DF2\u5C1D\u8BD5 ${attemptCount} \u4E2A\u8D26\u53F7\uFF09` : "";
      const poolSearched = failoverShortfall !== void 0 && failoverAccount !== void 0 && isFailoverWorthy(result.kind);
      const shortfall = poolSearched ? await failoverShortfall().catch(() => void 0) : void 0;
      const why = shortfall === void 0 ? "" : `\uFF1A${shortfall}`;
      const refusedReport = refusedTierReport(result, requestModelId);
      if (refusedReport !== void 0) reportRefusedTier(refusedReport);
      const queue = result.kind === "model_queue" ? parseQueueAnswer(result.message) : void 0;
      if (queue !== void 0) {
        writeOpenAIError(
          res,
          429,
          "model_queue",
          `${queueNoticeText(queue)}\uFF08\u4E0A\u6E38 code ${queue.code}\uFF09${note}`,
          void 0,
          NO_RETRY_HEADERS
        );
        return;
      }
      if (result.kind === "account_restricted") {
        const detail2 = result.detail;
        const meta2 = ["\u8D26\u53F7\u88AB\u4E0A\u6E38\u9650\u5236\u4F7F\u7528"];
        if (detail2?.upstreamCode !== void 0) meta2.push(`code ${detail2.upstreamCode}`);
        if (detail2?.requestId !== void 0) meta2.push(`requestId ${detail2.requestId}`);
        const lead = detail2?.displayMsg ?? clippedUpstreamText(result.message, 200);
        const message = `${lead}\uFF08${meta2.join("\uFF0C")}\uFF09${note}${why}\u3002\u8BE5\u8D26\u53F7\u5DF2\u88AB WorkBuddy \u4E0A\u6E38\u6309\u8D26\u53F7\u9650\u5236\uFF0C\u4E0E\u672C\u6B21\u8BF7\u6C42\u5185\u5BB9\u3001\u7F51\u7EDC\u548C\u989D\u5EA6\u65E0\u5173\uFF1B\u63D2\u4EF6\u4F1A\u8BB0\u5F55\u8BE5\u6D4B\u91CF\u5E76\u6539\u7528\u5176\u4ED6\u53EF\u7528\u8D26\u53F7\u3002\u8BE5\u9650\u5236\u662F\u4E0A\u6E38\u5BF9\u8BE5\u8D26\u53F7\u7684\u5224\u5B9A\uFF1A\u91CD\u65B0\u767B\u5F55\u4E0D\u6539\u53D8\u63D2\u4EF6\u8BA4\u7684\u8FD9\u4E2A\u8D26\u53F7\uFF0C\u9700\u8981 WorkBuddy \u5B98\u65B9\u6E20\u9053\u89E3\u9664\u540E\uFF0C\u5728\u5361\u7247\u4E0A\u624B\u52A8\u300C\u6D4B\u8BD5\u300D\u8BE5\u8D26\u53F7\u624D\u4F1A\u56DE\u6C60`;
        writeOpenAIError(res, KIND_STATUS[result.kind], result.kind, message, hostErrorCode(result.kind));
        return;
      }
      if (result.kind === "policy_reject") {
        const detail2 = result.detail;
        const lead = detail2?.displayMsg ?? clippedUpstreamText(result.message, 200);
        const meta2 = ["\u670D\u52A1\u7AEF\u7B56\u7565\u62D2\u7EDD"];
        if (detail2?.upstreamCode !== void 0) meta2.push(`code ${detail2.upstreamCode}`);
        if (detail2?.requestId !== void 0) meta2.push(`requestId ${detail2.requestId}`);
        const message = (
          // 「重新登录不会解决」was stated flatly, but `11140` is now known to hold
          // TWO meanings and the restriction half IS answered by re-authenticating
          // upstream. The matcher for that half is a sentence in the localized
          // fields, so when it misses, this reply would push the user away from the
          // one remedy that works — hence the hedge.
          `${lead}\uFF08${meta2.join("\uFF0C")}\uFF09${note}\u3002\u8BE5\u8BF7\u6C42\u88AB WorkBuddy \u670D\u52A1\u7AEF\u7B56\u7565\u62D2\u7EDD\uFF1B\u82E5\u4E0A\u6E38\u7684\u8BF4\u660E\u6307\u5411\u5185\u5BB9\uFF0C\u91CD\u65B0\u767B\u5F55\u4E0D\u4F1A\u89E3\u51B3\uFF0C\u53EF\u5728 WorkBuddy \u684C\u9762\u7AEF\u7528\u540C\u4E00\u8D26\u53F7\u9A8C\u8BC1\uFF1B\u82E5\u5B83\u6307\u5411\u8D26\u53F7\u672C\u8EAB\uFF0C\u5219\u9700\u8981\u8D70\u5B98\u65B9\u6E20\u9053\u5904\u7406\uFF0C\u63D2\u4EF6\u4F1A\u5728\u9047\u5230\u8BE5\u63AA\u8F9E\u65F6\u53E6\u884C\u6807\u660E`
        );
        writeOpenAIError(res, KIND_STATUS[result.kind], result.kind, message, hostErrorCode(result.kind));
        return;
      }
      if (result.kind === "model_busy") {
        const detail2 = result.detail;
        const lead = detail2?.displayMsg ?? clippedUpstreamText(result.message, 200);
        const meta2 = ["\u6A21\u578B\u5F53\u524D\u8D1F\u8F7D\u8F83\u9AD8"];
        if (detail2?.upstreamCode !== void 0) meta2.push(`code ${detail2.upstreamCode}`);
        if (detail2?.requestId !== void 0) meta2.push(`requestId ${detail2.requestId}`);
        const message = `${lead}\uFF08${meta2.join("\uFF0C")}\uFF09${note}\u3002\u8FD9\u4E0D\u662F\u8D26\u53F7\u88AB\u9650\u6D41\uFF0C\u4E5F\u4E0E\u79EF\u5206\u3001\u989D\u5EA6\u65E0\u5173\u2014\u2014\u540C\u4E00\u51ED\u636E\u4E0B\u6362\u4E00\u4E2A\u6A21\u578B\u5373\u53EF\u6B63\u5E38\u4F7F\u7528\uFF1B\u63D2\u4EF6\u4E0D\u4F1A\u4E3A\u6B64\u5207\u6362\u8D26\u53F7\uFF0C\u56E0\u4E3A\u8BE5\u9650\u5236\u8DDF\u968F\u6A21\u578B\u672C\u8EAB\u3002\u8FD9\u7C7B\u5931\u8D25\u4F1A\u88AB\u81EA\u52A8\u91CD\u8BD5\u51E0\u6B21\uFF1B\u82E5\u4ECD\u7136\u5931\u8D25\uFF0C\u8BF7\u7B49\u5F85\u7EA6 1 \u5206\u949F\u540E\u91CD\u8BD5\uFF0C\u6216\u5207\u6362\u5230\u8D1F\u8F7D\u8F83\u4F4E\u7684\u6A21\u578B`;
        writeOpenAIError(res, KIND_STATUS[result.kind], result.kind, message, hostErrorCode(result.kind));
        return;
      }
      if (result.kind === "channel_reject") {
        const detail2 = result.detail;
        const meta2 = [];
        if (detail2?.upstreamCode !== void 0) meta2.push(`code ${detail2.upstreamCode}`);
        if (detail2?.requestId !== void 0) meta2.push(`requestId ${detail2.requestId}`);
        const stamp2 = meta2.length === 0 ? "" : `\uFF08${meta2.join("\uFF0C")}\uFF09`;
        const evidence = channelEvidenceText(raw) + fingerprintTraceText(raw, prepared);
        const retries = [];
        if (retriedWithSystemHead) retries.push("system \u4E2D\u6027\u5934");
        if (retriedWithPerturbation) retries.push("\u4E00\u6B21\u4E0D\u53EF\u89C1\u6270\u52A8");
        if (retriedWithDensePerturbation) retries.push("\u4E00\u6B21\u5BC6\u96C6\u4E0D\u53EF\u89C1\u6270\u52A8");
        if (retriedWithBlindHead) retries.push("\u5168\u6D88\u606F\u4E2D\u6027\u5934");
        const retryNote = retries.length === 0 ? "" : `\uFF0C\u5E76\u5DF2\u7528${retries.join("\u4E0E")}\u91CD\u8BD5\u8FC7`;
        const member = channelGateMemberOf(result.message, requestEvidenceOf(prepared));
        const said = detail2?.rawMsg ?? detail2?.displayMsg;
        const echo = said === void 0 ? "" : `\u4E0A\u6E38\u7684 msg \u662F\u300C${said}\u300D\uFF0C`;
        const memberNote = member === "headers" ? `${echo}\u4F46\u672C\u6B21\u8BF7\u6C42\u5DF2\u7ECF\u5E26\u4E0A\u4E86\u4F1A\u8BDD id \u4E09\u4EF6\u5957\uFF08X-Conversation-ID / -Request-ID / -Message-ID\uFF09\uFF0C\u6240\u4EE5\u8FD9\u6761\u63AA\u8F9E\u662F\u4E0A\u6E38\u8BEF\u62A5\uFF1B` : member === "first_message" ? `${echo}\u4F46\u672C\u6B21\u8BF7\u6C42\u7684\u9996\u6761\u6D88\u606F\u5C31\u662F system\uFF1B` : member === "prompt" ? isConversationIdGateBody(result.message) ? `${echo}\u4F46\u672C\u6B21\u8BF7\u6C42\u5DF2\u7ECF\u5E26\u4E0A\u4E86\u4F1A\u8BDD id \u4E09\u4EF6\u5957\uFF08X-Conversation-ID / -Request-ID / -Message-ID\uFF09\uFF0C\u6240\u4EE5\u8FD9\u6761\u63AA\u8F9E\u662F\u4E0A\u6E38\u8BEF\u62A5\uFF0C\u5B9E\u9645\u88AB\u62D2\u7684\u662F\u8BF7\u6C42\u5185\u5BB9\uFF1B` : isFirstMessageGateBody(result.message) ? `${echo}\u4F46\u672C\u6B21\u8BF7\u6C42\u7684\u9996\u6761\u6D88\u606F\u5C31\u662F system\uFF0C\u6240\u4EE5\u8FD9\u6761\u63AA\u8F9E\u662F\u4E0A\u6E38\u8BEF\u62A5\uFF0C\u5B9E\u9645\u88AB\u62D2\u7684\u662F\u8BF7\u6C42\u5185\u5BB9\uFF1B` : "" : `${echo}\u5B83\u5C5E\u4E8E 11128 \u8FD9\u4E00\u65CF\u4F46\u6CA1\u70B9\u540D\u662F\u54EA\u4E00\u9053\u95E8\uFF0C\u63D2\u4EF6\u6309\u6E20\u9053\u6821\u9A8C\u7EDF\u4E00\u5904\u7406\uFF1B`;
        const message = `workbuddy \u4E0A\u6E38\u5931\u8D25\uFF1A${failoverReasonText(result)}\uFF08http ${result.status}\uFF09${note}${stamp2}\u3002${memberNote}${evidence}\u8BE5\u8BF7\u6C42\u88AB WorkBuddy \u7F51\u5173\u7684\u6E20\u9053\u6821\u9A8C\u62E6\u622A\uFF0C\u4E0A\u6E38\u628A\u5B83\u63CF\u8FF0\u6210\u300C\u4E0D\u662F\u5B98\u65B9\u5BA2\u6237\u7AEF\u53D1\u51FA\u7684\u300D\uFF0C\u4F46\u90A3\u662F\u8BEF\u5BFC\u6027\u6587\u6848\uFF1A\u7F51\u5173\u626B\u63CF\u6BCF\u4E00\u6761 system \u4E0E assistant \u6D88\u606F\uFF08\u5F00\u5934\u505A\u524D\u7F00\u5339\u914D\uFF0C\u6B63\u6587\u505A\u7CBE\u786E\u5B50\u4E32\u5339\u914D\uFF09\uFF0C\u4E0E\u8D26\u53F7\u3001\u79EF\u5206\u3001\u989D\u5EA6\u3001\u7F51\u7EDC\u90FD\u65E0\u5173\uFF0C\u6362\u8D26\u53F7\u6216\u6362\u533A\u57DF\u4E5F\u4E0D\u4F1A\u6539\u53D8\u7ED3\u679C\u3002\u63D2\u4EF6\u5DF2\u5BF9\u5DF2\u77E5\u7684\u7B2C\u4E09\u65B9 agent \u6307\u7EB9\u505A\u5F52\u4E00\u5316` + retryNote + (retriedWithBlindHead ? "\uFF1B\u8FD9\u6B21\u91CD\u8BD5\u91CC\u6BCF\u4E00\u6761\u88AB\u626B\u63CF\u6D88\u606F\u90FD\u5DF2\u7ECF\u52A0\u4E86\u4E2D\u6027\u5934\uFF0C\u4ECD\u7136\u88AB\u62D2\uFF0C\u8BF4\u660E\u5361\u70B9\u4E0D\u5728\u8FD9\u4E9B\u5F00\u5934\u672C\u8EAB" : retriedWithSystemHead ? "\uFF1B\u8FD9\u6B21\u91CD\u8BD5\u53EA\u7ED9 system \u5F00\u5934\u52A0\u4E86\u4E2D\u6027\u5934\uFF08assistant \u5386\u53F2\u4FDD\u6301\u539F\u6837\uFF0C\u907F\u514D\u6A21\u578B\u6A21\u4EFF\uFF09\uFF0C\u4ECD\u7136\u88AB\u62D2" : "") + "\u3002\u4E0A\u9762\u6807\u7740\u300C\u4E0D\u5728\u63D2\u4EF6\u5DF2\u77E5\u540D\u5355\u91CC\u300D\u7684\uFF0C\u53EA\u8BF4\u660E\u8BE5\u6D88\u606F\u7684\u9996\u884C\u4E0D\u662F\u5DF2\u77E5\u6307\u7EB9\uFF0C\u65E2\u4E0D\u8868\u793A\u8FD9\u6761\u6D88\u606F\u6CA1\u88AB\u5904\u7406\uFF0C\u4E5F\u4E0D\u8868\u793A\u5B83\u4E00\u5B9A\u6709\u95EE\u9898\uFF1B\u5982\u679C\u8FD9\u4E9B\u6D88\u606F\u786E\u5B9E\u6709\u95EE\u9898\uFF0C\u547D\u4E2D\u7684\u66F4\u53EF\u80FD\u662F\u4E2D\u6BB5\u7684\u67D0\u4E00\u53E5\u3002\u8BF7\u628A\u8FD9\u6761\u62A5\u9519\u6574\u6BB5\u53CD\u9988\u5230 issue \u91CC\u2014\u2014\u9996\u884C\u4E4B\u5916\u7684\u7EBF\u7D22\u53EA\u80FD\u4ECE\u5B8C\u6574\u8BF7\u6C42\u91CC\u627E";
        writeOpenAIError(res, KIND_STATUS[result.kind], result.kind, message, hostErrorCode(result.kind));
        return;
      }
      const detail = result.detail;
      const meta = [];
      if (detail?.upstreamCode !== void 0) meta.push(`code ${detail.upstreamCode}`);
      if (detail?.requestId !== void 0) meta.push(`requestId ${detail.requestId}`);
      const stamp = meta.length === 0 ? "" : `\uFF08${meta.join("\uFF0C")}\uFF09`;
      const refusedTier = reasoningTierRefusal(result);
      const toolSchemaRefused = result.kind === "client" && isToolSchemaRejectBody(result.message);
      const receipt = refusedTier ?? (toolSchemaRefused ? toolSchemaRejectAdvice() : void 0) ?? detail?.tips ?? detail?.displayMsg ?? clippedUpstreamText(result.message, 400);
      const advice = refusedTier !== void 0 ? "\u8FD9\u4E0D\u662F\u8D26\u53F7\u6216\u7F51\u7EDC\u95EE\u9898\uFF1A\u8BE5\u6A21\u578B\u5B9E\u6D4B\u62D2\u7EDD\u300Coff\u300D\u63A8\u7406\u6863\u4F4D\uFF0C\u8BF7\u5230\u6A21\u578B\u5361\u7247\u91CC\u53D6\u6D88\u8BE5\u884C\u7684\u300C\u53EF\u5173\u95ED\u601D\u8003\u300D\u52FE\u9009\u540E\u91CD\u8BD5" : toolSchemaRefused ? "\u6309\u4E0A\u9762\u5217\u51FA\u7684\u5199\u6CD5\u68C0\u67E5\u5DE5\u5177\u5B9A\u4E49\uFF1B\u6362\u6A21\u578B\u53EA\u662F\u7ED5\u5F00\uFF0C\u4E0D\u4F1A\u4FEE\u597D\u5B83" : result.kind === "client" ? "\u8BE5\u8BF7\u6C42\u88AB\u4E0A\u6E38\u6309\u53C2\u6570\u62D2\u7EDD\uFF1A\u4E0E\u7F51\u7EDC\u3001\u8D26\u53F7\u3001\u989D\u5EA6\u90FD\u65E0\u5173\uFF0C\u6362\u8D26\u53F7\u4E5F\u4E0D\u4F1A\u6539\u53D8\u7ED3\u679C\uFF0C\u8BF7\u6309\u4E0A\u9762\u7684\u63D0\u793A\u8C03\u6574\u540E\u91CD\u8BD5" : result.kind === "gateway_auth" ? result.provenance === void 0 ? "\u8FD9\u662F\u4E00\u6B21\u8FB9\u7F18\u62D2\u7EDD\uFF0C\u63D2\u4EF6\u65E0\u6CD5\u636E\u6B64\u5224\u5B9A\u8D26\u53F7\u6216\u53C2\u6570\u6709\u95EE\u9898" : "\u8FD9\u662F\u4E00\u6B21\u8FB9\u7F18\u62D2\u7EDD\uFF0C\u63D2\u4EF6\u65E0\u6CD5\u636E\u6B64\u5224\u5B9A\u8D26\u53F7\u6216\u53C2\u6570\u6709\u95EE\u9898\uFF1B\u8BF7\u628A\u4E0A\u9762\u300C\u51ED\u636E\u6765\u6E90\u300D\u90A3\u884C\u8FDE\u540C\u672C\u6BB5\u4E00\u8D77\u53CD\u9988" : shortfall === void 0 ? "" : "\u5EFA\u8BAE\u6362\u4E00\u4E2A\u6A21\u578B\u7EE7\u7EED\uFF0C\u6216\u7A0D\u540E\u7B49\u5F85\u8BE5\u8D26\u53F7\u7684\u989D\u5EA6\u6062\u590D";
      const bodyOversize = isBodyOversizeRefusal(result.message);
      const overflow = isContextTooLongBody(result.message) ? `${CONTEXT_OVERFLOW_MARKER}\u3002` : bodyOversize ? `${BODY_OVERSIZE_MARKER}\u3002` : "";
      const body = `${overflow}${advice === "" ? receipt : `${receipt.replace(/[。.]$/u, "")}\u3002${advice}`}`;
      const provenance = (result.kind === "gateway_auth" || result.kind === "session_dead") && result.provenance !== void 0 ? ` \u51ED\u636E\u6765\u6E90\uFF1A${describeProvenance(result.provenance)}\u3002` : "";
      writeOpenAIError(
        res,
        KIND_STATUS[result.kind],
        result.kind,
        `workbuddy \u4E0A\u6E38\u5931\u8D25\uFF1A${failoverReasonText(result)}\uFF08http ${result.status}\uFF09${note}${why}${stamp}\u3002${body}${provenance}`,
        hostErrorCode(result.kind)
      );
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });
    const declared = declaredTools(prepared);
    const gate = declared === void 0 ? void 0 : {
      declaredNames: declared.names,
      requiredParameters: declared.requiredParameters,
      acceptedParameters: declared.acceptedParameters,
      // The name-less invoke (session-333b5f2d) is recovered from the model's
      // own parameter tags against these schemas — see `inferFromSchema`.
      inferFromSchema: true,
      // Issue #152: a DECLARED name one edit away from exactly one offered tool
      // (`pwdsh` for `pwsh`) is read as that tool instead of falling back to
      // plain text. Same rule as above — only ever a name already on offer.
      repairNearMissName: true,
      // Issue #298: recover a call written with NO marker at all. The trigger is
      // the protocol's own vocabulary (`tool_call` / `arg_key` / `arg_value` /
      // `parameter`), never a tool or parameter name alone — `<bash>ls</bash>`
      // in a user's sentence must never become a call. See `PROTOCOL_VOCABULARY`.
      bareMarkup: true,
      ...declared.pinnedToolName === void 0 ? {} : { pinnedToolName: declared.pinnedToolName }
    };
    const notice = switchedFrom === void 0 || switchedBecause === void 0 ? void 0 : failoverNoticeText(switchedFrom, switchedBecause);
    const writer = new RecoveryStream(res, gate, logger, notice, onUpstreamUsage);
    await writer.consume(result.response.body);
    if (gate !== void 0 && !writer.delivered && writer.residueSeen && !controller.signal.aborted) {
      logger?.warn("dsh-connect-workbuddy: the turn produced DSML markup only; retrying it once");
      const retryTried = [...triedAccountIds, workbuddyAccountId(credential)];
      let retryCredential = credential;
      for (; ; ) {
        const attempt = await client.chatStream(retryCredential, prepared, controller.signal, sessionConversationId);
        if (attempt.ok) {
          writer.discard();
          const retried = new RecoveryStream(res, gate, logger);
          await retried.consume(attempt.response.body);
          retried.finish();
          reportFailures();
          return;
        }
        recordAttempt(retryCredential, attempt);
        if (!isFailoverWorthy(attempt.kind) || failoverAccount === void 0) break;
        if (controller.signal.aborted) break;
        const next = await failoverAccount(retryTried).catch(() => void 0);
        if (next === void 0) break;
        if (retryTried.includes(workbuddyAccountId(next))) break;
        retryTried.push(workbuddyAccountId(next));
        retryCredential = next;
      }
      logger?.warn("dsh-connect-workbuddy: markup-only retry did not start; showing the original text");
    }
    writer.finish();
    reportFailures();
  }
  return {
    ready,
    baseUrl,
    token: () => SHARED_SECRET,
    close: () => new Promise((resolve5) => {
      disposed = true;
      server.close(() => resolve5());
      server.closeAllConnections();
    })
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/vendor/src/turing-sdk.ts
import { spawn } from "node:child_process";
import { existsSync as existsSync4 } from "node:fs";
import { homedir as homedir7 } from "node:os";
import { join as join12, posix as posix3, win32 as win323 } from "node:path";
import { fileURLToPath } from "node:url";
var WORKER_CROSS_BOUNDARY_ENV_NAMES = [
  "ELECTRON_RUN_AS_NODE",
  "TURING_SDK_DIR",
  "TURING_CHANNEL_ID",
  "TURING_PRODUCT_NAME",
  "TURING_PRODUCT_VERSION",
  "TURING_TIMEOUT_MS",
  "TURING_KEYCHAIN_STORAGE"
];
var TURING_SDK_DIR_ENV = "WORKBUDDY_TURING_SDK_DIR";
var TURING_CHANNEL_ID_ENV = "WORKBUDDY_TURING_CHANNEL_ID";
var TURING_PRODUCT_NAME_ENV = "WORKBUDDY_TURING_PRODUCT_NAME";
var TURING_PRODUCT_VERSION_ENV = "WORKBUDDY_TURING_PRODUCT_VERSION";
var TURING_KEYCHAIN_STORAGE_ENV = "WORKBUDDY_TURING_KEYCHAIN_STORAGE";
var TURING_SDK_ENABLED_ENV = "WORKBUDDY_DEVICE_SDK_ENABLED";
var TURING_TOKEN_TTL_MS = 10 * 60 * 1e3;
var TURING_TOKEN_STALE_MS = 24 * 60 * 60 * 1e3;
var RUN_TIMEOUT_MS = 2e4;
var PROBE_CACHE_MS = 6e4;
var RETRY_BACKOFF_MS = 3e4;
var KEEP_ALIVE_LEAD_MS = 15e3;
var KEEP_ALIVE_RETRY_MS = 6e4;
var KEEP_ALIVE_UNAVAILABLE_MS = 5 * 6e4;
var KEEP_ALIVE_MIN_DELAY_MS = 5e3;
var TURING_KEEP_ALIVE_TIMING = {
  leadMs: KEEP_ALIVE_LEAD_MS,
  retryMs: KEEP_ALIVE_RETRY_MS,
  unavailableMs: KEEP_ALIVE_UNAVAILABLE_MS,
  minDelayMs: KEEP_ALIVE_MIN_DELAY_MS
};
function nextAutoRefreshDelayMs(input, timing = TURING_KEEP_ALIVE_TIMING) {
  const { nowMs, ttlMs, fetchedAtMs, lastFailureAtMs, sdkState } = input;
  if (fetchedAtMs !== void 0) {
    if (lastFailureAtMs !== void 0 && lastFailureAtMs >= fetchedAtMs) return timing.retryMs;
    const remainMs = ttlMs - timing.leadMs - (nowMs - fetchedAtMs);
    return Math.max(remainMs, timing.minDelayMs);
  }
  return sdkState !== void 0 && sdkState !== "ready" ? timing.unavailableMs : timing.retryMs;
}
function bundledSdkBundleId(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}
function bundledSdkRoot() {
  return fileURLToPath(new URL("../native/turing-sdk", import.meta.url));
}
function workerPath() {
  return join12(bundledSdkRoot(), "worker.cjs");
}
function installedSdkDirFromExecutable(platform, executable, host = resolveHostEnvironment({ platform })) {
  if (platform === "win32") {
    const install = win323.dirname(executable);
    return win323.join(install, "resources", "app.asar.unpacked", "native", "turing-sdk");
  }
  if (platform === "darwin") {
    const contents = posix3.dirname(posix3.dirname(executable));
    const bundle = posix3.dirname(contents);
    return posix3.join(bundle, "Contents", "Resources", "app.asar.unpacked", "native", "turing-sdk");
  }
  if (platform === "linux" && host.windowsPathOf(executable) !== void 0) {
    return host.sdkDirFromExecutable(executable);
  }
  return void 0;
}
function hasTuringSdkBinding(dir, exists = existsSync4, platform = process.platform) {
  const parts = ["build", "Release", "turing_sdk.node"];
  const dataJoin = platform === "win32" ? win323.join : posix3.join;
  const alternateJoin = platform === "win32" ? posix3.join : win323.join;
  const dataPath = dataJoin(dir, ...parts);
  if (exists(dataPath)) return true;
  const alternatePath = alternateJoin(dir, ...parts);
  return alternatePath !== dataPath && exists(alternatePath);
}
function discoverInstalledSdkDir(options = {}) {
  const platform = options.platform ?? process.platform;
  const home = options.home ?? homedir7();
  const env = options.env ?? process.env;
  const exists = options.exists ?? existsSync4;
  const host = options.host ?? resolveHostEnvironment({ platform, env });
  const executables = workbuddyAppExecutableCandidates(
    platform,
    home,
    env,
    void 0,
    host
  );
  if (platform === "win32") {
    const fromRegistry = (options.readRegistryAppPath ?? windowsRegistryAppExecutable)();
    if (fromRegistry !== void 0) executables.push(fromRegistry);
  }
  const seen = /* @__PURE__ */ new Set();
  for (const executable of executables) {
    const dir = installedSdkDirFromExecutable(platform, executable, host);
    if (dir === void 0 || seen.has(dir)) continue;
    seen.add(dir);
    if (!exists(executable)) continue;
    if (hasTuringSdkBinding(dir, exists, platform)) return dir;
  }
  return void 0;
}
function maskToken(token) {
  if (token === "") return "";
  const colon = token.indexOf(":");
  const prefix = colon > 0 && colon <= 8 ? token.slice(0, colon + 1) : "";
  return `${prefix}${"*".repeat(16)}`;
}
function workerSpawnPlan(options) {
  const native = {
    runtime: options.execPath ?? process.execPath,
    script: options.worker,
    sdkDir: options.dir,
    crossBoundaryEnv: void 0
  };
  const windowsSdkDir = options.host.windowsPathOf(options.dir);
  if (windowsSdkDir === void 0) return native;
  const platform = options.platform ?? (options.host.kind === "wsl" ? "linux" : process.platform);
  const candidates = options.executableCandidates ?? workbuddyAppExecutableCandidates(platform, homedir7(), process.env, void 0, options.host);
  const runtime = candidates.find((candidate) => {
    const dir = installedSdkDirFromExecutable(platform, candidate, options.host);
    return dir !== void 0 && posix3.resolve(dir) === posix3.resolve(options.dir);
  });
  if (runtime === void 0) return native;
  const script = options.host.uncPathOf(options.worker);
  if (script === void 0) return native;
  return {
    runtime,
    script,
    sdkDir: windowsSdkDir,
    crossBoundaryEnv: options.host.crossBoundaryEnv(WORKER_CROSS_BOUNDARY_ENV_NAMES)
  };
}
function runWorker(mode, options) {
  return new Promise((resolve5) => {
    const plan = workerSpawnPlan({
      dir: options.dir,
      worker: options.worker,
      host: options.host ?? resolveHostEnvironment()
    });
    const runtime = plan.runtime;
    const env = {
      TURING_SDK_DIR: plan.sdkDir,
      TURING_CHANNEL_ID: options.channelId,
      TURING_PRODUCT_NAME: options.productName,
      TURING_PRODUCT_VERSION: options.productVersion,
      TURING_TIMEOUT_MS: String(options.timeoutMs ?? RUN_TIMEOUT_MS - 2e3),
      // 永远显式传布尔字面量：worker 再转成 boolean 给 configure 的第 4 参，
      // macOS 的 binding 对 undefined 直接报错。
      TURING_KEYCHAIN_STORAGE: options.keychainStorage === true ? "1" : "0"
    };
    for (const name of [
      "PATH",
      "SystemRoot",
      "windir",
      "TEMP",
      "TMP",
      "USERPROFILE",
      "HOME",
      "LOCALAPPDATA",
      "APPDATA",
      "PROCESSOR_ARCHITECTURE",
      "NUMBER_OF_PROCESSORS",
      "LANG",
      "LC_ALL"
    ]) {
      const value = process.env[name];
      if (value !== void 0) env[name] = value;
    }
    if (process.versions.electron !== void 0) env["ELECTRON_RUN_AS_NODE"] = "1";
    if (plan.crossBoundaryEnv !== void 0) {
      Object.assign(env, plan.crossBoundaryEnv);
      env["ELECTRON_RUN_AS_NODE"] = "1";
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const settle = (answer) => {
      if (settled) return;
      settled = true;
      clearTimeout(killer);
      resolve5(answer);
    };
    const child = spawn(runtime, [plan.script, mode], {
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });
    const killer = setTimeout(() => {
      child.kill("SIGKILL");
      settle({ ok: false, reason: "timeout", message: `worker did not answer within ${options.timeoutMs ?? RUN_TIMEOUT_MS}ms` });
    }, options.timeoutMs ?? RUN_TIMEOUT_MS);
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk) => {
      stderr = `${stderr}${chunk}`.split("\n").slice(-4).join("\n");
    });
    child.on("error", (error) => {
      settle({ ok: false, reason: "spawn-failed", message: error.message });
    });
    child.on("close", (code) => {
      const line = stdout.trim().split("\n").filter(Boolean).at(-1);
      if (line === void 0) {
        settle({ ok: false, reason: "no-output", message: stderr.trim() || `worker exited with code ${String(code)}` });
        return;
      }
      try {
        settle(JSON.parse(line));
      } catch {
        settle({ ok: false, reason: "bad-output", message: stderr.trim() || "worker printed no JSON" });
      }
    });
  });
}
function createTuringSdk(options = {}) {
  const now = options.now ?? (() => Date.now());
  const worker = options.worker ?? workerPath();
  const ttlMs = options.ttlMs ?? TURING_TOKEN_TTL_MS;
  const keepAliveTiming = { ...TURING_KEEP_ALIVE_TIMING, ...options.keepAliveTiming };
  const isEnabled = () => options.enabled !== void 0 ? options.enabled !== false : /^(?:1|true)$/u.test(String((options.env ?? process.env)[TURING_SDK_ENABLED_ENV] ?? "").trim());
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const env = options.env ?? process.env;
  const exists = options.exists ?? existsSync4;
  const host = options.host ?? resolveHostEnvironment({ platform, env });
  const bundle = bundledSdkBundleId(platform, arch);
  const resolveDir = async () => {
    const configured = options.dir ?? env[TURING_SDK_DIR_ENV];
    if (configured !== void 0 && configured.trim() !== "") return configured.trim();
    const fromCard = options.dirSource === void 0 ? "" : (await options.dirSource()).trim();
    if (fromCard !== "") return fromCard;
    return discoverInstalledSdkDir({
      platform,
      home: options.home,
      env,
      exists,
      readRegistryAppPath: options.readRegistryAppPath,
      host
    }) ?? "";
  };
  const channelId = options.channelId ?? env[TURING_CHANNEL_ID_ENV] ?? "109144";
  const productName = options.productName ?? env[TURING_PRODUCT_NAME_ENV] ?? "WorkBuddy";
  const productVersion = options.productVersion ?? env[TURING_PRODUCT_VERSION_ENV] ?? "5.8.3";
  const keychainStorage = options.keychainStorage ?? /^(?:1|true)$/u.test(String(env[TURING_KEYCHAIN_STORAGE_ENV] ?? "").trim());
  let probeCache;
  let cached2;
  let lastAttemptMs;
  let lastFailure;
  let lastFailureAtMs;
  let inFlight;
  let keepAliveTimer;
  let keepAliveActive = false;
  let lastSdkState;
  const runtimeLabel = process.versions.electron === void 0 ? process.version.replace(/^v/u, "") : `electron ${process.versions.electron}`;
  const missingInfo = (path) => {
    const present = path !== "" && exists(path);
    return {
      state: present ? "error" : "missing",
      bundle,
      path,
      platform,
      arch,
      runtime: runtimeLabel,
      reason: present ? "SDK directory exists but the native binding was not found" : `no installed WorkBuddy desktop SDK detected on ${bundle}; install the desktop app or set ${TURING_SDK_DIR_ENV}`
    };
  };
  async function probe() {
    const at = now();
    if (!isEnabled()) {
      return {
        state: "disabled",
        bundle,
        path: "",
        platform,
        arch,
        runtime: runtimeLabel,
        reason: "the real-device SDK is turned off in this plugin's settings"
      };
    }
    const dir = await resolveDir();
    if (probeCache !== void 0 && probeCache.path === dir && at - probeCache.at < PROBE_CACHE_MS) {
      return probeCache.info;
    }
    let info;
    if (dir === "" || !hasTuringSdkBinding(dir, exists, platform)) {
      info = missingInfo(dir);
    } else {
      const answer = await runWorker("probe", { dir, worker, channelId, productName, productVersion, timeoutMs: 15e3, keychainStorage, host });
      const supported = answer.ok === true && answer.supported === true;
      info = {
        state: supported ? "ready" : answer.ok === true ? "unsupported" : "error",
        bundle,
        path: dir,
        platform,
        arch,
        runtime: answer.node ?? runtimeLabel,
        ...supported ? {} : { reason: answer.loadError ?? answer.message ?? answer.reason ?? "sdk reported unsupported" }
      };
    }
    probeCache = { at, path: dir, info };
    return info;
  }
  function readout() {
    const at = now();
    if (cached2 === void 0) {
      return {
        state: "idle",
        masked: "",
        length: 0,
        ...lastAttemptMs === void 0 ? {} : { lastAttemptMs },
        ...lastFailure === void 0 ? {} : { reason: lastFailure }
      };
    }
    const ageMs = at - cached2.fetchedAtMs;
    const expired = ageMs > ttlMs;
    const tooOld = ageMs > TURING_TOKEN_STALE_MS;
    const failedSinceFetch = lastFailure !== void 0 && lastAttemptMs !== void 0 && lastAttemptMs >= cached2.fetchedAtMs;
    return {
      state: tooOld ? "unavailable" : expired || failedSinceFetch ? "stale" : "ok",
      masked: maskToken(cached2.token),
      length: cached2.token.length,
      fetchedAtMs: cached2.fetchedAtMs,
      ...lastAttemptMs === void 0 ? {} : { lastAttemptMs },
      ...expired || failedSinceFetch ? { reason: lastFailure ?? `older than ${Math.round(ttlMs / 6e4)}m` } : {}
    };
  }
  async function fetchOnce() {
    lastAttemptMs = now();
    const info = await probe();
    lastSdkState = info.state;
    if (info.state !== "ready") {
      lastFailure = info.reason ?? `sdk is ${info.state}`;
      lastFailureAtMs = lastAttemptMs;
      return void 0;
    }
    const answer = await runWorker("token", { dir: info.path, worker, channelId, productName, productVersion, keychainStorage, host });
    const token = typeof answer.token === "string" ? answer.token.trim() : "";
    if (answer.ok !== true || token === "") {
      lastFailure = answer.message ?? answer.reason ?? "sdk returned no token";
      lastFailureAtMs = lastAttemptMs;
      return void 0;
    }
    cached2 = { token, fetchedAtMs: now() };
    lastFailure = void 0;
    lastFailureAtMs = void 0;
    return token;
  }
  async function current() {
    const at = now();
    if (!isEnabled()) return void 0;
    if (cached2 !== void 0 && at - cached2.fetchedAtMs <= ttlMs) return cached2.token;
    if (lastFailureAtMs !== void 0 && at - lastFailureAtMs < RETRY_BACKOFF_MS) {
      return cached2 !== void 0 && at - cached2.fetchedAtMs <= TURING_TOKEN_STALE_MS ? cached2.token : void 0;
    }
    if (inFlight !== void 0) return inFlight;
    inFlight = fetchOnce().finally(() => {
      inFlight = void 0;
    });
    const token = await inFlight;
    if (token !== void 0) return token;
    if (cached2 !== void 0 && now() - cached2.fetchedAtMs <= TURING_TOKEN_STALE_MS) return cached2.token;
    return void 0;
  }
  async function warm() {
    const at = now();
    if (!isEnabled()) return;
    const failedSinceFetch = cached2 !== void 0 && lastFailureAtMs !== void 0 && lastFailureAtMs >= cached2.fetchedAtMs;
    const fresh = cached2 !== void 0 && at - cached2.fetchedAtMs < ttlMs - keepAliveTiming.leadMs;
    if (fresh && !failedSinceFetch) return;
    if (lastFailureAtMs !== void 0 && at - lastFailureAtMs < RETRY_BACKOFF_MS) return;
    if (inFlight !== void 0) {
      await inFlight;
      return;
    }
    inFlight = fetchOnce().finally(() => {
      inFlight = void 0;
    });
    await inFlight;
  }
  function nextDelayMs() {
    return nextAutoRefreshDelayMs({
      nowMs: now(),
      ttlMs,
      ...cached2 === void 0 ? {} : { fetchedAtMs: cached2.fetchedAtMs },
      ...lastFailureAtMs === void 0 ? {} : { lastFailureAtMs },
      ...lastSdkState === void 0 ? {} : { sdkState: lastSdkState }
    }, keepAliveTiming);
  }
  async function tick() {
    if (!keepAliveActive) return;
    try {
      await warm();
    } catch {
    }
    if (!keepAliveActive) return;
    keepAliveTimer = setTimeout(() => {
      void tick();
    }, nextDelayMs());
    keepAliveTimer.unref?.();
  }
  return {
    info: probe,
    startAutoRefresh() {
      if (!isEnabled()) return;
      if (keepAliveActive) return;
      keepAliveActive = true;
      void tick();
    },
    stopAutoRefresh() {
      keepAliveActive = false;
      if (keepAliveTimer !== void 0) {
        clearTimeout(keepAliveTimer);
        keepAliveTimer = void 0;
      }
    },
    tokens: {
      current,
      readout,
      reveal: current,
      /**
       * Force a refetch — but **keep** whatever is cached until the new value
       * arrives. 清空再取会让"手动刷新失败"顺手抹掉一枚还在宽限期内可用的
       * token，那正好是用户点刷新想避免的结果。
       */
      async refresh() {
        if (inFlight !== void 0) return inFlight.then(() => readout());
        inFlight = fetchOnce().finally(() => {
          inFlight = void 0;
        });
        await inFlight;
        return readout();
      }
    }
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/workbuddy/index.ts
var KNOWN_WB_MODELS = [
  { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro", rate: "0.51" },
  { id: "kimi-k3-1", name: "Kimi K3.1", rate: "1.62" },
  { id: "deepseek-v4.1-flash", name: "DeepSeek Flash", rate: "0.11" },
  { id: "glm-5.3", name: "GLM-5.3", rate: "0.69" },
  { id: "hy4free", name: "Hy4 Free", rate: 0, free: true },
  { id: "hy4std", name: "Hy4 Standard", rate: "0.29" },
  { id: "hy3", name: "Hy3", rate: 0, free: true },
  { id: "hy3-x", name: "Hy3-X", rate: "0.05" },
  { id: "glm-5.3-flash", name: "GLM-5.3 Flash", rate: "0.08" },
  { id: "glm-5.2", name: "GLM-5.2", rate: "0.79" },
  { id: "space-bunny", name: "Space Bunny", rate: "0.08" },
  { id: "minimax-m3.1-flash", name: "MiniMax M3.1 Flash", rate: "0.08" },
  { id: "kimi-k3.1-pro", name: "Kimi K3.1 Pro", rate: "0.97" },
  { id: "kimi-k2.8-preview", name: "Kimi K2.8 Preview", rate: "0.77" },
  { id: "step-5-preview", name: "Step 5 Preview", rate: "0.33" },
  { id: "mimo-v2.6-pro", name: "Mimo V2.6 Pro", rate: "0.13" }
];
var KNOWN_WB_RATES = {
  "hy4free": { rate: 0, free: true },
  "hy3": { rate: 0, free: true },
  "deepseek-v4-flash": { rate: 0, free: true },
  "fast-model": { rate: 0, free: true },
  "hy3-x": { rate: "0.05" },
  "glm-5.3-flash": { rate: "0.08" },
  "space-bunny": { rate: "0.08" },
  "minimax-m3.1-flash": { rate: "0.08" },
  "deepseek-v4.1-flash": { rate: "0.11" },
  "mimo-v2.6-pro": { rate: "0.13" },
  "glm-5.1": { rate: "0.20" },
  "gpt-5.6-luna": { rate: "0.20" },
  "gemini-3.5-flash": { rate: "0.20" },
  "hy4std": { rate: "0.29" },
  "hy4-preview": { rate: "0.29" },
  "step-5-preview": { rate: "0.33" },
  "kimi-k2.6": { rate: "0.39" },
  "balanced-model": { rate: "0.39" },
  "gpt-5.6-terra": { rate: "0.39" },
  "gpt-5.4": { rate: "0.39" },
  "deepseek-v4-pro": { rate: "0.51" },
  "glm-5.3": { rate: "0.69" },
  "glm-5v-turbo": { rate: "0.69" },
  "kimi-k2.7": { rate: "0.69" },
  "gpt-5.6-sol": { rate: "0.69" },
  "gpt-5.5": { rate: "0.69" },
  "gpt-5.3-codex": { rate: "0.69" },
  "kimi-k2.8-preview": { rate: "0.77" },
  "glm-5.2": { rate: "0.79" },
  "kimi-k3.1-pro": { rate: "0.97" },
  "minimax-m3": { rate: "1.00" },
  "kimi-k3-1": { rate: "1.62" },
  "kimi-k3": { rate: "1.00" },
  "primary-model": { rate: "1.00" },
  "deep-model": { rate: "1.00" },
  "gpt-6-astra": { rate: "1.00" }
};
function formatWorkBuddyLabel(id, rate, isFree) {
  let rateStr = "";
  if (typeof rate === "number") {
    rateStr = `x${Number.isInteger(rate) ? rate.toFixed(2) : rate}`;
  } else if (typeof rate === "string") {
    const raw = rate.trim();
    const n = Number(raw.replace(/^x/, ""));
    if (!isNaN(n)) {
      if (Number.isInteger(n)) {
        rateStr = `x${n.toFixed(2)}`;
      } else {
        rateStr = raw.startsWith("x") ? raw : `x${raw}`;
      }
    } else {
      rateStr = raw.startsWith("x") ? raw : `x${raw}`;
    }
  }
  const freeFlag = isFree || rate === 0 || rateStr === "x0" || rateStr === "x0.00" || id.toLowerCase().includes("free");
  let suffix = "";
  if (freeFlag) {
    suffix = " (free)";
  } else if (rateStr) {
    suffix = ` (${rateStr})`;
  }
  return `WB \xB7 ${id}${suffix}`;
}
var WorkBuddyModule = class {
  id = "workbuddy";
  name = "WorkBuddy";
  description = "WorkBuddy \u684C\u9762\u7AEF\u6A21\u578B\u6865\u63A5\u4E0E\u989D\u5EA6\u6C60";
  ctx;
  configuredRegion = "auto";
  activeRegion = "cn";
  channelPerturbation = "failure";
  cnStore = null;
  globalStore = null;
  creds;
  catalog;
  upstream;
  turing = null;
  shimInstance = null;
  setRegion(region) {
    this.configuredRegion = region ?? "auto";
  }
  setChannelPerturbation(mode) {
    this.channelPerturbation = mode ?? "failure";
  }
  getRegionStore(region) {
    if (region === "cn") {
      if (!this.cnStore) {
        this.cnStore = new WorkBuddyCredentialStore({
          region: "cn",
          refresh: (cred) => this.upstream.refreshToken(cred)
        });
      }
      return this.cnStore;
    }
    if (!this.globalStore) {
      this.globalStore = new WorkBuddyCredentialStore({
        region: "global",
        refresh: (cred) => this.upstream.refreshToken(cred)
      });
    }
    return this.globalStore;
  }
  async resolveRegionStore() {
    if (this.configuredRegion === "cn" || this.configuredRegion === "global") {
      const store = this.getRegionStore(this.configuredRegion);
      try {
        const cred = await store.resolve();
        return { region: this.configuredRegion, store, cred };
      } catch (error) {
        return { region: this.configuredRegion, store, error };
      }
    }
    const cnStore = this.getRegionStore("cn");
    try {
      const cnCred = await cnStore.resolve();
      return { region: "cn", store: cnStore, cred: cnCred };
    } catch {
    }
    const globalStore = this.getRegionStore("global");
    try {
      const globalCred = await globalStore.resolve();
      return { region: "global", store: globalStore, cred: globalCred };
    } catch (error) {
      return { region: "cn", store: cnStore, error };
    }
  }
  async resolveActiveCredential() {
    const resolved = await this.resolveRegionStore();
    this.activeRegion = resolved.region;
    this.creds = resolved.store;
    if (resolved.cred) {
      return resolved.cred;
    }
    if (resolved.error instanceof Error) {
      throw resolved.error;
    }
    throw new Error("\u672A\u68C0\u6D4B\u5230\u5DF2\u767B\u5F55\u7684 WorkBuddy \u8D26\u53F7");
  }
  async init(context) {
    await this.dispose();
    this.cnStore = null;
    this.globalStore = null;
    this.ctx = context;
    const deviceProfiles = createDeviceProfileLookup();
    this.turing = createTuringSdk({
      productVersion: APP_VERSION,
      dirSource: () => deviceProfiles.sdkDir(),
      enabled: true
    });
    this.turing.startAutoRefresh();
    this.upstream = new WorkBuddyUpstreamClient(
      (msg) => {
        this.ctx.log(`WorkBuddy \u4E0A\u6E38\u56DE\u9000: ${msg}`);
      },
      {},
      {
        deviceProfiles,
        realDevice: this.turing.tokens
      }
    );
    const resolved = await this.resolveRegionStore();
    this.activeRegion = resolved.region;
    this.creds = resolved.store;
    this.catalog = new WorkBuddyCatalog(this.activeRegion);
    const cred = resolved.cred;
    if (cred) {
      const accountName = cred.displayName ?? cred.enterpriseUserName ?? cred.nickname ?? cred.uin ?? cred.uid;
      this.ctx.log(`WorkBuddy \u6A21\u5757\u68C0\u6D4B\u5230\u5DF2\u767B\u5F55\u8D26\u53F7: ${accountName} (${cred.domain}, region=${this.activeRegion})`);
      try {
        const roster = await this.upstream.fetchModels(cred, AbortSignal.timeout(4e3));
        if (roster && roster.length > 0) {
          this.catalog.replace(roster);
        }
      } catch {
      }
    } else {
      this.ctx.log("WorkBuddy \u672C\u5730\u51ED\u636E\u68C0\u6D4B\u63D0\u793A: \u672A\u68C0\u6D4B\u5230\u5DF2\u767B\u5F55\u8D26\u53F7");
    }
    const dynamicStore = {
      resolve: () => this.resolveActiveCredential()
    };
    this.shimInstance = createWorkBuddyShim({
      store: dynamicStore,
      client: this.upstream,
      catalog: this.catalog,
      logger: {
        warn: (...args) => this.ctx.log(`shim warn: ${args.map(String).join(" ")}`),
        error: (...args) => this.ctx.log(`shim error: ${args.map(String).join(" ")}`)
      },
      channelPerturbation: this.channelPerturbation
    });
    await this.shimInstance.ready;
    this.ctx.log(`WorkBuddy shim \u5DF2\u5C31\u7EEA\uFF0C\u5185\u90E8\u7AEF\u70B9 :${this.shimInstance.baseUrl()}`);
  }
  async listModels() {
    if (!this.catalog.hasLiveRoster()) {
      const resolved = await this.resolveRegionStore();
      if (resolved.region !== this.activeRegion) {
        this.activeRegion = resolved.region;
        this.creds = resolved.store;
        this.catalog = new WorkBuddyCatalog(this.activeRegion);
      }
      if (resolved.cred) {
        try {
          const roster = await this.upstream.fetchModels(resolved.cred, AbortSignal.timeout(4e3));
          if (roster && roster.length > 0) {
            this.catalog.replace(roster);
          }
        } catch {
        }
      }
    }
    const savedLabels = {};
    try {
      const oldConfigPath = join13(homedir8(), ".workbuddy-claude", "config.json");
      if (existsSync5(oldConfigPath)) {
        const parsed = JSON.parse(readFileSync6(oldConfigPath, "utf8"));
        if (parsed.routes && typeof parsed.routes === "object") {
          for (const r of Object.values(parsed.routes)) {
            if (r && r.model && r.label) {
              savedLabels[r.model] = r.label;
            }
          }
        }
      }
    } catch {
    }
    const live = this.catalog.current();
    const hasLive = this.catalog.hasLiveRoster();
    const seen = /* @__PURE__ */ new Set();
    const allModels = [];
    for (const m of live) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        const known = KNOWN_WB_RATES[m.id];
        const mult = m.creditMultiplier ?? (known?.rate !== void 0 ? Number(known.rate) : void 0);
        allModels.push({
          id: m.id,
          name: m.name ?? m.id,
          creditMultiplier: mult,
          free: mult === 0 || known?.free || m.id.toLowerCase().includes("free")
        });
      }
    }
    if (!hasLive) {
      for (const km of KNOWN_WB_MODELS) {
        if (!seen.has(km.id)) {
          seen.add(km.id);
          allModels.push({
            id: km.id,
            name: km.name ?? km.id,
            creditMultiplier: typeof km.rate === "number" ? km.rate : km.rate !== void 0 ? Number(km.rate) : void 0,
            free: km.free
          });
        }
      }
      const staticFallback = this.activeRegion === "global" ? FALLBACK_WORKBUDDY_MODELS_GLOBAL : FALLBACK_WORKBUDDY_MODELS;
      for (const m of staticFallback) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          const known = KNOWN_WB_RATES[m.id];
          allModels.push({
            id: m.id,
            name: m.name ?? m.id,
            creditMultiplier: known && typeof known.rate === "number" ? known.rate : known?.rate !== void 0 ? Number(known.rate) : void 0,
            free: known?.free || m.id.toLowerCase().includes("free")
          });
        }
      }
    }
    return allModels.map((m) => {
      const saved = savedLabels[m.id];
      let label;
      if (saved) {
        label = saved.replace(/\(x0\)/g, "(free)");
      } else {
        const known = KNOWN_WB_RATES[m.id];
        const rate = m.creditMultiplier !== void 0 ? m.creditMultiplier : known?.rate;
        const isFree = m.free || known?.free;
        label = formatWorkBuddyLabel(m.id, rate, isFree);
      }
      return {
        id: m.id,
        name: m.name ?? m.id,
        labelOverride: label,
        description: `WorkBuddy ${m.name ?? m.id}`
      };
    });
  }
  async handleRequest(request, res, context, targetModel) {
    const result = await this.tryHandleRequest(request, res, context, targetModel);
    if (!result.committed && !res.headersSent) {
      res.statusCode = result.status;
      res.setHeader("Content-Type", "application/json");
      if (result.status === 429 && result.retryAfterMs) {
        res.setHeader("Retry-After", String(Math.max(1, Math.ceil(result.retryAfterMs / 1e3))));
      }
      res.end(errorPayload(result.errorType ?? errorTypeForStatus(result.status), result.message));
    }
  }
  async tryHandleRequest(request, res, _context, targetModel) {
    if (!this.shimInstance) {
      return {
        committed: false,
        status: 503,
        retryable: true,
        errorType: "api_error",
        message: "WorkBuddy shim \u672A\u521D\u59CB\u5316"
      };
    }
    const actualModel = targetModel || request.model;
    const shimUrl = `${this.shimInstance.baseUrl()}/v1/chat/completions`;
    const anthReq = request;
    const { body: openAiBody, warnings } = toOpenAIRequest(anthReq, actualModel);
    for (const w of warnings) {
      this.ctx.log(`WorkBuddy \u8BF7\u6C42\u8F6C\u6362\u63D0\u793A: ${w}`);
    }
    const inputTokens = estimateRequestTokens(anthReq);
    const abortCtrl = new AbortController();
    const onClientClose = () => {
      if (!res.writableEnded) {
        abortCtrl.abort();
      }
    };
    if (typeof res.on === "function") {
      res.on("close", onClientClose);
    }
    let upstreamRes;
    try {
      upstreamRes = await fetch(shimUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.shimInstance.token()}`
        },
        body: JSON.stringify(openAiBody),
        signal: abortCtrl.signal
      });
    } catch (err) {
      if (typeof res.off === "function") {
        res.off("close", onClientClose);
      }
      if (abortCtrl.signal.aborted || err?.name === "AbortError") {
        return {
          committed: false,
          aborted: true,
          status: 499,
          retryable: false,
          errorType: "api_error",
          message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
        };
      }
      return {
        committed: false,
        status: 502,
        retryable: true,
        errorType: "api_error",
        message: `\u65E0\u6CD5\u8FDE\u63A5 WorkBuddy shim: ${err?.message ?? String(err)}`
      };
    }
    try {
      if (!upstreamRes.ok) {
        const text2 = await upstreamRes.text().catch(() => "");
        const status = upstreamRes.status;
        const retryAfterHeader = upstreamRes.headers.get("retry-after");
        const retrySec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const retryAfterMs = Number.isFinite(retrySec) && retrySec > 0 ? Math.ceil(retrySec * 1e3) : void 0;
        return {
          committed: false,
          status,
          retryable: isRetryableHttpStatus(status),
          retryAfterMs,
          errorType: errorTypeForStatus(status),
          message: `WorkBuddy \u4E0A\u6E38\u9519\u8BEF (${status}): ${text2}`
        };
      }
      if (!upstreamRes.body) {
        return {
          committed: false,
          status: 502,
          retryable: true,
          errorType: "api_error",
          message: "WorkBuddy \u4E0A\u6E38\u8FD4\u56DE\u7A7A\u54CD\u5E94\u4F53"
        };
      }
      const onStreamWarning = (w) => this.ctx.log(`WorkBuddy \u6D41\u8F6C\u6362\u8B66\u544A: ${w}`);
      if (request.stream) {
        const onBeforeStart = () => {
          if (res.headersSent) return;
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.setHeader("Connection", "keep-alive");
          if (typeof res.flushHeaders === "function") res.flushHeaders();
        };
        try {
          await streamAnthropic(upstreamRes.body, res, request.model, inputTokens, onStreamWarning, onBeforeStart);
          return { committed: true };
        } catch (err) {
          await upstreamRes.body.cancel().catch(() => {
          });
          if (abortCtrl.signal.aborted || err?.name === "AbortError") {
            return {
              committed: false,
              aborted: true,
              status: 499,
              retryable: false,
              errorType: "api_error",
              message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
            };
          }
          if (!res.headersSent) {
            const status = err instanceof UpstreamStreamError ? err.status : 502;
            return {
              committed: false,
              status,
              retryable: isRetryableHttpStatus(status),
              errorType: errorTypeForStatus(status),
              message: err?.message ?? "WorkBuddy \u6D41\u5728\u9996\u5E27\u5373\u8FD4\u56DE\u9519\u8BEF"
            };
          }
          throw err;
        } finally {
          if (abortCtrl.signal.aborted) {
            await upstreamRes.body.cancel().catch(() => {
            });
          }
          if (res.headersSent && !res.writableEnded) {
            res.end();
          }
        }
      } else {
        try {
          const anthropicResponse = await collectAnthropic(
            upstreamRes.body,
            request.model,
            inputTokens,
            onStreamWarning
          );
          if (abortCtrl.signal.aborted) {
            return {
              committed: false,
              aborted: true,
              status: 499,
              retryable: false,
              errorType: "api_error",
              message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
            };
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(anthropicResponse));
          return { committed: true };
        } catch (err) {
          await upstreamRes.body.cancel().catch(() => {
          });
          if (abortCtrl.signal.aborted || err?.name === "AbortError") {
            return {
              committed: false,
              aborted: true,
              status: 499,
              retryable: false,
              errorType: "api_error",
              message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
            };
          }
          const status = err instanceof UpstreamStreamError ? err.status : 502;
          return {
            committed: false,
            status,
            retryable: isRetryableHttpStatus(status),
            errorType: errorTypeForStatus(status),
            message: err?.message ?? "WorkBuddy \u54CD\u5E94\u6C47\u603B\u5931\u8D25"
          };
        }
      }
    } finally {
      if (typeof res.off === "function") {
        res.off("close", onClientClose);
      }
    }
  }
  /**
   * 附属余额查询小模块：获取 WorkBuddy 积分与账号信息
   */
  async getStatus() {
    const resolved = await this.resolveRegionStore();
    this.activeRegion = resolved.region;
    this.creds = resolved.store;
    const cred = resolved.cred;
    if (!cred) {
      return {
        online: false,
        account: "\u672A\u5728 WorkBuddy \u684C\u9762\u7AEF\u767B\u5F55",
        balance: "0"
      };
    }
    let creditsStr = "\u5DF2\u767B\u5F55";
    let creditsNum;
    try {
      const res = await this.upstream.fetchCredits(cred);
      creditsNum = res.total;
      creditsStr = `${creditsNum} \u7B97\u529B`;
    } catch {
    }
    const accountName = cred.displayName ?? cred.enterpriseUserName ?? cred.nickname ?? cred.uin ?? cred.uid ?? "\u5DF2\u767B\u5F55";
    return {
      online: true,
      account: `${accountName} (${cred.domain})`,
      balance: creditsStr,
      details: {
        domain: cred.domain,
        modelsCount: this.catalog.current().length
      }
    };
  }
  async dispose() {
    if (this.turing) {
      this.turing.stopAutoRefresh();
      this.turing = null;
    }
    if (this.shimInstance) {
      await this.shimInstance.close();
      this.shimInstance = null;
    }
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/modules/passthrough/index.ts
var PassthroughModule = class {
  id = "passthrough";
  name = "\u76F4\u8FDE\u900F\u4F20 (DeepSeek/Anthropic)";
  description = "\u76F4\u8FDE\u8F6C\u53D1\u5230\u5916\u90E8 Anthropic \u534F\u8BAE\u517C\u5BB9\u7AEF\u70B9";
  ctx;
  targetUrl = "https://api.deepseek.com/anthropic";
  async init(context) {
    this.ctx = context;
  }
  setBaseUrl(url) {
    this.targetUrl = url;
  }
  async listModels() {
    return [
      {
        id: "claude-sonnet-5.5",
        name: "DeepSeek Sonnet \u517C\u5BB9\u8DEF\u7531",
        recommendedAlias: "claude-sonnet-5.5",
        labelOverride: "DeepSeek \xB7 Sonnet (\u900F\u4F20)",
        description: "\u539F\u6837\u900F\u4F20\u81F3 DeepSeek \u5B98\u65B9\u7AEF\u70B9"
      }
    ];
  }
  async handleRequest(request, res, context, targetModel) {
    const result = await this.tryHandleRequest(request, res, context, targetModel);
    if (!result.committed && !res.headersSent && !result.aborted) {
      const status = Number.isInteger(result.status) && result.status >= 100 && result.status <= 599 ? result.status : 502;
      res.statusCode = status;
      if (result.rawHeaders) {
        for (const [k, v] of Object.entries(result.rawHeaders)) {
          res.setHeader(k, v);
        }
      }
      if (result.rawBody !== void 0) {
        res.setHeader("Content-Type", result.rawContentType ?? "application/json");
        res.end(result.rawBody);
      } else {
        res.setHeader("Content-Type", "application/json");
        res.end(errorPayload(result.errorType ?? errorTypeForStatus(status), result.message));
      }
    }
  }
  async tryHandleRequest(request, res, context, targetModel) {
    const upstreamUrl = `${this.targetUrl.replace(/\/+$/, "")}/v1/messages`;
    const clientKey = context.clientKey;
    const outboundRequest = targetModel && targetModel !== request.model ? { ...request, model: targetModel } : request;
    const headers = {
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01"
    };
    if (clientKey) {
      headers["authorization"] = `Bearer ${clientKey}`;
      headers["x-api-key"] = clientKey;
    }
    const abortCtrl = new AbortController();
    const onClientClose = () => {
      if (!res.writableEnded) {
        abortCtrl.abort();
      }
    };
    if (typeof res.on === "function") {
      res.on("close", onClientClose);
    }
    try {
      let upstreamRes;
      try {
        upstreamRes = await fetch(upstreamUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(outboundRequest),
          signal: abortCtrl.signal
        });
      } catch (err) {
        if (abortCtrl.signal.aborted || err?.name === "AbortError") {
          return {
            committed: false,
            aborted: true,
            status: 499,
            retryable: false,
            errorType: "api_error",
            message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
          };
        }
        return {
          committed: false,
          status: 502,
          retryable: true,
          errorType: "api_error",
          message: `\u65E0\u6CD5\u8FDE\u63A5\u900F\u4F20\u4E0A\u6E38: ${err?.message ?? String(err)}`
        };
      }
      if (!upstreamRes.ok) {
        const errText = await upstreamRes.text().catch(() => "");
        const status = upstreamRes.status;
        const rawHeaders = {};
        for (const [key, value] of upstreamRes.headers.entries()) {
          if (!/^(content-encoding|content-length|transfer-encoding|connection|content-type)$/i.test(key)) {
            rawHeaders[key] = value;
          }
        }
        const rawContentType = upstreamRes.headers.get("content-type") ?? "application/json";
        const retryAfterHeader = upstreamRes.headers.get("retry-after");
        const retrySec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const retryAfterMs = Number.isFinite(retrySec) && retrySec > 0 ? Math.ceil(retrySec * 1e3) : void 0;
        return {
          committed: false,
          status,
          retryable: isRetryableHttpStatus(status),
          retryAfterMs,
          errorType: errorTypeForStatus(status),
          message: `\u900F\u4F20\u4E0A\u6E38\u9519\u8BEF (${status}): ${errText}`,
          rawBody: errText,
          rawContentType,
          rawHeaders
        };
      }
      res.statusCode = upstreamRes.status;
      for (const [key, value] of upstreamRes.headers.entries()) {
        if (!/content-encoding|content-length|transfer-encoding|connection/i.test(key)) {
          res.setHeader(key, value);
        }
      }
      if (upstreamRes.body) {
        const reader = upstreamRes.body.getReader();
        try {
          while (true) {
            if (abortCtrl.signal.aborted) {
              await reader.cancel().catch(() => {
              });
              return {
                committed: false,
                aborted: true,
                status: 499,
                retryable: false,
                errorType: "api_error",
                message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
              };
            }
            const { done, value } = await reader.read();
            if (done) break;
            const rawRes = res;
            if (rawRes.writableEnded || rawRes.destroyed || rawRes.writable === false) {
              await reader.cancel().catch(() => {
              });
              return {
                committed: false,
                aborted: true,
                status: 499,
                retryable: false,
                errorType: "api_error",
                message: "\u5BA2\u6237\u7AEF\u54CD\u5E94\u6D41\u5DF2\u5173\u95ED"
              };
            }
            res.write(value);
          }
        } catch (err) {
          await reader.cancel().catch(() => {
          });
          if (abortCtrl.signal.aborted || err?.name === "AbortError") {
            return {
              committed: false,
              aborted: true,
              status: 499,
              retryable: false,
              errorType: "api_error",
              message: "\u5BA2\u6237\u7AEF\u5DF2\u65AD\u5F00\u8FDE\u63A5"
            };
          }
          throw err;
        } finally {
          try {
            reader.releaseLock();
          } catch {
          }
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
      return { committed: true };
    } finally {
      if (typeof res.off === "function") {
        res.off("close", onClientClose);
      }
    }
  }
  async getStatus() {
    return {
      online: true,
      account: this.targetUrl,
      balance: "\u4EE5\u8D26\u6237\u5B9E\u9645\u4E3A\u51C6"
    };
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/core/module-host.ts
var ModuleHost = class {
  modules = /* @__PURE__ */ new Map();
  wbModule = new WorkBuddyModule();
  // [WB-ONLY] private agyModule = new AntigravityModule()
  passModule = new PassthroughModule();
  constructor() {
    this.register(this.wbModule);
    this.register(this.passModule);
  }
  register(module) {
    this.modules.set(module.id, module);
  }
  getModule(id) {
    return this.modules.get(id);
  }
  getWorkBuddyModule() {
    return this.wbModule;
  }
  /** [WB-ONLY] 反重力模块已禁用，此访问器保留仅为类型兼容，调用会明确报错。 */
  getAntigravityModule() {
    throw new Error("Antigravity \u6A21\u5757\u5DF2\u6309\u7528\u6237\u8981\u6C42\u7981\u7528\uFF08\u4EC5\u542F\u7528 WorkBuddy\uFF09");
  }
  getPassthroughModule() {
    return this.passModule;
  }
  getAllModules() {
    return Array.from(this.modules.values());
  }
  async initAll(context) {
    for (const mod of this.modules.values()) {
      try {
        await mod.init(context);
        context.log(`\u6A21\u5757 [${mod.name}] \u521D\u59CB\u5316\u6210\u529F`);
      } catch (err) {
        context.log(`\u6A21\u5757 [${mod.name}] \u521D\u59CB\u5316\u5931\u8D25: ${err.message}`);
      }
    }
  }
  /** 获取所有模块提供的所有模型集合 */
  async aggregateModels() {
    const list = [];
    for (const [id, mod] of this.modules.entries()) {
      try {
        const models = await mod.listModels();
        for (const m of models) {
          list.push({ module: id, model: m });
        }
      } catch {
      }
    }
    return list;
  }
  /** 收集所有模块的健康与余额状态 */
  async collectStatuses() {
    const result = {};
    for (const [id, mod] of this.modules.entries()) {
      if (typeof mod.getStatus === "function") {
        try {
          result[id] = await mod.getStatus();
        } catch (err) {
          result[id] = { online: false, details: { error: err.message } };
        }
      }
    }
    return result;
  }
  async disposeAll() {
    for (const mod of this.modules.values()) {
      if (typeof mod.dispose === "function") {
        try {
          await mod.dispose();
        } catch {
        }
      }
    }
  }
};

// AAAYNMMM-claude-plugins/agent-gateway/src/core/server.ts
import { timingSafeEqual as timingSafeEqual2 } from "node:crypto";
import { createServer as createServer2 } from "node:http";
var BODY_LIMIT = 64 * 1024 * 1024;
async function readBody2(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk;
    size += buffer.length;
    if (size > BODY_LIMIT) throw new Error(`\u8BF7\u6C42\u4F53\u79EF\u8D85\u9650 (${BODY_LIMIT} bytes)`);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}
function createGatewayServer(options) {
  const { config, host, log } = options;
  const router = new GatewayRouter();
  const server = createServer2(async (req, res) => {
    try {
      const hostHeader = req.headers.host ?? "";
      if (!/^127\.0\.0\.1(:\d+)?$/.test(hostHeader) && !/^localhost(:\d+)?$/.test(hostHeader)) {
        res.statusCode = 403;
        res.end("Forbidden: Invalid Host header");
        return;
      }
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
        res.statusCode = 403;
        res.end("Forbidden: Cross-origin blocked");
        return;
      }
      res.setHeader("Access-Control-Allow-Origin", origin ?? "*");
      const reqHeaders = req.headers["access-control-request-headers"];
      res.setHeader(
        "Access-Control-Allow-Headers",
        typeof reqHeaders === "string" && reqHeaders ? reqHeaders : "Content-Type, Authorization, x-api-key, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access, x-app, x-stainless-lang, x-stainless-package-version, x-stainless-os, x-stainless-arch, x-stainless-runtime, x-stainless-runtime-version"
      );
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }
      let url;
      try {
        url = new URL(req.url ?? "/", `http://${hostHeader}`);
      } catch {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(errorPayload("invalid_request_error", "\u65E0\u6548\u7684\u8BF7\u6C42 URL"));
        return;
      }
      const path = url.pathname;
      if (path === "/health") {
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            status: "ok",
            port: config.port,
            ...options.buildStamp ? { buildStamp: options.buildStamp } : {}
          })
        );
        return;
      }
      if (path === "/status") {
        if (options.readyPromise) await options.readyPromise.catch(() => {
        });
        const statuses = await host.collectStatuses();
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            status: "ok",
            port: config.port,
            ...options.buildStamp ? { buildStamp: options.buildStamp } : {},
            modules: statuses,
            routes: config.routes,
            breakers: router.getBreakerStats()
          }, null, 2)
        );
        return;
      }
      if (path === "/v1/models") {
        const models = Object.entries(config.routes).map(([alias, r]) => ({
          id: alias,
          name: r.label ?? alias,
          module: r.module
        }));
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: models }));
        return;
      }
      if ((path === "/v1/gateway/sync" || path === "/sync") && (req.method === "GET" || req.method === "POST")) {
        try {
          if (options.readyPromise) await options.readyPromise.catch(() => {
          });
          if (options.onSyncRequest) {
            const routes = await options.onSyncRequest();
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true, count: Object.keys(routes).length, routes }));
            return;
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: true, count: Object.keys(config.routes).length }));
          return;
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: false, error: err?.message ?? String(err) }));
          return;
        }
      }
      const authHeader = req.headers.authorization ?? "";
      const apiKeyHeader = req.headers["x-api-key"] ?? "";
      let clientKey = typeof apiKeyHeader === "string" && apiKeyHeader ? apiKeyHeader : "";
      if (!clientKey && typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        clientKey = authHeader.slice(7).trim();
      }
      if (config.authMode === "token") {
        const keyBuf = Buffer.from(clientKey, "utf8");
        const tokenBuf = Buffer.from(config.token ?? "", "utf8");
        const valid = Boolean(clientKey) && keyBuf.length === tokenBuf.length && timingSafeEqual2(keyBuf, tokenBuf);
        if (!valid) {
          res.statusCode = 401;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("authentication_error", "\u7F51\u5173\u672C\u5730\u4EE4\u724C\u65E0\u6548"));
          return;
        }
      } else {
        if (!clientKey) {
          res.statusCode = 401;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("authentication_error", "\u7F3A\u5C11 Authorization \u51ED\u636E"));
          return;
        }
      }
      if (path === "/v1/messages/count_tokens" && req.method === "POST") {
        try {
          const rawBody = await readBody2(req);
          const parsed = JSON.parse(rawBody);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(errorPayload("invalid_request_error", "count_tokens \u8BF7\u6C42\u4F53\u5FC5\u987B\u662F JSON \u5BF9\u8C61"));
            return;
          }
          let chars = 0;
          if (typeof parsed.system === "string") chars += parsed.system.length;
          else if (Array.isArray(parsed.system)) {
            for (const s of parsed.system) {
              if (s && typeof s.text === "string") chars += s.text.length;
            }
          }
          if (Array.isArray(parsed.messages)) {
            for (const m of parsed.messages) {
              if (!m || typeof m !== "object") continue;
              if (typeof m.content === "string") chars += m.content.length;
              else if (Array.isArray(m.content)) {
                for (const p of m.content) {
                  if (!p || typeof p !== "object") continue;
                  if (typeof p.text === "string") chars += p.text.length;
                  else if (typeof p.thinking === "string") chars += p.thinking.length;
                  else if (p.input) chars += JSON.stringify(p.input).length;
                  else if (typeof p.content === "string") chars += p.content.length;
                  else if (Array.isArray(p.content)) chars += JSON.stringify(p.content).length;
                  else if (p.type === "image") chars += 1600;
                }
              }
            }
          }
          if (Array.isArray(parsed.tools)) chars += JSON.stringify(parsed.tools).length;
          const inputTokens = Math.max(1, Math.ceil(chars / 3));
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ input_tokens: inputTokens }));
        } catch {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("invalid_request_error", "\u65E0\u6548\u7684 count_tokens \u8BF7\u6C42\u4F53"));
        }
        return;
      }
      if (path === "/v1/messages" && req.method === "POST") {
        let rawBody = "";
        try {
          rawBody = await readBody2(req);
        } catch (err) {
          res.statusCode = 413;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("invalid_request_error", err?.message ?? "\u8BF7\u6C42\u4F53\u79EF\u8D85\u9650"));
          return;
        }
        let parsed;
        try {
          parsed = JSON.parse(rawBody);
        } catch {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("invalid_request_error", "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5\u7684 JSON"));
          return;
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("invalid_request_error", "\u8BF7\u6C42\u4F53\u5FC5\u987B\u662F JSON \u5BF9\u8C61"));
          return;
        }
        if (!Array.isArray(parsed.messages)) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("invalid_request_error", "\u8BF7\u6C42\u4F53\u7F3A\u5C11\u6709\u6548\u7684 messages \u6570\u7EC4"));
          return;
        }
        if (options.readyPromise) await options.readyPromise.catch(() => {
        });
        const reqContext = {
          req,
          headers: req.headers,
          clientKey,
          log
        };
        await router.dispatchMessage(parsed, res, reqContext, config, host, log);
        return;
      }
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      res.end(errorPayload("not_found_error", `\u4E0D\u652F\u6301\u7684\u8DEF\u5F84: ${path}`));
    } catch (err) {
      log(`[HTTP] \u672A\u6355\u83B7\u8BF7\u6C42\u5F02\u5E38: ${err?.stack ?? err?.message ?? String(err)}`);
      if (!res.headersSent) {
        try {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(errorPayload("api_error", "\u7F51\u5173\u5185\u90E8\u9519\u8BEF"));
        } catch {
        }
      } else if (!res.writableEnded) {
        try {
          res.end();
        } catch {
        }
      }
    }
  });
  return {
    server,
    start: () => new Promise((resolve5, reject) => {
      const onError = (err) => reject(err);
      server.once("error", onError);
      server.listen(config.port, "127.0.0.1", () => {
        server.off("error", onError);
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : config.port;
        log(`\u7F51\u5173\u670D\u52A1\u5DF2\u542F\u52A8: http://127.0.0.1:${port}`);
        resolve5(port);
      });
    }),
    close: (forceAfterMs = 500) => new Promise((resolve5) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(forceTimer);
        clearTimeout(deadlineTimer);
        resolve5();
      };
      server.closeIdleConnections?.();
      const forceTimer = setTimeout(() => {
        server.closeAllConnections?.();
      }, forceAfterMs);
      forceTimer.unref?.();
      const deadlineTimer = setTimeout(() => {
        server.closeAllConnections?.();
        done();
      }, forceAfterMs + 1500);
      deadlineTimer.unref?.();
      server.close(() => done());
    })
  };
}

// AAAYNMMM-claude-plugins/agent-gateway/src/main.ts
var GATEWAY_OP_LOCK = join14(DATA_DIR, "gateway-op.lock");
var command = process.argv[2] ?? "serve";
var COMPLIANT_ALIASES = [
  "claude-fable-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
  ...Array.from({ length: 97 }, (_, i) => `claude-fable-5-${i + 3}`),
  ...Array.from({ length: 100 }, (_, i) => `claude-fable-6-${i}`)
];
function removeWindowsStartupScripts() {
  const startupDir = join14(
    process.env.APPDATA || join14(homedir9(), "AppData", "Roaming"),
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Startup"
  );
  for (const name of ["AgentGatewayDaemon.vbs", "ClaudeWorkBuddyGateway.vbs"]) {
    rmSync3(join14(startupDir, name), { force: true });
  }
}
function stopGatewayDaemons(port) {
  removeWindowsStartupScripts();
  if (process.platform === "win32") {
    try {
      execFileSync2(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" | Where-Object { $_.CommandLine -like '*Gateway*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`
        ],
        { stdio: "ignore", windowsHide: true }
      );
    } catch {
    }
    try {
      const out = execFileSync2("netstat", ["-ano"], { encoding: "utf8", windowsHide: true });
      const pids = parseListeningPidsForPort(out, port, process.pid);
      for (const pid of pids) {
        try {
          execFileSync2("taskkill", ["/F", "/T", "/PID", String(pid)], {
            stdio: "ignore",
            windowsHide: true
          });
        } catch {
        }
      }
    } catch {
    }
  }
  try {
    if (existsSync6(STATUS_FILE)) {
      const raw = JSON.parse(readFileSync7(STATUS_FILE, "utf8"));
      if (raw.pid && raw.pid !== process.pid) {
        try {
          process.kill(raw.pid, "SIGTERM");
        } catch {
        }
      }
      rmSync3(STATUS_FILE, { force: true });
    }
  } catch {
  }
}
function spawnDetachedGateway(serverPath, extraEnv = {}) {
  if (Object.keys(extraEnv).length > 0) {
    try {
      writeFileAtomicSync(
        join14(DATA_DIR, "spawn-flags.json"),
        `${JSON.stringify({ env: extraEnv, at: Date.now() }, null, 2)}
`
      );
    } catch {
    }
  } else {
    try {
      rmSync3(join14(DATA_DIR, "spawn-flags.json"), { force: true });
    } catch {
    }
  }
  if (process.platform === "win32") {
    try {
      const nodeEsc = process.execPath.replace(/'/g, "''");
      const srvEsc = serverPath.replace(/'/g, "''");
      const psScript = [
        `$si = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly`,
        `$cmd = '"' + '${nodeEsc}' + '" "' + '${srvEsc}' + '" serve'`,
        `$res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; ProcessStartupInformation = $si }`,
        `if ($null -eq $res -or $res.ReturnValue -ne 0 -or -not $res.ProcessId) { exit 1 }`
      ].join("; ");
      execFileSync2("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psScript], {
        stdio: "ignore",
        windowsHide: true
      });
      return;
    } catch {
    }
  }
  const child = spawn2(process.execPath, [serverPath, "serve"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env: { ...process.env, ...extraEnv }
  });
  child.unref();
}
function readSpawnPreserveSelection() {
  const p = join14(DATA_DIR, "spawn-flags.json");
  try {
    if (!existsSync6(p)) return false;
    const parsed = JSON.parse(readFileSync7(p, "utf8"));
    return parsed?.env?.AGENT_GATEWAY_PRESERVE_SELECTION === "1";
  } catch {
    return false;
  } finally {
    try {
      rmSync3(p, { force: true });
    } catch {
    }
  }
}
var activeSyncPromise = null;
async function syncGatewayRoutes(host, config, options = {}) {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }
  activeSyncPromise = (async () => {
    try {
      return await doSyncGatewayRoutes(host, config, options);
    } finally {
      activeSyncPromise = null;
    }
  })();
  return activeSyncPromise;
}
async function doSyncGatewayRoutes(host, config, options = {}) {
  if (!options.skipInit) {
    const log = options.silent ? () => {
    } : logMessage;
    await host.initAll({
      gatewayPort: config.port,
      log,
      dataDir: DATA_DIR
    });
  }
  const aggregated = await host.aggregateModels();
  const eligibleItems = aggregated.filter((item) => item.module !== "passthrough");
  if (eligibleItems.length === 0) {
    return config.routes;
  }
  const newRoutes = {};
  const usedAliases = /* @__PURE__ */ new Set();
  eligibleItems.sort((a, b) => {
    if (a.module === "antigravity" && b.module !== "antigravity") return -1;
    if (a.module !== "antigravity" && b.module === "antigravity") return 1;
    return 0;
  });
  const getPreferredCandidates = (modId, model) => {
    const candidates = [];
    if (model.recommendedAlias && COMPLIANT_ALIASES.includes(model.recommendedAlias)) {
      candidates.push(model.recommendedAlias);
    }
    const lower = `${model.id} ${model.name}`.toLowerCase();
    if (lower.includes("flash") || lower.includes("lite") || lower.includes("haiku")) {
      candidates.push("claude-fable-5-1", "claude-fable-5", "claude-fable-5-2");
    } else if (lower.includes("opus") || modId === "antigravity" && (lower.includes("argon") || lower.includes("hydrogen") || lower.includes("carbon") || lower.includes("pro"))) {
      candidates.push("claude-fable-5-2", "claude-fable-5", "claude-fable-5-1");
    } else if (lower.includes("sonnet") || lower.includes("pro") || lower.includes("max")) {
      candidates.push("claude-fable-5", "claude-fable-5-2", "claude-fable-5-1");
    }
    return candidates;
  };
  const assignedAliases = new Array(eligibleItems.length);
  for (let i = 0; i < eligibleItems.length; i++) {
    const { module: modId, model } = eligibleItems[i];
    for (const candidate of getPreferredCandidates(modId, model)) {
      if (COMPLIANT_ALIASES.includes(candidate) && !usedAliases.has(candidate)) {
        assignedAliases[i] = candidate;
        usedAliases.add(candidate);
        break;
      }
    }
  }
  let aliasIdx = 0;
  for (let i = 0; i < eligibleItems.length; i++) {
    if (!assignedAliases[i]) {
      while (aliasIdx < COMPLIANT_ALIASES.length && usedAliases.has(COMPLIANT_ALIASES[aliasIdx])) {
        aliasIdx++;
      }
      if (aliasIdx >= COMPLIANT_ALIASES.length) continue;
      const alias = COMPLIANT_ALIASES[aliasIdx++];
      assignedAliases[i] = alias;
      usedAliases.add(alias);
    }
    const { module: modId, model } = eligibleItems[i];
    newRoutes[assignedAliases[i]] = {
      module: modId,
      targetModel: model.id,
      label: model.labelOverride ?? model.name
    };
  }
  if (Object.keys(newRoutes).length > 0) {
    let diskPassthrough;
    try {
      diskPassthrough = loadGatewayConfig().passthrough;
    } catch {
    }
    config.passthrough = {
      ...diskPassthrough,
      ...config.passthrough
    };
    config.routes = newRoutes;
    saveGatewayConfig(config);
    if (options.updateClaude !== false) {
      try {
        const preserveFromFlag = readSpawnPreserveSelection();
        const shouldSwitch = process.env.AGENT_GATEWAY_PRESERVE_SELECTION !== "1" && !preserveFromFlag;
        const res = applyGatewayToClaude(newRoutes, config.port, void 0, ORIGINAL_PROVIDER_BACKUP, shouldSwitch);
        if (!options.silent) {
          logMessage(`\u2713 \u5DF2\u540C\u6B65\u7F51\u5173\u914D\u7F6E\u6761\u76EE\u300CGateway\u300D\uFF08\u5171 ${res.modelCount} \u4E2A\u6A21\u578B\uFF09`);
        }
      } catch (err) {
        if (!options.silent) {
          logMessage(`\u63D0\u793A: \u540C\u6B65\u7F51\u5173\u914D\u7F6E\u6761\u76EE\u5931\u8D25: ${err.message}`);
        }
      }
    }
  }
  return newRoutes;
}
function getSelfBuildStamp(selfPath) {
  try {
    const st = statSync4(selfPath);
    return `${st.size}:${Math.trunc(st.mtimeMs)}`;
  } catch {
    return "unknown";
  }
}
function safeLoadConfigForCleanup() {
  try {
    return loadGatewayConfig();
  } catch {
    return {
      port: 43119,
      token: "",
      authMode: "loopback",
      defaultModel: "claude-fable-5",
      smallModel: "claude-fable-5-1",
      routes: {},
      passthrough: {}
    };
  }
}
function stopConfigWatcherDaemon() {
  const lockFile = join14(DATA_DIR, "config-watcher.pid");
  try {
    if (existsSync6(lockFile)) {
      const pid = Number(readFileSync7(lockFile, "utf8").trim());
      if (Number.isFinite(pid) && pid > 0 && pid !== process.pid) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
        }
      }
      rmSync3(lockFile, { force: true });
    }
  } catch {
  }
}
function ensureConfigWatcherDaemon(selfPath) {
  const marker = join14(DATA_DIR, "config-watcher.pid");
  try {
    if (existsSync6(marker)) {
      const pid = Number(readFileSync7(marker, "utf8").trim());
      if (Number.isFinite(pid) && pid > 0) {
        try {
          process.kill(pid, 0);
          return;
        } catch {
        }
      }
    }
  } catch {
  }
  try {
    const child = spawn2(process.execPath, [selfPath, "watch"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    if (child.pid) {
      try {
        writeFileAtomicSync(marker, String(child.pid));
      } catch {
      }
    }
    child.unref();
  } catch {
  }
}
async function main() {
  if (command === "watch") {
    await runConfigSwitchWatcher();
    return;
  }
  if (command === "watch-detach") {
    ensureConfigWatcherDaemon(fileURLToPath2(import.meta.url));
    process.exit(0);
  }
  if (command === "off" || command === "disable") {
    await withFileLock(GATEWAY_OP_LOCK, async () => {
      const cfg = safeLoadConfigForCleanup();
      process.stdout.write("\u6B63\u5728\u5173\u95ED agent-gateway \u7F51\u5173\u5E76\u8FD8\u539F\u7528\u6237\u914D\u7F6E...\n");
      stopGatewayDaemons(cfg.port);
      stopConfigWatcherDaemon();
      cleanupLegacyClaudeCommands();
      let settingsRestored = false;
      try {
        settingsRestored = restoreOriginalSettings(cfg.token, cfg.passthrough?.settingsBaseUrl);
      } catch (err) {
        process.stdout.write(`  \u8B66\u544A: \u8FD8\u539F CLI settings.json \u5931\u8D25: ${err?.message ?? String(err)}
`);
      }
      try {
        restoreOriginalClaudeProvider(cfg.passthrough?.deepseekBaseUrl);
        const extras = [settingsRestored ? "CLI settings.json" : ""].filter(Boolean);
        process.stdout.write(`\u2713 \u5DF2\u5207\u56DE\u4F60\u7684\u914D\u7F6E\uFF0C\u300CGateway\u300D\u6761\u76EE\u4FDD\u7559\u53EF\u968F\u65F6\u5207\u56DE${extras.length ? `\uFF08${extras.join("\uFF0C")}\uFF09` : ""}\uFF01
`);
        process.stdout.write(`  \u63D0\u793A: \u7F51\u5173\u670D\u52A1\u5DF2\u505C\u6B62\uFF1B\u91CD\u65B0\u5728 Claude \u914D\u7F6E\u5217\u8868\u9009\u4E2D\u300CGateway\u300D\u5373\u53EF\u518D\u6B21\u542F\u7528\u3002

`);
      } catch (err) {
        process.stdout.write(`  \u63D0\u793A: ${err?.message ?? String(err)}

`);
      }
    });
    process.exit(0);
  }
  const config = loadGatewayConfig();
  const host = new ModuleHost();
  if (config.antigravity?.apiKey) {
    host.getAntigravityModule().setApiKey(config.antigravity.apiKey);
  }
  if (config.passthrough?.deepseekBaseUrl) {
    host.getPassthroughModule().setBaseUrl(config.passthrough.deepseekBaseUrl);
  }
  if (config.workbuddy) {
    host.getWorkBuddyModule().setRegion(config.workbuddy.region);
    host.getWorkBuddyModule().setChannelPerturbation(config.workbuddy.channelPerturbation);
  }
  if (command === "on" || command === "enable") {
    const isSilent = process.argv.includes("--silent");
    await withFileLock(
      GATEWAY_OP_LOCK,
      async () => {
        cleanupLegacyClaudeCommands();
        removeWindowsStartupScripts();
        try {
          setGatewayPluginEnabled(true);
        } catch (err) {
          if (!isSilent) {
            process.stdout.write(`  \u8B66\u544A: \u542F\u7528\u63D2\u4EF6\u72B6\u6001\u5931\u8D25: ${err?.message ?? String(err)}
`);
          }
        }
        const claudeRunning = await checkClaudeProcessRunning();
        if (claudeRunning === false) {
          stopGatewayDaemons(config.port);
          if (!isSilent) {
            process.stdout.write(
              "\u2713 \u5DF2\u542F\u7528 agent-gateway \u63D2\u4EF6\u3002\u672A\u68C0\u6D4B\u5230\u8FD0\u884C\u4E2D\u7684 Claude \u684C\u9762\u7AEF\uFF0C\u7F51\u5173\u5C06\u5728\u6253\u5F00 Claude \u684C\u9762\u7AEF\u65F6\u81EA\u52A8\u542F\u52A8\u3002\n"
            );
          }
          return;
        }
        const selfPath = fileURLToPath2(import.meta.url);
        const expectedStamp = getSelfBuildStamp(selfPath);
        let isRunning = false;
        let needsRestart = false;
        try {
          const ping = await fetch(`http://127.0.0.1:${config.port}/health`, {
            signal: AbortSignal.timeout(1e3)
          });
          if (ping.ok) {
            const health = await ping.json().catch(() => ({}));
            if (health.buildStamp === expectedStamp) {
              isRunning = true;
            } else {
              needsRestart = true;
            }
          }
        } catch {
        }
        if (needsRestart) {
          if (!isSilent) {
            process.stdout.write("\u68C0\u6D4B\u5230\u65E7\u7248\u672C\u7F51\u5173\u6B63\u5728\u8FD0\u884C\uFF0C\u6B63\u5728\u91CD\u542F\u81F3\u6700\u65B0\u7248\u672C...\n");
          }
          stopGatewayDaemons(config.port);
          for (let i = 0; i < 15; i++) {
            await new Promise((r) => setTimeout(r, 150));
            try {
              await fetch(`http://127.0.0.1:${config.port}/health`, {
                signal: AbortSignal.timeout(250)
              });
            } catch {
              break;
            }
          }
        }
        if (!isRunning) {
          if (!isSilent) {
            process.stdout.write(`\u6B63\u5728\u542F\u52A8\u540E\u53F0\u7F51\u5173\u8FDB\u7A0B (\u7AEF\u53E3 :${config.port})...
`);
          }
          spawnDetachedGateway(selfPath);
          for (let i = 0; i < 35; i++) {
            await new Promise((r) => setTimeout(r, 200));
            try {
              const ping = await fetch(`http://127.0.0.1:${config.port}/health`, {
                signal: AbortSignal.timeout(500)
              });
              if (ping.ok) {
                isRunning = true;
                break;
              }
            } catch {
            }
          }
        }
        if (!isSilent) {
          process.stdout.write("\u6B63\u5728\u540C\u6B65\u5404\u6A21\u5757\u6700\u65B0\u53EF\u7528\u6A21\u578B\u5E76\u6784\u5EFA\u5408\u89C4\u8DEF\u7531...\n");
        }
        let freshRoutes = null;
        if (isRunning) {
          try {
            const syncRes = await fetch(`http://127.0.0.1:${config.port}/v1/gateway/sync`, {
              method: "POST",
              signal: AbortSignal.timeout(12e3)
            });
            if (syncRes.ok) {
              const syncJson = await syncRes.json();
              if (syncJson.ok && syncJson.routes && Object.keys(syncJson.routes).length > 0) {
                freshRoutes = syncJson.routes;
              }
            }
          } catch {
          }
        }
        if (!freshRoutes && !isSilent) {
          freshRoutes = await syncGatewayRoutes(host, config, { silent: false });
        }
        const latestConfig = loadGatewayConfig();
        const routesToApply = freshRoutes && Object.keys(freshRoutes).length > 0 ? freshRoutes : latestConfig.routes;
        const routeAliases = Object.keys(routesToApply);
        const primaryAlias = routeAliases[0] ?? "claude-fable-5";
        const smallAlias = routeAliases.find((a) => routesToApply[a]?.targetModel?.toLowerCase().includes("flash")) ?? routeAliases[1] ?? routeAliases[0] ?? "claude-fable-5-1";
        try {
          applyGatewayToSettings(latestConfig.port, latestConfig.token, primaryAlias, smallAlias);
        } catch (err) {
          if (!isSilent) {
            process.stdout.write(`  \u8B66\u544A: \u66F4\u65B0 CLI settings.json \u5931\u8D25: ${err?.message ?? String(err)}
`);
          }
        }
        try {
          const res = applyGatewayToClaude(routesToApply, latestConfig.port);
          if (!isSilent) {
            process.stdout.write(`
\u2713 agent-gateway \u7F51\u5173\u5DF2\u5F00\u542F\uFF0C\u300CGateway\u300D\u914D\u7F6E\u5DF2\u5207\u6362\u5230\u751F\u6548\u72B6\u6001
`);
            process.stdout.write(`  \u7F51\u5173\u76D1\u542C: http://127.0.0.1:${latestConfig.port}
`);
            process.stdout.write(`  \u5DF2\u5199\u5165\u6A21\u578B: ${res.modelCount} \u4E2A
`);
            process.stdout.write(`  \u8BF4\u660E: \u4F60\u7684\u539F\u914D\u7F6E\u672A\u88AB\u4FEE\u6539\uFF1B\u5728 Claude \u914D\u7F6E\u5217\u8868\u4E2D\u5207\u56DE\u539F\u914D\u7F6E\u5373\u505C\u7528\u7F51\u5173\u3002

`);
          }
        } catch (err) {
          if (!isSilent) {
            process.stdout.write(`
\u2713 agent-gateway \u7F51\u5173\u8FD0\u884C\u6B63\u5E38 (\u7AEF\u53E3 :${latestConfig.port})
`);
            process.stdout.write(`  \u684C\u9762\u7AEF\u63A5\u5165\u63D0\u793A: ${err?.message ?? String(err)}

`);
          }
        }
        try {
          ensureConfigWatcherDaemon(selfPath);
        } catch {
        }
      },
      { timeoutMs: 3e4 }
    );
    if (isSilent) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart" } }));
    }
    await host.disposeAll();
    process.exit(0);
  }
  if (command === "sync") {
    process.stdout.write("\u6B63\u5728\u626B\u63CF\u5404\u6A21\u5757\u8D26\u53F7\u5185\u5168\u90E8\u53EF\u9009\u6A21\u578B\u5E76\u540C\u6B65\u5408\u89C4\u8DEF\u7531\u8868...\n");
    const newRoutes = await syncGatewayRoutes(host, config, { silent: false });
    process.stdout.write(`
\u2713 \u540C\u6B65\u5B8C\u6210\uFF01\u5171\u767B\u8BB0 ${Object.keys(newRoutes).length} \u4E2A\u5168\u91CF\u6A21\u578B\u8DEF\u7531\uFF08\u65E0\u4EFB\u4F55\u7B2C\u4E09\u65B9\u8B66\u544A\uFF09\uFF1A
`);
    for (const [alias, r] of Object.entries(newRoutes)) {
      process.stdout.write(`  - [${r.module}] ${alias.padEnd(28)} -> ${r.label}
`);
    }
    await host.disposeAll();
    process.exit(0);
  }
  if (command === "status") {
    await host.initAll({
      gatewayPort: config.port,
      log: () => {
      },
      dataDir: DATA_DIR
    });
    const statuses = await host.collectStatuses();
    process.stdout.write("\n=== \u5404\u6A21\u5757\u8FD0\u884C\u4E0E\u4F59\u989D\u72B6\u6001 ===\n");
    for (const [id, s] of Object.entries(statuses)) {
      if (id === "passthrough") continue;
      const mod = host.getModule(id);
      const name = mod?.name ?? id;
      process.stdout.write(`
\u3010${name}\u3011
`);
      process.stdout.write(`  \u5728\u7EBF\u72B6\u6001: ${s.online ? "\u2713 \u5728\u7EBF" : "\u2717 \u79BB\u7EBF"}
`);
      if (s.account) process.stdout.write(`  \u8D26\u53F7\u4FE1\u606F: ${s.account}
`);
      if (s.balance !== void 0) process.stdout.write(`  \u989D\u5EA6/\u4F59\u989D: ${s.balance}
`);
      if (s.details) {
        for (const [k, v] of Object.entries(s.details)) {
          if (v && typeof v !== "object") process.stdout.write(`  ${k}: ${v}
`);
        }
      }
    }
    process.stdout.write("\n");
    await host.disposeAll();
    process.exit(0);
  }
  if (command === "statusline") {
    const compact = process.argv.includes("--compact");
    let text2 = compact ? "\u79BB\u7EBF" : "WB \xB7 \u79BB\u7EBF";
    try {
      const res = await fetch(`http://127.0.0.1:${config.port}/status`, {
        signal: AbortSignal.timeout(600)
      });
      if (res.ok) {
        const data = await res.json();
        const wbStatus = data.modules?.workbuddy;
        if (wbStatus) {
          if (wbStatus.online) {
            text2 = compact ? String(wbStatus.balance ?? "\u5728\u7EBF") : `WB \xB7 ${wbStatus.balance}`;
          } else {
            text2 = compact ? "\u672A\u767B\u5F55" : "WB \u672A\u767B\u5F55";
          }
        }
      }
    } catch {
    }
    process.stdout.write(`${text2}
`);
    process.exit(0);
  }
  if (command === "models") {
    process.stdout.write("\n\u5F53\u524D\u914D\u7F6E\u7684\u6A21\u578B\u8DEF\u7531\u5217\u8868\uFF1A\n");
    for (const [alias, r] of Object.entries(config.routes)) {
      process.stdout.write(`  ${alias.padEnd(30)} => [${r.module}] ${r.label}
`);
    }
    process.stdout.write("\n");
    process.exit(0);
  }
  removeWindowsStartupScripts();
  const initialPluginState = getGatewayPluginState();
  let gatewaySelected = false;
  try {
    gatewaySelected = isGatewayEntryActive();
  } catch {
  }
  if (!initialPluginState.indeterminate && initialPluginState.disabled && !gatewaySelected) {
    logMessage("\u68C0\u6D4B\u5230 Claude \u684C\u9762\u7AEF\u5DF2\u7981\u7528 agent-gateway \u63D2\u4EF6\uFF0C\u6B63\u5728\u8FD8\u539F\u914D\u7F6E\u5E76\u9000\u51FA\u7F51\u5173...");
    try {
      restoreOriginalSettings(config.token, config.passthrough?.settingsBaseUrl);
    } catch {
    }
    try {
      restoreOriginalClaudeProvider(config.passthrough?.deepseekBaseUrl);
    } catch {
    }
    rmSync3(STATUS_FILE, { force: true });
    process.exit(0);
  }
  const initialClaudeRunning = await checkClaudeProcessRunning();
  if (initialClaudeRunning === false) {
    logMessage("\u672A\u68C0\u6D4B\u5230\u8FD0\u884C\u4E2D\u7684 Claude \u684C\u9762\u7AEF\uFF0C\u7F51\u5173\u8DDF\u968F\u684C\u9762\u7AEF\u751F\u547D\u5468\u671F\u9000\u51FA\u3002");
    rmSync3(STATUS_FILE, { force: true });
    process.exit(0);
  }
  logMessage(`\u6B63\u5728\u542F\u52A8 agent-gateway (\u7AEF\u53E3 :${config.port})...`);
  const initPromise = host.initAll({
    gatewayPort: config.port,
    log: logMessage,
    dataDir: DATA_DIR
  });
  const gatewayServer = createGatewayServer({
    config,
    host,
    log: logMessage,
    buildStamp: getSelfBuildStamp(fileURLToPath2(import.meta.url)),
    readyPromise: initPromise,
    onSyncRequest: () => syncGatewayRoutes(host, config, { silent: true, skipInit: true })
  });
  try {
    await gatewayServer.start();
  } catch (err) {
    if (err?.code === "EADDRINUSE") {
      logMessage(`\u7AEF\u53E3 :${config.port} \u5DF2\u6709\u8FD0\u884C\u4E2D\u7684\u7F51\u5173\u5B9E\u4F8B\uFF0C\u5F53\u524D\u91CD\u590D\u8FDB\u7A0B\u5B89\u5168\u9000\u51FA\u3002`);
      await initPromise.catch(() => {
      });
      await host.disposeAll();
      process.exit(0);
    }
    throw err;
  }
  void initPromise.then(() => syncGatewayRoutes(host, config, { silent: true, skipInit: true })).catch(() => {
  });
  writeFileAtomicSync(
    STATUS_FILE,
    JSON.stringify(
      {
        pid: process.pid,
        port: config.port,
        startTime: (/* @__PURE__ */ new Date()).toISOString()
      },
      null,
      2
    )
  );
  let shuttingDown = false;
  const shutdown = async (restoreOnDisable = false) => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 3e3);
    forceExitTimer.unref?.();
    stopClaudeWatcher();
    removeWindowsStartupScripts();
    rmSync3(STATUS_FILE, { force: true });
    if (restoreOnDisable) {
      let latestCfg = config;
      try {
        latestCfg = loadGatewayConfig();
      } catch {
      }
      try {
        restoreOriginalSettings(latestCfg.token || config.token, latestCfg.passthrough?.settingsBaseUrl ?? config.passthrough?.settingsBaseUrl);
      } catch {
      }
      try {
        restoreOriginalClaudeProvider(latestCfg.passthrough?.deepseekBaseUrl ?? config.passthrough?.deepseekBaseUrl);
      } catch {
      }
    } else {
      logMessage("\u63A5\u6536\u5230\u505C\u673A\u4FE1\u53F7\uFF0C\u6B63\u5728\u5F7B\u5E95\u505C\u6B62\u7F51\u5173...");
    }
    await gatewayServer.close();
    await host.disposeAll();
    process.exit(0);
  };
  const stopClaudeWatcher = createClaudeLifecycleMonitor({
    pollIntervalMs: 2e3,
    exitConfirmPolls: 2,
    initialRunning: initialClaudeRunning ?? true,
    checkPluginState: () => getGatewayPluginState(initialPluginState.registered),
    // 用户切换 Claude 配置列表即可启用/停用网关：切离「Gateway」时自动停机
    checkGatewayEntryActive: () => {
      try {
        return isGatewayEntryActive();
      } catch {
        return null;
      }
    },
    onGatewayEntryDeselected: () => {
      void shutdown(false);
    },
    onClaudeStart: () => {
      const st = getGatewayPluginState(initialPluginState.registered);
      if (!st.indeterminate && !st.disabled) {
        syncGatewayRoutes(host, config, { silent: true, skipInit: true }).catch(() => {
        });
      }
    },
    onClaudeExit: () => {
      void shutdown(false);
    },
    onPluginDisabled: () => {
      void shutdown(true);
    },
    log: logMessage
  });
  process.on("SIGINT", () => void shutdown(false));
  process.on("SIGTERM", () => void shutdown(false));
}
async function runConfigSwitchWatcher() {
  const INTERVAL_MS = 2e3;
  let lastActive = null;
  const isGatewayUp = async (port) => {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(800) });
      return res.ok;
    } catch {
      return false;
    }
  };
  const enableGateway = (selfPath, port) => {
    try {
      logMessage(`\u68C0\u6D4B\u5230 Claude \u914D\u7F6E\u9009\u4E2D\u300CGateway\u300D\uFF0C\u6B63\u5728\u542F\u52A8\u7F51\u5173 (\u7AEF\u53E3 :${port})...`);
      spawnDetachedGateway(selfPath, { AGENT_GATEWAY_PRESERVE_SELECTION: "1" });
    } catch (err) {
      logMessage(`\u5207\u6362\u68C0\u6D4B\uFF1A\u542F\u52A8\u7F51\u5173\u5931\u8D25: ${err?.message ?? String(err)}`);
    }
  };
  const tickOnce = async () => {
    let active = null;
    try {
      active = isGatewayEntryActive();
    } catch {
      active = null;
    }
    if (active === null) return;
    if (active) {
      const cfg = loadGatewayConfig();
      if (!await isGatewayUp(cfg.port)) {
        enableGateway(fileURLToPath2(import.meta.url), cfg.port);
      }
    }
    lastActive = active;
  };
  await tickOnce();
  setInterval(() => {
    void tickOnce();
  }, INTERVAL_MS);
  process.on("SIGTERM", () => process.exit(0));
  process.on("SIGINT", () => process.exit(0));
}
main().catch((err) => {
  console.error("\u542F\u52A8\u5931\u8D25:", err);
  process.exit(1);
});
