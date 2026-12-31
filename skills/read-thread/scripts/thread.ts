/**
 * Reads a Claude Code or Antigravity thread back as a timeline, for the `read-thread` skill:
 *
 *   bun thread.ts <session id | transcript.jsonl> [--slow 60] [--reports <folder>] [--answer [<file>]]
 *
 * It holds every message of the owner's, what scheduled tasks, context handoffs, other agents, launched threads and watched pull requests sent, marked as such, the start of every answer, each wait of more than
 * `--slow` seconds, each command that failed and why, and each script typed into a command instead of kept as a file. The tools nobody has written yet come last: the lines that five or more of
 * those scripts share, and the scripts that were run again and again from a scratch folder. Before them stands how often a command slept and looked again instead of being told, and
 * for how long. It reads the whole thread, also what a summary has replaced since.
 * Session ids are looked up under `~/.claude/projects/` and `~/.t3/userdata/providers/antigravity/<profile>/antigravity-acp/brain/<id>/.system_generated/logs/transcript.jsonl`.
 *
 * With `--reports` it prints no timeline, but saves each report a delegate sent, whole, as a file named after its task, to answer it and post it on the pull
 * request, and prints the paths. With `--answer` it extracts the session's final answer (preferring a subagent's `send_message` payload over its closing summary) to stdout or `<file>`.
 * Paths of this machine are cut down to the repository's own, since they name its owner.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { diagnoseFailure, type FailureDiagnosis } from './command-failure.ts';
import {
  createAntigravityTracker,
  decodeAntigravityArg,
  extractToolCalls,
  findTranscript,
  isShellTool,
  shellCommandOf,
} from './transcripts.ts';

type Block = {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: { command?: string; description?: string };
  tool_use_id?: string;
  content?: Content;
  is_error?: boolean;
};
type Content = string | Block[];
type AntigravityCall = { name?: string; args?: Record<string, unknown> };
/** One line of a Claude Code or Antigravity transcript. */
type Row = {
  type?: string;
  timestamp?: string;
  created_at?: string;
  isMeta?: boolean;
  /** The summary that takes the place of the thread so far when it gets too long. The harness writes it. */
  isCompactSummary?: boolean;
  message?: { id?: string; content: Content };
  attachment?: { type: string; prompt?: Content; timestamp?: string };
  content?: string;
  tool_calls?: AntigravityCall[];
};
/** What a delegate answered, and the title of its task. */
type Report = Readonly<{ title: string; text: string }>;
/** A call that has begun. Those of one message run side by side, and the thread goes on when the last is done. */
type StartedCall = Readonly<{ at: number; name: string; command: string; message: string }>;

/** The harness's own words, which come in as the owner's too. What a skill adds starts like this as well. */
const NOTICE =
  /^\s*(<(system-reminder|task-notification|local-command-|command-name>\/(compact|clear)\b)|\[SYSTEM|\[Request interrupted|Base directory for this skill|This session is being continued|Tool loaded)/;
const SCHEDULED = /^\s*\[T3 Code: scheduled task\b/;
const HANDOFF = /^\s*(?:Context handoff \(|Provider context handoff\.)/;
const LAUNCHED = /^\s*The thread you launched,\s/;
/** How T3 Code heads a delegate's report: the task's title in quotes, or, in older threads, in brackets after its id. */
const REPORT =
  /^\s*Delegated task (?:"(?<title>.*?)" \[(?<status>\w+)\](?: in child thread \S+)?(?: \(…\w+\))?|\S+ \((?<olderTitle>.*?)\) in child thread \S+ \[(?<olderStatus>\w+)\]):?\s*/;
const TASK_STATUS_STUB = /^\.?\s*Use task_status with taskId (\S+) to read the result\.?\s*$/;
const SHARED_BY = 5,
  MOST_LISTED = 12,
  SCHEDULED_SNIPPET = 240;
/** From how many seconds a command with a `sleep` in it is a wait for something else, and not a moment for a program to start. */
const A_WAIT = 10;

const oneLine = (text: string, most: number) => {
  const line = text.replaceAll(/\s+/g, ' ').trim();
  return line.length > most ? `${line.slice(0, most)}…` : line;
};
/** Advances past a single- or double-quoted shell span starting at `pos`. */
function skipQuoted(command: string, pos: number): number {
  const quote = command[pos]!;
  let cur = pos + 1;
  while (cur < command.length && command[cur] !== quote) {
    if (quote === '"' && command[cur] === '\\' && cur + 1 < command.length) cur += 2;
    else cur += 1;
  }
  return cur < command.length ? cur + 1 : cur;
}

/** Strips leading `cd`/`export` statements and inline env assignments while preserving `$(...)` and quoted values. */
function stripLeadingSetup(command: string): string {
  let pos = 0;
  const len = command.length;
  while (pos < len) {
    while (pos < len && /\s/.test(command[pos]!)) pos += 1;
    const rest = command.slice(pos);
    const dirOrExport = /^(?:cd|export)\s+[^;&\n]*(?:&&|[;\n])/.exec(rest);
    if (dirOrExport) {
      pos += dirOrExport[0].length;
      continue;
    }
    const assign = /^[A-Za-z_]\w*=/.exec(rest);
    if (!assign) break;
    let cur = pos + assign[0].length;
    while (cur < len) {
      const char = command[cur]!;
      if (char === '\\' && cur + 1 < len) {
        cur += 2;
      } else if (char === "'" || char === '"') {
        cur = skipQuoted(command, cur);
      } else if (char === '$' && command[cur + 1] === '(') {
        cur += 2;
        let depth = 1;
        while (cur < len && depth > 0) {
          const inner = command[cur]!;
          if (inner === '\\' && cur + 1 < len) cur += 2;
          else if (inner === "'" || inner === '"') cur = skipQuoted(command, cur);
          else if (inner === '(') {
            depth += 1;
            cur += 1;
          } else if (inner === ')') {
            depth -= 1;
            cur += 1;
          } else cur += 1;
        }
      } else if (/[\s;&|]/.test(char)) {
        break;
      } else {
        cur += 1;
      }
    }
    if (cur < len && (command[cur] === ';' || command[cur] === '\n')) {
      pos = cur + 1;
      continue;
    }
    if (cur < len && /[ \t]/.test(command[cur]!)) {
      let after = cur;
      while (after < len && /[ \t]/.test(command[after]!)) after += 1;
      if (
        after < len &&
        command[after] !== '&' &&
        command[after] !== '|' &&
        command[after] !== ';' &&
        command[after] !== '\n'
      ) {
        pos = after;
        continue;
      }
    }
    break;
  }
  return command.slice(pos);
}

/** What a command does, without the folder it goes to and the names it sets first. */
const gist = (command: string) => oneLine(stripLeadingSetup(command), 150);
/** Who sent a message that came in as the owner's: T3 Code passes on scheduled tasks, context handoffs, other agents' words, launched-thread notices, delegates' reports and news of pull requests the same way. */
const senderOf = (text: string) =>
  SCHEDULED.test(text)
    ? 'a scheduled task, not the owner'
    : HANDOFF.test(text)
      ? 'a context handoff, not the owner'
      : LAUNCHED.test(text)
        ? 'a launched thread, not the owner'
        : /^\s*\[T3 Code: (?:the agent|this message came through)/.test(text)
          ? 'another agent, not the owner'
          : REPORT.test(text)
            ? "a delegate's report, not the owner"
            : /^\s*Update on pull request #/.test(text)
              ? 'news of a pull request'
              : 'OWNER';

/** Extracts the prompt text from an Antigravity `USER_INPUT` envelope, dropping T3 boilerplate and metadata tags. */
function unwrapAntigravityUser(raw: string): string {
  const withoutTrailing = raw
    .replaceAll(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, '')
    .replaceAll(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/g, '')
    .replaceAll(/<runtime_info>[\s\S]*?<\/runtime_info>/g, '');
  const innerLower = /<user_request>([\s\S]*?)(?:<\/user_request>|$)/.exec(withoutTrailing);
  if (innerLower) return innerLower[1]!.trim();
  const withoutInstructions = withoutTrailing.replaceAll(
    /<t3_code_instructions>[\s\S]*?(?:<\/t3_code_instructions>|$)/g,
    '',
  );
  const outerUpper = /<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/.exec(withoutInstructions);
  if (outerUpper) return outerUpper[1]!.trim();
  return withoutInstructions.trim();
}

/** Records a user/delegate/peer message onto the timeline and extracts delegate reports. */
function recordUserMessage(
  clock: string,
  text: string,
  lines: string[],
  reports: Report[],
  pendingReports: Map<string, number>,
): void {
  for (const [, summary = ''] of text.matchAll(
    /<task-notification>(?:(?!<\/task-notification>)[\s\S])*?<status>failed<\/status>\s*<summary>([\s\S]*?)<\/summary>/g,
  ))
    lines.push(`  ${clock} failed: ${oneLine(summary, 200)}`);
  if (!text || NOTICE.test(text)) return;
  // Two delegates that finish together send one message.
  for (const message of text.split(/^(?=Delegated task (?:node:|".*?" \[\w+\]))/m)) {
    const head = REPORT.exec(message),
      body = message.slice(head?.[0].length ?? 0),
      title = head?.groups?.title ?? head?.groups?.olderTitle ?? '',
      status = head?.groups?.status ?? head?.groups?.olderStatus;
    if (head) {
      const index = reports.push({ title, text: body }) - 1;
      const stub = TASK_STATUS_STUB.exec(body);
      if (stub) pendingReports.set(stub[1]!, index);
    }
    if (message.trim()) {
      const sender = senderOf(message);
      const limit =
        sender === 'a scheduled task, not the owner' || sender === 'a context handoff, not the owner'
          ? SCHEDULED_SNIPPET
          : 1500;
      lines.push(
        `\n${clock} ${sender}: ${head ? `${title} [${status}] ${oneLine(body, 400)}` : oneLine(message, limit)}`,
      );
    }
  }
}

/** Backfills a stubbed delegate report when a later `task_status` result returns its full `summary`. */
function fillPendingReport(output: string, reports: Report[], pendingReports: Map<string, number>): void {
  if (!pendingReports.size || !output.includes('"taskId"')) return;
  const preferred = output.indexOf('{"taskId"');
  const open = preferred >= 0 ? preferred : output.indexOf('{');
  if (open < 0) return;
  const close = output.lastIndexOf('}');
  if (close <= open) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.slice(open, close + 1));
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== 'object') return;
  const { taskId, summary } = parsed as { taskId?: unknown; summary?: unknown };
  if (typeof taskId !== 'string' || typeof summary !== 'string' || !summary.trim()) return;
  const index = pendingReports.get(taskId);
  if (index === undefined) return;
  reports[index] = { title: reports[index]!.title, text: summary };
  pendingReports.delete(taskId);
}

const INLINE_SCRIPT_LINE =
  /(?:^\s*|(?:[;&|]|\b(?:do|then|else)\b)\s*)(?:(?:[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|\S+)|env|(?:\/usr\/bin\/)?time(?:\s+-[a-zA-Z]+)*)\s+)*(python3?|bun|node)(?:\s+-[^\s'"]+)*\s+(?:-[ce]\s|(?:-\s+)?<<)/;

/** Whether `command` invokes python, bun, or node with an inline `-e`/`-c` script or heredoc, ignoring heredoc bodies such as `gh pr create --body`. */
function isTypedScript(command: string): boolean {
  for (const line of command.split('\n')) {
    if (INLINE_SCRIPT_LINE.test(line)) return true;
    if (line.includes('<<')) return false;
  }
  return false;
}

/** Records a shell command and flags inline scripts typed into the command line. */
function recordCommand(clock: string, command: string, commands: string[], scripts: string[], lines: string[]): void {
  commands.push(command);
  if (isTypedScript(command)) {
    scripts.push(command);
    lines.push(`  ${clock} typed script, ${command.length} characters: ${gist(command)}`);
  }
}

const textOf = (printed: Content = ''): string =>
  typeof printed === 'string' ? printed : printed.map((block) => block.text ?? '').join('\n');

/** The lines of code that at least `SHARED_BY` scripts hold, the most common first. */
function findShared(scripts: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const script of scripts)
    for (const line of new Set(script.split('\n').map((text) => text.trim())))
      if (line.length > 15 && !/^(cd|export|git|\w+=\/)/.test(line)) counts.set(line, (counts.get(line) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count >= SHARED_BY)
    .sort((one, other) => other[1] - one[1])
    .slice(0, MOST_LISTED)
    .map(([line, count]) => `  in ${count} of them: ${oneLine(line, 150)}`);
}

/** The scripts that were run more than once from outside the repo, by name, the most often run first. */
function findRunAgain(commands: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const command of commands)
    for (const [, script = ''] of command.matchAll(/\b(?:bun|bash|sh|node|python3?)\s+["']?(\S+\.(?:ts|mjs|py|sh))\b/g))
      if (/\$|\/tmp\/|scratchpad|\/scratch\//.test(script))
        counts.set(basename(script), (counts.get(basename(script)) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count > 1)
    .sort((one, other) => other[1] - one[1])
    .slice(0, MOST_LISTED)
    .map(([script, count]) => `  run ${count} times from a scratch folder: ${script}`);
}

/** How often a command that held the thread up slept until something else was done, and for how long in all. Nothing when none did. */
function sumWaits(waits: readonly number[]): string[] {
  const minutes = Math.round(waits.reduce((sum, seconds) => sum + seconds, 0) / 60);
  return waits.length
    ? [
        `\nSlept and looked again ${waits.length} times, ${minutes} min in all. A job started with the harness's own background option says by itself when it is done.`,
      ]
    : [];
}

/** The timeline of a Claude Code or Antigravity transcript, line by line, and every report in it. */
export function readThread(
  transcript: string,
  slow: number,
): Readonly<{ lines: readonly string[]; reports: readonly Report[] }> {
  const lines: string[] = [],
    reports: Report[] = [],
    scripts: string[] = [],
    commands: string[] = [];
  const pendingReports = new Map<string, number>();
  const started = new Map<string, StartedCall>();
  /** The line that tells of a message's wait. */
  const waitLines = new Map<string, number>();
  const waits: number[] = [];
  const noteWait = (command: string, seconds: number) => {
    if (seconds >= A_WAIT && /\bsleep\s+[\d.$]/.test(command)) waits.push(seconds);
  };
  const recordFailure = (clock: string, label: string, diagnosis: FailureDiagnosis | null) => {
    if (!clock || !diagnosis) return;
    lines.push(
      `  ${clock} ${diagnosis.hidden ? 'failed behind a pipe, or in a log it read' : 'failed'}: ${label}: ${diagnosis.reason}`,
    );
  };
  const agTracker = createAntigravityTracker((done) => {
    const endClock = done.endedAt ? new Date(Date.parse(done.endedAt)).toTimeString().slice(0, 5) : '';
    const label = [done.tool, gist(done.command)].filter(Boolean).join(' ');
    recordFailure(
      endClock,
      label,
      diagnoseFailure({
        command: done.command,
        output: done.output,
        isShell: isShellTool(done.tool),
        failed: done.exitCode !== null && done.exitCode !== 0,
        canceled: done.canceled,
        error: done.error,
      }),
    );
    if (done.seconds === null) return;
    if (!done.background) noteWait(done.command, done.seconds);
    if (done.seconds > slow && endClock) {
      lines.push(`  ${endClock} waited ${Math.round(done.seconds)} s: ${label}`);
    }
  });

  for (const text of transcript.split('\n')) {
    if (!text.trim()) continue;
    const row = JSON.parse(text) as Row;

    // Antigravity transcript rows carry `created_at` and uppercase `type`.
    if (
      row.created_at &&
      (row.type === 'USER_INPUT' ||
        row.type === 'PLANNER_RESPONSE' ||
        row.type === 'GENERIC' ||
        row.type === 'SYSTEM_MESSAGE' ||
        row.type === 'CHECKPOINT')
    ) {
      const at = Date.parse(row.created_at),
        clock = new Date(at).toTimeString().slice(0, 5);
      agTracker.onRow(row as Record<string, unknown>);
      if (row.type === 'USER_INPUT' && row.content) {
        recordUserMessage(clock, unwrapAntigravityUser(row.content), lines, reports, pendingReports);
      } else if (row.type === 'GENERIC' && row.content) {
        fillPendingReport(row.content, reports, pendingReports);
      } else if (row.type === 'PLANNER_RESPONSE') {
        if (row.content?.trim()) lines.push(`  ${clock} answer: ${oneLine(row.content, 260)}`);
        for (const call of extractToolCalls(row as Record<string, unknown>)) {
          const command = isShellTool(call.tool) ? (shellCommandOf(call.args) ?? '') : '';
          if (command) recordCommand(clock, command, commands, scripts, lines);
        }
      }
      continue;
    }

    // Claude Code transcript rows carry `timestamp` and lowercase `type`.
    const sentMeanwhile = row.attachment?.type === 'queued_command' ? row.attachment : undefined;
    const content =
        sentMeanwhile?.prompt ?? (row.type === 'user' || row.type === 'assistant' ? row.message?.content : undefined),
      time = sentMeanwhile?.timestamp ?? row.timestamp;
    if (!content || !time || row.isMeta || row.isCompactSummary) continue;
    const at = Date.parse(time),
      clock = new Date(at).toTimeString().slice(0, 5);
    for (const block of typeof content === 'string' ? [{ type: 'text', text: content } as Block] : content) {
      if (block.type === 'text' && block.text) {
        if (row.type === 'assistant') lines.push(`  ${clock} answer: ${oneLine(block.text, 260)}`);
        else recordUserMessage(clock, block.text, lines, reports, pendingReports);
      }
      if (block.type === 'tool_result') fillPendingReport(textOf(block.content), reports, pendingReports);
      if (block.type === 'tool_use' && block.id) {
        const command = block.input?.command ?? '';
        recordCommand(clock, command, commands, scripts, lines);
        started.set(block.id, { at, name: block.name ?? '', command, message: row.message?.id ?? block.id });
      }
      const from = block.type === 'tool_result' && block.tool_use_id ? started.get(block.tool_use_id) : undefined,
        seconds = from ? (at - from.at) / 1000 : 0;
      if (from) {
        noteWait(from.command, seconds);
        recordFailure(
          clock,
          `${from.name} ${gist(from.command)}`,
          diagnoseFailure({
            command: from.command,
            output: textOf(block.content),
            isShell: isShellTool(from.name),
            failed: Boolean(block.is_error),
          }),
        );
      }
      if (from && seconds > slow) {
        const beside = waitLines.get(from.message),
          call = `${from.name} ${gist(from.command)}`;
        if (beside === undefined)
          waitLines.set(from.message, lines.push(`  ${clock} waited ${Math.round(seconds)} s: ${call}`) - 1);
        else lines[beside] += `\n        and beside it: ${call}`;
      }
    }
  }
  agTracker.finish();
  lines.push(
    ...sumWaits(waits),
    `\n${scripts.length} scripts were typed into commands. One typed more than once is a tool to keep.`,
    ...findShared(scripts),
    ...findRunAgain(commands),
  );
  return { lines, reports };
}

/** A text as others may read it: a file of a checkout by its path in the repository, a scratch file by its name, and anything else under a home folder from `~`. */
export const withoutHome = (text: string): string =>
  text
    .replaceAll(/\/(?:Users|home)\/[^\s/]+\/\.t3\/worktrees\/[^\s/]+\/[^\s/)`'"]+\//g, '')
    .replaceAll(/\/(?:Users|home)\/[^\s/]+\/Developer\/[^\s/]+\//g, '')
    .replaceAll(/(?:\/private)?\/tmp\/claude-\d+\/[^\s/]+\/[^\s/]+\/scratchpad\//g, '')
    .replaceAll(/\/(?:Users|home)\/[^\s/]+\//g, '~/');

/** Extracts a session or subagent's final answer without this machine's paths, preferring an Antigravity subagent's `send_message` payload over its closing acknowledgement. */
export function extractAnswer(transcript: string): string {
  let sentMessage = '',
    lastReply = '';
  for (const text of transcript.split('\n')) {
    if (!text.trim()) continue;
    const row = JSON.parse(text) as Row;
    if (row.type === 'PLANNER_RESPONSE') {
      if (row.content?.trim()) lastReply = row.content.trim();
      for (const call of row.tool_calls ?? []) {
        if (call.name !== 'send_message') continue;
        const message = decodeAntigravityArg(call.args?.Message ?? call.args?.message).trim();
        if (message) sentMessage = message;
      }
      continue;
    }
    if (row.type === 'assistant' && row.message?.content && !row.isMeta && !row.isCompactSummary) {
      const content = row.message.content;
      const body =
        typeof content === 'string'
          ? content.trim()
          : content
              .filter((block) => block.type === 'text' && block.text)
              .map((block) => block.text!)
              .join('\n')
              .trim();
      if (body) lastReply = body;
    }
  }
  return withoutHome(sentMessage || lastReply);
}

/** Saves each report as a file in the folder, numbered in the order they came, and gives their paths. */
export function saveReports(folder: string, reports: readonly Report[]): string[] {
  mkdirSync(folder, { recursive: true });
  return reports.map(({ title, text }, index) => {
    const path = join(
      folder,
      `${String(index + 1).padStart(2, '0')}-${title
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, '-')
        .replaceAll(/^-|-$/g, '')}.md`,
    );
    writeFileSync(path, `${withoutHome(text.trim())}\n`);
    return path;
  });
}

if (import.meta.main) {
  const words = process.argv.slice(2);
  const usage = 'thread.ts <session id | transcript.jsonl> [--slow 60] [--reports <folder>] [--answer [<file>]]';
  const valueOf = (option: string) => {
    const at = words.indexOf(option);
    if (at < 0) return undefined;
    const [, value = '--'] = words.splice(at, 2);
    if (value.startsWith('--')) throw new Error(usage);
    return value;
  };
  const answerAt = words.indexOf('--answer');
  let wantAnswer = false,
    answerFile: string | undefined;
  if (answerAt >= 0) {
    wantAnswer = true;
    const next = words[answerAt + 1];
    if (next && !next.startsWith('--') && words.length > 2) {
      answerFile = next;
      words.splice(answerAt, 2);
    } else {
      words.splice(answerAt, 1);
    }
  }
  const slow = Number(valueOf('--slow') ?? 60),
    folder = valueOf('--reports'),
    [asked = '', ...extra] = words;
  if (!asked || extra.length || Number.isNaN(slow) || (wantAnswer && folder)) throw new Error(usage);
  const file = findTranscript(asked, undefined, { preferFull: true });
  if (!file) throw new Error(`no transcript of ${asked} in ~/.claude/projects or ~/.t3/userdata/providers/antigravity`);
  const transcript = readFileSync(file, 'utf8');
  if (wantAnswer) {
    const answer = extractAnswer(transcript);
    if (!answer) throw new Error(`no answer found in ${asked}`);
    if (answerFile) {
      mkdirSync(dirname(answerFile), { recursive: true });
      writeFileSync(answerFile, `${answer}\n`);
      console.log(answerFile);
    } else {
      console.log(answer);
    }
  } else {
    const { lines, reports } = readThread(transcript, slow);
    console.log((folder ? saveReports(folder, reports) : lines).join('\n'));
  }
}
