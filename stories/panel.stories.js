// 옆 패널의 경우별 모습. 실제 확장과 같은 panel.html 본문, panel.css, panel-view.js로 그린다.
import markup from "../src/panel.html?raw";
import "../src/panel.css";
import { createPanelView } from "../src/panel-view.js";

const place = { name: "명랑부대찌개&낙곱새 외대점" };
const best = {
  id: "326305706",
  name: "명랑부대찌개 외대점",
  address: "서울 동대문구 휘경로 17",
  score: 0.92,
  confidence: "high",
};
const others = [
  {
    id: "1",
    name: "명랑부대 외대본점",
    address: "서울 동대문구 휘경로 21",
    score: 0.62,
    confidence: "low",
  },
  {
    id: "2",
    name: "외대 앞 국밥",
    address: "서울 동대문구 이문로 107",
    score: 0.31,
    confidence: "none",
  },
];

// panel.html의 body 안쪽(정보 줄, 안내 영역, iframe)만 꺼낸다. script는 넣지 않는다.
function panelBody() {
  const doc = new DOMParser().parseFromString(markup, "text/html");
  doc.querySelectorAll("script").forEach((s) => s.remove());
  const frame = document.createElement("div");
  // 실제 옆 패널처럼 세로로 쌓고 높이를 준다(panel.css는 body에 이 배치를 준다).
  frame.style.cssText =
    "display: flex; flex-direction: column; width: 420px; height: 560px; border: 1px solid #e5e5e5;";
  frame.innerHTML = doc.body.innerHTML;
  return frame;
}

export default {
  title: "옆 패널",
  render: ({ show }) => {
    const frame = panelBody();
    const view = createPanelView(frame, place, {
      onClose: () => console.info("패널 닫기"),
      onRetry: () => console.info("다시 시도"),
    });
    show(view);
    return frame;
  },
};

export const 찾는_중 = { args: { show: (view) => view.showLoading() } };

export const 찾음 = {
  args: { show: (view) => view.showResult({ status: "high", kakao: best, candidates: [best] }) },
};

export const 확실하지_않음 = {
  args: {
    show: (view) =>
      view.showResult({
        status: "low",
        kakao: others[0],
        candidates: [others[0], best, others[1]],
      }),
  },
};

export const 카카오맵에_없음 = {
  args: { show: (view) => view.showResult({ status: "none", candidates: others }) },
};

export const 카카오맵에_없음_후보도_없음 = {
  args: { show: (view) => view.showResult({ status: "none", candidates: [] }) },
};

export const 오류 = { args: { show: (view) => view.showResult({ status: "error" }) } };
