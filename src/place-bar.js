// 네이버 장소 상세(pcmap.place.naver.com, 지도 왼쪽 장소 패널의 iframe)에
// 노란 "카카오맵 ★ 3.8 후기 214 · 블로그 87  >" 막대를 넣는다.
// 막대를 누르면 바깥 지도 페이지(map.naver.com)에 옆 패널을 열어 달라고 알린다.
// 막대의 모양은 bar-view.js(KakaoReviewBar)가 그리고, 이 파일은 네이버 페이지를 읽고 결과를 넘기는 일만 한다.
(() => {
  if (window.top === window) return;
  const SOURCE = "kakao-review-companion";
  const HOST_ID = "kakao-review-companion-bar";
  const WAIT_MS = 4000;
  const PAGE_INSET = 16;

  // 바깥 페이지가 네이버 지도일 때만 동작한다.
  const TOP_ORIGIN = "https://map.naver.com";
  const origins = location.ancestorOrigins ?? [];
  const topOrigin = origins[origins.length - 1];
  if (topOrigin !== TOP_ORIGIN) return;

  function placeIdFromPath() {
    const match = location.pathname.match(/\/(\d{5,})(?:\/|$)/);
    return match ? match[1] : null;
  }

  function cleanTitle(text) {
    return (text ?? "").replace(/\s*[:|\-–]\s*네이버.*$/, "").trim();
  }

  function readName() {
    const title = document.querySelector("#_title");
    if (title?.firstElementChild?.textContent?.trim())
      return title.firstElementChild.textContent.trim();
    const og = document.querySelector('meta[property="og:title"]')?.content;
    if (cleanTitle(og)) return cleanTitle(og);
    return cleanTitle(document.title) || null;
  }

  // 페이지에 들어 있는 초기 데이터에서 좌표와 주소를 찾는다. 없으면 이름만 쓴다.
  function readDetail(id) {
    const source =
      [...document.scripts].map((s) => s.textContent).find((t) => t.includes("__APOLLO_STATE__")) ??
      "";
    const at = source.indexOf(`PlaceDetailBase:${id}`);
    const near = at >= 0 ? source.slice(at, at + 6000) : source;
    const x = near.match(/"x":"?(1[23]\d\.\d+)"?/)?.[1];
    const y = near.match(/"y":"?(3\d\.\d+)"?/)?.[1];
    const address =
      near.match(/"roadAddress":"([^"]+)"/)?.[1] ?? near.match(/"address":"([^"]+)"/)?.[1];
    // 업종("부대찌개,전골"). 서버가 이름으로 못 찾을 때 같은 건물의 같은 업종 가게를 찾는 데 쓴다.
    const category =
      near.match(/"category":"([^"]+)"/)?.[1] ??
      document.querySelector("#_title")?.children[1]?.textContent?.trim();
    return { x, y, address, category };
  }

  // 이름, 별점, 영업 시간 묶음 바로 아래(사진 위)에 넣는다.
  // 그 묶음 안의 "리뷰 3,688" 링크(/review/visitor)나 이름 칸(#_title)에서 바깥 상자로 올라가되,
  // 사진(img)이나 탭 목록을 품은 상자 직전에서 멈추고 그 뒤에 넣는다.
  // 네이버의 클래스 이름은 자주 바뀌어서 쓰지 않는다. 둘 다 없으면 탭 목록(홈, 메뉴, 리뷰 …) 위에 넣는다.
  function findSpot() {
    const anchor =
      document.querySelector('a[href*="/review/visitor"]') ?? document.querySelector("#_title");
    if (anchor) {
      let el = anchor;
      while (
        el.parentElement &&
        el.parentElement !== document.body &&
        !el.parentElement.querySelector('img, [role="tablist"]')
      ) {
        el = el.parentElement;
      }
      return { el, where: "after" };
    }
    let tabs = document.querySelector('[role="tablist"]');
    if (!tabs) return null;
    while (
      tabs.parentElement &&
      tabs.parentElement !== document.body &&
      tabs.parentElement.children.length === 1
    ) {
      tabs = tabs.parentElement;
    }
    return { el: tabs, where: "before" };
  }

  function waitForSpot() {
    return new Promise((resolve) => {
      const found = findSpot();
      if (found) return resolve(found);
      const observer = new MutationObserver(() => {
        const spot = findSpot();
        if (spot) {
          observer.disconnect();
          clearTimeout(timer);
          resolve(spot);
        }
      });
      const timer = setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, WAIT_MS);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    });
  }

  let current = null; // { id, place, bar }

  function send(type, extra = {}) {
    if (!current) return;
    window.top.postMessage({ source: SOURCE, type, place: current.place, ...extra }, TOP_ORIGIN);
  }

  async function mount() {
    const id = placeIdFromPath();
    if (!id || current?.id === id) return;
    const name = readName();
    if (!name) return;
    document.getElementById(HOST_ID)?.remove();

    const place = { id, name, ...readDetail(id) };
    const bar = KakaoReviewBar.createBar({
      onToggle: () => send("toggle"),
      onRetry: () => lookup(id, place, bar),
    });
    bar.host.id = HOST_ID;
    current = { id, place, bar };
    // 막대 넣을 자리를 기다리는 동안 먼저 묻는다.
    lookup(id, place, bar);

    const spot = await waitForSpot();
    if (current?.id !== id) return;
    if (spot) {
      spot.el[spot.where](bar.host);
      // 네이버 글자들은 패널 왼쪽에서 16px 들어가 있다. 막대가 이미 여백 있는 상자 안에 들어가면
      // 막대 자체 여백을 그만큼 줄여, 여백이 겹쳐 좁아지지 않고 네이버 글자와 양 끝이 맞게 한다.
      const left = bar.host.getBoundingClientRect().left;
      bar.host.style.setProperty("--bar-inset", `${Math.max(0, PAGE_INSET - Math.round(left))}px`);
    } else {
      // 네이버 화면 구조가 예상과 달라도 막대는 보이게 패널 맨 위에 넣는다.
      console.info(
        "[네이버 카카오 후기 같이 보기] 장소 이름이나 탭 목록을 찾지 못해 막대를 패널 맨 위에 넣었습니다.",
      );
      document.body.prepend(bar.host);
    }
    send("place");
  }

  // background에 같은 카카오 장소와 숫자를 묻는다. 오류는 background가 기억하지 않으므로, 다시 시도하면 새로 묻는다.
  async function lookup(id, place, bar) {
    bar.setResult(undefined);
    const result = await chrome.runtime
      .sendMessage({ type: "lookup", place })
      .catch(() => ({ status: "error" }));
    if (current?.id !== id) return;
    bar.setResult(result);
  }

  // 옆 패널이 열리고 닫힐 때 바깥 페이지가 알려 준다. 화살표 방향만 바꾼다.
  window.addEventListener("message", (event) => {
    if (event.origin !== TOP_ORIGIN || event.data?.source !== SOURCE || event.data.type !== "state")
      return;
    current?.bar.setOpen(Boolean(event.data.open));
  });

  mount();
  // 이름이 늦게 그려지거나, 패널 안에서 다른 장소로 넘어가는 경우를 따라간다.
  setInterval(mount, 700);
})();
