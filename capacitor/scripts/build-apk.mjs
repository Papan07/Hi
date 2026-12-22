import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const androidDir = path.resolve(__dirname, "..", "android");

const candidateHomes = [
  "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home",
  "/opt/homebrew/opt/openjdk@21",
  "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home",
  "/opt/homebrew/opt/openjdk@17",
  "/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home",
  "/usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home",
  "/Applications/Android Studio.app/Contents/jbr/Contents/Home",
  process.env.JAVA_HOME,
].filter(Boolean);

function getJavaMajor(javaHome) {
  const bin = javaHome ? path.join(javaHome, "bin", "java") : "java";
  const res = spawnSync(bin, ["-version"], { encoding: "utf8" });
  return parseJavaMajor(`${res.stdout ?? ""}\n${res.stderr ?? ""}`);
}

function parseJavaMajor(text) {
  const match = /version "(\d+)(?:\.(\d+))?/.exec(text);
  if (!match) return null;
  const first = Number.parseInt(match[1], 10);
  return first === 1 && match[2] ? Number.parseInt(match[2], 10) : first;
}

let selectedHome = null;
for (const candidate of candidateHomes) {
  if (!existsSync(path.join(candidate, "bin", "java"))) continue;
  const major = getJavaMajor(candidate);
  if (major && major >= 17 && major <= 21) {
    selectedHome = candidate;
    break;
  }
}

if (!selectedHome) {
  console.error(
    [
      "",
      "❌ Compatible JDK (Java 17 or 21) not found. Your system currently defaults to Java 24,",
      "   which Gradle 8.11.1 / Android Gradle Plugin does not support.",
      "",
      "Run this once to install Java 21, then re-run `npm run build:apk`:",
      "   brew install openjdk@21",
      "",
    ].join("\n")
  );
  process.exit(1);
}

const env = { ...process.env, JAVA_HOME: selectedHome };
const res = spawnSync("./gradlew", ["assembleDebug"], {
  cwd: androidDir,
  stdio: "inherit",
  env,
});

if (res.status === 0) {
  console.log(
    "\n✅ APK ready at: capacitor/android/app/build/outputs/apk/debug/app-debug.apk"
  );
}
process.exit(res.status ?? 1);
