// 조립기. 검색 단계를 차례로 돌려 후보를 모으고, 같은 장소라고 확신하면 남은 단계는 부르지 않는다.
// 각 단계가 무엇을 하는지는 모른다. 단계를 넣고 빼거나 순서를 바꾸는 일은 부르는 쪽(index.js)에서 한다.
import { rank, confidence } from "./match.js";

/**
 * @param {{name: string, x?: string|null, y?: string|null, address?: string, category?: string}} place 네이버 장소
 * @param {Array<(place: object) => Promise<object[]> | object[]>} steps 검색 단계
 * @returns {Promise<Array<{doc: object, score: number}>>} 점수 높은 순
 */
export async function findPlace(place, steps) {
  const found = new Map();
  let ranked = [];
  for (const step of steps) {
    for (const doc of await step(place)) if (!found.has(doc.id)) found.set(doc.id, doc);
    ranked = rank(place, [...found.values()]);
    if (ranked.length && confidence(ranked[0].score) === "high") break;
  }
  return ranked;
}
