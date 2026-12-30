/**
 * Discovery and streaming parsing of local Claude Code, Antigravity, and Codex session transcripts.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

/** One tool invocation extracted from a Claude Code, Antigravity, or Codex transcript row. */
export type NormalizedCall = Readonly<{
  id?: string;
  tool: string;
  args: Readonly<Record<string, unknown>>;
}>;

/**
 * One paired shell invocation (foreground or background) streamed from a Claude Code, Antigravity, or
 * Codex transcript. `startedAt` and `endedAt` are null when the log records no timestamp for that end;
 * `seconds` is null when the run has no recorded completion or valid timestamps. For Claude Code
 * background jobs, `output` holds only pre-background stdout/stderr and any `<result>` tag (Claude writes
 * full background stdout to a separate task file).
 */
export type ShellRun = Readonly<{
  startedAt: string | null;
  endedAt: string | null;
  seconds: number | null;
  background: boolean;
  command: string;
  output: string;
}>;

/** Filter passed to `forEachShellRun`; only runs matching every supplied pattern are emitted. */
export type ShellRunFilter = Readonly<{
  commandPattern?: RegExp;
  outputPattern?: RegExp;
}>;

/**
 * One paired Antigravity tool invocation yielded by `createAntigravityTracker`, following `ShellRun`'s
 * timestamp and null-duration rules, plus recorded command exit status, cancellation state, and step error.
 */
export type AntigravityCallDone = ShellRun &
  Readonly<{ tool: string; exitCode: number | null; canceled: boolean; error?: string }>;

/** Stateful FIFO + batch-timing tracker for Antigravity rows. */
export type AntigravityTracker = Readonly<{
  /** Whether any Antigravity tool call, sync batch, or background task is currently open. */
  isOpen: () => boolean;
  /** Feeds one parsed Antigravity row, flushing any open `GENERIC` batch automatically before non-`GENERIC` rows. */
  onRow: (row: Record<string, unknown>) => void;
  /** Flushes any pending batch and emits remaining unfinished background or queued calls with null `endedAt` and `seconds`. */
  finish: () => void;
}>;

const SHELL_TOOL_NAMES = ['Bash', 'run_command', 'exec_command', 'shell', 'exec'] as const;
const SHELL_TOOLS = new RegExp(`^(?:${SHELL_TOOL_NAMES.join('|')})$`, 'i');
const SHELL_LINE_MARKER = new RegExp(`"(?:${SHELL_TOOL_NAMES.join('|')})"`, 'i');
const RESULT_LINE_MARKER =
  /"tool_result"|"GENERIC"|"SYSTEM_MESSAGE"|"function_call_output"|"custom_tool_call_output"|task-notification/;
// Characters that JSON serializers leave unescaped in string literals (no `/`, `\`, `"`, `<`, `>`, `&`, or controls).
const SAFE_LITERAL_CHAR = /^[\w .:@-]$/;
const QUANTIFIER_BRACE = /^\{(\d+)(?:,(\d*))?\}\??/;
const NON_LITERAL_ESCAPES = new Set([
  'd',
  'D',
  'w',
  'W',
  's',
  'S',
  'b',
  'B',
  'n',
  'r',
  't',
  'f',
  'v',
  'c',
  'x',
  'u',
  'k',
  'p',
  'P',
]);
const MIN_NEEDLE_LENGTH = 3;

const CLAUDE_BG_LAUNCH =
  /^(?:Command running in background with ID:|Command was manually backgrounded by user with ID:|Command did not complete within its \d+s timeout and was moved to the background \(ID:)\s*([a-z0-9]+)\b/m;
const CLAUDE_TASK_ID = /<task-id>([a-z0-9]+)<\/task-id>/;
const CLAUDE_RESULT_TAG = /<result>([\s\S]*?)<\/result>/;

const AG_CREATED_AT = /^Created At:\s*(.+)$/m;
const AG_COMPLETED_AT = /^Completed At:\s*(.+)$/m;
const AG_HEADER = /^(?:(?:Created|Completed) At:[^\n]*\n)+/;
const AG_BG_TASK = /Tool is running as a background task with task id:\s*(\S+)/;
const AG_TASK_DESC = /Task Description:\s*([\s\S]+)/;
const AG_SYS_SENDER = /sender=(\S+)/;
const AG_SYS_TIME = /timestamp=(\S+)/;
const AG_SYS_DONE = /Task id "[^"]+" (finished|was canceled) with result:\s*/;
const AG_EXIT_CODE = /^Command exited with code (\d+)\.$/m;
const AG_DURATION = /^Duration:\s*(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s$/m;
const AG_BOUNDARY_MARKER = /"(?:PLANNER_RESPONSE|USER_INPUT|CHECKPOINT)"/;
const AG_ROW_TYPES = new Set(['PLANNER_RESPONSE', 'GENERIC', 'SYSTEM_MESSAGE', 'USER_INPUT', 'CHECKPOINT']);

/** Whether a normalized tool name executes a shell command across Claude Code, Antigravity, or Codex. */
export const isShellTool = (tool: string): boolean => SHELL_TOOLS.test(tool);

/** Extracts the shell command text from normalized tool arguments, or undefined when none of the command keys are strings. */
export const shellCommandOf = (args: Readonly<Record<string, unknown>>): string | undefined => {
  for (const key of ['command', 'CommandLine', 'cmd', 'input']) {
    if (typeof args[key] === 'string') return args[key] as string;
  }
  return undefined;
};

/** Decodes an Antigravity tool arg, which is JSON-encoded (and may be truncated mid-string in compact logs). */
export function decodeAntigravityArg(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'string' ? parsed : value;
  } catch {
    if (!value.startsWith('"')) return value;
    const stripped = value.slice(1).replace(/"$/, '');
    return stripped.replaceAll('\\n', '\n').replaceAll('\\t', '\t').replaceAll('\\"', '"').replaceAll('\\\\', '\\');
  }
}

/** Main repository folder name, resolved from `git worktree list` so worktrees match the main repo's sessions. */
export function defaultRepoName(cwd = process.cwd()): string {
  const result = spawnSync('git', ['worktree', 'list', '--porcelain'], { cwd, encoding: 'utf8' });
  if (result.status === 0) {
    const first = /^worktree (.+)$/m.exec(result.stdout)?.[1]?.trim();
    if (first) return basename(first);
  }
  return basename(cwd);
}

const antigravityLog = (logsDir: string, preferFull: boolean): string | undefined => {
  const full = join(logsDir, 'transcript_full.jsonl');
  const compact = join(logsDir, 'transcript.jsonl');
  if (preferFull && existsSync(full)) return full;
  if (existsSync(compact)) return compact;
  return existsSync(full) ? full : undefined;
};

/** Short human-readable label for a transcript path (worktree/project folder for Claude, brain id for Antigravity, filename stem for Codex). */
export function transcriptLabel(path: string, repoName?: string): string {
  const parent = basename(dirname(path));
  if (parent === 'logs') return basename(dirname(dirname(dirname(path)))).slice(0, 12);
  if (parent.includes('-t3-worktrees-'))
    return parent
      .split('-t3-worktrees-')
      .at(-1)!
      .replace(/^[^-]+-/, '')
      .slice(0, 32);
  if (repoName && parent.endsWith(`-${repoName}`)) return repoName;
  if (parent.startsWith('-Users-')) return parent.slice(-32);
  return basename(path, '.jsonl').slice(0, 24);
}

/** Finds a transcript file by direct path, Claude Code project directory, or Antigravity brain directory. */
export function findTranscript(
  asked: string,
  home = homedir(),
  options: Readonly<{ preferFull?: boolean }> = {},
): string | undefined {
  if (existsSync(asked)) {
    if (options.preferFull && basename(asked) === 'transcript.jsonl') {
      const siblingFull = join(dirname(asked), 'transcript_full.jsonl');
      if (existsSync(siblingFull)) return siblingFull;
    }
    return asked;
  }
  const claudeProjects = join(home, '.claude', 'projects');
  if (existsSync(claudeProjects)) {
    for (const project of readdirSync(claudeProjects)) {
      const candidate = join(claudeProjects, project, `${asked}.jsonl`);
      if (existsSync(candidate)) return candidate;
    }
  }
  const antigravity = join(home, '.t3', 'userdata', 'providers', 'antigravity');
  if (existsSync(antigravity)) {
    for (const profile of readdirSync(antigravity)) {
      const logsDir = join(antigravity, profile, 'antigravity-acp', 'brain', asked, '.system_generated', 'logs');
      const found = antigravityLog(logsDir, Boolean(options.preferFull));
      if (found) return found;
    }
  }
  return undefined;
}

function collectJsonl(dir: string, sinceMs: number, out: string[]): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectJsonl(full, sinceMs, out);
    else if (entry.name.endsWith('.jsonl') && statSync(full).mtimeMs >= sinceMs) out.push(full);
  }
}

const SCAN_CHUNK_BYTES = 64 * 1024;
const LINE_SCAN_CHUNK_BYTES = 256 * 1024;

/** Checks whether a file contains `needle` by streaming fixed-size chunks with overlap, stopping at the first match so multi-hundred-MB logs stay out of memory. */
function fileContainsText(path: string, needle: string): boolean {
  if (!needle) return true;
  const target = Buffer.from(needle, 'utf8');
  const overlap = Math.max(0, target.length - 1);
  const buffer = Buffer.allocUnsafe(SCAN_CHUNK_BYTES + overlap);
  const descriptor = openSync(path, 'r');
  let carried = 0;
  try {
    for (;;) {
      const bytesRead = readSync(descriptor, buffer, carried, SCAN_CHUNK_BYTES, null);
      if (bytesRead <= 0) return false;
      const total = carried + bytesRead;
      if (buffer.subarray(0, total).includes(target)) return true;
      if (overlap > 0 && total >= overlap) {
        buffer.copy(buffer, 0, total - overlap, total);
        carried = overlap;
      } else {
        carried = total;
      }
    }
  } finally {
    closeSync(descriptor);
  }
}

/** Lists Claude Code, Antigravity (preferring full logs over truncated compact ones), and Codex transcript paths for `repoName` modified since `sinceMs`, without loading whole files into memory. */
export function listTranscriptPaths(repoName: string, sinceMs: number, home = homedir()): string[] {
  const matched: string[] = [];
  const claudeProjects = join(home, '.claude', 'projects');
  if (existsSync(claudeProjects)) {
    for (const folder of readdirSync(claudeProjects)) {
      if (folder.includes(repoName)) collectJsonl(join(claudeProjects, folder), sinceMs, matched);
    }
  }
  const otherPaths: string[] = [];
  const antigravityRoot = join(home, '.t3', 'userdata', 'providers', 'antigravity');
  if (existsSync(antigravityRoot)) {
    for (const profile of readdirSync(antigravityRoot)) {
      const brain = join(antigravityRoot, profile, 'antigravity-acp', 'brain');
      if (!existsSync(brain)) continue;
      for (const id of readdirSync(brain)) {
        const log = antigravityLog(join(brain, id, '.system_generated', 'logs'), true);
        if (log && statSync(log).mtimeMs >= sinceMs) otherPaths.push(log);
      }
    }
  }
  collectJsonl(join(home, '.codex', 'sessions'), sinceMs, otherPaths);
  for (const path of otherPaths) {
    if (fileContainsText(path, repoName)) matched.push(path);
  }
  return matched;
}

/** Streams one JSONL transcript file line by line without buffering the whole file in memory. */
export async function forEachTranscriptLine(path: string, onLine: (line: string) => void): Promise<void> {
  forEachCandidateLine(path, null, () => true, onLine);
}

/** First ISO timestamp carried by a Claude Code, Antigravity, or Codex row, or null. */
export function rowTimestamp(row: Record<string, unknown>): string | null {
  const stamp = row.timestamp ?? row.created_at;
  return typeof stamp === 'string' ? stamp : null;
}

const textFromContent = (content: unknown): string => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((item) =>
        typeof item === 'string'
          ? item
          : item && typeof item === 'object' && 'text' in item && typeof item.text === 'string'
            ? item.text
            : JSON.stringify(item),
      )
      .join('\n');
  }
  return content == null ? '' : JSON.stringify(content);
};

const asArgsObject = (value: unknown): Record<string, unknown> => {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      // Raw command string (such as Codex custom_tool_call `exec` input).
    }
    return { command: value };
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
};

/** Extracts normalized tool calls from one Claude Code, Antigravity, or Codex JSONL row. */
export function extractToolCalls(row: Record<string, unknown>): NormalizedCall[] {
  const calls: NormalizedCall[] = [];
  const message = row.type === 'assistant' ? (row.message as { content?: unknown } | undefined) : undefined;
  if (Array.isArray(message?.content)) {
    for (const block of message.content as Record<string, unknown>[]) {
      if (block?.type === 'tool_use' && typeof block.name === 'string') {
        calls.push({
          ...(typeof block.id === 'string' ? { id: block.id } : {}),
          tool: block.name,
          args: asArgsObject(block.input),
        });
      }
    }
  }
  if (Array.isArray(row.tool_calls)) {
    for (const call of row.tool_calls as Record<string, unknown>[]) {
      if (typeof call?.name === 'string') {
        const decoded: Record<string, unknown> = {};
        if (call.args && typeof call.args === 'object' && !Array.isArray(call.args)) {
          for (const [key, val] of Object.entries(call.args as Record<string, unknown>)) {
            decoded[key] = typeof val === 'string' ? decodeAntigravityArg(val) : val;
          }
        }
        calls.push({ tool: call.name, args: decoded });
      }
    }
  }
  const payload = row.payload as Record<string, unknown> | undefined;
  if (row.type === 'response_item' && typeof payload?.name === 'string') {
    const id = typeof payload.call_id === 'string' ? payload.call_id : undefined;
    if (payload.type === 'function_call') {
      calls.push({ ...(id ? { id } : {}), tool: payload.name, args: asArgsObject(payload.arguments) });
    } else if (payload.type === 'custom_tool_call') {
      calls.push({ ...(id ? { id } : {}), tool: payload.name, args: asArgsObject(payload.input) });
    }
  }
  return calls;
}

type ToolResult = Readonly<{ callId: string; output: string }>;

function extractPairedResults(row: Record<string, unknown>): ToolResult[] {
  const results: ToolResult[] = [];
  const message = row.type === 'user' ? (row.message as { content?: unknown } | undefined) : undefined;
  if (Array.isArray(message?.content)) {
    for (const block of message.content as Record<string, unknown>[]) {
      if (block?.type === 'tool_result' && typeof block.tool_use_id === 'string') {
        results.push({ callId: block.tool_use_id, output: textFromContent(block.content) });
      }
    }
  }
  const payload = row.payload as Record<string, unknown> | undefined;
  if (
    row.type === 'response_item' &&
    payload &&
    (payload.type === 'function_call_output' || payload.type === 'custom_tool_call_output') &&
    typeof payload.call_id === 'string'
  ) {
    results.push({ callId: payload.call_id, output: textFromContent(payload.output) });
  }
  return results;
}

const secondsBetween = (startIso: string | null, endIso: string | null): number | null => {
  if (!startIso || !endIso) return null;
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
  return (endMs - startMs) / 1000;
};

type CompiledNeedle = Readonly<{
  text: string;
  buffer: Buffer;
  regex: RegExp | null;
}>;

type LiteralPreFilter = Readonly<{
  ignoreCase: boolean;
  /** Disjunction of top-level branches; every branch holds required ASCII literals (all must match for that branch). */
  branches: readonly (readonly CompiledNeedle[])[];
}>;

const escapeRegexLiteral = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

function readQuantifier(source: string, pos: number): Readonly<{ min: number; max: number; end: number }> | null {
  const ch = source[pos];
  if (ch === '?') return { min: 0, max: 1, end: pos + 1 + (source[pos + 1] === '?' ? 1 : 0) };
  if (ch === '*') return { min: 0, max: Number.POSITIVE_INFINITY, end: pos + 1 + (source[pos + 1] === '?' ? 1 : 0) };
  if (ch === '+') return { min: 1, max: Number.POSITIVE_INFINITY, end: pos + 1 + (source[pos + 1] === '?' ? 1 : 0) };
  if (ch === '{') {
    const match = QUANTIFIER_BRACE.exec(source.slice(pos));
    if (match) {
      const min = Number(match[1]);
      const max = match[2] === undefined ? min : match[2] === '' ? Number.POSITIVE_INFINITY : Number(match[2]);
      return { min, max, end: pos + match[0].length };
    }
  }
  return null;
}

function skipEscape(source: string, pos: number): number {
  const esc = source[pos + 1];
  if (!esc) return pos + 1;
  if (esc === 'x') return Math.min(source.length, pos + 4);
  if (esc === 'c') return Math.min(source.length, pos + 3);
  if (esc === 'u') {
    if (source[pos + 2] === '{') {
      const close = source.indexOf('}', pos + 3);
      return close >= 0 ? close + 1 : source.length;
    }
    return Math.min(source.length, pos + 6);
  }
  if ((esc === 'p' || esc === 'P') && source[pos + 2] === '{') {
    const close = source.indexOf('}', pos + 3);
    return close >= 0 ? close + 1 : source.length;
  }
  if (esc === 'k' && source[pos + 2] === '<') {
    const close = source.indexOf('>', pos + 3);
    return close >= 0 ? close + 1 : source.length;
  }
  if (esc >= '0' && esc <= '9') {
    let end = pos + 2;
    while (end < source.length && source[end]! >= '0' && source[end]! <= '9') end += 1;
    return end;
  }
  return pos + 2;
}

function skipCharClass(source: string, pos: number): number {
  let cur = pos + 1;
  while (cur < source.length) {
    if (source[cur] === '\\') cur += 2;
    else if (source[cur] === ']') return cur + 1;
    else cur += 1;
  }
  return source.length;
}

function skipGroup(source: string, pos: number): number {
  let depth = 1;
  let cur = pos + 1;
  while (cur < source.length && depth > 0) {
    const ch = source[cur]!;
    if (ch === '\\') cur += 2;
    else if (ch === '[') cur = skipCharClass(source, cur);
    else if (ch === '(') {
      depth += 1;
      cur += 1;
    } else if (ch === ')') {
      depth -= 1;
      cur += 1;
    } else {
      cur += 1;
    }
  }
  return cur;
}

/**
 * Extracts a sound disjunction-of-conjunctions of required ASCII literal substrings from `pattern`,
 * or null when any top-level branch has no safe literal of at least 3 chars (or uses Unicode folding).
 */
function extractLiteralClauses(pattern?: RegExp): LiteralPreFilter | null {
  if (!pattern || pattern.unicode || pattern.unicodeSets) return null;
  const { source, ignoreCase } = pattern;
  const rawBranches: string[][] = [[]];
  let current = '';
  const flush = (): void => {
    if (current.length >= MIN_NEEDLE_LENGTH) {
      rawBranches.at(-1)!.push(ignoreCase ? current.toLowerCase() : current);
    }
    current = '';
  };

  let pos = 0;
  while (pos < source.length) {
    const ch = source[pos]!;
    if (ch === '|') {
      flush();
      rawBranches.push([]);
      pos += 1;
      continue;
    }
    if (ch === '[' || ch === '(') {
      flush();
      const after = ch === '[' ? skipCharClass(source, pos) : skipGroup(source, pos);
      const quant = readQuantifier(source, after);
      pos = quant ? quant.end : after;
      continue;
    }
    let literal: string | null = null;
    let nextPos = pos + 1;
    if (ch === '\\') {
      const esc = source[pos + 1];
      if (!esc || NON_LITERAL_ESCAPES.has(esc) || (esc >= '0' && esc <= '9')) {
        flush();
        const after = skipEscape(source, pos);
        const quant = readQuantifier(source, after);
        pos = quant ? quant.end : after;
        continue;
      }
      if (SAFE_LITERAL_CHAR.test(esc)) literal = esc;
      nextPos = pos + 2;
    } else if (ch === '^' || ch === '$' || ch === '.') {
      flush();
      const quant = readQuantifier(source, nextPos);
      pos = quant ? quant.end : nextPos;
      continue;
    } else if (SAFE_LITERAL_CHAR.test(ch)) {
      literal = ch;
    }

    const quant = readQuantifier(source, nextPos);
    if (literal === null) {
      flush();
      pos = quant ? quant.end : nextPos;
      continue;
    }
    if (!quant) {
      current += literal;
      pos = nextPos;
    } else if (quant.min === 0) {
      flush();
      pos = quant.end;
    } else if (quant.min === 1 && quant.max === 1) {
      current += literal;
      pos = quant.end;
    } else {
      current += literal;
      flush();
      pos = quant.end;
    }
  }
  flush();

  const branches: CompiledNeedle[][] = [];
  for (const literals of rawBranches) {
    const sorted = [...new Set(literals)].toSorted((first, second) => second.length - first.length);
    const minimal: CompiledNeedle[] = [];
    for (const needle of sorted) {
      if (!minimal.some((longer) => longer.text.includes(needle))) {
        minimal.push({
          text: needle,
          buffer: Buffer.from(needle, 'utf8'),
          regex: ignoreCase ? new RegExp(escapeRegexLiteral(needle), 'i') : null,
        });
      }
    }
    if (!minimal.length) return null;
    branches.push(minimal);
  }
  return { ignoreCase, branches };
}

function lineMatchesPreFilter(line: string, filter: LiteralPreFilter): boolean {
  return filter.branches.some((branch) =>
    branch.every((needle) => (needle.regex ? needle.regex.test(line) : line.includes(needle.text))),
  );
}

/** Checks whether `rawBuf[0..length)` contains at least one of `needles`. */
function bufferMatchesAnyNeedle(
  rawBuf: Buffer,
  length: number,
  needles: readonly CompiledNeedle[],
  ignoreCase: boolean,
): boolean {
  if (ignoreCase) {
    // ASCII needles (`SAFE_LITERAL_CHAR`) match only bytes 0x20–0x7E, which never occur inside multi-byte UTF-8 sequences,
    // so `latin1` preserves exact byte boundaries while letting JSC's C++ regex engine scan without copying.
    const latin1 = rawBuf.toString('latin1', 0, length);
    for (const needle of needles) {
      if (needle.regex!.test(latin1)) return true;
    }
    return false;
  }
  const slice = rawBuf.subarray(0, length);
  for (const needle of needles) {
    if (slice.includes(needle.buffer)) return true;
  }
  return false;
}

/**
 * Streams a transcript in 256 KiB chunks in a single pass, skipping whole chunks whose bytes cannot match
 * any primary command needle while `keepAll()` is false. Preserves multi-chunk lines and chunk-boundary matches.
 */
function forEachCandidateLine(
  path: string,
  primary: Readonly<{ ignoreCase: boolean; needles: readonly CompiledNeedle[]; maxLen: number }> | null,
  keepAll: () => boolean,
  onLine: (line: string) => void,
): void {
  const descriptor = openSync(path, 'r');
  const chunk = Buffer.allocUnsafe(LINE_SCAN_CHUNK_BYTES);
  const overlap = primary ? Math.max(0, primary.maxLen - 1) : 0;
  let pending: Buffer[] = [];
  let pendingBytes = 0;
  let pendingMatched = false;
  let tailOverlap: Buffer | null = null;

  const emitSlice = (buf: Buffer, start: number, end: number): void => {
    const trimEnd = end > start && buf[end - 1] === 0x0d ? end - 1 : end;
    onLine(buf.toString('utf8', start, trimEnd));
  };

  const resetPending = (): void => {
    pending = [];
    pendingBytes = 0;
    pendingMatched = false;
    tailOverlap = null;
  };

  const pushPending = (start: number, end: number, matched: boolean): void => {
    const tail = Buffer.from(chunk.subarray(start, end));
    pending.push(tail);
    pendingBytes += tail.length;
    if (matched) pendingMatched = true;
    if (pendingMatched || overlap <= 0) return;
    const available = end - start;
    if (available >= overlap) {
      tailOverlap = Buffer.from(chunk.subarray(end - overlap, end));
    } else if (tailOverlap) {
      const combined = Buffer.concat([tailOverlap, chunk.subarray(start, end)]);
      tailOverlap = combined.length > overlap ? combined.subarray(combined.length - overlap) : combined;
    } else {
      tailOverlap = Buffer.from(chunk.subarray(start, end));
    }
  };

  const emitPendingWith = (start: number, end: number): void => {
    if (end > start) {
      pending.push(chunk.subarray(start, end));
      pendingBytes += end - start;
    }
    const combined = Buffer.concat(pending, pendingBytes);
    resetPending();
    emitSlice(combined, 0, combined.length);
  };

  const processLinesFrom = (startPos: number, bytesRead: number, matchedChunk: boolean): void => {
    let start = startPos;
    while (start < bytesRead) {
      const newline = chunk.indexOf(0x0a, start);
      if (newline < 0 || newline >= bytesRead) {
        pushPending(start, bytesRead, matchedChunk || keepAll());
        break;
      }
      if (pendingBytes > 0) emitPendingWith(start, newline);
      else emitSlice(chunk, start, newline);
      start = newline + 1;
    }
  };

  try {
    for (;;) {
      const bytesRead = readSync(descriptor, chunk, 0, LINE_SCAN_CHUNK_BYTES, null);
      if (bytesRead <= 0) break;
      if (!primary || keepAll() || bufferMatchesAnyNeedle(chunk, bytesRead, primary.needles, primary.ignoreCase)) {
        processLinesFrom(0, bytesRead, true);
        continue;
      }
      if (pendingBytes > 0 && !pendingMatched && overlap > 0 && tailOverlap) {
        const bridge = Buffer.concat([tailOverlap, chunk.subarray(0, Math.min(bytesRead, overlap))]);
        if (bufferMatchesAnyNeedle(bridge, bridge.length, primary.needles, primary.ignoreCase)) {
          pendingMatched = true;
        }
      }
      const firstNewline = chunk.indexOf(0x0a, 0);
      if (firstNewline < 0 || firstNewline >= bytesRead) {
        // Entire chunk lies inside one long line; defer decoding until a later chunk matches or a newline arrives.
        pushPending(0, bytesRead, false);
        continue;
      }
      if (pendingBytes > 0) {
        if (pendingMatched) emitPendingWith(0, firstNewline);
        else resetPending();
      }
      if (keepAll()) {
        processLinesFrom(firstNewline + 1, bytesRead, false);
        continue;
      }
      const lastNewline = chunk.lastIndexOf(0x0a, bytesRead - 1);
      if (lastNewline + 1 < bytesRead) pushPending(lastNewline + 1, bytesRead, false);
    }
    if (pendingBytes > 0 && (!primary || keepAll() || pendingMatched)) {
      emitPendingWith(0, 0);
    }
  } finally {
    closeSync(descriptor);
  }
}

/** Streams a file in chunks to verify an output pre-filter matches somewhere in the file when no command pre-filter is active. */
function fileMatchesPreFilter(path: string, filter: LiteralPreFilter): boolean {
  const needles: CompiledNeedle[] = [];
  const needleKeys = new Map<string, number>();
  let maxNeedleLen = 0;
  const branches = filter.branches.map((branch) =>
    branch.map((needle) => {
      let id = needleKeys.get(needle.text);
      if (id === undefined) {
        id = needles.length;
        needles.push(needle);
        needleKeys.set(needle.text, id);
        if (needle.buffer.length > maxNeedleLen) maxNeedleLen = needle.buffer.length;
      }
      return id;
    }),
  );

  const seen = new Uint8Array(needles.length);
  const overlap = Math.max(0, maxNeedleLen - 1);
  const rawBuf = Buffer.allocUnsafe(LINE_SCAN_CHUNK_BYTES + overlap);
  const descriptor = openSync(path, 'r');
  let carried = 0;
  try {
    for (;;) {
      const bytesRead = readSync(descriptor, rawBuf, carried, LINE_SCAN_CHUNK_BYTES, null);
      if (bytesRead <= 0) return false;
      const total = carried + bytesRead;
      const latin1 = filter.ignoreCase ? rawBuf.toString('latin1', 0, total) : '';
      const rawSlice = rawBuf.subarray(0, total);
      for (const branch of branches) {
        let branchMatched = true;
        for (const id of branch) {
          if (!seen[id]) {
            const needle = needles[id]!;
            const hit = needle.regex ? needle.regex.test(latin1) : rawSlice.includes(needle.buffer);
            if (hit) seen[id] = 1;
            else branchMatched = false;
          }
        }
        if (branchMatched) return true;
      }
      if (overlap > 0 && total >= overlap) {
        rawBuf.copy(rawBuf, 0, total - overlap, total);
        carried = overlap;
      } else {
        carried = total;
      }
    }
  } finally {
    closeSync(descriptor);
  }
}

type AgCall = Readonly<{ tool: string; command: string; startedAt: string | null }>;
type AgBatchSync = Readonly<{
  call?: AgCall;
  createdAtMs: number;
  completedAtMs: number;
  completedAtIso: string | null;
  body: string;
  exitCode: number | null;
  canceled: boolean;
  error?: string;
}>;
type AgBatchBg = Readonly<{ id: string; call?: AgCall; desc: string; createdAtMs: number }>;

function antigravityExitCode(body: string, rowExitCode?: unknown, parseBody = true): number | null {
  if (typeof rowExitCode === 'number' && Number.isFinite(rowExitCode)) return rowExitCode;
  if (!parseBody) return null;
  const preamble = body.split(/\r?\nCommand output:\s*(?:\r?\n|$)/)[0] ?? body;
  const match = AG_EXIT_CODE.exec(preamble);
  return match ? Number(match[1]) : null;
}

/**
 * Pairs Antigravity `PLANNER_RESPONSE` tool calls with their FIFO `GENERIC` responses and `SYSTEM_MESSAGE`
 * background completions. Measures sync calls from the batch's latest `Created At` (to exclude sibling
 * token-streaming time) and prefers reported `Duration:` over wall-clock delta for background jobs.
 */
export function createAntigravityTracker(onDone: (done: AntigravityCallDone) => void): AntigravityTracker {
  const queue: AgCall[] = [];
  const batchSync: AgBatchSync[] = [];
  const batchBg: AgBatchBg[] = [];
  const bgTasks = new Map<string, AgCall>();
  let batchMaxCreatedMs = Number.NEGATIVE_INFINITY;

  const flushBatch = (): void => {
    if (!batchSync.length && !batchBg.length) {
      batchMaxCreatedMs = Number.NEGATIVE_INFINITY;
      return;
    }
    const batchStartMs = Number.isFinite(batchMaxCreatedMs) ? batchMaxCreatedMs : Number.NaN;
    for (const item of batchSync) {
      const startMs =
        Number.isFinite(batchStartMs) && item.completedAtMs >= batchStartMs ? batchStartMs : item.createdAtMs;
      const hasTiming =
        Number.isFinite(startMs) && Number.isFinite(item.completedAtMs) && item.completedAtMs >= startMs;
      onDone({
        tool: item.call?.tool ?? 'tool',
        command: item.call?.command ?? '',
        startedAt: Number.isFinite(startMs) ? new Date(startMs).toISOString() : (item.call?.startedAt ?? null),
        endedAt: item.completedAtIso,
        seconds: hasTiming ? (item.completedAtMs - startMs) / 1000 : null,
        background: false,
        output: item.body,
        exitCode: item.exitCode,
        canceled: item.canceled,
        ...(item.error ? { error: item.error } : {}),
      });
    }
    for (const item of batchBg) {
      const startMs = Number.isFinite(batchStartMs) ? batchStartMs : item.createdAtMs;
      bgTasks.set(item.id, {
        tool: item.call?.tool || 'run_command',
        command: item.call?.command || item.desc,
        startedAt: Number.isFinite(startMs) ? new Date(startMs).toISOString() : (item.call?.startedAt ?? null),
      });
    }
    batchSync.length = 0;
    batchBg.length = 0;
    batchMaxCreatedMs = Number.NEGATIVE_INFINITY;
  };

  return {
    isOpen: () => queue.length > 0 || batchSync.length > 0 || batchBg.length > 0 || bgTasks.size > 0,
    onRow(row) {
      const rowType = typeof row.type === 'string' ? row.type : '';
      if (rowType !== 'GENERIC') flushBatch();
      if (rowType === 'PLANNER_RESPONSE') {
        queue.length = 0;
        const stamp = rowTimestamp(row);
        for (const call of extractToolCalls(row)) {
          queue.push({ tool: call.tool, command: shellCommandOf(call.args) ?? '', startedAt: stamp });
        }
        return;
      }
      if (rowType === 'GENERIC') {
        const rawContent = typeof row.content === 'string' ? row.content : '';
        const status = typeof row.status === 'string' ? row.status : '';
        const rowError = typeof row.error === 'string' ? row.error.trim() : '';
        if (!rawContent && status !== 'ERROR' && status !== 'CANCELED' && !rowError) return;
        const call = queue.shift();
        const stamp = rowTimestamp(row);
        const createdText = AG_CREATED_AT.exec(rawContent)?.[1]?.trim();
        const createdAtMs = createdText ? Date.parse(createdText) : stamp ? Date.parse(stamp) : Number.NaN;
        if (Number.isFinite(createdAtMs) && createdAtMs > batchMaxCreatedMs) batchMaxCreatedMs = createdAtMs;
        const body = rawContent.replace(AG_HEADER, '');
        const bgTaskId = AG_BG_TASK.exec(body)?.[1];
        if (bgTaskId) {
          const desc = AG_TASK_DESC.exec(body)?.[1]?.trim() ?? '';
          batchBg.push({ id: bgTaskId, call, desc, createdAtMs });
          return;
        }
        const completedText = AG_COMPLETED_AT.exec(rawContent)?.[1]?.trim() ?? null;
        const completedAtMs = completedText ? Date.parse(completedText) : Number.NaN;
        const exitCode = antigravityExitCode(body, row.exit_code, !call || Boolean(call.command));
        const canceled = status === 'CANCELED';
        const error = rowError || (status === 'ERROR' ? body.trim() || 'error' : undefined);
        if (Number.isFinite(createdAtMs) && Number.isFinite(completedAtMs)) {
          batchSync.push({
            call,
            createdAtMs,
            completedAtMs,
            completedAtIso: completedText,
            body,
            exitCode,
            canceled,
            ...(error ? { error } : {}),
          });
        } else if (call || canceled || error) {
          batchSync.push({
            call,
            createdAtMs,
            completedAtMs: Number.NaN,
            completedAtIso: completedText ?? stamp,
            body,
            exitCode,
            canceled,
            ...(error ? { error } : {}),
          });
        }
        return;
      }
      if (rowType === 'SYSTEM_MESSAGE') {
        if (typeof row.content !== 'string' || bgTasks.size === 0) return;
        const sender = AG_SYS_SENDER.exec(row.content)?.[1];
        const tracked = sender ? bgTasks.get(sender) : undefined;
        const doneMatch = tracked ? AG_SYS_DONE.exec(row.content) : null;
        if (!tracked || !doneMatch) return;
        bgTasks.delete(sender!);
        const canceled = doneMatch[1] === 'was canceled';
        const body = row.content.slice(doneMatch.index + doneMatch[0].length);
        const endIso = AG_SYS_TIME.exec(row.content)?.[1] ?? rowTimestamp(row);
        const durMatch = AG_DURATION.exec(body);
        const seconds = durMatch
          ? Number(durMatch[1] ?? 0) * 3600 + Number(durMatch[2] ?? 0) * 60 + Number(durMatch[3])
          : secondsBetween(tracked.startedAt, endIso);
        onDone({
          tool: tracked.tool,
          command: tracked.command,
          startedAt: tracked.startedAt,
          endedAt: endIso,
          seconds,
          background: true,
          output: body,
          exitCode: canceled ? null : antigravityExitCode(body),
          canceled,
        });
      }
    },
    finish() {
      flushBatch();
      for (const tracked of bgTasks.values()) {
        onDone({
          tool: tracked.tool,
          command: tracked.command,
          startedAt: tracked.startedAt,
          endedAt: null,
          seconds: null,
          background: true,
          output: '',
          exitCode: null,
          canceled: false,
        });
      }
      bgTasks.clear();
      for (const call of queue) {
        onDone({
          tool: call.tool,
          command: call.command,
          startedAt: call.startedAt,
          endedAt: null,
          seconds: null,
          background: false,
          output: '',
          exitCode: null,
          canceled: false,
        });
      }
      queue.length = 0;
    },
  };
}

type PendingCall = Readonly<{ startedAt: string | null; command: string }>;
type PendingBackground = Readonly<{ call: PendingCall; startedAt: string | null; prefixOutput: string }>;

/** Extracts structured Claude `toolUseResult` background task info when present, or falls back to anchored launch phrases when `toolUseResult` is absent. */
function detectClaudeBackground(
  row: Record<string, unknown>,
  resultOutput: string,
  resultCount: number,
): Readonly<{ taskId: string; prefixOutput: string }> | null {
  const toolUseResult = row.toolUseResult;
  if (toolUseResult && typeof toolUseResult === 'object' && !Array.isArray(toolUseResult)) {
    const record = toolUseResult as Record<string, unknown>;
    if (typeof record.backgroundTaskId === 'string' && record.backgroundTaskId && resultCount === 1) {
      const prefixOutput = [record.stdout, record.stderr]
        .filter((part): part is string => typeof part === 'string' && part.length > 0)
        .join('\n')
        .trimEnd();
      return { taskId: record.backgroundTaskId, prefixOutput };
    }
    return null;
  }
  if (toolUseResult !== undefined) return null;
  const launchMatch = CLAUDE_BG_LAUNCH.exec(resultOutput);
  if (!launchMatch) return null;
  return { taskId: launchMatch[1]!, prefixOutput: resultOutput.slice(0, launchMatch.index).trimEnd() };
}

/**
 * Streams one transcript file and invokes `onRun` for every shell invocation matching `filter` across
 * Claude Code, Antigravity, and Codex, including completed and unfinished background jobs.
 */
export async function forEachShellRun(
  path: string,
  onRun: (run: ShellRun) => void,
  filter: ShellRunFilter = {},
): Promise<void> {
  const commandFilter = extractLiteralClauses(filter.commandPattern);
  const outputFilter = extractLiteralClauses(filter.outputPattern);
  if (!commandFilter && outputFilter && !fileMatchesPreFilter(path, outputFilter)) return;

  const primaryCommand = commandFilter
    ? {
        ignoreCase: commandFilter.ignoreCase,
        needles: commandFilter.branches.map((branch) => branch[0]!),
        maxLen: Math.max(...commandFilter.branches.map((branch) => branch[0]!.buffer.length)),
      }
    : null;

  const pending = new Map<string, PendingCall>();
  const claudeBg = new Map<string, PendingBackground>();

  const emit = (run: ShellRun): void => {
    if (filter.commandPattern && !filter.commandPattern.test(run.command)) return;
    if (filter.outputPattern && !filter.outputPattern.test(run.output)) return;
    onRun(run);
  };

  const agTracker = createAntigravityTracker(({ tool, startedAt, endedAt, seconds, background, command, output }) => {
    if (isShellTool(tool)) emit({ startedAt, endedAt, seconds, background, command, output });
  });

  const keepAll = (): boolean => pending.size > 0 || agTracker.isOpen() || claudeBg.size > 0;

  forEachCandidateLine(path, primaryCommand, keepAll, (line) => {
    if (!line.trim()) return;
    const agOpen = agTracker.isOpen();
    const hasOpenState = pending.size > 0 || agOpen || claudeBg.size > 0;
    if (!hasOpenState) {
      if (commandFilter && !lineMatchesPreFilter(line, commandFilter)) return;
      if (!SHELL_LINE_MARKER.test(line)) return;
    } else {
      const isAgBoundary = agOpen && AG_BOUNDARY_MARKER.test(line);
      if (!isAgBoundary && !RESULT_LINE_MARKER.test(line)) {
        if (commandFilter && !lineMatchesPreFilter(line, commandFilter)) return;
        if (!SHELL_LINE_MARKER.test(line)) return;
      } else if (
        outputFilter &&
        !agOpen &&
        claudeBg.size === 0 &&
        !lineMatchesPreFilter(line, outputFilter) &&
        !line.toLowerCase().includes('background') &&
        !SHELL_LINE_MARKER.test(line)
      ) {
        return;
      }
    }

    let row: Record<string, unknown>;
    try {
      row = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }
    const stamp = rowTimestamp(row);
    const rowType = typeof row.type === 'string' ? row.type : '';
    if (AG_ROW_TYPES.has(rowType)) {
      agTracker.onRow(row);
      return;
    }

    // Claude Code background completion (`<task-notification>` in queue-operation or user row).
    if (
      claudeBg.size > 0 &&
      (rowType === 'queue-operation' || rowType === 'user') &&
      line.includes('task-notification')
    ) {
      const notifText =
        typeof row.content === 'string'
          ? row.content
          : textFromContent((row.message as { content?: unknown } | undefined)?.content);
      const taskId = CLAUDE_TASK_ID.exec(notifText)?.[1];
      const tracked = taskId ? claudeBg.get(taskId) : undefined;
      if (tracked) {
        claudeBg.delete(taskId!);
        const resultBody = CLAUDE_RESULT_TAG.exec(notifText)?.[1]?.trim() ?? '';
        const output = [tracked.prefixOutput, resultBody].filter(Boolean).join('\n');
        emit({
          startedAt: tracked.startedAt,
          endedAt: stamp,
          seconds: secondsBetween(tracked.startedAt, stamp),
          background: true,
          command: tracked.call.command,
          output,
        });
      }
    }

    // Claude Code and Codex shell tool calls.
    for (const call of extractToolCalls(row)) {
      if (!call.id || !isShellTool(call.tool)) continue;
      const command = shellCommandOf(call.args) ?? '';
      if (!filter.commandPattern || filter.commandPattern.test(command)) {
        pending.set(call.id, { startedAt: stamp, command });
      }
    }

    // Paired tool results for Claude Code and Codex.
    const pairedResults = extractPairedResults(row);
    for (const result of pairedResults) {
      const call = pending.get(result.callId);
      if (!call) continue;
      pending.delete(result.callId);
      const bgInfo = rowType === 'user' ? detectClaudeBackground(row, result.output, pairedResults.length) : null;
      if (bgInfo) {
        claudeBg.set(bgInfo.taskId, {
          call,
          startedAt: call.startedAt,
          prefixOutput: bgInfo.prefixOutput,
        });
        continue;
      }
      emit({
        startedAt: call.startedAt,
        endedAt: stamp,
        seconds: secondsBetween(call.startedAt, stamp),
        background: false,
        command: call.command,
        output: result.output,
      });
    }
  });

  agTracker.finish();
  for (const tracked of claudeBg.values()) {
    emit({
      startedAt: tracked.startedAt,
      endedAt: null,
      seconds: null,
      background: true,
      command: tracked.call.command,
      output: tracked.prefixOutput,
    });
  }
  for (const call of pending.values()) {
    emit({
      startedAt: call.startedAt,
      endedAt: null,
      seconds: null,
      background: false,
      command: call.command,
      output: '',
    });
  }
}
