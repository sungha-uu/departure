# DEPARTURE · 대한민국 여행 지도

전국 167개 지역의 명소, 특산물, 추천 음식을 지도에서 찾아보고, 다녀온 곳을 색칠하는 여행일지.

페이지: https://sungha-uu.github.io/departure/

## 지역을 나눈 기준

시·군 단위로 나누고, 특별시와 광역시는 하나로 묶었다. 광역시에 속한 군(기장, 달성, 군위, 강화, 옹진, 울주)은 따로 있다.

## 파일

- `index.html`, `style.css`, `app.js`: 페이지. 빌드 과정이 없다.
- `tools/regions.txt`: 지역별 명소, 특산물, 음식 원본. 이름 앞의 `?`는 공식 자료에서 아직 확인하지 못한 항목이고, 페이지에 "확인 전"으로 보인다.
- `tools/seasons.txt`: 지역별 봄, 여름, 가을, 겨울 여행지(이유), 제철 특산물 원본.
- `tools/festivals.txt`: 지역별 축제와 가장 최근 개최일(또는 정해진 다음 개최일), 출처.
- `data/`: 페이지가 읽는 파일. 아래 명령으로 만든다.

지역 정보만 고쳤을 때:

    node tools/build.mjs

지도 경계까지 다시 만들 때는 [skorea-municipalities-2018-topo.json](https://github.com/southkorea/southkorea-maps/tree/master/kostat/2018/json)을 받아서:

    tools/build.sh skorea-municipalities-2018-topo.json

## 로컬에서 보기

    python3 -m http.server

## 여행 기록

기록은 브라우저의 localStorage(`departure:v1`)에만 저장되고 이 레포지토리에는 올라오지 않는다. 다른 기기로 옮길 때는 페이지의 "기록 백업, 불러오기"를 쓴다.

## 자료

- 행정구역 경계: 통계청(KOSTAT) 2018, [southkorea-maps](https://github.com/southkorea/southkorea-maps). 2023년 군위군의 대구 편입과 2026년 전남광주통합특별시 출범은 시도 분류에 반영했다.
- 명소: 이름을 아래 자료와 대조해 한 곳 이상에서 확인된 것만 실었다 (2026-12-27 대조).
  - 한국관광공사 대한민국구석구석 캐치프레이즈 정보 ([15123635](https://www.data.go.kr/data/15123635/fileData.do), 2025년 5월, 45,405건), 한국관광 100선 2025-2026
  - 국가유산청 명승, 사적 목록
  - 전국 표준데이터: [관광지](https://www.data.go.kr/data/15021141/standard.do), 휴양림, 박물관미술관, 향토유산, 전통시장, 길관광, 지역특화거리, 농어촌체험휴양마을
- 특산물: 농촌진흥청 농사로 지역특산물 1,721건과 위 자료.
- 음식: 위 한국관광공사 자료의 그 지역 음식점 이름과 소개, 전국 표준데이터에 나오는지로 확인했다.
- 축제 (2026-12-27 정리): 같은 축제가 양쪽에 있으면 한국관광공사 날짜를 쓴다.
  - 한국관광공사 관광정보: 이를 옮겨 보여주는 축제 달력([month2k](https://www.month2k.com/event/festival/2026-10), [devcomma](https://tools.devcomma.com/tools/festival-calendar/2026-10))에서 가져왔다. 충북과 경기 일부는 충북나드리 연간축제일정과 경기도 축제 정리 글, 울릉은 기사에서 날짜를 보탰다.
  - [전국문화축제표준데이터](https://www.data.go.kr/data/15013104/standard.do): 2024년 이후 열린 것만 싣고 동네 행사, 체육대회, 전시, 공연은 뺐다. 한 지역에 최대 40개.
- 계절별 장소의 이유(벚꽃, 단풍 등)는 한국관광공사 소개글을 참고해 정리했다. 특산물의 제철은 품목별 일반적인 수확, 어획 시기로 나눴다. 둘 다 항목마다 공식 자료로 확인한 것은 아니다.
