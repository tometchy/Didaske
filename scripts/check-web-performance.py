"""Summarize same-run base/head Lighthouse lab audits and enforce deterministic budgets."""
import json
import pathlib
import sys

root = pathlib.Path(sys.argv[1])
head = json.loads((root / "head-entry.json").read_text())
base_path = root / "base-entry.json"
base = json.loads(base_path.read_text()) if base_path.exists() else None
errors = []
print("## Initial web assets (gzip estimate)")
print("| Metric | Base | Head |")
print("| --- | ---: | ---: |")
for key in ("bytes", "gzipBytes", "scriptGzipBytes"):
    print(f"| {key} | {base[key] if base else '—'} | {head[key]} |")
if base and head["scriptGzipBytes"] > base["scriptGzipBytes"] + max(10240, base["scriptGzipBytes"] * .10):
    errors.append("Initial JavaScript gzip budget regressed by more than 10% / 10 KiB.")
print("\n## Lighthouse (mobile lab; scores are not field Core Web Vitals)")
print("| Route | Revision | Performance | SEO | LCP ms | TBT ms | CLS |")
print("| --- | --- | ---: | ---: | ---: | ---: | ---: |")
for route in ("home", "verse"):
    previous = None
    for revision in ("base", "head"):
        path = root / f"{revision}-{route}.json"
        if revision == "base" and not base:
            continue
        data = json.loads(path.read_text())
        if data.get("runtimeError"):
            errors.append(f"{revision}/{route}: {data['runtimeError']}")
        categories, audits = data["categories"], data["audits"]
        def value(key):
            return round(audits[key].get("numericValue", 0), 2)
        print(f"| {route} | {revision} | {categories['performance']['score']} | {categories['seo']['score']} | "
              f"{value('largest-contentful-paint')} | {value('total-blocking-time')} | {value('cumulative-layout-shift')} |")
        if previous is not None:
            for audit in ("is-crawlable", "document-title", "meta-description", "http-status-code", "canonical"):
                if previous.get(audit, {}).get("score") == 1 and audits.get(audit, {}).get("score") != 1:
                    errors.append(f"{route}: SEO audit regressed: {audit}")
        previous = audits
print("\nTiming scores are diagnostic; deterministic asset and critical SEO regressions fail the check.")
if errors:
    print("\n" + "\n".join(errors))
    sys.exit(1)
