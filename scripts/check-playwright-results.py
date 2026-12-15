"""Fail the PR gate if a normal Playwright run omitted or skipped tests."""
import json
import sys
from pathlib import Path


def main():
    report = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    stats = report["stats"]
    if stats["expected"] <= 0 or any(stats[key] for key in ("skipped", "unexpected", "flaky")):
        raise SystemExit(f"Incomplete or unsuccessful Playwright results: {stats}")
    counts = {"desktop": 0, "phone": 0}

    def visit(suite):
        for spec in suite.get("specs", []):
            for test in spec["tests"]:
                project = test["projectName"]
                if project not in counts or test["status"] != "expected":
                    raise SystemExit(f"Unexpected project or test outcome: {project}, {test['status']}")
                if not test["results"] or any(result["status"] != "passed" for result in test["results"]):
                    raise SystemExit(f"Non-passing execution for {spec['title']} ({project})")
                counts[project] += 1
        for child in suite.get("suites", []):
            visit(child)

    for suite in report["suites"]:
        visit(suite)
    if not all(counts.values()) or sum(counts.values()) != stats["expected"] or counts["desktop"] != counts["phone"]:
        raise SystemExit(f"Incomplete desktop/phone coverage: {counts}, {stats}")
    print(f"Verified completed Playwright tests: {counts}")


if __name__ == "__main__":
    main()
