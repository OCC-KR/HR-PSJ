# Retention Lab · IBM HR 이직 분석

[대시보드 열기](https://occ-kr.github.io/HR-PSJ/)

현장 팀장이 근속 구간과 야근 여부에 따라 이직 비율이 어떻게 달라지는지 확인하고, 면담과 업무 배분을 먼저 점검할 직무를 살펴볼 수 있는 대시보드입니다.

## 발표 순서

1. **이직 현황**에서 전체 인원, 이직 인원, 이직 비율을 확인합니다.
2. **근속 × 야근**에서 막대를 선택하고 ‘핵심 비교 보기’로 같은 근속 구간의 두 집단을 비교합니다.
3. **직무별 비교**에서 이직 비율과 이직 인원으로 정렬 기준을 바꾸어 우선 점검할 직무를 살펴봅니다.
4. **팀장 실행안**에서 현장 점검 항목을 확인합니다.

우측 상단 ‘발표 모드’에서 방향키로 이동하고 Esc로 종료할 수 있습니다.

## 데이터와 해석

- IBM HR Analytics Employee Attrition & Performance 교육용 데이터의 [교수자 제공 Google Sheets](https://docs.google.com/spreadsheets/d/1ezVX8CuAOnp07PdeSxoLL6-GeNhf0EbjrXgXw3nn7bY/edit?gid=0#gid=0)를 사용합니다.
- 페이지를 열 때 Google Visualization API로 이직, 부서, 직무, 야근 여부, 근속년수 5개 열을 직접 요청합니다. 저장소에 원본 행이나 CSV를 보관하지 않습니다.
- 관측 이직 비율은 집단 내 이직 인원을 해당 집단 인원으로 나눈 값입니다. 격차는 야근군 비율에서 비야근군 비율을 뺀 값이며 단위는 %p입니다.
- 이 자료는 특정 기간의 연간 이직률이나 개인별 미래 이직 확률을 제공하지 않습니다. 집단 간 차이만으로 야근의 인과효과를 판단할 수 없습니다.

## 실행과 배포

별도의 빌드 단계 없이 정적 파일을 제공합니다. 로컬에서는 저장소 루트에서 `python -m http.server 8000`을 실행한 뒤 http://localhost:8000/ 을 엽니다. 데이터 조회에는 인터넷 연결이 필요합니다.

GitHub Pages 배포 대상으로 `gh-pages` 브랜치의 루트 폴더를 사용합니다. 수정 후에는 배포 브랜치에도 변경 사항을 반영합니다.

서체는 Pretendard Variable, Space Grotesk, Instrument Serif Italic을 사용하며 각 라이선스는 `fonts/`에 있습니다.
