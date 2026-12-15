// 카카오 장소 매칭 서버 (Cloudflare Worker). 이 파일이 조립 루트다.
// HTTP 처리(출처 검사, 요청 제한, 캐시)를 하고, 검색 단계를 조립해 findPlace에 넘긴다.
//
// GET /v1/match?name=<장소 이름>&x=<경도>&y=<위도>&address=<주소>&category=<업종>
//   → 200 { status: "high"|"low"|"none", kakao?: Candidate, candidates: Candidate[] }
//   Candidate = { id, name, address, score, confidence }
//
// - 카카오 키는 wrangler secret(KAKAO_REST_KEY)으로만 받는다. 코드와 설정 파일에 넣지 않는다.
// - 웹 페이지에서 온 요청(Origin: https://… 등)은 막는다. 확장의 요청은 Origin이 chrome-extension://이고,
//   host_permissions에 이 서버가 있던 예전 버전(0.1.0)은 Origin이 없다. 그래서 둘 다 받는다.
//   확장에 권한이 없으므로 access-control-allow-origin 헤더를 빼면 확장이 응답을 읽지 못한다.
//   이것은 다른 사이트가 이 서버를 가져다 쓰는 것을 막을 뿐,
//   스크립트의 직접 호출까지 막지는 못한다. 그쪽은 IP별 요청 제한과 캐시로 막는다.
// - 같은 요청의 결과는 하루 동안 캐시한다. 요청 내용(장소 이름, 좌표, 주소)을 기록하거나 저장하지 않는다.
import { findPlace } from "./find.js";
import { kakaoClient } from "./kakao.js";
import { confidence } from "./match.js";
import { byNameNearby, bySameBuilding, byShorterName, byNameAnywhere } from "./steps.js";

const CACHE_SECONDS = 60 * 60 * 24;
const MAX_CANDIDATES = 5;
const LIMITS = { name: 100, address: 200, category: 50 };

function json(body, status, origin) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  };
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers.vary = "Origin";
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export function isAllowedOrigin(origin) {
  return !origin || origin.startsWith("chrome-extension://");
}

// 한국 안의 좌표만 받는다. 소수 넷째 자리(약 10m)로 잘라 캐시가 잘 맞게 한다.
function coord(value, min, max) {
  const n = Number(value);
  if (value === null || value === "" || !Number.isFinite(n) || n < min || n > max) return null;
  return n.toFixed(4);
}

const text = (url, name) =>
  (url.searchParams.get(name) ?? "").normalize("NFKC").trim().replace(/\s+/g, " ");

/** 요청을 네이버 장소로 바꾼다. 이름이 없거나 너무 길면 null. */
export function parseQuery(url) {
  const name = text(url, "name");
  const address = text(url, "address");
  const category = text(url, "category");
  if (!name || name.length > LIMITS.name) return null;
  if (address.length > LIMITS.address || category.length > LIMITS.category) return null;
  const x = coord(url.searchParams.get("x"), 124, 132);
  const y = coord(url.searchParams.get("y"), 33, 39);
  return x && y ? { name, x, y, address, category } : { name, x: null, y: null, address, category };
}

const toCandidate = ({ doc, score }) => {
  const rounded = Math.round(score * 100) / 100;
  return {
    id: doc.id,
    name: doc.place_name,
    address: doc.road_address_name || doc.address_name || "",
    score: rounded,
    confidence: confidence(rounded),
  };
};

/** 검색 단계를 조립해 네이버 장소에 맞는 카카오 장소를 찾는다. 단계 순서는 여기서만 정한다. */
export async function match(place, kakao) {
  const ranked = await findPlace(place, [
    byNameNearby(kakao),
    bySameBuilding(kakao),
    byShorterName(kakao),
    byNameAnywhere(kakao),
  ]);
  const candidates = ranked.slice(0, MAX_CANDIDATES).map(toCandidate);
  const best = candidates[0];
  const status = best ? best.confidence : "none";
  return status === "none" ? { status, candidates } : { status, kakao: best, candidates };
}

// 찾는 방법을 바꾸면 이 숫자를 올린다. 예전 방법으로 "없음"이 된 결과를 하루 동안 계속 주지 않게 한다.
const CACHE_VERSION = "2";

function cacheKey(place) {
  const params = new URLSearchParams({
    v: CACHE_VERSION,
    name: place.name,
    x: place.x ?? "",
    y: place.y ?? "",
    address: place.address,
    category: place.category,
  });
  return new Request(`https://relay.cache/v1/match?${params}`);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");

    if (url.pathname !== "/v1/match") return json({ error: "not_found" }, 404);
    if (!isAllowedOrigin(origin)) return json({ error: "forbidden" }, 403);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-methods": "GET",
          vary: "Origin",
        },
      });
    }
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, origin);

    const place = parseQuery(url);
    if (!place) return json({ error: "bad_request" }, 400, origin);

    if (env.LIMITER) {
      const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return json({ error: "rate_limited" }, 429, origin);
    }

    const key = cacheKey(place);
    const cache = globalThis.caches?.default;
    const cached = await cache?.match(key);
    if (cached) return json(await cached.json(), 200, origin);

    if (!env.KAKAO_REST_KEY) return json({ error: "not_configured" }, 500, origin);

    try {
      const body = await match(place, kakaoClient(env.KAKAO_REST_KEY));
      if (cache) {
        const stored = new Response(JSON.stringify(body), {
          headers: {
            "content-type": "application/json",
            "cache-control": `max-age=${CACHE_SECONDS}`,
          },
        });
        ctx?.waitUntil?.(cache.put(key, stored));
      }
      return json(body, 200, origin);
    } catch (error) {
      // 키나 앱 설정 문제는 서버 운영자의 문제다. 사용자에게는 자세한 이유를 보내지 않고 로그에만 남긴다.
      console.error("kakao search failed", error.status, error.detail?.slice(0, 200));
      return json({ error: "upstream" }, 502, origin);
    }
  },
};
