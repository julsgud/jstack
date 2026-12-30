/**
 * Detects whether a completed tool call failed — explicitly or hidden behind an exit-0 pipe/wrapper —
 * and summarizes the root cause in one line across `bun test`, `test:light`, `tools/break-it.ts`,
 * Bun package scripts, Bun runtime crashes, and generic CLI output.
 */

/**
 * One completed tool invocation evaluated for an explicit or hidden failure.
 * Hidden-failure checks (failing tests, Bun script exits, and Bun runtime crashes under exit 0)
 * apply only when `isShell` is true.
 */
export type CompletedCall = Readonly<{
  /** Shell command run by the tool, or empty for non-shell tools. */
  command: string;
  /** Combined text printed by the tool. */
  output: string;
  /** Whether the tool ran a shell command. */
  isShell: boolean;
  /** Whether the harness reported the call as failed (non-zero exit or error flag). */
  failed?: boolean;
  /** Whether the tool run was canceled before finishing; implies failure with reason `"canceled"`. */
  canceled?: boolean;
  /** Harness-level error message (e.g. step error); implies failure and takes priority over command output. */
  error?: string;
}>;

/**
 * Outcome of diagnosing a completed tool call. `hidden` is true when the harness reported success
 * (e.g. exit 0 behind a pipe) but shell output still shows a failure; `reason` is one trimmed line
 * (at most 200 characters) naming why it failed.
 */
export type FailureDiagnosis = Readonly<{ hidden: boolean; reason: string }>;

/** What Bun prints last for a package script that failed; a trailing pipe such as `| tail` still exits 0. */
const SCRIPT_FAILED = /^error: script "[^"]+" exited with code \d+/m;

const oneLine = (text: string, most: number) => {
  const line = text.replaceAll(/\s+/g, ' ').trim();
  return line.length > most ? `${line.slice(0, most)}…` : line;
};

/** Whether an exit-0 shell command hid a standalone Bun runtime or module-load crash (`error:` plus a `Bun v...` footer). */
function bunRuntimeFailed(command: string, printed: string): boolean {
  if (!/\bbun\b/.test(command) || /\btools\/(?:thread|who-ran)\.ts\b/.test(command)) return false;
  const marker = /\r?\nCommand output:\s*(?:\r?\n|$)/.exec(printed);
  const body = marker ? printed.slice(marker.index + marker[0].length) : printed;
  return /^error: /m.test(body) && /^Bun v\d+\.\d+\.\d+ \(/m.test(body);
}

/** Counts failing tests in `bun test` (or `git commit` / `bun run ci`) output and names the first, or null when none failed or `command` ran no tests. */
function failedTests(command: string, printed: string): string | null {
  if (!/\b(?:bun (?:run )?(?:test|ci|land)|git\s+(?:-[^\s]+\s+)*commit)\b/.test(command)) return null;
  const named = [...printed.matchAll(/^(?:\(fail\)|✗) (.*?)(?: \[[\d.]+m?s\])?$/gm)].map(([, name]) => name!),
    counted = [...printed.matchAll(/^\s*(\d+) fail$/gm)].reduce((sum, [, count]) => sum + Number(count), 0);
  const count = Math.max(counted, new Set(named).size);
  if (!count) return null;
  if (named.length) return `${count} ${count === 1 ? 'test' : 'tests'} failed, first: ${oneLine(named[0]!, 120)}`;
  if (/^\s*# Unhandled error between tests\b/m.test(printed)) return reasonIn(printed);
  return `${count} ${count === 1 ? 'test' : 'tests'} failed`;
}

function firstErrorLine(lines: readonly string[]): string | undefined {
  return (
    lines.find((line) =>
      /^\s*(\w*error|fatal|stopped|usage): |: (no such file|command not found|permission denied)|^\(eval\):\d+: /i.test(
        line,
      ),
    ) ??
    lines.find((line) =>
      /error|fail|refus|must|cannot|can't|not found|no such|no matches|timed out|doesn't want|format issues found|^\s*(?:missing\b|[x×]\s+[\w-]+\()/i.test(
        line,
      ),
    )
  );
}

/** Extracts the failing `test:light` summary and first detail line under `FAIL  <check>` so earlier passing checks never mask it. */
function failedLight(lines: readonly string[]): string | null {
  const summary = lines.find((line) => line.startsWith('test:light FAILED:'));
  const failIndex = lines.findIndex((line) => line.startsWith('FAIL  '));
  if (!summary && (failIndex < 0 || !lines.some((line) => line.startsWith('[test:light] ')))) return null;
  let detail: string | undefined;
  if (failIndex >= 0) {
    const block: string[] = [];
    for (let index = failIndex + 1; index < lines.length; index += 1) {
      const line = lines[index]!;
      if (/^(?:pass  |FAIL  |\[test:light\] |test:light (?:FAILED|passed):)/.test(line)) break;
      block.push(line);
    }
    detail = firstErrorLine(block) ?? block[0];
  }
  const headline = summary ?? lines[failIndex]!.trim();
  return detail ? `${headline}: ${detail}` : headline;
}

/** Extracts the real failure from `tools/break-it.ts` output so earlier noticed mutations never mask an `UNNOTICED` break or red baseline. */
function failedBreakIt(lines: readonly string[]): string | null {
  const redBaseline = lines.find((line) => line.startsWith('the tests have to pass before anything is broken:'));
  if (redBaseline) return redBaseline;
  const badTarget = lines.find(
    (line) =>
      /has this \d+ times(?:\s+\(lines [^)]+\)|\s+on line \d+)?, and it has to be once\b/.test(line) ||
      /: this break changes nothing:/.test(line) ||
      /:\d+: file has only \d+ lines\.$/.test(line),
  );
  if (badTarget) return badTarget;
  const missedIndex = lines.findIndex((line) => /^\s*(?:UNNOTICED:|DID NOT RUN,)/.test(line));
  if (missedIndex < 0) return null;
  const missed = lines[missedIndex]!.trim();
  const header = missedIndex > 0 ? lines[missedIndex - 1]!.trim() : '';
  return /\S+:\d+\s+.*->/.test(header) ? `${header} — ${missed}` : missed;
}

/** Drops passing `tools/break-it.ts` noticed-mutation blocks so their assertions never mask a trailing command's failure. */
function stripPassingBreakIt(lines: readonly string[]): string[] {
  const kept: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const next = lines[index + 1];
    const isHeader = /^\S+:\d+\s+.*\s->\s/.test(line) && next !== undefined && /^\s+noticed by \d+: /.test(next);
    const isNoticed = /^\s+noticed by \d+: /.test(line);
    if (!isHeader && !isNoticed) {
      kept.push(line);
      continue;
    }
    if (isHeader) index += 1;
    const detail = lines[index + 1];
    if (
      detail !== undefined &&
      /^    \S/.test(detail) &&
      !/^    (?:noticed by \d+:|UNNOTICED:|DID NOT RUN,)/.test(detail)
    ) {
      index += 1;
    }
  }
  return kept;
}

/** Summarizes why a command failed in one line from its printed output. */
function reasonIn(printed: string): string {
  const marker = /\r?\nCommand output:\s*(?:\r?\n|$)/.exec(printed),
    body = marker ? printed.slice(marker.index + marker[0].length) : printed;
  const said = body
    .split(/\r?\n/)
    .filter(
      (line) =>
        line.trim() &&
        !/^\s*(Exit code \d+$|\d+ \||0 fail$|\d+ pass, 0 fail(?:, Ran \d+ tests? .*)?$|Found 0 warnings and 0 errors\.$|Command exited with code \d+\.$|Duration:\s|Log:\s*file:\/\/|<\/SYSTEM_MESSAGE>$|# Unhandled error between tests$|[✓✔]\s|\(pass\)\s|THREE\.WebGPURenderer: WebGPU is not available, running under WebGL2 backend\.$|Could not start the graphics card\. Lighting .* on the CPU\.)/.test(
          line,
        ),
    );
  const ownWords = said.filter((line) => !SCRIPT_FAILED.test(line));
  const afterBreakIt = stripPassingBreakIt(ownWords);
  return oneLine(
    failedLight(ownWords) ??
      failedBreakIt(ownWords) ??
      firstErrorLine(afterBreakIt) ??
      SCRIPT_FAILED.exec(body)?.[0] ??
      afterBreakIt.at(-1) ??
      said.at(-1) ??
      'it printed nothing',
    200,
  );
}

/**
 * Evaluates a completed tool call for an explicit or hidden failure and returns its one-line
 * reason, or null when the call succeeded.
 */
export function diagnoseFailure(call: CompletedCall): FailureDiagnosis | null {
  const explicitFailure = Boolean(call.failed || call.canceled || call.error);
  const tests = call.isShell ? failedTests(call.command, call.output) : null;
  const hidden =
    !explicitFailure &&
    call.isShell &&
    (tests !== null || SCRIPT_FAILED.test(call.output) || bunRuntimeFailed(call.command, call.output));
  if (!explicitFailure && !hidden) return null;
  const errorHeadline = call.error
    ? oneLine(call.error.split(/\r?\n/).find((line) => line.trim()) ?? call.error, 200)
    : null;
  return {
    hidden,
    reason: call.canceled ? 'canceled' : (errorHeadline ?? tests ?? reasonIn(call.output)),
  };
}
