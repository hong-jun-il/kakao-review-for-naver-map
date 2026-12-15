// 검색 단계. 각 단계는 (place) => 카카오 후보 목록 함수이고, 할 수 없는 조건이면 []를 돌려준다.
// 단계끼리는 서로를 모르고, 언제 멈출지도 모른다. 순서와 멈추는 조건은 find.js와 index.js가 정한다.
import { buildingKey, sameBuilding } from "./match.js";

const NEARBY_RADIUS = 2000;
// 같은 건물을 훑는 반경. 네이버와 카카오 좌표가 건물 안에서 몇십 m 어긋나는 것까지 덮는다.
const BUILDING_RADIUS = 50;

const near = (place, radius) => ({ x: place.x, y: place.y, radius });

/** 네이버 업종 이름("카페,디저트", "부대찌개,전골")을 카카오 업종 코드로 바꾼다. 업종을 모르면 null. */
export function categoryCode(category) {
  if (!category) return null;
  if (/카페|커피|디저트|베이커리|제과|빵|티룸|찻집/.test(category)) return "CE7";
  return "FD6";
}

/** 1단계: 네이버 좌표 2km 안에서 이름으로 찾는다. 대부분 여기서 끝난다. */
export const byNameNearby = (kakao) => (place) =>
  place.x ? kakao.keyword(place.name, near(place, NEARBY_RADIUS)) : [];

/** 2단계: 이름이 많이 달라 못 찾았을 때, 같은 건물에 있는 같은 업종 가게를 이름과 상관없이 모두 받는다. */
export const bySameBuilding = (kakao) => async (place) => {
  const code = categoryCode(place.category);
  if (!place.x || !code || !buildingKey(place.address)) return [];
  const docs = await kakao.category(code, near(place, BUILDING_RADIUS));
  return docs.filter((doc) => sameBuilding(doc, place.address));
};

/**
 * 3단계: 좌표가 없는 장소만 이름으로 전국에서 찾는다.
 * 좌표가 있으면 하지 않는다. 체인점 이름("오봉집")이 다른 지점과 높은 점수로 맞아 엉뚱한 가게를 고를 수 있어서다.
 */
export const byNameAnywhere = (kakao) => (place) => (place.x ? [] : kakao.keyword(place.name));
