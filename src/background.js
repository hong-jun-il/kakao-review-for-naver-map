// 네이버 장소에 맞는 카카오 장소를 찾고, 막대에 보여 줄 숫자(별점, 후기 수, 블로그 수)만 꺼낸다.
// 막대(place-bar.js)와 옆 패널(panel.js)이 같은 결과를 쓴다. 카카오 검색은 장소마다 한 번이다.
// - 사용자가 연 장소 하나에 대해서만 요청한다. 성공한 결과는 기억하고, 실패하면 다음에 열 때 다시 시도한다.
// - 응답에서 숫자 세 개만 남기고 나머지(후기 글, 사진 등)는 버린다. 저장하지 않는다(메모리 캐시만).
// - 카카오 로그인 쿠키를 보내지 않고, 요청 헤더를 꾸미지 않는다.
// - 같은 장소 찾기(검색과 점수 매기기)는 모두 서버(config.js의 RELAY_URL, worker/)가 한다. 사용자는 카카오 키를 넣지 않는다.
import { RELAY_URL } from "./config.js";

const cache = new Map();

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

const asCount = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : null);

async function fetchStats(kakaoId) {
  try {
    const res = await fetch(
      `https://place.map.kakao.com/places/panel3/${encodeURIComponent(kakaoId)}`,
      {
        credentials: "omit",
      },
    );
    if (!res.ok) return null;
    const body = await res.json();
    const score = body?.kakaomap_review?.score_set;
    const stats = {
      rating: asCount(score?.average_score),
      reviews: asCount(score?.review_count),
      blogs: asCount(body?.blog_review?.review_count),
    };
    return stats.rating === null && stats.reviews === null && stats.blogs === null ? null : stats;
  } catch {
    return null;
  }
}

async function lookup(place) {
  if (!RELAY_URL) return { status: "error" };
  try {
    const result = await matchOnServer(place);
    // 같은 장소라고 확신할 때만 숫자를 불러온다. 다른 가게의 별점을 붙이지 않기 위해서다.
    if (result.status !== "high") return result;
    return { ...result, stats: await fetchStats(result.kakao.id) };
  } catch {
    return { status: "error" };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "lookup" || !message.place?.id || !message.place?.name) return;
  const { place } = message;
  if (!cache.has(place.id)) cache.set(place.id, lookup(place));
  cache.get(place.id).then((result) => {
    // 일시적인 실패는 기억하지 않는다. 다음에 열 때 바로 다시 시도할 수 있게.
    if (result.status === "error" || (result.status === "high" && !result.stats)) {
      cache.delete(place.id);
    }
    sendResponse(result);
  });
  return true;
});
