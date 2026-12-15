// Chrome 웹 스토어에 올릴 zip을 만든다. 실행: npm run package
// 확장 프로그램이 실제로 쓰는 파일(manifest.json, src/, icons/)만 넣고,
// 개발 도구(dev/, test/, .claude/ 등)는 넣지 않는다.
import { readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifest = JSON.parse(readFileSync(`${root}manifest.json`, "utf8"));
const INCLUDE = ["manifest.json", "src", "icons"];

// manifest가 가리키는 파일이 빠짐없이 있는지 먼저 본다.
const referenced = [
  ...Object.values(manifest.icons ?? {}),
  manifest.background?.service_worker,
  ...(manifest.content_scripts ?? []).flatMap((c) => c.js ?? []),
  ...(manifest.web_accessible_resources ?? []).flatMap((w) => w.resources),
].filter(Boolean);
const missing = referenced.filter((path) => !existsSync(`${root}${path}`));
if (missing.length) {
  console.error(`manifest.json이 가리키는 파일이 없습니다: ${missing.join(", ")}`);
  process.exit(1);
}

// 중계 서버 주소와 manifest 권한이 맞는지 본다. 주소가 비어 있으면 장소를 찾을 수 없다.
const relay =
  readFileSync(`${root}src/config.js`, "utf8").match(/RELAY_URL\s*=\s*"([^"]*)"/)?.[1] ?? "";
if (!relay) {
  console.warn(
    "주의: src/config.js의 RELAY_URL이 비어 있습니다. 이대로 올리면 확장 프로그램이 카카오 장소를 찾지 못합니다.",
  );
} else {
  const origin = new URL(relay).origin;
  if (!(manifest.host_permissions ?? []).some((p) => p.startsWith(origin))) {
    console.error(`manifest.json의 host_permissions에 중계 서버(${origin}/*)가 없습니다.`);
    process.exit(1);
  }
}

mkdirSync(`${root}dist`, { recursive: true });
const zipPath = `dist/naver-kakao-reviews-${manifest.version}.zip`;
rmSync(`${root}${zipPath}`, { force: true });
execFileSync("zip", ["-r", "-X", "-q", zipPath, ...INCLUDE, "-x", "*.DS_Store"], {
  cwd: root,
  stdio: "inherit",
});
console.log(zipPath);
