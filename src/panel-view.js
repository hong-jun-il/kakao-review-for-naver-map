// 옆 패널 안쪽의 화면만 그린다. background에 묻거나 바깥 페이지에 알리는 일은 panel.js가 한다.
// root 안의 요소만 건드리므로, Storybook에서 여러 경우를 한 화면에 그려도 서로 섞이지 않는다.

const searchUrl = (query) => `https://map.kakao.com/?q=${encodeURIComponent(query)}`;
const placeUrl = (id) => `https://place.map.kakao.com/${id}#review`;

const RETRY = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.46-3.54"/><path d="M13 2.5v3h-3"/></svg>`;

/**
 * @typedef {{ id: string, name: string, address: string, score?: number, confidence?: "high" | "low" | "none" }} Candidate
 * @param {ParentNode} root panel.html의 본문(정보 줄, 안내 영역, iframe)이 들어 있는 요소
 * @param {{ name: string }} place 네이버 장소
 * @param {{ onClose?: () => void, onRetry?: () => void }} handlers
 */
export function createPanelView(root, place, { onClose = () => {}, onRetry = () => {} } = {}) {
  const $ = (id) => root.querySelector(`#${id}`);
  const message = $("message");
  $("close").addEventListener("click", onClose);

  function paragraph(text) {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }

  function searchLink() {
    const a = document.createElement("a");
    a.href = searchUrl(place.name);
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = `카카오맵에서 '${place.name}' 검색하기`;
    return a;
  }

  // 정보 줄은 늘 보인다(닫기 버튼이 있으므로). 카카오 장소가 정해지기 전에는 이름 자리에 제목만 둔다.
  function showMessage(...nodes) {
    $("kakao").hidden = true;
    $("place-name").textContent = "카카오맵 리뷰";
    $("place-address").textContent = place.name;
    $("open-tab").hidden = true;
    message.replaceChildren(...nodes);
  }

  /** 카카오 장소 페이지의 후기 탭을 띄운다. */
  function showKakao(kakao) {
    message.replaceChildren();
    $("open-tab").hidden = false;
    $("place-name").textContent = kakao.name;
    $("place-address").textContent = kakao.address;
    $("open-tab").href = placeUrl(kakao.id);

    const frame = $("kakao");
    frame.src = placeUrl(kakao.id);
    frame.hidden = false;
  }

  /** 같은 장소가 없을 때. 비슷한 후보와 카카오맵 검색 링크를 보여 준다. */
  function showChoices(candidates = []) {
    const nodes = [paragraph("카카오맵에서 찾을 수 없습니다.")];
    if (candidates.length) {
      const list = document.createElement("ul");
      for (const candidate of candidates) {
        const button = document.createElement("button");
        button.type = "button";
        const small = document.createElement("small");
        small.textContent = candidate.address;
        button.append(candidate.name, document.createElement("br"), small);
        button.addEventListener("click", () => showKakao(candidate));
        const li = document.createElement("li");
        li.append(button);
        list.append(li);
      }
      nodes.push(list);
    }
    showMessage(...nodes, searchLink());
  }

  function showError() {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "retry";
    retry.innerHTML = `${RETRY}<span>다시 시도</span>`;
    retry.addEventListener("click", onRetry);
    showMessage(paragraph("오류가 발생했습니다."), retry);
  }

  return {
    showLoading: () => showMessage(paragraph("카카오맵에서 찾는 중…")),
    showKakao,
    showChoices,
    showError,
    /** background의 결과({ status, kakao, candidates })를 알맞은 화면으로 그린다. */
    showResult(result) {
      if (result?.status === "high" || result?.status === "low") showKakao(result.kakao);
      else if (result?.status === "none") showChoices(result.candidates);
      else showError();
    },
  };
}
