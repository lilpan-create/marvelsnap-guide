# MARVEL SNAP GUIDE

정적 마블스냅 공략 모음입니다. 저장소 루트를 HTTP로 제공해 열거나 GitHub Pages에서 열 수 있습니다. 예를 들어 Python이 설치되어 있다면 루트에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000`을 엽니다.

## 작업 흐름

[개발 진행표와 작업별 기록](WORKFLOW.md)에서 현재 상태와 배너 이미지 적용 절차를 확인할 수 있습니다.

## 데이터

`data/guides.json`에는 고유 공략 34개와 분류별 배치 35개가 있습니다. `guides`의 ID는 유지하고 원문 순서는 `placements`에서 관리합니다. 분류는 `data/categories.json`에서 관리합니다. 시즌·패치·외부 링크는 별도 JSON으로 관리합니다. 확인된 일정이나 패치가 없을 때는 원문으로 이동할 수 있습니다. 날짜와 링크 검증 상태는 확인 후 기록합니다. [원문 검증 기록](SOURCE-AUDIT.md)에서 게시일과 최신성 판단 근거를 확인할 수 있습니다. `link-verified`는 해당 원문의 접근·식별을 뜻하며 `freshness` 및 `freshnessNote`와 구분합니다. `verifiedAt`은 확인일(KST), `publishedAt`은 확인된 게시 메타데이터, `updatedAt`은 확인된 수정일이며 알 수 없으면 null입니다. 검색은 제목, 설명, 분류와 등록된 태그·별칭을 대상으로 합니다. 카드 이름과 약칭은 출처를 확인한 공략부터 등록합니다.

### 시즌과 패치 수동 등록

`data/season.json`의 `events`에는 공식 시즌 공지의 날짜, 종류, 제목, 원문 링크를 등록합니다. `startDate`와 `endDate`는 공식 공지의 날짜(시간대가 미표기되면 그대로)이고, 상세 FAQ에서 시작·종료 시각까지 명시한 경우에만 `startsAt`·`endsAt`에 KST ISO 8601 시각을 등록합니다. 공지에 시각이 없는 일정은 임의로 한국 날짜로 바꾸지 않습니다. 확인일 기준 이후까지 이어지는 일정과 이전 일정을 구분하며, 실시간 운영 상태를 표시하지 않습니다. 패스·기간 미표기 카드와 이벤트 상점 마감은 별도 등록합니다. 영문 카드명·이벤트명은 공식 원문 표기입니다.

`data/updates.json`의 `entries`에는 공식 공지 날짜, 패치 유형, 제목, 간단한 변경 내용, 링크를 기록합니다. 확인일은 KST이며 시즌과 패치 모두 자동 갱신은 아직 적용하지 않습니다. 화면은 빈 배열과 로드 실패를 각각 표시합니다.

### 공략 링크 자동 검사

[Check guide links](https://github.com/lilpan-create/marvelsnap-guide/actions/workflows/link-check.yml)는 매주 월요일 09:20 KST(UTC 00:20)에 예약 실행되며 수동 실행 및 관련 파일 변경 시 실행할 수 있습니다. 예약 실행은 GitHub 운영 상황에 따라 지연 또는 중단될 수 있습니다. `python -m unittest discover -s tests -p test_check_links.py -v`로 모의 응답 테스트를 실행합니다.

검사 대상은 `data/guides.json`의 고유 URL입니다. 지정된 세 도메인에서 robots.txt를 먼저 확인하고 호스트당 최소 3초 간격으로 요청합니다(더 긴 crawl-delay/request-rate는 준수하거나 해당 호스트를 건너뜁니다). 리디렉션은 따라가지 않으며, 요청 제한·접근 제한·오류 응답 시 해당 호스트의 후속 요청을 중단합니다. 접근 정책을 확인할 수 없는 경우 건너뜁니다.

Actions 실행 요약 및 30일 보존되는 `guide-link-check` 아티팩트(JSON/Markdown)에서 검사 시각(KST), 결과 분류, HTTP 상태, 기존 수동 검증일을 확인합니다. 성공한 실행은 보고서가 생성되었다는 의미로, 모든 링크가 정상이라는 뜻은 아닙니다. HTTP 200 응답은 원문 일치·최신성의 증거가 아니며 404/410·리디렉션·접근 제한은 수동 검토 대상으로 남깁니다. 검사 스크립트는 기존 공략 URL·게시일·verifiedAt·freshness를 수정하지 않습니다. 시즌·패치 자동 수집은 별도 후속 작업입니다.

### 내 공략과 테마

즐겨찾기·최근 열람·다크/라이트 테마는 `marvelsnap-guide:v1:preferences` 키로 현재 브라우저의 localStorage에만 저장합니다. 서버로 전송하거나 계정 간 동기화하지 않습니다. 공략 고유 ID를 사용해 같은 글의 여러 배치가 동기화됩니다. 최근 열람은 원문 링크 클릭 기준 최근 10개(중복 제거)이며 외부 원문에서 실제 체류한 시간은 추적하지 않습니다. 저장 실패 시 현재 화면에서 기능을 사용할 수 있고 새로고침 후 유지되지 않을 수 있음을 표시합니다. 처음 방문하면 기존 다크 테마를 사용합니다.

### 검증

`node --test tests/preferences.test.mjs`로 저장·복원, 중복 제거, 저장 실패 대응을 검사할 수 있습니다. [좁은 뷰포트 검증 페이지](tests/viewport.html)는 실제 사이트를 320px 및 390px iframe으로 렌더링합니다. 모바일 폭의 CSS 렌더링을 확인하는 용도이며 실제 기기·터치·주소창 환경과는 다릅니다. 이 페이지는 일반 사이트 메뉴에 노출하지 않습니다.

## GitHub Pages

공개 GitHub 저장소에 푸시하고 Settings → Pages에서 GitHub Actions를 소스로 지정합니다. 기본 브랜치가 main이면 다음 푸시에서 배포하며, Actions에서 수동으로도 실행할 수 있습니다. 배포 후 프로젝트 주소에서 검색, 분류, 모바일 화면, 외부 링크를 확인합니다.

## 출처

- [마블스냅 가이드 모음](https://m.dcinside.com/board/marvelsnap/666675)
- [주간 덱 메이커](https://snap-deck-maker.longberyl1.chatgpt.site/)
- [Pretendard](https://github.com/orioncactus/pretendard). CDN이 불가하면 로컬에서 사용 가능한 글꼴을 사용합니다.


## 카드 검색 출처

- [유기농탕노스 덱 공략 원문](https://gall.dcinside.com/mgallery/board/view/?id=marvelsnap&no=663005)
- [Untapped.gg 한글 카드명](https://snap.untapped.gg/ko/meta/cards/thanos-fractured-frontier)
- Snap.Fan 영문 카드명 [Thanos Fractured Frontier](https://snap.fan/cards/ThanosFracturedFrontier/), [Iceman](https://snap.fan/cards/Iceman/), [Scarlet Witch](https://snap.fan/cards/ScarletWitch/), [Shadow King](https://snap.fan/cards/ShadowKing/), [Stardust](https://snap.fan/cards/Stardust/)
- [SnapComplete 영문 약칭](https://snapcomplete.com/cards/thanos-fractured-frontier)
