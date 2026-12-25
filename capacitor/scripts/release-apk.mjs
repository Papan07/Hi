import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const capacitorDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(capacitorDir, "..");
const gradlePath = path.join(capacitorDir, "android", "app", "build.gradle");
const capacitorPkgPath = path.join(capacitorDir, "package.json");
const appVersionPath = path.join(repoRoot, "hi.", "lib", "app-version.ts");
const builtApkPath = path.join(
  capacitorDir,
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk"
);
const publicDownloadsDir = path.join(repoRoot, "hi.", "public", "downloads");
const publicApkPath = path.join(publicDownloadsDir, "hiee-latest.apk");

function parseArgs(argv) {
  let explicitVersion = null;
  let bump = "patch";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--version" && argv[i + 1]) {
      explicitVersion = argv[i + 1].trim().replace(/^v/i, "");
      i += 1;
    } else if (arg === "--bump" && argv[i + 1]) {
      bump = argv[i + 1].trim();
      i += 1;
    } else if (/^\d+\.\d+\.\d+$/.test(arg.replace(/^v/i, ""))) {
      explicitVersion = arg.replace(/^v/i, "");
    }
  }
  return { explicitVersion, bump };
}

function bumpSemver(current, kind) {
  const [major = 1, minor = 0, patch = 0] = current
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  if (kind === "major") return `${major + 1}.0.0`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

const { explicitVersion, bump } = parseArgs(process.argv.slice(2));
const gradleSource = readFileSync(gradlePath, "utf8");

const codeMatch = /versionCode\s+(\d+)/.exec(gradleSource);
const nameMatch = /versionName\s+"([^"]+)"/.exec(gradleSource);
if (!codeMatch || !nameMatch) {
  console.error("❌ Could not find versionCode or versionName in build.gradle");
  process.exit(1);
}

const prevCode = Number.parseInt(codeMatch[1], 10);
const prevName = nameMatch[1];
const nextCode = prevCode + 1;
const nextName = explicitVersion || bumpSemver(prevName, bump);

if (!/^\d+\.\d+\.\d+$/.test(nextName)) {
  console.error(`❌ Invalid version "${nextName}". Expected format X.Y.Z`);
  process.exit(1);
}

const updatedGradle = gradleSource
  .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${nextName}"`);
writeFileSync(gradlePath, updatedGradle, "utf8");

if (existsSync(capacitorPkgPath)) {
  const pkg = JSON.parse(readFileSync(capacitorPkgPath, "utf8"));
  pkg.version = nextName;
  writeFileSync(capacitorPkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
}

if (existsSync(appVersionPath)) {
  const versionTs = readFileSync(appVersionPath, "utf8");
  const updatedVersionTs = versionTs.replace(
    /export const LATEST_APK_VERSION = "[^"]+";/,
    `export const LATEST_APK_VERSION = "${nextName}";`
  );
  writeFileSync(appVersionPath, updatedVersionTs, "utf8");
}

console.log(
  `📦 Bumped Capacitor Android version: v${prevName} (${prevCode}) -> v${nextName} (${nextCode})`
);

const buildRes = spawnSync("node", ["scripts/build-apk.mjs"], {
  cwd: capacitorDir,
  stdio: "inherit",
});

if (buildRes.status !== 0 || !existsSync(builtApkPath)) {
  console.error("❌ APK build failed; version files were updated to v" + nextName);
  process.exit(buildRes.status ?? 1);
}

mkdirSync(publicDownloadsDir, { recursive: true });
copyFileSync(builtApkPath, publicApkPath);

console.log(`\n✅ Published APK v${nextName} to: hi./public/downloads/hiee-latest.apk`);
console.log(
  `👉 Deploy \`hi.\` to Vercel so existing APK users see v${nextName} in Settings -> App Version.`
);
