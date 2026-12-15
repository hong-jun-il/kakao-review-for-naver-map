// 개발용 chrome API 대역. 보여 줄 상황은 localStorage("dev:scenario")에 둔다.
(() => {
  window.chrome = {
    runtime: {
      getURL: (path) => `${location.origin}/${path}`,
      // background.js 대역. match는 0.6초, 숫자까지 받는 lookup은 1.5초가 더 걸린다.
      sendMessage: async (message) => {
        if (message?.type !== "match" && message?.type !== "lookup") return undefined;
        await new Promise((r) => setTimeout(r, message.type === "lookup" ? 2100 : 600));
        const scenario = localStorage.getItem("dev:scenario") ?? "match";
        const candidates = {
          match: [
            {
              id: "931296365",
              name: "오봉집 상봉점",
              address: "서울 중랑구 망우로 297",
              score: 0.98,
              confidence: "high",
            },
            {
              id: "100000001",
              name: "오봉집 망우점",
              address: "서울 중랑구 망우로 400",
              score: 0.41,
              confidence: "none",
            },
          ],
          unsure: [
            {
              id: "931296365",
              name: "오봉집 상봉역점",
              address: "서울 중랑구 망우로 297",
              score: 0.66,
              confidence: "low",
            },
            {
              id: "100000001",
              name: "오봉집 망우점",
              address: "서울 중랑구 망우로 400",
              score: 0.52,
              confidence: "low",
            },
          ],
          none: [
            {
              id: "100000002",
              name: "상봉동 칼국수",
              address: "서울 중랑구 상봉로 10",
              score: 0.2,
              confidence: "none",
            },
          ],
        };
        const results = {
          match: {
            status: "high",
            kakao: candidates.match[0],
            candidates: candidates.match,
            stats: { rating: 2.8, reviews: 23, blogs: 1682 },
          },
          unsure: { status: "low", kakao: candidates.unsure[0], candidates: candidates.unsure },
          none: { status: "none", candidates: candidates.none },
        };
        return results[scenario] ?? { status: "error" };
      },
    },
  };
})();
