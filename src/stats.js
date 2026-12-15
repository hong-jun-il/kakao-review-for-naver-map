// 카카오 장소 응답(panel3)에서 막대에 보여 줄 숫자 세 개만 꺼낸다.

const asCount = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : null);

/**
 * @returns {{rating: number|null, reviews: number|null, blogs: number|null} | null}
 *   숫자를 읽지 못하면 null(오류). 아파트처럼 후기 항목이 아예 없는 장소는 오류가 아니라 후기 0개로 본다.
 */
export function readStats(body) {
  // 장소 응답이면 summary가 늘 있다. 없으면 응답 형식이 바뀐 것이므로 "후기 없음"이라고 하지 않는다.
  if (!body?.summary) return null;
  if (!body.kakaomap_review && !body.blog_review) return { rating: null, reviews: 0, blogs: null };
  const score = body.kakaomap_review?.score_set;
  const stats = {
    rating: asCount(score?.average_score),
    reviews: asCount(score?.review_count),
    blogs: asCount(body.blog_review?.review_count),
  };
  return Object.values(stats).every((v) => v === null) ? null : stats;
}
