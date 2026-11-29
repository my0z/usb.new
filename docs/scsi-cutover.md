# scsi.kr 을 이 워커로 옮기는 순서

현재: ex.scsi.kr (커스텀 도메인) 이 사본을 낸다. 코드는 scsi.kr 과 www.scsi.kr 도 받을 준비가 돼 있다 (src/index.js).
- scsi.kr: 사본(public/scsi)에 있는 주소는 여기서 내고 없는 주소(glr 글, cp 분류, bbs, 로그인 POST)는 옛 서버로 그대로 넘긴다.
- www.scsi.kr 은 scsi.kr 로 301.
- ex.scsi.kr 만 noindex. 본 도메인은 검색에 열린다.

## 연결 방법 (되돌리기 쉬운 라우트 방식 · wrangler.jsonc 의 routes 에 추가)
    { "pattern": "scsi.kr/*", "zone_name": "scsi.kr" },
    { "pattern": "www.scsi.kr/*", "zone_name": "scsi.kr" }
- scsi.kr 의 DNS 레코드(주황 구름 프록시)는 그대로 둔다. 문제가 생기면 위 두 줄을 지우고 배포하면 바로 옛 사이트로 돌아간다.
- 이 방식은 Workers 라우트 편집 권한이 필요하다. 배포가 권한 오류로 실패하면 토큰에 scsi.kr Workers Routes 편집 권한을 준다.
- 커스텀 도메인 방식(`custom_domain: true`)은 기존 DNS 레코드를 지워야 해서 권장하지 않는다.

## 전에 사용자가 확인할 것
1. Cloudflare scsi.kr 의 보안 규칙: 지금 이 영역은 서버 접속과 검색 로봇 모양의 접속에도 차단 화면(403)을 낸다. 규칙을 확인하고 검색 로봇(구글 네이버)은 통과하게 한다.
2. 사본에 없는 옛 주소가 많다 (glr 글 대부분, cp101~129 분류, bbs). 라우트 방식은 이 주소를 옛 서버가 계속 내게 두지만 옛 서버를 끄면 404 가 된다.
3. 메인의 애드센스와 쿠팡 링크 설정이 사본에도 맞게 들어 있는지 본다.
