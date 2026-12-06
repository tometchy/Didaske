---
name: msec-atdd
description: Use CD.Training's upstream ATDD commands when reviewing acceptance tests, building a scenario, or studying Dave Farley's course in Didaske.
---

Select `atdd-review`, `atdd-build`, or `atdd-learn` for the requested task. Read that command's Markdown from the current upstream main branch at `https://raw.githubusercontent.com/cd-training-courses/claude-skills/main/commands/<command>.md` on each invocation. For sign-in help read `signin.md` in the same directory. Use the user's request as the command arguments.

Use the project's `msec-mcp` tools for the lesson topics the command requests. If Codex skips project MCP settings, offer user-scope registration with `codex mcp add msec-mcp --url https://msec-mcp-production.fly.dev/mcp`. For a registered server, use `codex mcp login msec-mcp` to renew sign-in. Keep sign-in details out of the repository. Send only course topics and lesson IDs to the content server. If the command or course material is unavailable, identify that limitation before attributing any findings to the course.
