/* eslint-disable no-undef */
const fs = require('fs');
const path = require('path');

const readTextFile = (filePath) => fs.readFileSync(filePath, 'utf8');
const writeTextFile = (filePath, content) => fs.writeFileSync(filePath, content, 'utf8');

/** macOS 签名/公证变量（仅本地构建读取，勿提交仓库） */
const DESKTOP_SIGNING_ENV_KEYS = [
  'APPLE_SIGNING_IDENTITY',
  'APPLE_ID',
  'APPLE_PASSWORD',
  'APPLE_TEAM_ID',
];

const parseEnvFile = (content) => {
  const envVars = {};
  content.split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    const eq = line.indexOf('=');
    if (eq <= 0) return;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    envVars[key] = value;
  });
  return envVars;
};

/**
 * 加载 frontend/.env.signing（若存在）。
 * 已在 shell 中 export 的变量优先，不覆盖。
 */
const loadEnvSigning = (frontendDir) => {
  const envFile = path.join(frontendDir, '.env.signing');
  let envVars = {};
  if (fs.existsSync(envFile)) {
    envVars = parseEnvFile(readTextFile(envFile));
  }
  const loaded = [];
  for (const key of DESKTOP_SIGNING_ENV_KEYS) {
    const value = envVars[key];
    if (!value || process.env[key]) continue;
    process.env[key] = value;
    loaded.push(key);
  }

  if (loaded.length > 0) {
    console.log(`✅ 已加载签名环境（${loaded.join(', ')}）`);
  }
  return envVars;
};

const bumpPatchVersion = (version) => {
  const parts = String(version).split('.').map((p) => Number.parseInt(p, 10));
  const safe = [0, 0, 0].map((_, idx) => (Number.isFinite(parts[idx]) ? parts[idx] : 0));
  safe[2] += 1;
  return `${safe[0]}.${safe[1]}.${safe[2]}`;
};

const readPackageJsonVersion = (frontendDir) => {
  const packageJsonPath = path.join(frontendDir, 'package.json');
  if (!fs.existsSync(packageJsonPath)) return null;
  try {
    const pkg = JSON.parse(readTextFile(packageJsonPath));
    return typeof pkg?.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
};

const updatePackageJsonVersion = (frontendDir, nextVersion, rollbackFiles) => {
  const packageJsonPath = path.join(frontendDir, 'package.json');
  const raw = readTextFile(packageJsonPath);
  const pkg = JSON.parse(raw);
  if (pkg.version === nextVersion) return false;
  pkg.version = nextVersion;
  if (rollbackFiles && !rollbackFiles.has(packageJsonPath)) rollbackFiles.set(packageJsonPath, raw);
  writeTextFile(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`);
  return true;
};

const updateTauriConfVersion = (tauriDir, nextVersion, rollbackFiles) => {
  const confPath = path.join(tauriDir, 'tauri.conf.json');
  const raw = readTextFile(confPath);
  const json = JSON.parse(raw);
  if (json.version === nextVersion) return false;
  json.version = nextVersion;
  if (rollbackFiles && !rollbackFiles.has(confPath)) rollbackFiles.set(confPath, raw);
  writeTextFile(confPath, `${JSON.stringify(json, null, 2)}\n`);
  return true;
};

const updateCargoTomlVersion = (tauriDir, nextVersion, rollbackFiles) => {
  const cargoPath = path.join(tauriDir, 'Cargo.toml');
  const raw = readTextFile(cargoPath);
  let changed = false;
  const next = raw.replace(/^version\s*=\s*"[^"]*"/m, (line) => {
    const cur = line.match(/"([^"]*)"/)?.[1];
    if (cur === nextVersion) return line;
    changed = true;
    return `version = "${nextVersion}"`;
  });
  if (changed) {
    if (rollbackFiles && !rollbackFiles.has(cargoPath)) rollbackFiles.set(cargoPath, raw);
    writeTextFile(cargoPath, next);
  }
  return changed;
};

const readDesktopBuildMeta = (frontendDir) => {
  const metaPath = path.join(frontendDir, 'desktop-build-meta.json');
  if (!fs.existsSync(metaPath)) return { buildNumber: 0 };
  try {
    const json = JSON.parse(readTextFile(metaPath));
    const buildNumber = Number.parseInt(String(json?.buildNumber ?? ''), 10);
    return { buildNumber: Number.isFinite(buildNumber) ? buildNumber : 0 };
  } catch {
    return { buildNumber: 0 };
  }
};

const writeDesktopBuildMeta = (frontendDir, buildNumber, rollbackFiles) => {
  const metaPath = path.join(frontendDir, 'desktop-build-meta.json');
  const raw = fs.existsSync(metaPath) ? readTextFile(metaPath) : null;
  const content = `${JSON.stringify({ buildNumber }, null, 2)}\n`;
  if (rollbackFiles && raw != null && !rollbackFiles.has(metaPath)) rollbackFiles.set(metaPath, raw);
  writeTextFile(metaPath, content);
};

const resolveNextDesktopBuildNumber = (frontendDir) => readDesktopBuildMeta(frontendDir).buildNumber + 1;

const getVersionedArtifactFilename = (platform, version, buildNumber, extension) => {
  const ext = extension.startsWith('.') ? extension.slice(1) : extension;
  return `ClueArk-${platform}-v${version}-${buildNumber}.${ext}`;
};

const copyVersionedArtifact = (sourcePath, platform, version, buildNumber, extension) => {
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`构建产物不存在: ${sourcePath}`);
  }
  const filename = getVersionedArtifactFilename(platform, version, buildNumber, extension);
  const destPath = path.join(path.dirname(sourcePath), filename);
  if (fs.statSync(sourcePath).isDirectory()) {
    fs.cpSync(sourcePath, destPath, { recursive: true });
  } else {
    fs.copyFileSync(sourcePath, destPath);
  }
  return destPath;
};

const findLatestBundleDir = (tauriDir) => {
  const targetDir = path.join(tauriDir, 'target');
  if (!fs.existsSync(targetDir)) return null;

  const candidates = [];
  const walk = (dir, depth) => {
    if (depth > 6) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      if (entry.name === 'bundle' && dir.endsWith(`${path.sep}release`)) {
        candidates.push(full);
        continue;
      }
      walk(full, depth + 1);
    }
  };
  walk(targetDir, 0);

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return candidates[0];
};

/**
 * 收集本次构建的安装包产物。
 *
 * bundle 目录不会自动清理，历年原始产物（ClueArk_x.y.z_...）与历史版本化拷贝
 * （ClueArk-<platform>-vx.y.z-<n>.<ext>）都会堆积其中。若不过滤，会把陈旧文件误当本次产物，
 * 造成同一安装包被重复复制/重复发布。故仅保留「当前版本」的原始产物。
 *
 * @param {string} bundleDir
 * @param {{ version?: string }} [options]
 */
const collectInstallArtifacts = (bundleDir, options = {}) => {
  const { version } = options;
  const artifacts = [];
  if (!fs.existsSync(bundleDir)) return artifacts;

  // 历史版本化拷贝：ClueArk-desktop-v0.1.13-15.exe
  const versionedCopyPattern =
    /^ClueArk-[a-z0-9]+-v\d+\.\d+\.\d+-\d+\.(?:dmg|msi|deb|exe|appimage)$/i;

  const matchesCurrentVersion = (name) => {
    if (!version) return true;
    // Tauri 原始产物名形如 ClueArk_0.1.13_x64_en-US.msi / ClueArk_0.1.13_x64-setup.exe / ClueArk_0.1.13_x64.dmg
    return (
      name.includes(`_${version}_`) ||
      name.includes(`_${version}-`) ||
      name.includes(`_${version}.`)
    );
  };

  const visit = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.endsWith('.app')) {
          artifacts.push(full);
        } else {
          visit(full);
        }
        continue;
      }
      if (/\.(dmg|msi|deb|exe|appimage)$/i.test(entry.name)) {
        if (versionedCopyPattern.test(entry.name)) continue;
        if (!matchesCurrentVersion(entry.name)) continue;
        artifacts.push(full);
      }
    }
  };

  visit(bundleDir);
  return artifacts;
};

const getArtifactExtension = (artifactPath) => {
  const base = path.basename(artifactPath);
  if (base.endsWith('.app')) return 'app';
  const ext = path.extname(base);
  return ext.startsWith('.') ? ext.slice(1) : ext;
};

module.exports = {
  loadEnvSigning,
  bumpPatchVersion,
  readPackageJsonVersion,
  updatePackageJsonVersion,
  updateTauriConfVersion,
  updateCargoTomlVersion,
  resolveNextDesktopBuildNumber,
  writeDesktopBuildMeta,
  getVersionedArtifactFilename,
  copyVersionedArtifact,
  findLatestBundleDir,
  collectInstallArtifacts,
  getArtifactExtension,
  writeTextFile,
};
