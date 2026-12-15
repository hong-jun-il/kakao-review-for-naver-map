// 실행 환경마다 쓸 수 있는 전역 변수가 달라서 폴더별로 나눈다.
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/", "dist/", "worker/.wrangler/", "storybook-static/"] },
  js.configs.recommended,
  {
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      eqeqeq: ["error", "always"],
      "prefer-const": "error",
      "no-var": "error",
    },
  },
  // 확장의 콘텐츠 스크립트·패널·옵션 페이지: 브라우저 + chrome API
  {
    files: ["src/**/*.js"],
    languageOptions: { globals: { ...globals.browser, ...globals.webextensions } },
  },
  // place-bar.js는 먼저 불린 bar-view.js가 남긴 전역을 쓴다(콘텐츠 스크립트는 import를 못 쓴다).
  {
    files: ["src/place-bar.js"],
    languageOptions: { globals: { KakaoReviewBar: "readonly" } },
  },
  // 확장의 백그라운드: 서비스 워커 + chrome API
  {
    files: ["src/background.js"],
    languageOptions: { globals: { ...globals.serviceworker, ...globals.webextensions } },
  },
  // 개발용 가짜 chrome API는 브라우저에서 돈다.
  {
    files: ["dev/fake-chrome.js"],
    languageOptions: { globals: globals.browser },
  },
  // 개발 서버·빌드 스크립트·테스트: Node
  {
    files: ["dev/server.js", "dev/**/*.mjs", "test/**/*.js", "eslint.config.js"],
    languageOptions: { globals: globals.node },
  },
  // Storybook: 이야기 파일은 브라우저, 설정 파일은 Node에서 돈다.
  {
    files: ["stories/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [".storybook/**/*.js"],
    languageOptions: { globals: globals.node },
  },
  // Cloudflare Worker: 서비스 워커와 같은 전역(fetch, Request, caches)
  {
    files: ["worker/src/**/*.js"],
    languageOptions: { globals: globals.serviceworker },
  },
];
