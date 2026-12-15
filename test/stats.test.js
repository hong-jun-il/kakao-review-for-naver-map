import test from "node:test";
import assert from "node:assert/strict";
import { readStats } from "../src/stats.js";

const summary = { name: "가게" };

test("별점, 후기 수, 블로그 수를 꺼낸다", () => {
  const body = {
    summary,
    kakaomap_review: { score_set: { average_score: 4.6, review_count: 2744 } },
    blog_review: { review_count: 8755 },
  };
  assert.deepEqual(readStats(body), { rating: 4.6, reviews: 2744, blogs: 8755 });
});

test("후기 항목이 없는 장소(아파트)는 오류가 아니라 후기 0개다", () => {
  assert.deepEqual(readStats({ summary, apartment: {} }), {
    rating: null,
    reviews: 0,
    blogs: null,
  });
});

test("블로그만 있으면 블로그 수만 꺼낸다", () => {
  assert.deepEqual(readStats({ summary, blog_review: { review_count: 672 } }), {
    rating: null,
    reviews: null,
    blogs: 672,
  });
});

test("응답 형식이 바뀌어 읽지 못하면 null이다", () => {
  assert.equal(readStats({}), null);
  assert.equal(readStats(null), null);
  assert.equal(readStats({ summary, kakaomap_review: { renamed: 1 } }), null);
});
