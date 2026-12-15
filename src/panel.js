// 옆 패널 안쪽. background.js가 찾은 카카오 장소를 받아 카카오맵 장소 페이지의 후기 탭을 그대로 띄운다.
// 카카오에 직접 요청하지 않고, 리뷰 내용을 읽거나 저장하지 않는다. 화면은 panel-view.js가 그린다.
import { createPanelView } from "./panel-view.js";

const params = new URLSearchParams(location.search);
const place = {
  id: params.get("id") ?? "",
  name: params.get("name") ?? "",
  address: params.get("address") ?? "",
  category: params.get("category") ?? "",
  x: params.get("x"),
  y: params.get("y"),
};

const view = createPanelView(document, place, {
  // 닫기는 바깥 지도 페이지(side-panel.js)가 처리한다.
  onClose() {
    const parentOrigin = location.ancestorOrigins?.[0] ?? "*";
    window.parent.postMessage({ source: "kakao-review-companion", type: "close" }, parentOrigin);
  },
  onRetry: run,
});

async function run() {
  if (!place.id || !place.name) {
    view.showError();
    return;
  }
  view.showLoading();
  // 막대가 이미 요청했으면 background가 기억해 둔 결과를 그대로 받는다. 오류는 기억하지 않으므로 다시 시도하면 새로 묻는다.
  const result = await chrome.runtime
    .sendMessage({ type: "lookup", place })
    .catch(() => ({ status: "error" }));
  view.showResult(result);
}

run();
