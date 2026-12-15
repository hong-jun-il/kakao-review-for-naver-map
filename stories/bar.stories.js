// 노란 막대의 경우별 모습. 실제 확장과 같은 src/bar-view.js로 그린다.
import "../src/bar-view.js";

const match = { status: "high", kakao: { id: "1" }, candidates: [] };

export default {
  title: "노란 막대",
  // 네이버 장소 패널과 같은 폭(약 390px)에 놓는다.
  render: ({ result, open }) => {
    const frame = document.createElement("div");
    frame.style.cssText = "width: 390px; background: #fff; border: 1px solid #e5e5e5;";
    const bar = globalThis.KakaoReviewBar.createBar({
      onToggle: () => console.info("패널 열기/닫기"),
      onRetry: () => console.info("다시 시도"),
    });
    bar.setResult(result);
    bar.setOpen(Boolean(open));
    frame.append(bar.host);
    return frame;
  },
};

export const 불러오는_중 = { args: { result: undefined } };

export const 찾음 = {
  args: { result: { ...match, stats: { rating: 4.5, reviews: 214, blogs: 1682 } } },
};

export const 찾음_패널_열림 = {
  args: { result: { ...match, stats: { rating: 4.5, reviews: 214, blogs: 1682 } }, open: true },
};

export const 숫자_일부만_받음 = {
  args: { result: { ...match, stats: { rating: null, reviews: null, blogs: 87 } } },
};

export const 후기_없음 = {
  args: { result: { ...match, stats: { rating: 0, reviews: 0, blogs: 12 } } },
};

export const 숫자_많음 = {
  args: { result: { ...match, stats: { rating: 3.9, reviews: 12840, blogs: 98765 } } },
};

export const 별점_요청_실패 = { args: { result: { ...match, stats: null } } };

export const 확실하지_않음 = {
  args: { result: { status: "low", kakao: { id: "1" }, candidates: [] } },
};

export const 카카오맵에_없음 = { args: { result: { status: "none", candidates: [] } } };

export const 오류 = { args: { result: { status: "error" } } };
