// 카카오 로컬 API 클라이언트. 호출과 응답 정리만 하고, 무엇을 언제 찾을지는 모른다.
// 응답은 이 서버가 쓰는 필드만 남긴다(전화번호, 장소 URL 등은 버린다).

const BASE = "https://dapi.kakao.com/v2/local/search";

const trim = (doc) => ({
  id: doc.id,
  place_name: doc.place_name,
  road_address_name: doc.road_address_name ?? "",
  address_name: doc.address_name ?? "",
  ...(doc.distance !== undefined && doc.distance !== "" ? { distance: doc.distance } : {}),
});

const nearParams = (near) =>
  near ? { x: near.x, y: near.y, radius: String(near.radius), sort: "distance" } : {};

/**
 * @param {string} key 카카오 REST API 키
 * @param {typeof fetch} [fetchFn] 테스트에서 바꿔 끼울 fetch
 */
export function kakaoClient(key, fetchFn = (...args) => fetch(...args)) {
  async function get(kind, params) {
    const url = new URL(`${BASE}/${kind}.json`);
    for (const [name, value] of Object.entries({ size: "15", ...params })) {
      url.searchParams.set(name, value);
    }
    const res = await fetchFn(url, { headers: { Authorization: `KakaoAK ${key}` } });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw Object.assign(new Error(`kakao ${res.status}`), { status: res.status, detail });
    }
    const body = await res.json();
    return (body.documents ?? []).map(trim);
  }

  return {
    /** 이름(키워드)으로 찾는다. near를 주면 그 반경 안에서 가까운 순으로 찾는다. */
    keyword: (query, near) => get("keyword", { query, ...nearParams(near) }),
    /** 업종 코드(FD6 음식점, CE7 카페 등)로 near 반경 안의 장소를 이름과 상관없이 모두 찾는다. */
    category: (code, near) => get("category", { category_group_code: code, ...nearParams(near) }),
  };
}
