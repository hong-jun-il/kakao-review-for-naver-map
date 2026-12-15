// 네이버 장소에 맞는 카카오 장소를 찾고, 막대에 보여 줄 숫자(별점, 후기 수, 블로그 수)만 꺼낸다.
// 막대(place-bar.js)와 옆 패널(panel.js)이 같은 결과를 쓴다. 카카오 검색은 장소마다 한 번이다.
// - 사용자가 연 장소 하나에 대해서만 요청한다. 성공한 결과는 기억하고, 실패하면 다음에 열 때 다시 시도한다.
// - 응답에서 숫자 세 개만 남기고 나머지(후기 글, 사진 등)는 버린다. 저장하지 않는다(메모리 캐시만).
// - 카카오 로그인 쿠키를 보내지 않고, 요청 헤더를 꾸미지 않는다.
// - 같은 장소 찾기(검색과 점수 매기기)는 모두 서버(config.js의 RELAY_URL, worker/)가 한다. 사용자는 카카오 키를 넣지 않는다.
import { RELAY_URL } from "./config.js";
import { readStats } from "./stats.js";

// 네이버 장소 id → 같은 카카오 장소, 카카오 장소 id → 숫자. 진행 중인 요청도 여기 있어 같은 요청을 두 번 보내지 않는다.
const matches = new Map();
const statsById = new Map();

// 서버에 네이버 장소를 보내고 같은 카카오 장소를 받는다. { status, kakao?, candidates }
async function matchOnServer(place) {
  const url = new URL(`${RELAY_URL}/v1/match`);
  url.searchParams.set("name", place.name);
  for (const field of ["x", "y", "address", "category"]) {
    if (place[field]) url.searchParams.set(field, place[field]);
  }
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error(`server ${res.status}`);
  return res.json();
}

async function fetchStats(kakaoId) {
  try {
    const res = await fetch(
      `https://place.map.kakao.com/places/panel3/${encodeURIComponent(kakaoId)}`,
      {
        credentials: "omit",
      },
    );
    if (!res.ok) return null;
    return readStats(await res.json());
  } catch {
    return null;
  }
}

// 기억해 둔 것이 있으면 그것을 주고, 없으면 새로 부른다. 실패한 결과는 기억하지 않아 다음에 다시 시도한다.
function remember(cache, key, load, failed) {
  if (!cache.has(key)) {
    const pending = load().then((value) => {
      if (failed(value)) cache.delete(key);
      return value;
    });
    cache.set(key, pending);
  }
  return cache.get(key);
}

/** 같은 카카오 장소만 찾는다. 옆 패널은 이것만 있으면 열 수 있어서 숫자를 기다리지 않는다. */
function match(place) {
  return remember(
    matches,
    place.id,
    async () => {
      try {
        return RELAY_URL ? await matchOnServer(place) : { status: "error" };
      } catch {
        return { status: "error" };
      }
    },
    (result) => result.status === "error",
  );
}

/** 같은 카카오 장소를 찾고 막대에 보여 줄 숫자까지 붙인다. */
async function lookup(place) {
  const result = await match(place);
  // 같은 장소라고 확신할 때만 숫자를 불러온다. 다른 가게의 별점을 붙이지 않기 위해서다.
  if (result.status !== "high") return result;
  const { id } = result.kakao;
  const stats = await remember(
    statsById,
    id,
    () => fetchStats(id),
    (value) => value === null,
  );
  return { ...result, stats };
}

const handlers = { match, lookup };

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handle = Object.hasOwn(handlers, message?.type ?? "") ? handlers[message.type] : null;
  if (!handle || !message.place?.id || !message.place?.name) return;
  handle(message.place).then(sendResponse);
  return true;
});
