# MARVEL SNAP GUIDE

정적 마블스냅 공략 모음입니다. 저장소 루트를 HTTP로 제공해 열거나 GitHub Pages에서 열 수 있습니다. 예를 들어 Python이 설치되어 있다면 루트에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000`을 엽니다.

## 작업 흐름

[개발 진행표와 작업별 기록](WORKFLOW.md)에서 현재 상태와 배너 이미지 적용 절차를 확인할 수 있습니다.

## 데이터

`data/guides.json`에는 고유 공략 34개와 분류별 배치 35개가 있습니다. `guides`의 ID는 유지하고 원문 순서는 `placements`에서 관리합니다. 분류는 `data/categories.json`에서 관리합니다. 시즌·패치·외부 링크는 별도 JSON으로 관리합니다. 확인된 일정이나 패치가 없을 때는 원문으로 이동할 수 있습니다. 날짜와 링크 검증 상태는 확인 후 기록합니다. [원문 검증 기록](SOURCE-AUDIT.md)에서 게시일과 최신성 판단 근거를 확인할 수 있습니다. `link-verified`는 해당 원문의 접근·식별을 뜻하며 `freshness` 및 `freshnessNote`와 구분합니다. `verifiedAt`은 확인일(KST), `publishedAt`은 확인된 게시 메타데이터, `updatedAt`은 확인된 수정일이며 알 수 없으면 null입니다. 검색은 제목, 설명, 분류와 등록된 태그·별칭을 대상으로 합니다. 카드 이름과 약칭은 출처를 확인한 공략부터 등록합니다.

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
