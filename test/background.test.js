import test from "node:test";
import assert from "node:assert/strict";

let listener;
globalThis.chrome = { runtime: { onMessage: { addListener: (fn) => (listener = fn) } } };
await import("../src/background.js");

const send = (type, place) => new Promise((resolve) => listener({ type, place }, {}, resolve));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const high = (id) => ({ status: "high", kakao: { id }, candidates: [] });
const panel3 = {
  summary: {},
  kakaomap_review: { score_set: { average_score: 4.6, review_count: 10 } },
};

// 주소별 응답을 정하고 몇 번 불렸는지 센다.
function stubFetch({ server, kakao }) {
  const calls = { server: 0, kakao: 0 };
  globalThis.fetch = async (url) => {
    const name = String(url).includes("/v1/match") ? "server" : "kakao";
    calls[name] += 1;
    return (name === "server" ? server : kakao)(calls[name]);
  };
  return calls;
}

test("match는 별점 응답이 오지 않아도 끝나고, lookup과 서버 요청을 나눠 쓴다", async () => {
  let release;
  const calls = stubFetch({
    server: () => json(high("k1")),
    kakao: () => new Promise((resolve) => (release = () => resolve(json(panel3)))),
  });
  const place = { id: "n1", name: "가게" };
  const bar = send("lookup", place);
  assert.deepEqual(await send("match", place), high("k1"));
  await new Promise((resolve) => setImmediate(resolve));
  release();
  assert.equal((await bar).stats.rating, 4.6);
  assert.deepEqual(calls, { server: 1, kakao: 1 });
});

test("별점만 실패하면 다시 시도할 때 별점만 새로 묻는다", async () => {
  const calls = stubFetch({
    server: () => json(high("k2")),
    kakao: (n) => (n === 1 ? json({}, 500) : json(panel3)),
  });
  const place = { id: "n2", name: "가게" };
  assert.equal((await send("lookup", place)).stats, null);
  assert.equal((await send("lookup", place)).stats.rating, 4.6);
  assert.deepEqual(calls, { server: 1, kakao: 2 });
});

test("서버 오류는 기억하지 않고 다시 묻는다", async () => {
  const calls = stubFetch({
    server: (n) => (n === 1 ? json({}, 502) : json({ status: "none", candidates: [] })),
  });
  const place = { id: "n3", name: "가게" };
  assert.equal((await send("match", place)).status, "error");
  assert.equal((await send("match", place)).status, "none");
  assert.deepEqual(calls, { server: 2, kakao: 0 });
});
