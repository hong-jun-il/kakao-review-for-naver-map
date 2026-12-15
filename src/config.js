// 카카오 장소 검색을 대신해 주는 중계 서버 주소(worker/). 끝에 / 없이 넣는다.
// 비워 두면 중계 서버를 쓰지 않고, 옵션에 넣은 사용자 본인의 카카오 키로만 검색한다.
// 주소를 바꾸면 manifest.json의 host_permissions에도 같은 주소를 넣어야 한다.
export const RELAY_URL = "https://naver-kakao-reviews.nkrv.workers.dev";
