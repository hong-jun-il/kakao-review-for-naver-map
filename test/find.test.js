import { test } from "node:test";
import assert from "node:assert/strict";
import { findPlace } from "../worker/src/find.js";

const place = { name: "오봉집 상봉점" };

// 부르면 기록을 남기고 정해 둔 후보를 돌려주는 가짜 단계
function step(log, label, docs) {
  return async () => (log.push(label), docs);
}

test("앞 단계에서 확신하면 뒤 단계를 부르지 않는다", async () => {
  const log = [];
  const ranked = await findPlace(place, [
    step(log, "first", [{ id: "1", place_name: "오봉집 상봉점", distance: "30" }]),
    step(log, "second", []),
  ]);
  assert.deepEqual(log, ["first"]);
  assert.equal(ranked[0].doc.id, "1");
});

test("확신하지 못하면 다음 단계의 후보를 합쳐 다시 고른다", async () => {
  const log = [];
  const ranked = await findPlace(place, [
    step(log, "first", [{ id: "1", place_name: "상봉 칼국수", distance: "30" }]),
    step(log, "second", [{ id: "2", place_name: "오봉집 상봉점", distance: "40" }]),
  ]);
  assert.deepEqual(log, ["first", "second"]);
  assert.deepEqual(
    ranked.map((r) => r.doc.id),
    ["2", "1"],
  );
});

test("여러 단계에서 같은 장소가 나와도 한 번만 센다", async () => {
  const doc = { id: "1", place_name: "상봉 칼국수", distance: "30" };
  const ranked = await findPlace(place, [step([], "a", [doc]), step([], "b", [doc])]);
  assert.equal(ranked.length, 1);
});

test("아무 단계도 못 찾으면 빈 목록이다", async () => {
  assert.deepEqual(await findPlace(place, [step([], "a", []), () => []]), []);
});
