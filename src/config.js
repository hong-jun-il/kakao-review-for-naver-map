// 같은 가게를 찾아 주는 서버 주소(worker/). 끝에 / 없이 넣는다.
// 서버가 확장의 요청을 CORS로 허용하므로 manifest.json의 host_permissions에는 넣지 않는다.
// 넣으면 설치할 때 나오는 사이트 목록에 이 주소가 하나 더 보인다.
export const RELAY_URL = "https://naver-kakao-reviews.nkrv.workers.dev";
