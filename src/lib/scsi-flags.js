// scsi.kr 새 기능 단계: 새 기능은 ex.scsi.kr 에서만 먼저 켜고 (시험) 사용자가 "메인에 적용" 이라고 하면 아래 LIVE 에 이름을 넣어 scsi.kr 에도 켠다
export const LIVE = new Set([
  'shop', // 옛 글 머리말 보정과 쿠팡 상품 연결과 다음 영상 카드
  'sites', // 첫 화면 블로그 모음 위 추천 상품 (12개 사이트 상품 돌리기)
  'blogs', // 첫 화면 블로그 모음을 각 블로그 피드의 최신 글로 채우기 (목록에는 본문 앞 120자)
]);
export const feature = (name, staging) => staging || LIVE.has(name);
