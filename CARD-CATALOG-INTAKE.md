# 카드 도감 자료 등록 준비

2026-12-29. SnapComplete 운영자가 카드 이름, 비용, 파워, 출시일의 사이트·GitHub 사용을 허가했다(출처 링크 필수). [제공 파일](https://snapcomplete.com/data/v1/cards.json)에서 `collectible`과 `released`가 모두 `true`인 카드만 `data/cards.json`에 등록한다. 출시일은 한국 날짜로 바꾼다. 카드 이미지, 효과 원문, 통계는 허가 범위가 아니다. 그 밖의 자료는 아래 절차를 따른다.

## 자료 확보 순서
1. 자체 인게임 관찰·직접 작성 자료 또는 명시적 재공개 허가를 받은 기준본을 확보한다. 데이터 제공자의 승인 범위와 게임 권리자의 권리를 별도로 고려한다. 외부 자동 수집 및 공식 도메인 직접 자동 접속 금지.
2. Snap.Fan [이용약관](https://snap.fan/terms/)의 대량 접근 문의 안내에 따라 사용 목적, 전체 카드 필드, 공개 웹사이트/저장소 게시, 갱신 방식 및 출처 표시, 재배포 범위를 명시하여 공급 가능 여부와 권한을 문의한다. SnapComplete [소개](https://snapcomplete.com/about)의 운영자 연락처도 확인 가능하다. 문의만으로 승인된 것으로 기록하지 않는다.
3. 출시된 수집 가능 기본 카드를 대상으로 패치 버전, KST 기준일 및 별도로 확인한 전체 ID 목록을 기록한다. 토큰, 변형, 미출시, 임시 카드의 포함 여부를 임의로 변경하지 않는다. 기존 520장 단축 ID 자료는 비교용이며 현행 총수로 간주하지 않는다.
4. 최신 기준본의 한영명, 비용, 파워, 자체 요약 효과, 시리즈, 출시 여부를 확인하고 아래 입력 형식으로 정규화한다. 506장 기존 분석 자료의 역할/제약/시너지는 별도로 대조하여 유효한 자체 작성 항목만 승인한다. 잘못되었거나 미확인인 항목은 공개 후보에서 제외한다.
5. 권한 및 출처 증빙의 실제 내용과 각 카드의 진위를 사람이 확인하고 아래 명령을 실행한다. 검증을 통과해도 자동 공개하지 않는다. 사용자 승인 후 공개용 도감 UI와 연동한다.

## 입력 형식
확인되지 않은 원자료나 개인정보·비공개 증빙은 저장소에 커밋하지 않는다. 아래는 **빈 형식**이며 등록 가능한 데이터가 아니다.

```json
{
  "schemaVersion": 1,
  "snapshotDate": null,
  "patch": null,
  "coverage": "released-collectible",
  "expectedIds": [],
  "coverageSourceId": null,
  "sources": [],
  "cards": []
}
```

- snapshotDate: 검증 KST YYYY-MM-DD. patch: 확인된 패치 식별자.
- expectedIds: 별도로 확인한 전체 출시 수집 가능 카드 고유 ID 목록. 카드 배열 자체를 복제해 채우지 않는다. coverageSourceId: 그 근거의 출처 ID.
- sources 항목: id, name, url(자체 자료는 null 허용), basis(own/licensed), evidence(공개 가능한 권한 확인 근거), verifiedAt, scope(값 card-data, coverage, analysis 중 허가 항목 배열).
- cards 필수: id(안정적 영문 ID), nameKo, nameEn, cost(정수), power(정수), effectSummary(자체 작성 또는 허가된 요약; 효과 없는 경우 별도 표시), series, released(true), verifiedAt(기준일), sourceId.
- cards 선택: aliases, triggers, roles, archetypes, synergies, constraints(모두 중복 없는 문자열 배열), analysisSourceId(선택적 분류나 전략 필드 기재 시 필수). roles: power/utility/tech. triggers: on-reveal/ongoing/end-of-turn/end-of-game/game-start/activate/objective/other/none. 새 분류 필요 시 확인 후 스키마 갱신. 수치 범위는 임의 추정하지 않는다.
- 링크/ID 재사용에 필요한 권한 검증은 사람이 수행한다. 이미지, 원문 전체 복제, 외부 통계는 이 양식에 포함하지 않는다.

## 오프라인 검사
```bash
python scripts/validate_cards.py /private/path/candidate.json --as-of YYYY-MM-DD
python scripts/validate_cards.py /private/path/candidate.json --as-of YYYY-MM-DD --previous-ids /private/path/previous-ids.json
python -m unittest discover -s tests -p test_validate_cards.py -v
```
previous-ids 파일은 과거 카드 ID 문자열 배열이며 자체 확보 자료로 로컬 생성한다. 비교 결과는 대소문자 차이를 제외한 이전 대비 추가/누락 후보이다. 누락은 실제 삭제나 출시 취소를 의미하지 않는다. 'structurally-valid'는 형식·보유 목록·권한 메타데이터 입력 검증이지 게임 데이터의 진실성, 권한의 진위, 최신성 또는 실제 전체 카드 수를 보장하지 않는다. 프로그램은 네트워크 요청이나 파일 수정, 업로드 기능이 없으며 공개 데이터는 만들지 않는다.
