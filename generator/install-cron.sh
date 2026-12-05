#!/usr/bin/env bash
# 2시간마다 글 1건 발행(하루 12건)하고 5분마다 관리자 페이지의 생성 요청을 처리하는 crontab 을 등록한다. 시각은 VM 시간대(서울) 기준.
# 하루 총량은 키워드 풀(44개 · 5일 재사용 금지)과 새 사이트의 크롤 예산에 맞춘 것이다. 늘리려면 풀부터 키운다.
# 사용법: bash generator/install-cron.sh
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
NODE="$(command -v node)"
LOG="$HOME/usb-generator.log"
LINE="10 */2 * * * cd $REPO && $NODE generator/run.js --count 1 >> $LOG 2>&1"
QUEUE="*/5 * * * * cd $REPO && $NODE generator/queue.js >> $LOG 2>&1"
# 10분마다 저장소를 따라온다 (발행기 코드 갱신). 사이트 배포는 GitHub Actions 가 한다.
PULL="*/10 * * * * cd $REPO && git pull -q --ff-only >> $LOG 2>&1"
# 골드박스는 매일 07:00 에 바뀐다. 07:30 에 받아 /deals 와 SNS 에 올린다
DEALS="30 7 * * * cd $REPO && $NODE generator/deals.js >> $LOG 2>&1"
# vutykr 쇼핑 사이트 8곳의 가격 소식 글 (3시간마다 한 사이트씩 · 오늘 글이 없는 사이트부터 · 하루 한 사이트에 1건)
LOGS="40 */3 * * * cd $REPO && $NODE generator/sites-log.js >> $LOG 2>&1"
# 매주 월요일 05:50 에 사이트별 네이버 검색 순위를 잰다
RANK="50 5 * * 1 cd $REPO && $NODE generator/rank.js >> $LOG 2>&1"
# 매일 04:20 에 KV 와 D1 을 ~/backups 에 백업한다 (14일 보관)
BACKUP="20 4 * * * cd $REPO && $NODE generator/backup.js >> $LOG 2>&1"
# 서치콘솔에서 순위 4~30위인 글의 제목을 그 검색어에 맞게 손본다 (하루 최대 3건)
REFRESH="40 6 * * * cd $REPO && $NODE generator/refresh.js >> $LOG 2>&1"
{ crontab -l 2>/dev/null | grep -v 'generator/run.js' | grep -v 'generator/queue.js' | grep -v 'generator/deals.js' | grep -v 'generator/refresh.js' | grep -v 'generator/sites-log.js' | grep -v 'generator/rank.js' | grep -v 'generator/backup.js' | grep -v 'git pull' || true; echo "$LINE"; echo "$QUEUE"; echo "$PULL"; echo "$DEALS"; echo "$REFRESH"; echo "$LOGS"; echo "$RANK"; echo "$BACKUP"; } | crontab -
echo "등록됨:"
crontab -l | grep 'generator/'
echo "로그: $LOG"
