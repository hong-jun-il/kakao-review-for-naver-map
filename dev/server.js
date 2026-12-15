// 확장 프로그램을 설치하지 않고 화면을 확인하는 개발용 서버.
// /restaurant/<id>/home 은 네이버 장소 상세를 흉내 낸 dev/naver-place.html을 돌려주고,
// src/panel.html 에는 chrome API 대역(dev/fake-chrome.js)을 끼워 넣는다.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.env.PORT ?? 5173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
};
const shim = '<script src="/dev/fake-chrome.js"></script>';

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  let file = /^\/restaurant\/\d+/.test(pathname)
    ? "dev/naver-place.html"
    : pathname.replace(/^\/+/, "") || "dev/naver-map.html";
  file = normalize(file);
  if (file.startsWith("..")) return res.writeHead(403).end();
  try {
    let body = await readFile(join(root, file));
    if (file === normalize("src/panel.html"))
      body = body.toString().replace("<head>", `<head>${shim}`);
    // 배포 코드는 네이버 주소만 믿는다. 개발용 화면에서는 그 주소를 이 서버 주소로 바꿔서 내보낸다.
    if (file === normalize("src/place-bar.js") || file === normalize("src/side-panel.js")) {
      body = body
        .toString()
        .replaceAll("https://map.naver.com", `http://localhost:${port}`)
        .replaceAll("https://pcmap.place.naver.com", `http://localhost:${port}`);
    }
    res
      .writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" })
      .end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(port, () => console.log(`http://localhost:${port}/`));
