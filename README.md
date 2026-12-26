# DEPARTURE · 대한민국 여행 지도

전국 167개 지역의 명소, 특산물, 추천 음식을 지도에서 찾아보고, 다녀온 곳을 색칠하는 여행일지.

페이지: https://sungha-uu.github.io/departure/

## 지역을 나눈 기준

시·군 단위로 나누고, 특별시와 광역시는 하나로 묶었다. 광역시에 속한 군(기장, 달성, 군위, 강화, 옹진, 울주)은 따로 있다.

## 파일

- `index.html`, `style.css`, `app.js`: 페이지. 빌드 과정이 없다.
- `tools/regions.txt`: 지역별 명소, 특산물, 음식 원본. 여기를 고친다.
- `data/`: 페이지가 읽는 파일. `tools/build.sh`가 만든다.

지역 정보나 지도를 다시 만들려면 [skorea-municipalities-2018-topo.json](https://github.com/southkorea/southkorea-maps/tree/master/kostat/2018/json)을 받아서 실행한다.

    tools/build.sh skorea-municipalities-2018-topo.json

## 로컬에서 보기

    python3 -m http.server

## 여행 기록

기록은 브라우저의 localStorage(`departure:v1`)에만 저장되고 이 레포지토리에는 올라오지 않는다. 다른 기기로 옮길 때는 페이지의 "기록 백업, 불러오기"를 쓴다.

## 자료

- 행정구역 경계: 통계청(KOSTAT) 2018, [southkorea-maps](https://github.com/southkorea/southkorea-maps). 2023년 군위군의 대구 편입과 2026년 전남광주통합특별시 출범은 시도 분류에 반영했다.
- 명소, 특산물, 음식: 직접 정리한 기본 목록. 공식 자료와 대조한 것은 아니다.
