"""Fail closed on meaningful Lighthouse, SEO, accessibility and payload regressions."""
import argparse
import gzip
import json
import math
import pathlib
import statistics
import sys
from urllib.parse import unquote, urlsplit

CONFIG = pathlib.Path(__file__).with_name("web-performance-budget.json")
CRITICAL_SEO = {"is-crawlable", "document-title", "meta-description", "http-status-code", "canonical"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def number(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"{name}: missing or invalid numeric measurement")
    return value


def median(values, name):
    return statistics.median(number(v, name) for v in values)


def regression(base, head, budget):
    return head > base + max(budget["absolute"], base * budget["relative"])


def measure_pages(directory, config):
    result = {}
    for route, url in config["routes"].items():
        path = directory / unquote(urlsplit(url).path).lstrip("/") / "index.html"
        result[route] = len(gzip.compress(path.read_bytes(), mtime=0))
    return result


def summarize(reports, config, route, profile):
    if len(reports) != config["samples"]:
        raise ValueError(f"{route}/{profile}: incomplete Lighthouse samples")
    expected = urlsplit(config["routes"][route])
    categories = config["categories"]
    for report in reports:
        if report.get("runtimeError"):
            raise ValueError(f"{route}/{profile}: {report['runtimeError']}")
        actual = urlsplit(report["requestedUrl"])
        final = urlsplit(report["finalDisplayedUrl"])
        if (actual.path, actual.fragment) != (expected.path, expected.fragment) or final.path != expected.path:
            raise ValueError(f"{route}/{profile}: unexpected audited URL")
        if report["configSettings"]["formFactor"] != profile:
            raise ValueError(f"{route}/{profile}: wrong Lighthouse profile")
    scores = {name: median([r["categories"][name]["score"] for r in reports], name) for name in categories}
    for name, score in scores.items():
        if not 0 <= score <= 1:
            raise ValueError(f"{route}/{profile}: invalid category score {name}")
    metrics = {name: median([r["audits"][name]["numericValue"] for r in reports], name)
               for name in config["metrics"]}
    # Include every scored automated non-performance audit, even zero-weight
    # checks. A removed optional feature may legitimately become notApplicable.
    audits = {}
    for name in categories:
        if name == "performance":
            continue
        ids = {ref["id"] for r in reports for ref in r["categories"][name]["auditRefs"]}
        for key in ids:
            values = []
            for report in reports:
                audit = report["audits"][key]
                if audit["scoreDisplayMode"] in ("manual", "notApplicable", "informative"):
                    continue
                values.append(number(audit["score"], key))
            audits[key] = statistics.median(values) if values else None
    return {"scores": scores, "metrics": metrics, "audits": audits}


def check_pair(base, head, config, route, profile):
    errors = []
    prefix = f"{profile}/{route}"
    for name, score in head["scores"].items():
        before = base["scores"][name]
        tolerance = config["scoreTolerance"] if name == "performance" else 0
        if score < before - tolerance - 1e-9:
            errors.append(f"{prefix}: {name} score regressed {before:.2f} -> {score:.2f}")
    floor = config["scoreFloors"][profile]
    if head["scores"]["performance"] < floor:
        errors.append(f"{prefix}: performance below absolute floor {floor:.2f}")
    for name, value in head["metrics"].items():
        before = base["metrics"][name]
        budget = config["metrics"][name]
        if regression(before, value, budget):
            errors.append(f"{prefix}: {name} regressed {before:.2f} -> {value:.2f}")
        if profile in budget and value > budget[profile]:
            errors.append(f"{prefix}: {name} exceeds absolute limit {budget[profile]}")
    for key, before in base["audits"].items():
        if key not in head["audits"]:
            errors.append(f"{prefix}: missing audit {key}")
        elif before == 1 and (head["audits"][key] not in (1, None) or
                              (key in CRITICAL_SEO and head["audits"][key] != 1)):
            errors.append(f"{prefix}: previously passing automated audit failed: {key}")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=pathlib.Path)
    parser.add_argument("--profile", choices=["mobile", "desktop"])
    parser.add_argument("--routes", action="store_true")
    parser.add_argument("--samples", action="store_true")
    parser.add_argument("--measure-pages", type=pathlib.Path)
    args = parser.parse_args()
    config = read(CONFIG)
    if args.routes:
        for route, url in config["routes"].items():
            print(f"{route}\t{url}")
        return
    if args.samples:
        print(config["samples"])
        return
    if args.measure_pages:
        print(json.dumps(measure_pages(args.measure_pages, config)))
        return
    if not args.directory or not args.profile:
        parser.error("comparison requires directory and --profile")
    root, profile = args.directory, args.profile
    base, head = [read(root / f"{rev}-entry.json") for rev in ("base", "head")]
    base_pages, head_pages = [read(root / f"{rev}-pages.json") for rev in ("base", "head")]
    errors = []
    print(f"## Lighthouse {profile}: median of {config['samples']} independent cold navigations")
    print("| Initial asset | Base bytes | Head bytes |")
    print("| --- | ---: | ---: |")
    for name, budget in config["assets"].items():
        before, after = number(base[name], name), number(head[name], name)
        print(f"| {name} | {before} | {after} |")
        if regression(before, after, budget):
            errors.append(f"Initial assets {name} regressed: {before} -> {after}")
    print("\n| Route | Metric | Base | Head |")
    print("| --- | --- | ---: | ---: |")
    for route in config["routes"]:
        before, after = number(base_pages[route], route), number(head_pages[route], route)
        print(f"| {route} | HTML gzip bytes | {before} | {after} |")
        if regression(before, after, config["pageGzip"]):
            errors.append(f"{route}: compressed initial HTML grew {before} -> {after}")
        summaries = []
        for revision in ("base", "head"):
            reports = [read(root / f"{revision}-{route}-{n}.json")
                       for n in range(1, config["samples"] + 1)]
            summaries.append(summarize(reports, config, route, profile))
        b, h = summaries
        for group in ("scores", "metrics"):
            for name in b[group]:
                print(f"| {route} | {name} | {b[group][name]:.2f} | {h[group][name]:.2f} |")
        errors.extend(check_pair(b, h, config, route, profile))
    print("\nLab timings are not field Core Web Vitals; TBT is not INP.")
    if errors:
        print("\n## Failed regression budgets\n" + "\n".join(f"- {e}" for e in errors))
        sys.exit(1)
    print("\nAll regression budgets passed.")


if __name__ == "__main__":
    main()
