# 주차별 메타 기록 운영 규칙

V.119 승인 범위: 자체 메타 기록 시스템, 허가된 자료만 사용. [출처 검토](META-REVIEW.md). 최초 공개 데이터(data/meta.json)는 0건이다. 기존 과거 메타 공략 4건은 guides.json을 참조해 링크만 표시하며 수치 복제·현재 메타 평가를 하지 않는다.

## 등록 절차
1. 직접 수집한 자체 자료 또는 명시적으로 재공개 허가된 자료인지 확인한다. 외부 사이트의 자동 수집, 유료 콘텐츠 복제, 공식 도메인 직접 자동 접근은 하지 않는다.
2. 자료의 출처, 허가 증빙(공개 가능한 문서/설명), 확인일, 집계 기간, 모드, 필터를 확인한다. 개인 계정·비공개 문서 링크·개인정보는 공개 필드에 넣지 않는다. 권한 확인은 사람의 검토이며 스키마 검증은 증빙의 진위나 정확성을 판단하지 않는다.
3. 기존 기록의 ID·과거 시점·내용을 보존한다. 자료를 먼저 메타 페이지의 로컬 JSON 미리보기로 확인한다. 미리보기의 입력값은 해당 페이지의 메모리에만 있으며 자동 업로드/저장 기능은 없다. 페이지에 입력한 기록은 공개 기록과 섞이지 않는다.
4. 사용자 검토·승인 후에만 data/meta.json의 records 배열에 새 기록을 추가한다. 기존 승인 자료의 정정은 변경 근거를 기록한다. CI에서 node scripts/validate_meta.mjs, node --test tests/meta.test.mjs 실행 후 실제 공개 화면을 확인한다.

## 입력 형식
최상위는 schemaVersion: 1, records 배열이다. 아래는 필드 정의이며 실제 기록이 아니다. 모든 필드 필수; 미확인 가능 필드는 JSON null을 사용한다. 기록의 필터는 공백/임의 표현 대신 동일한 정의를 일관되게 사용한다.

| 필드 | 형식과 의미 |
|---|---|
| id | 고유한 영문 소문자/숫자/하이픈 ID |
| sourceId, sourceName | 동일 자료원의 안정적 ID·표시명 |
| sourceUrl | HTTPS 원문 주소; 자체 자료는 null 허용. 허가 자료는 URL 필수 |
| rights | basis: own(자체 수집) 또는 licensed(명시적 재공개 허가), evidence(공개 가능한 확인 근거), verifiedAt(KST YYYY-MM-DD) |
| periodStart, periodEnd | KST 집계 시작·종료일, 양 끝 포함 1~7일. 현재 KST 날짜 이전에 종료된 기간만 등록 |
| mode | ranked / conquest / other |
| filters | rank, collection, region, population, archetypeDefinition 다섯 필드 각각 문자열 또는 null. population은 표본 모집/제외 및 집계 방식을 기록 |
| patch | 패치 버전 또는 null |
| archetypeId, archetype | 출처의 일관된 아키타입 ID와 이름 |
| tier | 출처의 티어 표기 그대로 또는 null |
| sampleSize | 양의 정수 경기 수 또는 null |
| winRate, playRate | 0~100 퍼센트 또는 null |
| averageCubes | 경기당 평균 큐브(유한 수, -100~100 입력 범위) 또는 null. 단위가 다르면 기록하지 않는다 |
| cards | 확정된 한 덱의 중복 없는 카드명 12장 배열 또는 null |
| deckCode | 출처 확인 덱 코드 문자열 또는 null |
| observations, analysis | 독자적 관찰 및 해석을 별도로 작성하거나 null |

## 비교 규칙
- 동일 sourceId·sourceName·mode·filters·archetypeId, 그리고 정확히 7일 전의 시작/종료일인 비교 대상만 선택. 기간 길이도 동일해야 한다. 미확인 필터가 하나라도 있거나 직전 기록이 없으면 비교하지 않는다.
- 두 기록의 표본과 해당 수치가 확인된 경우에만 산술 차이를 표시(승률/사용률은 %p, 평균 큐브는 경기당 차이). 유의성, 원인, 실력 또는 예측을 자동 판단하지 않는다.
- 티어는 이전→현재 원문 등급 표기만 비교하며 순위 차감이나 통합 등급을 만들지 않는다. 패치가 다르면 표시한다.
- 각각 확정된 12장 덱이 있을 때만 카드 추가/제외 표시. 역할이나 교체 의도는 자동 단정하지 않는다.
- 집계 조건이나 표본을 모르는 기록은 미확인으로 표시; 0으로 대체하거나 주차 간 보간하지 않는다.

## 주간 메타 평가 (V.134 이후)
공개 표시명은 주간 메타 평가다. 기존 JSON의 작성자 식별 필드는 V.134 내보내기 파일과 호환되도록 유지한다. 경기 통계와 별도인 작성자의 정성 평가로, 공개 파일은 data/meta-evaluations.json이며 최초 0건이다. 로그인이나 신원 인증 기능은 없으므로 공개 등록 전 작성자 및 승인을 사람이 확인한다.
- 최상위 {schemaVersion: 1, author: "lilpan", records: []}. 기록 필드는 periodStart, periodEnd (KST 날짜 1~7일, 종료일 오늘까지), mode (ranked/conquest/other), archetypeId (영문 소문자·숫자·하이픈 최대 60), archetype (이름), tier (작성자 지정), rationale (평가 근거), core, tech, patch (선택, 없으면 null).
- 같은 기간·모드·아키타입 ID의 중복은 거부한다. ID를 주차 간 동일하게 유지한다. 정확히 7일 전의 동일 모드·ID·기간 길이 평가가 있을 경우에만 티어 전후를 표시한다.
- 작성·수정·파일 추가는 비공개 메모리 초안이며, JSON 내보내기는 사용자가 직접 수행한다. 파일 추가는 기존 초안에 병합하고 중복·잘못된 입력은 기존 초안을 변경하지 않는다. 임의 티어 자동 산정, 통계 자동 생성, 외부 데이터 취득, 자동 저장/전송/게시 기능 없음.
- 사용자가 승인한 파일만 기존 공개 기록에 병합하고 node scripts/validate_evaluations.mjs 및 tests/meta-evaluations.test.mjs를 실행한다. 승인·작성자 신원·사실관계는 스키마 검증으로 입증되지 않는다.

[기존 메타 자료 검토 (2026-12-27)](META-EVALUATION-REVIEW.md) — 과거 출처와 자체 평가 등록 기준.
