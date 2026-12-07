#!/usr/bin/env python3
"""모여라달력 실행 관측 원장 — 게시 데이터의 항목을 세고, 분석 단계(scripts/analyze_calendar_data.py)의
카테고리·지역·중복·만료 지표를 같은 원장에 담는다. 관리 화면·허브가 읽는 public-vite/data/admin/status.json 도 함께 갱신한다.
"""
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import analyze_calendar_data  # noqa: E402

now = datetime.now(timezone.utc)
paths = list((ROOT / "public-vite" / "data").glob("*.json"))
records = []
for path in paths:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, dict) and isinstance(payload.get("items"), list):
            records.extend(payload["items"])
    except (OSError, json.JSONDecodeError):
        pass
if not records:
    raise RuntimeError("calendar public data has no item arrays")
unique = len({json.dumps(item, sort_keys=True, ensure_ascii=False) for item in records})

out = ROOT / "public-vite" / "data" / "observability" / "latest.json"
previous = {}
try:
    previous = json.loads(out.read_text(encoding="utf-8"))
except (OSError, ValueError):
    pass
prev_records = (previous.get("counts") or {}).get("records")

try:
    analysis = analyze_calendar_data.build()
    analysis_status = "success" if analysis["ok"] else "degraded"
    analysis_error = None
except Exception as exc:
    analysis = None
    analysis_status = "failed"
    analysis_error = f"{type(exc).__name__}: {exc}"

feeds = (analysis or {}).get("sections", {}).get("feeds") or {}
counts = {"records": len(records),
          "increment": max(0, len(records) - prev_records) if isinstance(prev_records, int) else None,
          "previous_records": prev_records}
if analysis:
    counts.update({"calendar_items": feeds.get("records"), "upcoming": feeds.get("upcoming"),
                   "expired": feeds.get("expired"), "duplicates": feeds.get("duplicates_same_end"),
                   "analysis_issues": analysis["quality"]["issue_count"]})

result = {
    "schema": "lets_observability_v1", "run_id": f"calendar-{now.strftime('%Y%m%dT%H%M%SZ')}",
    "observed_at": now.isoformat(), "service_id": "calendar", "source": "persisted_calendar_data+analysis",
    "stages": {
        "collect": {"status": "success", "ok": len(records), "artifact": True},
        "analyze": {"status": analysis_status, "ok": len(records) if analysis else None,
                    "metrics": None if not analysis else analysis["metrics_count"],
                    "quality_issue_count": None if not analysis else analysis["quality"]["issue_count"],
                    "detail": analysis_error or "카테고리·지역·중복·만료·원본 대조 분석"},
        "quality": {"status": "success" if unique == len(records) else "degraded", "quality_issue_count": len(records) - unique},
        "publish": {"status": "success", "artifact": True},
    },
    "counts": counts,
    "artifacts": {"files": len(paths)},
    "analysis": None if analysis is None else {
        "schema": analysis["schema"], "generated_at": analysis["generated_at"], "metrics_count": analysis["metrics_count"],
        "quality": analysis["quality"], "sections": analysis["sections"]},
    "note": "Persisted calendar public data snapshot + analysis.",
}
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

if analysis:
    data_dir = ROOT / "public-vite" / "data"
    (data_dir / "calendar_analysis.json").write_text(json.dumps(analysis, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    admin = data_dir / "admin"
    admin.mkdir(parents=True, exist_ok=True)
    (admin / "status.json").write_text(json.dumps(analyze_calendar_data.build_status(analysis, result), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Calendar analysis: {analysis['metrics_count']} metric groups · {analysis['quality']['issue_count']} warnings"
          f" · upcoming {counts.get('upcoming')} · duplicates {counts.get('duplicates')}")
    if os.environ.get("GITHUB_ACTIONS") == "true" or "--commit" in sys.argv:
        analyze_calendar_data.commit(["public-vite/data/calendar_analysis.json", "public-vite/data/admin/status.json"],
                                     "chore(data): 모여라달력 분석·관리 상태 갱신 [skip ci]")
else:
    print(f"Calendar analysis failed: {analysis_error}")

print(f"Calendar records observed: {len(records)}")
