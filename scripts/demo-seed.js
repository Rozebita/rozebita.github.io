// FANTASIA STUDIO — GitHub Pages 공개 데모 전용 시드 데이터.
// NEXT_PUBLIC_FANTASIA_DEMO=1로 빌드했을 때만 layout.js가 이 스크립트를 불러온다(beforeInteractive,
// admin-store.js보다 먼저 실행). admin-store.js가 읽는 localStorage 'fantasia.admin.v1'이 비어 있을
// 때 딱 한 번만 심고, 이미 값이 있으면 아무것도 하지 않는다 — 방문자가 테스트 구매 등으로 만든 변화를
// 덮어쓰지 않기 위함. 구매·소장 기록(fantasia.purchases.v1)은 건드리지 않는다 — 데모는 항상 "구매 전"
// 상태로 시작한다.
//
// 관리자 화면에서 실제로 등록한 작품은 id 'wrd-0002'(EP.01·EP.02)였지만, 사이트 코드 곳곳(/apple-world,
// /episodes/apple-world, /characters/apple-world 등)이 'apple-world'로 고정 연결돼 있어 데모에서도 id는
// 'apple-world'를 그대로 쓴다.
//
// intro(세계관 소개)는 실제 작품관리에도 비어 있던 값이라, Apple World 설정을 참고해 새로 쓴 문구를 사용자가
// 확인하고 승인한 것이다(2026-12-10).
//
// 2026-12-10, 사용자 요청으로 변경: 공개 데모에서는 영상 에피소드를 아예 넣지 않는다(episodes: []).
// `/episodes/apple-world` 페이지는 `IS_DEMO`일 때 에피소드가 0개면 "COMING SOON" 안내를 보여주도록
// `episodes/[world]/PageClient.js`에서 따로 처리한다. 아래는 그때 넣었던 EP.01 내용(승인까지 받은 문구) —
// 나중에 에피소드를 실제로 공개하게 되면 이 주석을 참고해 episodes 배열에 다시 넣으면 된다.
// {
//   no: 1,
//   title: '평범한 사과인 줄 알았는데',
//   desc: '평범한 대학생 천유성. 붉은 사과를 한입 베어 문 그날, 나는 달라졌다.',
//   poster: '/demo/apple-world/ep1-poster.jpg',
//   full: '/demo/apple-world/ep1-full.mp4',
//   preview: '/demo/apple-world/ep1-preview.mp4',
//   access: 'paid',
//   price: 1000,
//   visibility: 'now',
//   publishAt: null,
// }
(function () {
  const KEY = 'fantasia.admin.v1';
  let existing = null;
  try {
    existing = localStorage.getItem(KEY);
  } catch (e) {
    return; // localStorage를 못 쓰면(프라이빗 모드 등) 아무것도 하지 않음
  }
  if (existing) return; // 이미 데이터가 있으면 심지 않음

  const now = new Date().toISOString();
  const seed = {
    seq: 1,
    works: {
      'apple-world': {
        id: 'apple-world',
        code: 'WRD-0001',
        name: 'Apple World',
        intro: '평범한 사과가 아닌, 특별한 사과가 존재한다. 그 사과는 나를 더 특별하게 만들 수도, 더 위험하게 만들 수도 있다.',
        keyVisual: '/demo/apple-world/key-visual.jpg',
        type: 'animation',
        schedule: { mode: 'irregular', days: [], time: '' },
        runStatus: 'ongoing',
        featured: true,
        publishedAt: now,
        episodes: [],
      },
    },
  };

  try {
    localStorage.setItem(KEY, JSON.stringify(seed));
  } catch (e) {
    /* 저장 공간이 없으면 그냥 빈 상태로 둔다 */
  }
})();
