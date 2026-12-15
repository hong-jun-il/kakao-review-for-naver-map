import { test } from "node:test";
import assert from "node:assert/strict";
import {
  byNameNearby,
  bySameBuilding,
  byShorterName,
  byNameAnywhere,
  categoryCode,
} from "../worker/src/steps.js";

// 부른 내용을 기록하고, 정해 둔 결과를 돌려주는 가짜 카카오 클라이언트
function fakeKakao(results = {}) {
  const calls = [];
  return {
    calls,
    keyword: async (query, near) => (
      calls.push({ kind: "keyword", query, near }),
      results.keyword ?? []
    ),
    category: async (code, near) => (
      calls.push({ kind: "category", code, near }),
      results.category ?? []
    ),
  };
}

const place = {
  name: "명랑부대찌개 외대점",
  x: "127.0621",
  y: "37.5957",
  address: "서울 동대문구 휘경로 17",
  category: "부대찌개,전골",
};

test("업종 이름을 카카오 업종 코드로 바꾼다", () => {
  assert.equal(categoryCode("카페,디저트"), "CE7");
  assert.equal(categoryCode("베이커리"), "CE7");
  assert.equal(categoryCode("부대찌개,전골"), "FD6");
  assert.equal(categoryCode(""), null);
});

test("이름 검색은 네이버 좌표 2km 안에서 한다", async () => {
  const kakao = fakeKakao();
  await byNameNearby(kakao)(place);
  assert.deepEqual(kakao.calls, [
    { kind: "keyword", query: place.name, near: { x: place.x, y: place.y, radius: 2000 } },
  ]);
});

test("좌표가 없으면 근처 이름 검색과 건물 검색을 하지 않는다", async () => {
  const kakao = fakeKakao();
  const noCoords = { ...place, x: null, y: null };
  assert.deepEqual(await byNameNearby(kakao)(noCoords), []);
  assert.deepEqual(await bySameBuilding(kakao)(noCoords), []);
  assert.equal(kakao.calls.length, 0);
});

test("건물 검색은 같은 업종을 50m 안에서 받고, 같은 건물만 남긴다", async () => {
  const kakao = fakeKakao({
    category: [
      { id: "1", place_name: "명랑부대 외대본점", road_address_name: "서울 동대문구 휘경로 17" },
      { id: "2", place_name: "옆 건물 식당", road_address_name: "서울 동대문구 휘경로 19" },
    ],
  });
  const docs = await bySameBuilding(kakao)(place);
  assert.deepEqual(
    docs.map((d) => d.id),
    ["1"],
  );
  assert.equal(kakao.calls[0].code, "FD6");
  assert.equal(kakao.calls[0].near.radius, 50);
});

test("업종이나 주소를 모르면 건물 검색을 하지 않는다", async () => {
  const kakao = fakeKakao();
  assert.deepEqual(await bySameBuilding(kakao)({ ...place, category: "" }), []);
  assert.deepEqual(await bySameBuilding(kakao)({ ...place, address: "" }), []);
  assert.equal(kakao.calls.length, 0);
});

test("전국 이름 검색은 좌표가 없는 장소만 한다", async () => {
  const kakao = fakeKakao();
  assert.deepEqual(await byNameAnywhere(kakao)(place), []);
  await byNameAnywhere(kakao)({ ...place, x: null, y: null });
  assert.deepEqual(kakao.calls, [{ kind: "keyword", query: place.name, near: undefined }]);
});

test("줄인 이름은 300m 안에서만 찾고, 뺄 단어가 없거나 너무 짧아지면 찾지 않는다", async () => {
  const kakao = fakeKakao({ keyword: [{ id: "1", place_name: "명랑부대찌개" }] });
  const docs = await byShorterName(kakao)(place);
  assert.deepEqual(docs, [{ id: "1", place_name: "명랑부대찌개", guess: true }]);
  assert.equal(kakao.calls[0].query, "명랑부대찌개");
  assert.equal(kakao.calls[0].near.radius, 300);
  for (const other of [{ name: "부대옥" }, { name: "대전 문화공간" }, { x: null, y: null }]) {
    assert.deepEqual(await byShorterName(kakao)({ ...place, ...other }), []);
  }
  assert.equal(kakao.calls.length, 1);
});
