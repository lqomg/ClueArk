/* eslint-disable no-undef */
/**
 * 本地 Tauri 桌面端 Release 构建（自动 bump 版本 + 版本化安装包文件名）
 *
 * 用法：
 *   npm run build:desktop
 *   node ./scripts/build-production-desktop.cjs --no-bump   # 不递增版本，仅复制版本化产物名
 *   node ./scripts/build-production-desktop.cjs --publish   # 构建完成后上传 R2、更新官网链接
 */
const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  bumpPatchVersion,
  readPackageJsonVersion,
  updatePackageJsonVersion,
  updateTauriConfVersion,
  updateCargoTomlVersion,
  resolveNextDesktopBuildNumber,
  writeDesktopBuildMeta,
  copyVersionedArtifact,
  findLatestBundleDir,
  collectInstallArtifacts,
  getArtifactExtension,
  writeTextFile,
  loadEnvSigning,
} = require('./build-version-desktop.cjs');

const frontendDir = path.join(__dirname, '..');
const tauriDir = path.join(frontendDir, 'src-tauri');
const skipVersionBump = process.argv.includes('--no-bump');
const shouldPublish = process.argv.includes('--publish');
const publishScript = path.join(__dirname, '..', '..', 'scripts', 'app-release', 'publish.mjs');
const { ensureAppReleaseDeps } = require('../../scripts/app-release/ensure-deps.cjs');
const rollbackFiles = new Map();

/**
 * Windows 上 execFileSync('npx') 会 ENOENT（没有 npx.exe）。
 * 优先用当前 node 跑本地 @tauri-apps/cli 的 tauri.js；Windows 再回退 .bin/tauri.cmd。
 */
const resolveTauriCliInvocation = (dir, platform = process.platform) => {
  const tauriJs = path.join(dir, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
  if (fs.existsSync(tauriJs)) {
    return { command: process.execPath, argsPrefix: [tauriJs], shell: false };
  }
  if (platform === 'win32') {
    const tauriCmd = path.join(dir, 'node_modules', '.bin', 'tauri.cmd');
    if (fs.existsSync(tauriCmd)) {
      return { command: tauriCmd, argsPrefix: [], shell: true };
    }
    return { command: 'npx.cmd', argsPrefix: ['tauri'], shell: true };
  }
  const tauriBin = path.join(dir, 'node_modules', '.bin', 'tauri');
  if (fs.existsSync(tauriBin)) {
    return { command: tauriBin, argsPrefix: [], shell: false };
  }
  return { command: 'npx', argsPrefix: ['tauri'], shell: false };
};

const runTauriCli = (dir, subArgs, options = {}) => {
  const cli = resolveTauriCliInvocation(dir);
  execFileSync(cli.command, [...cli.argsPrefix, ...subArgs], {
    cwd: dir,
    env: options.env ?? process.env,
    stdio: options.stdio ?? ['ignore', 'pipe', 'pipe'],
    shell: cli.shell,
    windowsHide: true,
  });
};

const PUBLISH_TARGETS_BY_EXT = {
  exe: 'windows',
  msi: 'windows-msi',
  dmg: 'macos',
};

const main = () => {
const currentVersion = readPackageJsonVersion(frontendDir) || '0.1.0';
const nextVersion = skipVersionBump ? currentVersion : bumpPatchVersion(currentVersion);
const nextBuildNumber = skipVersionBump
  ? resolveNextDesktopBuildNumber(frontendDir) - 1 || 1
  : resolveNextDesktopBuildNumber(frontendDir);

console.log(`\n🔨 开始构建 Tauri 桌面端 Release...`);
console.log(`   Version: ${nextVersion} (${nextBuildNumber})\n`);

try {
  loadEnvSigning(frontendDir);

  // macOS 用 icon.icns（gitignore，仅本机生成）；不跑这步会继续用过期的方舟旧标。
  const iconSource = path.join(frontendDir, '..', 'app', 'assets', 'images', 'icon.png');
  if (!fs.existsSync(iconSource)) {
    throw new Error(`桌面端图标源不存在: ${iconSource}`);
  }
  console.log('🎨 从 app/assets/images/icon.png 重新生成 src-tauri/icons（含 icon.icns）…');
  runTauriCli(frontendDir, ['icon', iconSource], { stdio: 'inherit' });

  if (!skipVersionBump) {
    const packageUpdated = updatePackageJsonVersion(frontendDir, nextVersion, rollbackFiles);
    const tauriUpdated = updateTauriConfVersion(tauriDir, nextVersion, rollbackFiles);
    const cargoUpdated = updateCargoTomlVersion(tauriDir, nextVersion, rollbackFiles);
    writeDesktopBuildMeta(frontendDir, nextBuildNumber, rollbackFiles);

    if (packageUpdated) console.log(`   已更新 frontend/package.json version: ${nextVersion}`);
    if (tauriUpdated) console.log(`   已更新 src-tauri/tauri.conf.json version: ${nextVersion}`);
    if (cargoUpdated) console.log(`   已更新 src-tauri/Cargo.toml version: ${nextVersion}`);
    console.log(`   已更新 desktop-build-meta.json buildNumber: ${nextBuildNumber}\n`);
  }

  execSync('npm run tauri:build', {
    cwd: frontendDir,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });

  const bundleDir = findLatestBundleDir(tauriDir);
  if (!bundleDir) {
    throw new Error('未找到 Tauri bundle 目录（src-tauri/target/**/release/bundle）');
  }

  const artifacts = collectInstallArtifacts(bundleDir, { version: nextVersion });
  if (artifacts.length === 0) {
    throw new Error(`bundle 目录内未找到安装包: ${bundleDir}`);
  }

  console.log('\n✅ 构建完成！');
  console.log(`   Bundle 目录: ${bundleDir}`);

  const versionedPaths = [];
  for (const artifactPath of artifacts) {
    const ext = getArtifactExtension(artifactPath);
    const versionedPath = copyVersionedArtifact(
      artifactPath,
      'desktop',
      nextVersion,
      nextBuildNumber,
      ext,
    );
    versionedPaths.push(versionedPath);
    console.log(`   默认产物: ${artifactPath}`);
    console.log(`   版本化产物: ${versionedPath}`);
  }

  console.log(`\n✅ 版本: ${nextVersion} (${nextBuildNumber})`);
  console.log(`   共 ${versionedPaths.length} 个版本化安装包`);

  if (shouldPublish) {
    const publishJobs = versionedPaths
      .map((artifactPath) => {
        const ext = path.extname(artifactPath).slice(1).toLowerCase();
        const target = PUBLISH_TARGETS_BY_EXT[ext];
        return target ? { artifactPath, target } : null;
      })
      .filter(Boolean);

    if (publishJobs.length === 0) {
      console.warn('\n⚠ --publish 已指定，但未找到可发布的 .exe / .msi / .dmg 产物，跳过官网链接更新');
    } else {
      console.log('\n📤 发布桌面安装包到 R2 并更新官网链接...');
      ensureAppReleaseDeps();
      for (const { artifactPath, target } of publishJobs) {
        execSync(
          `node "${publishScript}" --target ${target} --file "${artifactPath}"`,
          { stdio: 'inherit', cwd: frontendDir },
        );
      }
    }

  }
} catch (error) {
  for (const [filePath, prevContent] of rollbackFiles.entries()) {
    try {
      writeTextFile(filePath, prevContent);
    } catch {
      /* ignore rollback errors */
    }
  }
  console.error('\n❌ 桌面端构建失败！');
  if (error instanceof Error && error.message) {
    console.error(`   ${error.message}`);
  }
  process.exit(1);
}
};

if (require.main === module) {
  main();
}

module.exports = {
  resolveTauriCliInvocation,
};
