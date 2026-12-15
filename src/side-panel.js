// 네이버 지도(map.naver.com)에서, 장소 패널 안의 노란 막대를 누르면
// 장소 패널 바로 옆에 같은 크기의 패널을 열어 카카오맵 장소 페이지를 보여 준다.
// 리뷰는 읽지 않는다. 패널 안쪽은 확장 프로그램의 panel.html이 맡는다.
(() => {
  const SOURCE = "kakao-review-companion";
  const HOST_ID = "kakao-review-companion";
  const PLACE_FRAME = "#entryIframe";
  const MIN_WIDTH = 440;
  const PLACE_ORIGIN = "https://pcmap.place.naver.com";

  // 문자열을 그대로 돌려주는 태그. 붙여 두면 Prettier와 편집기가 안쪽을 CSS로 읽고 정리한다.
  const css = String.raw;
  const STYLE = css`
    :host {
      all: initial;
    }
    * {
      box-sizing: border-box;
    }
    .panel {
      position: fixed;
      z-index: 2147483645;
      display: flex;
      flex-direction: column;
      background: #fff;
      border-left: 1px solid #e3e3e3;
      box-shadow: 4px 0 12px rgba(0, 0, 0, 0.08);
      font:
        14px/1.45 "Noto Sans KR",
        -apple-system,
        BlinkMacSystemFont,
        "Apple SD Gothic Neo",
        "Malgun Gothic",
        sans-serif;
      color: #191919;
    }
    .panel[hidden] {
      display: none;
    }
    iframe {
      flex: 1;
      width: 100%;
      border: 0;
    }
  `;

  const host = document.createElement("div");
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>${STYLE}</style>
    <section class="panel" aria-label="카카오맵 후기" hidden></section>`;

  const panel = root.querySelector(".panel");
  let place = null;
  let loadedFor = null;
  let isOpen = false;

  function frameSrc() {
    const params = new URLSearchParams({ id: place.id, name: place.name });
    if (place.address) params.set("address", place.address);
    if (place.category) params.set("category", place.category);
    if (place.x && place.y) {
      params.set("x", place.x);
      params.set("y", place.y);
    }
    return `${chrome.runtime.getURL("src/panel.html")}?${params}`;
  }

  function load() {
    if (!place || loadedFor === place.id) return;
    loadedFor = place.id;
    panel.querySelector("iframe")?.remove();
    const frame = document.createElement("iframe");
    frame.title = `카카오맵 후기: ${place.name}`;
    frame.src = frameSrc();
    panel.append(frame);
  }

  function tellPlaceFrame() {
    document
      .querySelector(PLACE_FRAME)
      ?.contentWindow?.postMessage({ source: SOURCE, type: "state", open: isOpen }, PLACE_ORIGIN);
  }

  function setOpen(next) {
    isOpen = next;
    if (next) load();
    layout();
    tellPlaceFrame();
  }

  // 네이버 장소 패널 바로 오른쪽에, 화면 맨 위부터 바닥까지 연다.
  // 카카오맵 모바일 화면은 네이버 장소 패널 폭(약 390px)에서 오른쪽이 잘려서 MIN_WIDTH까지 넓힌다.
  // 화면이 좁으면 창 오른쪽 끝을 넘지 않게 줄인다.
  // 장소 패널이 닫히면 같이 닫는다.
  function layout() {
    const rect = document.querySelector(PLACE_FRAME)?.getBoundingClientRect();
    const visible = Boolean(isOpen && place && rect && rect.width > 0 && rect.height > 0);
    panel.hidden = !visible;
    if (!visible) return;
    const left = Math.round(rect.right);
    const width = Math.min(Math.max(Math.round(rect.width), MIN_WIDTH), window.innerWidth - left);
    Object.assign(panel.style, {
      left: `${left}px`,
      top: "0px",
      width: `${width}px`,
      height: "100vh",
    });
  }

  // 옆 패널 안(panel.html)의 닫기 버튼
  const EXTENSION_ORIGIN = new URL(chrome.runtime.getURL("")).origin;
  window.addEventListener("message", (event) => {
    if (
      event.origin !== EXTENSION_ORIGIN ||
      event.data?.source !== SOURCE ||
      event.data.type !== "close"
    )
      return;
    setOpen(false);
  });

  window.addEventListener("message", (event) => {
    if (event.origin !== PLACE_ORIGIN || event.data?.source !== SOURCE) return;
    const next = event.data.place;
    if (!next?.id || !next?.name) return;
    const changed = place?.id !== next.id;
    place = next;

    if (event.data.type === "toggle") {
      setOpen(!isOpen);
      return;
    }
    if (changed && isOpen) load();
    tellPlaceFrame();
    layout();
  });

  document.documentElement.append(host);
  setInterval(layout, 300);
  window.addEventListener("resize", layout);
})();
