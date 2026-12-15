import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker, { isAllowedOrigin, parseQuery } from "../worker/src/index.js";

const EXT = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
const realFetch = globalThis.fetch;
let calls;

// 카카오 응답을 차례로 돌려주는 가짜 fetch. 부른 주소는 calls에 남는다.
function kakaoReturns(...responses) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), init });
    const next = responses.shift() ?? { body: { documents: [] } };
    return new Response(JSON.stringify(next.body ?? {}), { status: next.status ?? 200 });
  };
}

const request = (query, origin = null) =>
  new Request(`https://relay.example/v1/match?${new URLSearchParams(query)}`, {
    headers: origin ? { origin } : {},
  });

const place = {
  name: "명랑부대찌개&낙곱새 외대점",
  x: "127.0621432",
  y: "37.5957387",
  address: "서울 동대문구 휘경로 17 1층",
  category: "부대찌개,전골",
};

beforeEach(() => {
  calls = [];
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("웹 페이지 출처는 막고, 확장 출처와 출처 없는 요청은 받는다", () => {
  assert.equal(isAllowedOrigin(EXT), true);
  assert.equal(isAllowedOrigin(null), true);
  assert.equal(isAllowedOrigin("https://evil.example"), false);
  assert.equal(isAllowedOrigin("null"), false);
});

test("입력을 정리하고 한국 밖 좌표는 버린다", () => {
  const url = (q) => new URL(`https://r/v1/match?${new URLSearchParams(q)}`);
  assert.deepEqual(parseQuery(url({ name: " 오봉집  상봉점 ", x: "127.08571", y: "37.59672" })), {
    name: "오봉집 상봉점",
    x: "127.0857",
    y: "37.5967",
    address: "",
    category: "",
  });
  assert.equal(parseQuery(url({ name: "가게", x: "0", y: "0" })).x, null);
  assert.equal(parseQuery(url({ name: "" })), null);
  assert.equal(parseQuery(url({ name: "가".repeat(101) })), null);
  assert.equal(parseQuery(url({ name: "가게", address: "가".repeat(201) })), null);
});

test("다른 출처의 요청은 카카오를 부르지 않고 막는다", async () => {
  kakaoReturns();
  const res = await worker.fetch(request(place, "https://evil.example"), { KAKAO_REST_KEY: "k" });
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test("이름으로 확신하면 한 번만 부르고, 키는 서버에서 붙인다", async () => {
  kakaoReturns({
    body: {
      documents: [
        {
          id: "326305706",
          place_name: "명랑부대찌개 외대점",
          road_address_name: "서울 동대문구 휘경로 17",
          distance: "6",
          phone: "02-000",
        },
      ],
    },
  });
  const res = await worker.fetch(request(place), { KAKAO_REST_KEY: "secret" });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.pathname, "/v2/local/search/keyword.json");
  assert.equal(calls[0].init.headers.Authorization, "KakaoAK secret");
  const body = await res.json();
  assert.equal(body.status, "high");
  assert.deepEqual(body.kakao, {
    id: "326305706",
    name: "명랑부대찌개 외대점",
    address: "서울 동대문구 휘경로 17",
    score: 1,
    confidence: "high",
  });
});

test("이름으로 확신하지 못하면 같은 건물의 같은 업종을 찾는다", async () => {
  kakaoReturns(
    { body: { documents: [{ id: "9", place_name: "외대 앞 국밥", distance: "300" }] } },
    {
      body: {
        documents: [
          {
            id: "1",
            place_name: "명랑부대 외대본점",
            road_address_name: "서울 동대문구 휘경로 17",
            distance: "8",
          },
          {
            id: "2",
            place_name: "옆 건물 식당",
            road_address_name: "서울 동대문구 휘경로 19",
            distance: "30",
          },
        ],
      },
    },
  );
  const body = await (await worker.fetch(request(place), { KAKAO_REST_KEY: "k" })).json();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url.pathname, "/v2/local/search/category.json");
  assert.equal(calls[1].url.searchParams.get("category_group_code"), "FD6");
  assert.equal(body.status, "high");
  assert.equal(body.kakao.id, "1");
  assert.ok(!body.candidates.some((c) => c.id === "2"));
});

test("좌표가 있으면 못 찾아도 전국 검색으로 넘어가지 않는다", async () => {
  kakaoReturns();
  const body = await (await worker.fetch(request(place), { KAKAO_REST_KEY: "k" })).json();
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c.url.searchParams.get("x")));
  assert.deepEqual(body, { status: "none", candidates: [] });
});

test("끝 단어를 뺀 이름으로 찾은 장소는 바로 옆이어도 확신하지 않는다", async () => {
  const doc = {
    id: "7",
    place_name: "청년모아",
    road_address_name: "대전 중구 목중로70번길 15",
    distance: "5",
  };
  kakaoReturns({}, {}, { body: { documents: [doc] } });
  const query = {
    ...place,
    name: "청년모아 문화공간",
    address: doc.road_address_name,
    category: "복합문화공간",
  };
  const body = await (await worker.fetch(request(query), { KAKAO_REST_KEY: "k" })).json();
  assert.equal(calls[2].url.searchParams.get("query"), "청년모아");
  assert.equal(body.status, "low");
  assert.equal(body.kakao.id, "7");
});

test("좌표가 없으면 이름으로 전국에서 찾는다", async () => {
  kakaoReturns({ body: { documents: [{ id: "5", place_name: "오봉집 상봉점" }] } });
  const body = await (
    await worker.fetch(request({ name: "오봉집 상봉점" }), { KAKAO_REST_KEY: "k" })
  ).json();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get("x"), null);
  assert.equal(body.kakao.id, "5");
});

test("카카오가 거절하면 이유를 숨기고 502를 준다", async () => {
  kakaoReturns({ status: 403, body: { message: "App(x) disabled OPEN_MAP_AND_LOCAL service." } });
  const original = console.error;
  console.error = () => {};
  try {
    const res = await worker.fetch(request(place), { KAKAO_REST_KEY: "k" });
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: "upstream" });
  } finally {
    console.error = original;
  }
});

test("요청 제한에 걸리면 429를 준다", async () => {
  kakaoReturns();
  const env = { KAKAO_REST_KEY: "k", LIMITER: { limit: async () => ({ success: false }) } };
  const res = await worker.fetch(request(place), env);
  assert.equal(res.status, 429);
  assert.equal(calls.length, 0);
});

test("예전 주소(/search)는 더 이상 받지 않는다", async () => {
  const res = await worker.fetch(new Request("https://relay.example/search?name=가게"), {});
  assert.equal(res.status, 404);
});

test("확장이 host_permissions 없이 읽을 수 있게, 성공과 오류 응답 모두 확장 출처를 허용한다", async () => {
  const allowed = (res) => res.headers.get("access-control-allow-origin");
  kakaoReturns({ status: 401 });
  const env = { KAKAO_REST_KEY: "secret" };
  const failed = await worker.fetch(request(place, EXT), env);
  assert.equal(failed.status, 502);
  assert.equal(allowed(failed), EXT);
  kakaoReturns();
  const ok = await worker.fetch(request(place, EXT), env);
  assert.equal(ok.status, 200);
  assert.equal(allowed(ok), EXT);
});
