// 노란 막대의 화면만 그린다. 네이버 페이지를 읽거나 background에 묻는 일은 place-bar.js가 한다.
// 콘텐츠 스크립트는 import를 쓸 수 없어서, manifest에서 place-bar.js보다 먼저 불러 전역(KakaoReviewBar)으로 넘긴다.
// Storybook도 이 파일을 불러 경우별 막대를 그린다(stories/bar.stories.js).
(() => {
  // 문자열을 그대로 돌려주는 태그. 붙여 두면 Prettier와 편집기가 안쪽을 CSS로 읽고 정리한다.
  const css = String.raw;
  const STYLE = css`
    :host {
      all: initial;
      display: block;
    }
    * {
      box-sizing: border-box;
    }
    .bar {
      all: unset;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 8px;
      width: calc(100% - 2 * var(--bar-inset, 16px));
      min-height: 48px;
      margin: 10px var(--bar-inset, 16px);
      padding: 8px 10px 8px 16px;
      border-radius: 10px;
      background: #f9e54e;
      color: #191919;
      cursor: pointer;
      font:
        14px/1.4 "Noto Sans KR",
        -apple-system,
        BlinkMacSystemFont,
        "Apple SD Gothic Neo",
        "Malgun Gothic",
        sans-serif;
    }
    .bar:hover {
      background: #f5df3a;
    }
    .bar:focus-visible {
      outline: 2px solid #191919;
      outline-offset: 2px;
    }
    .brand {
      flex: none;
      font-weight: 700;
    }
    .stats {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      overflow: hidden;
    }
    .score {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 15px;
      font-weight: 700;
    }
    .score svg {
      flex: none;
    }
    .counts {
      color: #3d3a2a;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .muted {
      color: #4a4636;
    }
    .go {
      flex: none;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: #fff;
      transition: transform 0.15s;
    }
    .bar[aria-expanded="true"] .go {
      transform: rotate(180deg);
    }
  `;

  const STAR = `<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="#191919" d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>`;
  const ARROW = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="#191919" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5l4.5 4.5L6 12.5"/></svg>`;
  const RETRY = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#191919" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 1 1-1.46-3.54"/><path d="M13 2.5v3h-3"/></svg>`;
  const fmt = (n) => n.toLocaleString("ko-KR");

  // 서버 오류, 연결 실패, 알 수 없는 응답은 모두 오류로 본다.
  // 같은 장소는 찾았는데 별점·후기 수를 못 받은 경우도 다시 시도할 수 있게 오류로 본다.
  const isError = (result) =>
    result !== undefined &&
    (!["high", "low", "none"].includes(result?.status) ||
      (result.status === "high" && !result.stats));

  function statsHtml(result) {
    if (result === undefined) return `<span class="muted">불러오는 중…</span>`;
    if (isError(result)) return `<span class="muted">오류가 발생했습니다</span>`;
    if (result.status === "none") return `<span class="muted">카카오맵에서 찾을 수 없습니다</span>`;
    const s = result.status === "high" ? result.stats : null;
    // 같은 장소라고 확신하지 못하면 숫자 없이 패널만 연다.
    if (!s) return `<span class="counts">리뷰 보기</span>`;
    // 후기가 0개면 별점도 0.0이라 의미가 없으니 별점을 빼고 "후기 없음"이라고 쓴다.
    const noReviews = s.reviews === 0;
    const parts = [];
    if (noReviews) parts.push("후기 없음");
    else if (s.reviews !== null) parts.push(`후기 ${fmt(s.reviews)}`);
    if (s.blogs !== null) parts.push(`블로그 ${fmt(s.blogs)}`);
    const score =
      s.rating !== null && !noReviews
        ? `<span class="score">${STAR}${s.rating.toFixed(1)}</span>`
        : "";
    return `${score}<span class="counts">${parts.join(" · ")}</span>`;
  }

  function describe(result) {
    if (isError(result)) return "오류가 발생했습니다. 다시 시도";
    const s = result?.status === "high" ? result.stats : null;
    if (!s) return "카카오맵 리뷰 패널 열기";
    const bits = [];
    if (s.reviews === 0) bits.push("후기 없음");
    else {
      if (s.rating !== null) bits.push(`별점 ${s.rating.toFixed(1)}`);
      if (s.reviews !== null) bits.push(`후기 ${fmt(s.reviews)}개`);
    }
    if (s.blogs !== null) bits.push(`블로그 ${fmt(s.blogs)}개`);
    return `카카오맵 ${bits.join(", ")}. 리뷰 패널 열기`;
  }

  /**
   * 막대를 만든다. 오류일 때 누르면 onRetry, 그 밖에는 onToggle을 부른다.
   * @param {{ onToggle?: () => void, onRetry?: () => void }} handlers
   */
  function createBar({ onToggle = () => {}, onRetry = () => {} } = {}) {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>${STYLE}</style>
      <button class="bar" type="button" aria-expanded="false">
        <span class="brand">카카오맵</span>
        <span class="stats"></span>
        <span class="go" aria-hidden="true"></span>
      </button>`;
    const button = root.querySelector(".bar");
    let current;

    function setResult(result) {
      current = result;
      root.querySelector(".stats").innerHTML = statsHtml(result);
      root.querySelector(".go").innerHTML = isError(result) ? RETRY : ARROW;
      button.setAttribute("aria-label", describe(result));
    }

    button.addEventListener("click", () => (isError(current) ? onRetry() : onToggle()));
    setResult(undefined);

    return {
      host,
      setResult,
      setOpen(open) {
        button.setAttribute("aria-expanded", String(open));
      },
    };
  }

  globalThis.KakaoReviewBar = { createBar };
})();
