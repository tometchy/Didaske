import { execFileSync } from "node:child_process";

execFileSync(process.platform === "win32" ? "python" : "python3", ["data/build/literature.py"], {
  cwd: new URL("../../", import.meta.url),
  stdio: "inherit"
});
