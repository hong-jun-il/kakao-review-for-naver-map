// 네이버 장소와 카카오 로컬 API 검색 결과를 비교해 같은 장소를 고른다.
// 점수 = 이름 비슷함 70% + 거리 30%, 같은 건물이면 가산. 점수만 계산하고 API는 부르지 않는다.

export function normalize(text) {
  return (text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
}

function bigrams(text) {
  const out = [];
  for (let i = 0; i < text.length - 1; i++) out.push(text.slice(i, i + 2));
  return out;
}

function dice(a, b) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const left = bigrams(a);
  const right = bigrams(b);
  const pool = new Map();
  for (const g of right) pool.set(g, (pool.get(g) ?? 0) + 1);
  let hit = 0;
  for (const g of left) {
    const n = pool.get(g) ?? 0;
    if (n > 0) {
      hit++;
      pool.set(g, n - 1);
    }
  }
  return (2 * hit) / (left.length + right.length);
}

export function nameScore(a, b) {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.85;
  return dice(x, y);
}

function distanceScore(meters) {
  if (!Number.isFinite(meters)) return 0.5;
  if (meters <= 100) return 1;
  if (meters <= 300) return 0.8;
  if (meters <= 1000) return 0.4;
  return 0;
}

export const HIGH = 0.75;
export const LOW = 0.5;
// 같은 건물이면 더하는 점수. 이름이 반쯤만 비슷해도(0.4) 같은 건물이면 확신 기준을 넘고,
// 이름이 전혀 다른 같은 건물의 다른 가게(0.1)는 넘지 못하는 크기다.
const SAME_BUILDING_BONUS = 0.25;
// 짐작으로 찾은 장소(doc.guess)의 최고 점수. 확신 기준을 넘지 않아 별점이 붙지 않는다.
const GUESS_MAX = HIGH - 0.01;

// 주소에서 "도로명 건물번호"(망우로 203)를, 없으면 "동 번지"(중화동 208-33)를 꺼낸다.
// 층·호수와 시·구 표기 차이("서울특별시"와 "서울")는 무시된다. "을지로3가"처럼 숫자 뒤에 글자가 붙으면 번호로 보지 않는다.
export function buildingKey(address) {
  const text = (address ?? "").normalize("NFKC");
  const last = (re) => [...text.matchAll(re)].at(-1);
  const road = last(/([가-힣A-Za-z0-9]+(?:로|길))\s*(\d+(?:-\d+)?)(?![\d가-힣])/g);
  if (road) return `${road[1]} ${road[2]}`;
  const lot = last(/([가-힣0-9]+(?:동|리|가))\s*(산\s*)?(\d+(?:-\d+)?)(?![\d가-힣])/g);
  return lot ? `${lot[1]} ${lot[2] ? "산" : ""}${lot[3]}` : "";
}

/** 카카오 장소가 네이버 주소와 같은 건물에 있는지. 도로명과 지번 중 하나라도 맞으면 같다고 본다. */
export function sameBuilding(doc, address) {
  const key = buildingKey(address);
  if (!key) return false;
  return key === buildingKey(doc.road_address_name) || key === buildingKey(doc.address_name);
}

/**
 * @param {{name: string, address?: string}} place 네이버 장소
 * @param {Array<{id: string, place_name: string, distance?: string, road_address_name?: string, address_name?: string}>} documents 카카오 검색 결과
 */
export function rank(place, documents) {
  const scored = documents.map((doc) => {
    const meters = doc.distance === undefined || doc.distance === "" ? NaN : Number(doc.distance);
    let score = nameScore(place.name, doc.place_name) * 0.7 + distanceScore(meters) * 0.3;
    if (sameBuilding(doc, place.address)) score += SAME_BUILDING_BONUS;
    return { doc, score: Math.min(doc.guess ? GUESS_MAX : 1, score) };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function confidence(score) {
  if (score >= HIGH) return "high";
  if (score >= LOW) return "low";
  return "none";
}
