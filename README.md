# MARVEL SNAP GUIDE

사이트: https://snapguide-kr.pages.dev (대표 주소, Cloudflare Pages). 옛 주소 `lilpan-create.github.io/marvelsnap-guide`와 `snapguide-kr.netlify.app`은 새 주소가 같거나 더 높은 버전일 때 새 주소 안내를 보여줍니다.

Cloudflare Pages 설정: 빌드 명령은 `python3 scripts/validate_data.py && node --test tests/*.mjs && python3 scripts/stamp_version.py`, 출력 폴더는 저장소 루트, 환경 변수는 `NODE_VERSION=22`.

정적 마블스냅 공략 모음입니다. 저장소 루트를 HTTP로 제공해 열거나 GitHub Pages에서 열 수 있습니다. 예를 들어 Python이 설치되어 있다면 루트에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000`을 엽니다.

## 작업 흐름

[작업 흐름](WORKFLOW.md)에서 현재 상태와 남은 일을, [보관 기록](docs/WORKFLOW-ARCHIVE.md)에서 끝난 작업의 근거와 배너 이미지 적용 절차를 확인할 수 있습니다.

## 데이터

`data/guides.json`에는 고유 공략 41개와 분류별 배치 42개가 있습니다. `guides`의 ID는 유지하고 원문 순서는 `placements`에서 관리합니다. 분류는 `data/categories.json`에서 관리합니다. 시즌·패치·외부 링크는 별도 JSON으로 관리합니다. 확인된 일정이나 패치가 없을 때는 원문으로 이동할 수 있습니다. 날짜와 링크 검증 상태는 확인 후 기록합니다. [원문 검증 기록](docs/SOURCE-AUDIT.md)에서 게시일과 최신성 판단 근거를 확인할 수 있습니다. `link-verified`는 해당 원문의 접근·식별을 뜻하며 `freshness` 및 `freshnessNote`와 구분합니다. `verifiedAt`은 확인일(KST), `publishedAt`은 확인된 게시 메타데이터, `updatedAt`은 확인된 수정일이며 알 수 없으면 null입니다. 검색은 제목, 설명, 분류와 등록된 태그·별칭을 대상으로 합니다. 카드 이름과 약칭은 출처를 확인한 공략부터 등록합니다.

### 시즌과 패치 수동 등록

`data/season.json`의 `events`에는 공식 시즌 공지의 날짜, 종류, 제목, 원문 링크를 등록합니다. `startDate`와 `endDate`는 공식 공지의 날짜(시간대가 미표기되면 그대로)이고, 명시 시각 또는 근거를 확인한 리셋/주간 교체 시각을 `startsAt`·`endsAt`에 KST ISO 8601로 등록합니다. 환산 기준은 `timeBasis`와 `timeSource`에 별도로 기록하고, 근거 없는 날짜는 원문 날짜로 유지합니다. 한국 민간력 날짜 기준으로 시작과 종료 경계 날짜를 포함합니다. 승인된 `mainEventIds`만 주별 띠로 표시합니다. 2026-12-27 검색 색인 확인: 시즌 공지의 리셋 명시 및 [일반 리셋 UTC 19:00 근거](https://marvelsnapzone.com/events/), [주간 팩 회전 UTC 19:00 근거](https://marvelsnapzone.com/packs/), [Twitch 캠페인 UTC 기록](https://stimpak.com/games/marvel-snap-HSg8_yFKQSIl/events/holiday-drops-26-K_EJcyB4Ma8C)을 사용했습니다. 개별 상세 FAQ 우선으로 드래프트 05:00 KST는 유지하며 [공개 영상](https://www.youtube.com/watch?v=IAAtNqv61lI)의 04:00 KST와 차이가 있음을 명시합니다. 팀 클래시는 공식 예정 기간의 환산이며 실제 운영 시각은 미확인입니다. 동절기 로그인 캘린더·대회·두 신규 구역의 한국 시각은 미확인입니다. 확인일 기준 이후까지 이어지는 일정과 이전 일정을 구분하며, 실시간 운영 상태를 표시하지 않습니다. 패스·기간 미표기 카드와 이벤트 상점 마감은 별도 등록합니다. 영문 카드명·이벤트명은 공식 원문 표기입니다.

`data/updates.json`의 `entries`에는 공식 공지 날짜, 패치 유형, 제목, 간단한 변경 내용, 링크를 기록합니다. 확인일은 KST이며 시즌과 패치 모두 자동 데이터 갱신은 적용하지 않습니다. 화면은 빈 배열과 로드 실패를 각각 표시합니다. OTA 전용 화면(`ota.html`)과 패치노트 전용 화면(`patch-notes.html`)은 같은 JSON의 유형(`밸런스 조정 (OTA)` 또는 `OTA` / `클라이언트 패치`)을 기준으로 최신순 분리 표시합니다. 홈의 기존 통합 목록과 원문 링크는 유지됩니다.

### 시즌·이벤트 및 패치 공지 후보 감지

별도 ChatGPT 조건 감시 자동화(스냅 공식 패치 후보, 스냅 시즌·이벤트 후보)가 매일 웹 검색 색인에 이미 표시되는 개별 공식 공지의 제목·URL·게시/수정일 메타데이터를 확인합니다. 공식 도메인에 직접 자동 요청을 보내거나 원문·세부 일정을 자동 수집하지 않습니다. GitHub의 시즌·공략·패치 데이터와 이전 알림을 비교해 등록된 공지와 중복 후보를 제외합니다. 동일 Help Center FAQ 숫자 ID의 언어·슬러그·쿼리 변형은 같은 공지로 처리하고, 게시일과 이벤트 진행일을 구분합니다. 신규 후보가 발견되면 수동 원문 확인 대상으로 알리며, 사용자 직접 확인과 별도 승인 후에만 검증된 내용을 등록합니다. 색인 지연·누락, 이미 등록된 공지 URL의 본문 수정은 감지 및 반영을 보장하지 않습니다. 검색·기준본 조회 실패를 정상적인 신규 후보 없음과 구분합니다. 실제 신규 후보 알림 검증 여부는 [작업 흐름](WORKFLOW.md)에 기록합니다.

### 공략 링크 자동 검사

[Check guide links](https://github.com/lilpan-create/marvelsnap-guide/actions/workflows/link-check.yml)는 매주 월요일 09:20 KST(UTC 00:20)에 예약 실행되며 수동 실행 및 관련 파일 변경 시 실행할 수 있습니다. 예약 실행은 GitHub 운영 상황에 따라 지연 또는 중단될 수 있습니다. `python -m unittest discover -s tests -p test_check_links.py -v`로 모의 응답 테스트를 실행합니다.

보고서 대상은 `data/guides.json`의 모든 고유 URL입니다. 자동 HTTP 검사는 디시 도메인(`gall.dcinside.com`, 현재 29개 링크)에서만 진행합니다. 공식 도메인(`marvelsnap.com`, `marvelsnap.helpshift.com`, 현재 5개 링크)은 이용약관의 자동 수집 제한을 고려하여 HTTP 및 robots.txt 요청 없이 `manual_only`(공식 사이트 수동 확인 대상)로 분류합니다. 이는 링크 상태의 판정이 아니며 링크 자체는 유지합니다. 디시 도메인에서 robots.txt를 먼저 확인하고 호스트당 최소 3초 간격으로 요청합니다(더 긴 crawl-delay/request-rate는 준수하거나 해당 호스트를 건너뜁니다). 리디렉션은 따라가지 않으며, 요청 제한·접근 제한·오류 응답 시 해당 호스트의 후속 요청을 중단합니다. 접근 정책을 확인할 수 없는 경우 건너뜁니다.

Actions 실행 요약 및 30일 보존되는 `guide-link-check` 아티팩트(JSON/Markdown)에서 검사 시각(KST), 결과 분류, HTTP 상태, 기존 수동 검증일을 확인합니다. 성공한 실행은 보고서가 생성되었다는 의미로, 모든 링크가 정상이라는 뜻은 아닙니다. HTTP 200 응답은 원문 일치·최신성의 증거가 아니며 404/410·리디렉션·접근 제한은 수동 검토 대상으로 남깁니다. 검사 스크립트는 기존 공략 URL·게시일·verifiedAt·freshness를 수정하지 않습니다. 시즌·패치 후보 감지는 위의 별도 자동화로 진행하며 링크 검사에서는 해당 공지를 직접 자동 요청하지 않습니다.

### 배포 전 데이터 검증

`python scripts/validate_data.py`로 JSON 5개(공략, 분류, 시즌, 패치, 외부 링크)와 홈 HTML의 공략·분류 참조 및 원문/제보 링크 일관성을 확인합니다. 실패하면 파일 및 필드 위치와 오류를 출력하고 종료 코드 1을 반환합니다. `python -m unittest discover -s tests -p test_validate_data.py -v`로 정상·오류 픽스처 검증을 실행할 수 있습니다.

[Pages 워크플로](https://github.com/lilpan-create/marvelsnap-guide/actions/workflows/pages.yml)는 자동·수동 배포 모두 읽기 전용 검증 작업(`validate`)의 성공을 선행 조건(`deploy.needs`)으로 요구합니다. 실패 시 배포 작업을 진행하지 않으며 기존 공개 버전과 저장소 데이터는 검증 스크립트가 변경하지 않습니다. 오류 수정 후 새 커밋 또는 수동 실행으로 다시 확인합니다.

검사 항목은 JSON 구문·중복 키, 타입·필수 필드, 고유 ID 및 중복 URL·배치, 공략/분류의 양방향 참조, 배치 URL 일치, HTTPS 링크 형식, 날짜·시각 형식/일정 역전, HTML 바로가기 참조입니다. 복수 분류 배치, 분류별 제목 차이, 확인되지 않은 게시·수정일(null), 명시된 KST(+09:00) 시각과 공식 출처 날짜 차이, 일정·패치의 의도된 빈 배열은 허용합니다. 현재 개수에 고정하지 않으며 구문상 유효하나 누락된 원문, 인게임 최신성, HTTP 응답 및 수집 결과의 완전성까지 확인하는 것은 아닙니다. 자동 수집 시 기존 데이터 비교 및 실패 보존은 별도로 설계해야 합니다.

### 카드 도감

[카드 도감](cards.html)은 카드 검색·필터·정렬 및 펼침형 전략 정보를 제공합니다. 공개 자료 `data/cards.json`은 `schemaVersion:1`, `kind:published-card-catalog`, `cards` 배열 구조이며 각 카드에 출처·기준일·자체 또는 허가 권한 증빙을 기록합니다. 개인 자료는 `kind:private-card-catalog` JSON으로 로컬에서 읽거나 직접 붙여넣을 수 있습니다. 이전 개인 대조 JSON도 읽을 수 있지만 단일 연결 기준값만 사용하고 충돌·누락 수치는 공란으로 유지합니다. 개인 자료를 공개 저장소에 커밋하지 않으며 네트워크 전송 및 저장소 기록 없이 현재 탭 메모리에서만 읽습니다. 새로고침하면 초기화됩니다. 공개 등록 전 `node scripts/validate_public_cards.mjs` 및 별도 [전체 목록 검증 절차](CARD-CATALOG-INTAKE.md)를 사용하고 자료의 실제 정확성·권한은 사람이 확인합니다. 등록되지 않은 숫자를 추정하지 않습니다.

### 재화 계산기

[재화 계산기](currency.html)는 크레딧·골드·토큰을 독립적으로 계산합니다. 기간 0–365일, 재화 입력 0–10억 정수(빈 재화 입력은 0)로, 현재 보유 + (일일 획득 − 일일 사용) × 기간 + 추가 획득 − 일회 지출을 계산합니다. 음수이면 잔액 대신 부족량을 표시합니다. 일일 평균은 일정하며 추가 획득·일회 지출은 기간 전체 합계입니다. 중간 시점 구매 가능성·현행 보상과 가격·재화 변환율은 추정하지 않습니다. 재화 종류 전환 시 입력은 현재 페이지에서 유지되며, 새로고침 시 초기화됩니다. 가이드 테마를 읽되 계산 입력은 네트워크로 전송하거나 브라우저 저장소에 기록하지 않습니다. `node --test tests/currency.test.mjs`로 계산·입력·상태 전환을 검증하고 [320px·390px 검증 페이지](tests/currency-viewport.html)에서 좁은 화면을 확인할 수 있습니다.

### 기능별 색조

공략 분류의 원래 색상은 `data/categories.json`이 기준입니다. 바로가기·분류 필터·공략 카드·목차와 일정 유형에는 동일한 기능 색조를 적용하며, 다크/라이트 테마에 따라 색상 농도와 밝기를 조정합니다. 직접 공략 바로가기는 해당 공략의 기존 분류 색조를 따릅니다. 일정의 게임 모드·미니 이벤트·대회는 게임 모드 색조, 상점·보상은 재화 색조, 나머지 시즌 및 패치는 업데이트 색조입니다. 선택 상태, 즐겨찾기, 입력 오류·부족량은 기존 텍스트 및 상태 표시로 구별합니다.

### 공략 표시 제목과 자료 시점

고유 공략의 선택적 `display.title`, `display.description`, `display.context`는 사이트 표시용 편집 정보입니다. 기존 `title`, `description`, 원문 URL과 분류별 배치의 제목·설명·검색어, 게시·검증 메타데이터는 변경하지 않습니다. 표시 제목과 자료 시점/성격은 카드에 표시되며, 설명 미리보기에서 요약과 제목이 다른 경우 원문 제목을 확인할 수 있습니다. 즐겨찾기·최근 열람은 고유 ID와 원문 링크를 유지하고 표시 제목을 사용합니다. 검색은 원래 제목/설명/별칭/배치와 표시 제목/설명/시점을 함께 대상으로 합니다. 표시 정보가 없는 신규 공략은 기존 제목·설명을 사용합니다. 표시 문구는 SOURCE-AUDIT.md와 기존 자료에 근거하며 현행 데이터 재검증을 뜻하지 않습니다.

### 설명 미리보기와 목차 접기

공략 설명은 기본적으로 접혀 있으며 PC 마우스 미리보기 또는 설명 버튼으로 확인합니다. 버튼은 터치/키보드에서도 작동하며 고정된 설명은 다시 접을 수 있습니다. Escape는 미리보기 또는 현재 설명을 닫습니다. 홈 주요 목차와 전체 공략의 7개 분류는 제목을 남기고 개별 접기/펼치기가 가능하며 현재 페이지에서 상태를 유지합니다. 검색 또는 대상 바로가기 이동 시 해당 목차는 펼쳐집니다. 검색 결과와 분류 필터의 기존 표시 방식 및 데이터는 유지합니다.

### 내 저장과 테마

즐겨찾기·최근 열람·다크/라이트 테마는 `marvelsnap-guide:v1:preferences` 키로 현재 브라우저의 localStorage에만 저장합니다. 서버로 전송하거나 계정 간 동기화하지 않습니다. 공략 고유 ID를 사용해 같은 글의 여러 배치가 동기화됩니다. 최근 열람은 원문 링크 클릭 기준 최근 10개(중복 제거)이며 외부 원문에서 실제 체류한 시간은 추적하지 않습니다. 공략 카드의 '내 열람 N회'는 현재 브라우저의 원문 링크 활성화 누적 횟수이며 전체 방문자·외부 사이트 자체 조회수가 아닙니다. 공략 고유 ID별 별도 localStorage 키(`marvelsnap-guide:v1:opens:<ID>`)로 분류·검색·바로가기·즐겨찾기/최근 열람의 원문 링크 활성화를 합산합니다. 서버 전송·계정 동기화 없이 신규 기록부터 집계하며, 저장 불가 시 '이 탭 N회'로 전환합니다. 동일 브라우저 다른 탭의 저장 변경을 반영하되 완전히 동시 활성화의 원자적 집계는 보장하지 않습니다. 브라우저 저장 데이터 삭제 시 기록도 초기화되며 최근 열람 목록 삭제와는 별개입니다. 저장 실패 시 현재 화면에서 기능을 사용할 수 있고 새로고침 후 유지되지 않을 수 있음을 표시합니다. 처음 방문하면 기존 다크 테마를 사용합니다.

### 전체 방문과 조회수

`functions/api/views.js`가 Cloudflare D1에 합계만 저장합니다(바인딩 이름 `VIEWS`, 표는 처음 쓸 때 자동 생성). 같은 브라우저는 방문과 공략을 항목별로 하루에 한 번만 셉니다. 이름, IP, 쿠키는 저장하지 않습니다. 대표 주소에서만 집계하며, 연결이 없거나 한도를 넘으면 숫자를 숨깁니다. 브라우저 기준의 대략적인 수라 실제 사람 수와 다릅니다.

### 운영자 화면

`operator.html`은 메뉴와 검색에 나오지 않는 운영자용 화면입니다. 방문 현황은 `functions/api/operator.js`가 Cloudflare의 암호화 변수 `OPERATOR_KEY`(16자 이상)와 같은 열쇠를 받을 때만 보여줍니다. 열쇠는 저장소에 넣지 않으며, 브라우저에는 그 탭이 열려 있는 동안만 남습니다. 점검 목록과 덱 등록 준비는 공개 자료만 사용하고, 자료를 직접 고치거나 등록하지 않습니다.

### 검증

`node --test tests/preferences.test.mjs`로 저장·복원, 중복 제거, 저장 실패 대응을 검사할 수 있습니다. [좁은 뷰포트 검증 페이지](tests/viewport.html)는 실제 사이트를 320px 및 390px iframe으로 렌더링합니다. 모바일 폭의 CSS 렌더링을 확인하는 용도이며 실제 기기·터치·주소창 환경과는 다릅니다. 이 페이지는 일반 사이트 메뉴에 노출하지 않습니다.

## GitHub Pages

공개 GitHub 저장소에 푸시하고 Settings → Pages에서 GitHub Actions를 소스로 지정합니다. 기본 브랜치가 main이면 다음 푸시에서 검증 통과 후 배포하며, Actions에서 수동으로도 실행할 수 있습니다. 배포 후 프로젝트 주소에서 검색, 분류, 모바일 화면, 외부 링크를 확인합니다.

## 출처

- [마블스냅 가이드 모음](https://m.dcinside.com/board/marvelsnap/666675)
- [주간 덱 메이커](https://snap-deck-maker.longberyl1.chatgpt.site/)
- [Pretendard](https://github.com/orioncactus/pretendard). CDN이 불가하면 로컬에서 사용 가능한 글꼴을 사용합니다.


## 카드 검색 출처

- [유기농탕노스 덱 공략 원문](https://gall.dcinside.com/mgallery/board/view/?id=marvelsnap&no=663005)
- [Untapped.gg 한글 카드명](https://snap.untapped.gg/ko/meta/cards/thanos-fractured-frontier)
- Snap.Fan 영문 카드명 [Thanos Fractured Frontier](https://snap.fan/cards/ThanosFracturedFrontier/), [Iceman](https://snap.fan/cards/Iceman/), [Scarlet Witch](https://snap.fan/cards/ScarletWitch/), [Shadow King](https://snap.fan/cards/ShadowKing/), [Stardust](https://snap.fan/cards/Stardust/)
- [SnapComplete 영문 약칭](https://snapcomplete.com/cards/thanos-fractured-frontier)

## 주차별 메타 기록

[주차별 메타 기록](https://snapguide-kr.pages.dev/meta.html)은 자체 또는 명시적 재공개 허가 자료만 등록합니다. 최초 공개 수치는 0건이며 기존 공략은 원문 링크만 제공합니다. [등록 형식과 비교 기준](META-RECORDS.md) 및 [출처 검토](docs/META-REVIEW.md)를 참조하세요. 공개 기록 추가는 수동 검토와 승인 후 Git으로 반영하고, 브라우저 JSON 미리보기는 페이지 내에서만 처리합니다. CI의 스키마 검증은 사용 권한 증빙의 진위나 통계 사실성을 자동 판단하지 않습니다.
