#!/usr/bin/env python3
"""모여라달력 분석 단계(analyze) — 게시 중인 일정 스냅샷을 실제로 열어 카테고리·지역·중복·만료를 계산하고,
허브·관리 화면이 읽는 public-vite/data/admin/status.json 을 같은 실행에서 만든다.

  python3 scripts/analyze_calendar_data.py            # 분석 + 관리 상태 파일
  python3 scripts/analyze_calendar_data.py --check
  python3 scripts/analyze_calendar_data.py --commit   # CI 에서 스스로 커밋
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public-vite" / "data"
KST = timezone(timedelta(hours=9))
REGION_LABEL = {"seoul": "서울", "gyeonggi": "경기", "incheon": "인천", "busan": "부산", "daegu": "대구", "daejeon": "대전",
                "gwangju": "광주", "ulsan": "울산", "sejong": "세종", "gangwon": "강원", "chungbuk": "충북", "chungnam": "충남",
                "jeonbuk": "전북", "jeonnam": "전남", "gyeongbuk": "경북", "gyeongnam": "경남", "jeju": "제주", "etc": "기타"}
FEEDS = (("culture-performances.json", "공연·전시"), ("culture-festivals.json", "축제"),
         ("culture-sports.json", "스포츠"), ("culture-movies.json", "영화"))


def load(rel, default=None):
    try:
        return json.loads((DATA / rel).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def day(value):
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def analyze_feeds():
    today = datetime.now(KST).date()
    per_file, all_items = [], []
    for name, label in FEEDS:
        payload = load(name)
        items = (payload or {}).get("items") if isinstance(payload, dict) else None
        if not isinstance(items, list):
            per_file.append({"file": name, "label": label, "error": "items 목록 없음"})
            continue
        for item in items:
            all_items.append((name, label, item))
        ends = [day(i.get("endDate") or i.get("startDate")) for i in items if isinstance(i, dict)]
        dated = [e for e in ends if e]
        per_file.append({
            "file": name, "label": label, "records": len(items),
            "generated_at": (payload or {}).get("generatedAt") or (payload or {}).get("generated_at"),
            "declared_count": (payload or {}).get("count"),
            "expired": sum(1 for e in dated if e < today),
            "ending_today": sum(1 for e in dated if e == today),
            "ending_within_7d": sum(1 for e in dated if today <= e <= today + timedelta(days=7)),
            "undated": len(items) - len(dated),
            "upcoming": sum(1 for e in dated if e >= today),
            "by_genre": [{"key": k, "count": v} for k, v in Counter(str(i.get("genre") or "미상") for i in items).most_common(8)],
            "by_region": [{"key": REGION_LABEL.get(k, k), "count": v}
                          for k, v in Counter(str(i.get("region") or "미상") for i in items).most_common(8)],
            "missing_coords": sum(1 for i in items if not isinstance(i.get("lat"), (int, float))),
            "missing_venue": sum(1 for i in items if not i.get("venue") or i.get("venue") == "장소 확인 필요"),
            "missing_image": sum(1 for i in items if not i.get("image")),
        })
    titles = Counter((str(i.get("title") or "").strip(), str(i.get("endDate") or i.get("startDate") or "")) for _, _, i in all_items)
    dup_pairs = sum(c - 1 for c in titles.values() if c > 1)
    cross = Counter()
    by_key = {}
    for name, _, item in all_items:
        key = (str(item.get("title") or "").strip(), str(item.get("endDate") or item.get("startDate") or ""))
        by_key.setdefault(key, set()).add(name)
    cross = sum(1 for names in by_key.values() if len(names) > 1)
    owner = load("culture-owner-source.json") or {}
    return {
        "records": len(all_items),
        "upcoming": sum(f.get("upcoming") or 0 for f in per_file if isinstance(f, dict)),
        "expired": sum(f.get("expired") or 0 for f in per_file if isinstance(f, dict)),
        "by_feed": per_file,
        "duplicates_same_end": dup_pairs,
        "duplicates_across_feeds": cross,
        "region_total": [{"key": k, "count": v} for k, v in Counter(
            REGION_LABEL.get(str(i.get("region")), str(i.get("region") or "미상")) for _, _, i in all_items).most_common(10)],
        "owner": {"repo": owner.get("owner"), "version": owner.get("version"), "item_count": owner.get("itemCount"),
                  "generated_at": owner.get("generatedAt")},
        "owner_vs_local": (owner.get("itemCount") - len(all_items)) if isinstance(owner.get("itemCount"), int) else None,
    }


def analyze_living_outing():
    data = load("integrated_living_outing.json") or {}
    totals = data.get("totals") or {}
    return {"generated_at": data.get("generated_at"), "totals": totals,
            "top_regions": data.get("catalog_top_regions"), "top_genres": data.get("catalog_top_genres")}


def analyze_weekend():
    data = load("weekend_outing_candidates.json") or {}
    summary = data.get("summary") or {}
    items = data.get("items") or []
    return {"generated_at": data.get("generated_at"), "candidates": len(items), "summary": summary,
            "by_kind": [{"key": k, "count": v} for k, v in Counter(str(i.get("kind") or "미상") for i in items).most_common(6)]}


def build():
    now = datetime.now(timezone.utc)
    sections, errors = {}, []
    for name, fn in (("feeds", analyze_feeds), ("living_outing", analyze_living_outing), ("weekend", analyze_weekend)):
        try:
            sections[name] = fn()
        except Exception as exc:
            errors.append({"section": name, "error": f"{type(exc).__name__}: {exc}"})
            sections[name] = {"error": f"{type(exc).__name__}: {exc}"}

    issues = []
    def warn(level, key, title, detail, count=None):
        issues.append({"severity": level, "key": key, "title": title, "detail": detail, "count": count})

    feeds = sections["feeds"]
    if "error" not in feeds:
        for f in feeds["by_feed"]:
            if "error" in f:
                warn("high", "feed-" + f["file"], f"{f['label']} 스냅샷을 읽지 못했어요", f["error"])
                continue
            if f["expired"]:
                warn("low", "expired-" + f["file"], f"{f['label']}: 종료일이 지난 일정이 스냅샷에 남아 있어요",
                     f"{f['expired']}건 / 앞으로 열리는 {f.get('upcoming')}건 — 원천 수집의 lookback(최대 45일) 때문에 지난 일정이 함께 실립니다. 화면 노출 규칙과 무관하게 전체 건수가 부풀어 보입니다.", f["expired"])
            if f.get("declared_count") is not None and f["declared_count"] != f["records"]:
                warn("medium", "count-" + f["file"], f"{f['label']}: 파일에 적힌 건수와 실제 건수가 달라요",
                     f"count={f['declared_count']} vs 실제 {f['records']}", f["records"])
            if f["records"] and f["missing_coords"] / f["records"] > 0.3:
                warn("medium", "coords-" + f["file"], f"{f['label']}: 좌표 없는 항목이 30%를 넘어요",
                     f"{f['missing_coords']}/{f['records']}", f["missing_coords"])
        if feeds["duplicates_same_end"]:
            warn("medium", "dup", "같은 제목·같은 종료일 항목이 여러 번 있어요", f"{feeds['duplicates_same_end']}건(피드 간 중복 {feeds['duplicates_across_feeds']}건)", feeds["duplicates_same_end"])
        if isinstance(feeds.get("owner_vs_local"), int) and feeds["owner_vs_local"] > 0:
            warn("low", "owner-gap", "원본(컬처플로우) 전체 건수와 달력에 싣는 건수가 달라요",
                 f"원본 {feeds['owner']['item_count']}건 → 달력 {feeds['records']}건(차이 {feeds['owner_vs_local']}) — 달력은 공연·축제·스포츠·영화만 싣고 박물관·클래스·체험을 빼는 설계입니다.")
    for e in errors:
        warn("high", "section-" + e["section"], f"{e['section']} 분석을 계산하지 못했어요", e["error"])

    return {"schema": "lets_calendar_analysis_v1", "generated_at": now.isoformat(), "ok": not errors,
            "metrics_count": sum(1 for s in sections.values() if isinstance(s, dict) and "error" not in s),
            "sections": sections, "quality": {"issue_count": len(issues), "issues": issues}}


def build_status(analysis, obs):
    now = datetime.now(timezone.utc)
    feeds = analysis["sections"]["feeds"]
    sev = {"high": 0, "medium": 0, "low": 0}
    for i in analysis["quality"]["issues"]:
        sev[i["severity"]] += 1
    datasets = []
    for f in feeds.get("by_feed", []):
        path = DATA / f["file"]
        datasets.append({"id": f["file"].replace(".json", ""), "label": f["label"], "paths": f"public-vite/data/{f['file']}",
                         "files": 1 if path.exists() else 0, "bytes": path.stat().st_size if path.exists() else 0,
                         "records": f.get("records"), "last_at": f.get("generated_at"), "stale": None,
                         "expired": f.get("expired"), "undated": f.get("undated")})
    stages = obs.get("stages") or {}
    moment = now.isoformat(timespec="seconds")
    return {
        "schema": "lets_service_admin_status_v1", "service_id": "calendar", "service_name": "모여라달력",
        "repo": "pyw31337/calendar", "generated_at": moment, "build": {"id": obs.get("run_id") or "local", "built_at": moment},
        "overall": {"level": "ok" if not (sev["high"] or sev["medium"]) else "attn", **sev},
        "kpis": [
            {"key": "records", "label": "달력 일정", "value": feeds.get("records"), "unit": "건"},
            {"key": "upcoming", "label": "앞으로 열리는 일정", "value": feeds.get("upcoming"), "unit": "건"},
            {"key": "week", "label": "7일 내 종료", "value": sum(f.get("ending_within_7d") or 0 for f in feeds.get("by_feed", [])), "unit": "건"},
            {"key": "dup", "label": "중복 의심", "value": feeds.get("duplicates_same_end"), "unit": "건"},
            {"key": "expired", "label": "종료 지난 일정", "value": feeds.get("expired"), "unit": "건"},
            {"key": "quality", "label": "분석 경고", "value": analysis["quality"]["issue_count"], "unit": "건"},
        ],
        "datasets": datasets,
        "checks": [
            {"id": "feeds", "label": "일정 스냅샷 4종을 열어 셈", "ok": bool(feeds.get("records")), "detail": f"{feeds.get('records')}건"},
            {"id": "dup", "label": "중복 점검", "ok": not feeds.get("duplicates_same_end"), "detail": f"중복 {feeds.get('duplicates_same_end')}건(피드 간 {feeds.get('duplicates_across_feeds')})"},
            {"id": "analyze", "label": "분석 단계", "ok": analysis["ok"], "detail": f"지표 {analysis['metrics_count']}묶음 · 경고 {analysis['quality']['issue_count']}건"},
            {"id": "obs", "label": "관측 원장", "ok": obs.get("schema") == "lets_observability_v1", "detail": f"run_id={obs.get('run_id') or '없음'}"},
        ],
        "coverage": [],
        "pipeline": {"stages": stages, "last_success_at": obs.get("observed_at"), "observed_at": obs.get("observed_at"),
                     "run_id": obs.get("run_id"), "counts": obs.get("counts")},
        "workflow_filter": "observability",
        "issues": list(analysis["quality"]["issues"]),
        "links": {"site": "https://pyw31337.github.io/calendar/", "repo": "https://github.com/pyw31337/calendar",
                  "actions": "https://github.com/pyw31337/calendar/actions", "issues": "https://github.com/pyw31337/calendar/issues"},
        "hub": {"observability_url": "https://pyw31337.github.io/calendar/data/observability/latest.json",
                "status_url": "https://pyw31337.github.io/calendar/data/admin/status.json",
                "admin_url": "https://pyw31337.github.io/calendar/admin/", "hub_url": "https://pyw31337.github.io/lets/"},
        "analysis": {"schema": analysis["schema"], "generated_at": analysis["generated_at"],
                     "metrics_count": analysis["metrics_count"], "quality_issue_count": analysis["quality"]["issue_count"]},
    }


def commit(paths, message):
    try:
        subprocess.run(["git", "config", "user.name", "github-actions[bot]"], cwd=ROOT, check=False)
        subprocess.run(["git", "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"], cwd=ROOT, check=False)
        subprocess.run(["git", "add", "--", *paths], cwd=ROOT, check=True)
        if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=ROOT).returncode == 0:
            print("커밋할 변경 없음")
            return True
        subprocess.run(["git", "commit", "-q", "-m", message], cwd=ROOT, check=True)
        for attempt in range(1, 4):
            push = subprocess.run(["git", "push", "origin", "HEAD:main"], cwd=ROOT, capture_output=True, text=True)
            if push.returncode == 0:
                print(f"푸시 완료(시도 {attempt})")
                return True
            subprocess.run(["git", "pull", "--rebase", "-q", "origin", "main"], cwd=ROOT, capture_output=True, text=True)
        print("::warning::분석·관리 상태 파일을 푸시하지 못했어요(다음 실행에서 다시 시도합니다)")
        return False
    except (OSError, subprocess.SubprocessError) as exc:
        print(f"::warning::커밋 중 오류: {type(exc).__name__}: {exc}")
        return False


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--commit", action="store_true")
    args = ap.parse_args(argv)
    analysis = build()
    feeds = analysis["sections"]["feeds"]
    print(f"모여라달력 분석: 일정 {feeds.get('records')}건(앞으로 {feeds.get('upcoming')}) · 중복 의심 {feeds.get('duplicates_same_end')}건"
          f" · 종료 지난 일정 {feeds.get('expired')}건"
          f" · 원본 대비 {feeds.get('owner_vs_local')}건 · 경고 {analysis['quality']['issue_count']}건")
    for i in analysis["quality"]["issues"]:
        print(f"  [{i['severity']}] {i['title']} — {i['detail']}")
    if args.check:
        return 0 if analysis["ok"] else 1
    (DATA / "calendar_analysis.json").write_text(json.dumps(analysis, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    admin = DATA / "admin"
    admin.mkdir(parents=True, exist_ok=True)
    obs = load("observability/latest.json") or {}
    (admin / "status.json").write_text(json.dumps(build_status(analysis, obs), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if args.commit:
        commit(["public-vite/data/calendar_analysis.json", "public-vite/data/admin/status.json"],
               "chore(data): 모여라달력 분석·관리 상태 갱신 [skip ci]")
    return 0 if analysis["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
