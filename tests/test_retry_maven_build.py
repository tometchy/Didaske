"""Regression tests for the CI-only Maven rate-limit retry policy."""
import importlib.util
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "retry_maven_build",
    Path(__file__).resolve().parents[1] / "scripts" / "retry-maven-build.py",
)
RETRY = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(RETRY)


class MavenRetryTests(unittest.TestCase):
    def test_rate_limit_then_success(self):
        with patch.object(RETRY, "run_once", side_effect=[(1, True), (0, False)]) as run:
            with patch.object(RETRY.time, "sleep") as sleep:
                self.assertEqual(RETRY.retry(["build"]), 0)
                sleep.assert_called_once_with(60)
            self.assertEqual(run.call_count, 2)

    def test_exhaustion_remains_failure(self):
        with patch.object(RETRY, "run_once", return_value=(7, True)) as run:
            with patch.object(RETRY.time, "sleep") as sleep:
                self.assertEqual(RETRY.retry(["build"]), 7)
                self.assertEqual([call.args[0] for call in sleep.call_args_list], [60, 120, 240])
            self.assertEqual(run.call_count, 4)

    def test_non_network_failure_is_not_retried(self):
        with patch.object(RETRY, "run_once", return_value=(2, False)) as run:
            with patch.object(RETRY.time, "sleep") as sleep:
                self.assertEqual(RETRY.retry(["build"]), 2)
                sleep.assert_not_called()
            run.assert_called_once_with(["build"])

    def test_successful_command_never_retried(self):
        with patch.object(RETRY, "run_once", return_value=(0, True)) as run:
            with patch.object(RETRY.time, "sleep") as sleep:
                self.assertEqual(RETRY.retry(["build"]), 0)
                sleep.assert_not_called()
            run.assert_called_once_with(["build"])

    def test_real_log_and_exit_status(self):
        for host, code, expected in [
            ("repo.maven.apache.org", 429, True),
            ("repo1.maven.org", 429, True),
            ("repo.maven.apache.org", 404, False),
            ("unrelated.example", 429, False),
        ]:
            with self.subTest(host=host, code=code):
                line = f"Could not GET 'https://{host}/maven2/test.pom'. Received status code {code} from server"
                command = [sys.executable, "-c", f"import sys; print({line!r}, file=sys.stderr); sys.exit(3)"]
                self.assertEqual(RETRY.run_once(command), (3, expected))


    def test_gradle_nested_status_lines(self):
        for host, code, intervening, expected in [
            ("repo.maven.apache.org", 429, "", True),
            ("repo1.maven.org", 429, "", True),
            ("repo.maven.apache.org", 404, "", False),
            ("unrelated.example", 429, "", False),
            ("repo.maven.apache.org", 429, "  > Could not GET 'https://unrelated.example/maven2/test.pom'.\n", False),
            ("repo.maven.apache.org", 429, "  > An unrelated failure\n", False),
        ]:
            with self.subTest(host=host, code=code, intervening=intervening):
                log = (
                    f"  > Could not GET 'https://{host}/maven2/test.pom'.\n"
                    f"{intervening}    > Received status code {code} from server: Too Many Requests"
                )
                command = [sys.executable, "-c", f"import sys; print({log!r}, file=sys.stderr); sys.exit(3)"]
                self.assertEqual(RETRY.run_once(command), (3, expected))


if __name__ == "__main__":
    unittest.main()
