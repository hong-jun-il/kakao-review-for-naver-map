import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalize,
  nameScore,
  rank,
  confidence,
  buildingKey,
  sameBuilding,
} from "../worker/src/match.js";

test("공백과 기호를 지우고 비교한다", () => {
  assert.equal(normalize(" 오봉집 (상봉점) "), "오봉집상봉점");
  assert.equal(nameScore("오봉집 상봉점", "오봉집상봉점"), 1);
});

test("지점명이 다르면 점수가 낮아진다", () => {
  assert.ok(nameScore("오봉집 상봉점", "오봉집 상봉역점") < 1);
  assert.ok(
    nameScore("오봉집 상봉점", "오봉집 상봉역점") > nameScore("오봉집 상봉점", "김밥천국 상봉점"),
  );
});

test("이름이 같고 가까운 장소가 맨 앞에 온다", () => {
  const ranked = rank({ name: "오봉집 상봉점", address: "서울 중랑구 상봉로 1" }, [
    { id: "1", place_name: "오봉집 망우점", distance: "1500" },
    {
      id: "2",
      place_name: "오봉집 상봉점",
      distance: "40",
      road_address_name: "서울 중랑구 상봉로 1",
    },
    { id: "3", place_name: "상봉 칼국수", distance: "20" },
  ]);
  assert.equal(ranked[0].doc.id, "2");
  assert.equal(confidence(ranked[0].score), "high");
});

test("좌표가 없어도 이름으로 고른다", () => {
  const ranked = rank({ name: "오봉집 상봉점" }, [
    { id: "9", place_name: "오봉집 상봉점" },
    { id: "8", place_name: "다른 가게" },
  ]);
  assert.equal(ranked[0].doc.id, "9");
  assert.notEqual(confidence(ranked[0].score), "none");
});

test("비슷한 장소가 없으면 none이다", () => {
  const ranked = rank({ name: "오봉집 상봉점" }, [
    { id: "1", place_name: "스타벅스 강남점", distance: "3000" },
  ]);
  assert.equal(confidence(ranked[0].score), "none");
});

test("주소에서 도로명 건물번호나 동 번지만 꺼낸다", () => {
  assert.equal(buildingKey("서울 중랑구 망우로 203"), "망우로 203");
  assert.equal(buildingKey("서울특별시 중랑구 망우로 203 1층 101호"), "망우로 203");
  assert.equal(buildingKey("서울 중랑구 망우로10길 5-1"), "망우로10길 5-1");
  assert.equal(buildingKey("서울 중랑구 중화동 208-33"), "중화동 208-33");
  assert.equal(buildingKey("서울 중구 을지로3가 12"), "을지로3가 12");
  assert.equal(buildingKey("강원 평창군 대관령면 횡계리 산 3"), "횡계리 산3");
  assert.equal(buildingKey(""), "");
});

test("도로명이나 지번 중 하나만 맞아도 같은 건물이다", () => {
  const doc = {
    road_address_name: "서울 중랑구 망우로 203",
    address_name: "서울 중랑구 중화동 208-33",
  };
  assert.equal(sameBuilding(doc, "서울특별시 중랑구 망우로 203 2층"), true);
  assert.equal(sameBuilding(doc, "서울 중랑구 중화동 208-33"), true);
  assert.equal(sameBuilding(doc, "서울 중랑구 망우로 205"), false);
  assert.equal(sameBuilding(doc, ""), false);
});

test("이름이 꽤 달라도 같은 건물이면 확신한다", () => {
  const place = { name: "명랑부대찌개&낙곱새 외대점", address: "서울 동대문구 휘경로 17 1층" };
  const [best] = rank(place, [
    {
      id: "1",
      place_name: "명랑부대 외대본점",
      distance: "6",
      road_address_name: "서울 동대문구 휘경로 17",
    },
  ]);
  assert.equal(confidence(best.score), "high");
});

test("같은 건물의 이름이 다른 가게는 확신하지 않는다", () => {
  const place = { name: "명랑부대찌개 외대점", address: "서울 동대문구 휘경로 17" };
  const [best] = rank(place, [
    {
      id: "2",
      place_name: "스타벅스 외대역점",
      distance: "5",
      road_address_name: "서울 동대문구 휘경로 17",
    },
  ]);
  assert.notEqual(confidence(best.score), "high");
});
