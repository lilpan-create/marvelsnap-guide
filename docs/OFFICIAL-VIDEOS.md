# 공식 유튜브 영상 연동

홈의 기존 주요 기능 및 지금 챙길 것 아래, 주요 소식 배너 위에 해당 시즌의 공식 Developer Update를 제공한다. 도구 탭의 최신 공식 일반 영상(시즌 소개와 별도)은 유지한다. 시즌 캘린더의 영상은 홈으로 이동하며 중복 표시하지 않는다. 영상 및 그림의 사본은 저장소에 저장하지 않는다. 공식 YouTube 플레이어에서 재생하며 외부 재생 불가 시 원본 링크를 쓴다. 플레이어는 클릭하기 전까지 로드하지 않는다. 공식 16:9 고해상도 썸네일을 우선 사용하고 없으면 저해상도 16:9 썸네일로 대체한다. 추천 영상은 YouTube의 같은 채널 관련 영상 옵션(rel=0)을 사용한다. 320/390px에서는 YouTube가 요구하는 최소 높이 200px를 확보하기 위해 검은 여백으로 영상 비율을 유지한다.

## 기준 자료

- [공식 검증 채널](https://www.youtube.com/channel/UCgsbO683Z1-_FknDdKmyrMA)
- [2026년 12월 시즌 영상](https://www.youtube.com/watch?v=UUZ2upQkJFk) (2026-11-30, 17:13)
- [최신 확인 일반 영상](https://www.youtube.com/watch?v=Aka5JkpJ7co) (2026-12-21, 4:47)
- [YouTube 공식 임베드 안내](https://developers.google.com/youtube/player_parameters)
- [YouTube Data API playlistItems](https://developers.google.com/youtube/v3/docs/playlistItems/list), [videos](https://developers.google.com/youtube/v3/docs/videos)
- [YouTube API 정책](https://developers.google.com/youtube/terms/developer-policies)
- [3분 Shorts 안내](https://support.google.com/youtube/answer/15424877)
- [Cloudflare Pages 바인딩](https://developers.cloudflare.com/pages/functions/bindings/)

## 운영 설정 (자동 갱신을 사용할 때)

기본 상태는 저장소의 확인된 영상 데이터로 작동하며 키·KV를 설정하기 전에는 자동 갱신되지 않는다. 원본 공개 재생 허용 여부는 API 키 없는 상태에서 확인되지 않았다.

1. Google Cloud 프로젝트에 YouTube Data API v3를 활성화하고 API 키를 생성한다. 키는 해당 API로 제한한다.
2. Cloudflare Pages `snapguide-kr`의 **Production 환경** Secret에 `YOUTUBE_API_KEY`를 추가한다. 브라우저·공개 저장소·PR·로그에는 값이 들어가지 않도록 한다.
3. 전용 KV namespace를 생성하고 `YOUTUBE_VIDEO_CACHE`로 바인딩한다. 기존 D1/다른 KV와 분리한다. 미리보기 및 기존 호스트는 운영 API를 호출하지 않는다.
4. 운영자 승인 후 배포하고, `/api/official-videos` 응답의 공식 채널 ID와 실제 플레이어 동작을 확인한다. 키·KV 설정이나 배포는 이 PR에서 실행하지 않는다.

공식 채널의 uploads playlist 최근 50개를 조회하고 동영상 상세를 확인한다(보통 갱신당 API 요청 3회). 페이지 이용 시 마지막 확인 후 6시간이 지났으면 갱신한다. 실패 시 15분 재시도 간격, 마지막 성공 스냅샷을 최대 29일 유지(YouTube 비인가 API 데이터 저장 기간 30일 미만); 만료되면 직접 확인한 기본 자료로 돌아간다. KV는 분산 저장이라 동시 최초 요청 시 중복 API 요청이 가능하다. 사용량은 Google Cloud/Cloudflare 대시보드에서 확인한다.

자동 일반 영상 선택은 공개 상태 및 채널 ID, 길이 3분 초과, 생방송/종료된 생방송 제외, Developer Update 제외를 검사한다. YouTube Data API에는 공개적으로 확실한 Shorts 플래그가 없어 가로형 3분 이하 일반 영상도 자동 선택에서 보수적으로 제외한다. 월별 Developer Update는 제목의 시즌명·월·연도가 사이트의 실제 활성 시즌과 일치해야 표시한다. 시즌이 바뀌고 정확히 일치하는 영상이 없다면 안내만 보인다. 최신 영상의 임베드가 차단된 경우 원본 링크를 제공한다. API에서도 조회되지 않는 과거 자료는 자동 최신인 것처럼 표시하지 않는다.

별도의 예약 작업이나 자동 커밋은 없다. YouTube 이용약관·개인정보처리방침은 패널에서 직접 연결한다. 클릭 후 공식 플레이어가 YouTube와 연결되며, 브라우저 또는 지역 정책에 따른 실제 재생 제한은 외부 링크로 확인할 수 있다.
