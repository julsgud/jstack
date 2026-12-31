import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { extractAnswer, readThread, saveReports, withoutHome } from '../../skills/read-thread/scripts/thread.ts';
import { findTranscript } from '../../skills/read-thread/scripts/transcripts.ts';

const row = (type, content) => ({ type, timestamp: '2026-12-23T16:51:23.450Z', message: { content } });
const sentMeanwhile = (prompt) => ({
  type: 'attachment',
  timestamp: '2026-12-23T16:51:55.483Z',
  attachment: { type: 'queued_command', prompt, timestamp: '2026-12-23T16:51:23.450Z' },
});
const report = (title, body) =>
  `Delegated task node:delegated-task:command%3A1 (${title}) in child thread thread:delegated-task:command%3A1 [completed]:\n${body}\n`;
const typed = (command) => row('assistant', [{ type: 'tool_use', id: command, name: 'Bash', input: { command } }]);
const read = (...rows) => readThread(rows.map((line) => JSON.stringify(line)).join('\n'), 60);
const linesWith = ({ lines }, word) => lines.filter((line) => line.includes(word));

test('what the owner says while the agent works is in the timeline', () => {
  expect(linesWith(read(row('user', 'Draw the shop'), sentMeanwhile('Look at the refs')), 'OWNER')).toHaveLength(2);
});
test("reports are not the owner's words, and two that came in one message are two", () => {
  const thread = read(
    sentMeanwhile(
      report('Grok review of #496', 'Verdict: APPROVE, /Users/someone/Developer/app/AGENTS.md:5') +
        report('Neon review of #496', 'Verdict: CHANGES'),
    ),
  );
  expect(linesWith(thread, 'OWNER')).toEqual([]);
  const folder = mkdtempSync(join(tmpdir(), 'reports-'));
  const saved = saveReports(folder, thread.reports).map((path) => [basename(path), readFileSync(path, 'utf8')]);
  rmSync(folder, { recursive: true });
  expect(saved).toEqual([
    ['01-grok-review-of-496.md', 'Verdict: APPROVE, AGENTS.md:5\n'],
    ['02-neon-review-of-496.md', 'Verdict: CHANGES\n'],
  ]);
});
test('a report whose task T3 Code names in quotes is one too, with or without its thread', () => {
  const thread = read(
    row(
      'user',
      'Delegated task "Review of #921 (Grok)" [completed] in child thread thread:delegated-task:command%3A1 (…2ab9):\nVERDICT: CHANGES, for "the "sold" half"\n' +
        'Delegated task "Send the board" [completed] (…42bb): Both are there.',
    ),
  );
  expect(linesWith(thread, 'OWNER')).toEqual([]);
  expect(thread.reports).toEqual([
    { title: 'Review of #921 (Grok)', text: 'VERDICT: CHANGES, for "the "sold" half"\n' },
    { title: 'Send the board', text: 'Both are there.' },
  ]);
  const asked = read(row('user', 'Delegated task lists are too long, shorten them'));
  expect(linesWith(asked, 'OWNER')).toHaveLength(1);
});
test("a report is saved without this machine's paths, which name its owner", () => {
  const checkout = '/Users/someone/.t3/worktrees/app/town-old-machines-5f4c';
  expect(withoutHome(`[card.ts](${checkout}/src/art/card.ts:211) and \`${checkout}/tools/ci.ts\``)).toBe(
    '[card.ts](src/art/card.ts:211) and `tools/ci.ts`',
  );
  expect(
    withoutHome(
      '/Users/someone/Developer/app/AGENTS.md:5, /private/tmp/claude-501/-Users-someone-x/70a2/scratchpad/code.txt, /Users/someone/.claude/skills/retro',
    ),
  ).toBe('AGENTS.md:5, code.txt, ~/.claude/skills/retro');
});
test("the harness's own notices are left out", () => {
  expect(
    linesWith(
      read(row('user', '[Request interrupted by user]'), sentMeanwhile('<task-notification>done</task-notification>')),
      'OWNER',
    ),
  ).toEqual([]);
  const summary = {
    ...row(
      'user',
      '<artifact-content-authored-by-others/>\nThis session is being continued from a previous conversation',
    ),
    isCompactSummary: true,
  };
  const compact = row('user', '<command-name>/compact</command-name>\n<command-message>compact</command-message>'),
    said = row('user', '<local-command-stdout>Compacted </local-command-stdout>');
  const skill = row(
    'user',
    '<command-message>paint-object</command-message>\n<command-name>/paint-object</command-name>\n<command-args>a bench</command-args>',
  );
  expect(linesWith(read(summary, compact, said, skill, row('user', 'perf!')), 'OWNER')).toEqual([
    expect.stringContaining('a bench'),
    expect.stringContaining('perf!'),
  ]);
});
test('a script run again from a scratch folder is counted, and one of the repo is not', () => {
  const thread = read(
    typed('bun $S/play.ts 1'),
    typed('cd x; bun /private/tmp/claude-501/scratchpad/play.ts 2'),
    typed('bun tools/bake-art.ts'),
    typed('bun tools/bake-art.ts --check'),
  );
  expect(linesWith(thread, 'times from a scratch folder')).toEqual(['  run 2 times from a scratch folder: play.ts']);
});
test('commands that slept until something else was done are counted, and a moment to start is not', () => {
  const ran = (command, seconds) => [
    { ...typed(command), timestamp: '2026-12-26T01:00:00.000Z' },
    {
      ...row('user', [{ type: 'tool_result', tool_use_id: command }]),
      timestamp: new Date(Date.parse('2026-12-26T01:00:00.000Z') + seconds * 1000).toISOString(),
    },
  ];
  const thread = read(
    ...ran('for i in 1 2 3; do grep -q done log && break; sleep 5; done', 100),
    ...ran('sleep 45; cat log', 50),
    ...ran('bun dev & sleep 1; curl localhost', 2),
    ...ran('bun run ci', 300),
  );
  expect(linesWith(thread, 'Slept and looked again')).toEqual([expect.stringContaining('2 times, 3 min')]);
  expect(linesWith(read(...ran('bun run ci', 300)), 'Slept')).toEqual([]);
});
test('calls that ran side by side are one wait, with each of them named', () => {
  const call = (id, command) => ({
    ...typed(command),
    timestamp: '2026-12-26T01:00:00.000Z',
    message: { id: 'one message', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] },
  });
  const ended = (id) => ({
    ...row('user', [{ type: 'tool_result', tool_use_id: id }]),
    timestamp: '2026-12-26T01:04:41.000Z',
  });
  const thread = read(call('a', 'grep -n kitties src'), call('b', 'bun test src'), ended('a'), ended('b'));
  expect(linesWith(thread, 'waited 281 s')).toEqual([
    expect.stringMatching(/grep -n kitties src\n +and beside it: Bash bun test src$/),
  ]);
});
test('a command that failed is in the timeline with why, and so is a job in the background, but not one that passed', () => {
  const ended = (command, content, is_error) => [
    typed(command),
    row('user', [{ type: 'tool_result', tool_use_id: command, content, is_error }]),
  ];
  const thread = read(
    ...ended(
      'bun run shot -- a.png',
      'Exit code 1\n39 | throw new Error(\nerror: stock-door: no such place',
      true,
    ),
    ...ended('ls', [{ type: 'text', text: 'no error here' }], false),
    sentMeanwhile(
      '<task-notification>\n<status>failed</status>\n<summary>Background command "Land it" failed with exit code 1</summary>\n</task-notification>',
    ),
    sentMeanwhile(
      '<task-notification>\n<status>completed</status>\n<summary>Background command "Check it" completed</summary>\n</task-notification>',
    ),
  );
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(/shot.*: error: stock-door: no such place$/),
    expect.stringContaining('"Land it" failed with exit code 1'),
  ]);
});
test('tests that failed behind a pipe are in the timeline with their number and the first of them, and a file that speaks of failing tests is not', () => {
  const failed = (command, content) =>
    linesWith(
      read(typed(command), row('user', [{ type: 'tool_result', tool_use_id: command, content, is_error: false }])),
      'failed',
    );
  const printed =
    '(fail) the cart holds 18 cans [1.83ms]\n(fail) the bag is full [0.90ms]\n 51 pass\n 2 fail\nRan 53 tests across 4 files. [2.00s]';
  expect(failed('bun test src/town 2>&1 | tail -20', printed)).toEqual([
    expect.stringMatching(/failed behind a pipe.*: 2 tests failed, first: the cart holds 18 cans$/),
  ]);
  expect(failed("bun test src/town | grep '^(fail)'", '(fail) the bag is full [0.90ms]')).toEqual([
    expect.stringMatching(/: 1 test failed, first: the bag is full$/),
  ]);
  expect(
    failed(
      'bun test src/shop > a.txt & bun test src/town > b.txt & wait; tail -3 a.txt b.txt',
      ' 9 pass\n 1 fail\n 8 pass\n 2 fail',
    ),
  ).toEqual([expect.stringMatching(/: 3 tests failed$/)]);
  expect(failed('bun test src/town | tail -3', ' 53 pass\n 0 fail')).toEqual([]);
  expect(failed('cat notes.md', printed)).toEqual([]);
});
test('why a command failed is what the program said of it, not a passing count or a word in a text', () => {
  const failed = (command, content, is_error = true) =>
    linesWith(
      read(typed(command), row('user', [{ type: 'tool_result', tool_use_id: command, content, is_error }])),
      'failed',
    );
  expect(
    failed(
      'tail tests.log; ls town.png',
      'Exit code 1\n 143 pass\n 0 fail\n---\nls: town.png: No such file or directory',
    ),
  ).toEqual([expect.stringMatching(/: ls: town\.png: No such file or directory$/)]);
  expect(failed('timeout 9 bun test', 'Exit code 127\nmust be quick\n(eval):1: command not found: timeout')).toEqual([
    expect.stringMatching(/command not found: timeout$/),
  ]);
  expect(
    failed(
      'bun run shot 2>&1 | tail -3',
      'stopped: --hours are from 9 to 18.8\nerror: script "shot" exited with code 1',
      false,
    ),
  ).toEqual([expect.stringMatching(/failed behind a pipe.*: stopped: --hours are from 9 to 18\.8$/)]);
  expect(
    failed('bun run shot | tail -2; ls', 'error: script "shot" exited with code 1\nout.png', false),
  ).toEqual([expect.stringMatching(/: error: script "shot" exited with code 1$/)]);
  expect(failed('grep -c error log', 'error: 3', false)).toEqual([]);
});
test('a line that five typed scripts share is counted', () => {
  const thread = read(
    ...[1, 2, 3, 4, 5].map((number) =>
      typed(`python3 - <<'E'\nfrom PIL import Image\nprint(${number}, "this one is different")\nE`),
    ),
  );
  expect(linesWith(thread, 'in 5 of them')).toEqual(['  in 5 of them: from PIL import Image']);
});

test('reads Antigravity transcript rows: owner prompt, peer/delegate separation, typed scripts, and slow waits', () => {
  const antigravityRows = [
    {
      step_index: 0,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      created_at: '2026-12-24T08:01:21Z',
      content:
        '<USER_REQUEST>\n<t3_code_instructions>\nBoilerplate\n</t3_code_instructions>\n\n<user_request>\nSpeed up lint and CI by 10x\n</user_request><runtime_info>info</runtime_info>\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\ntime\n</ADDITIONAL_METADATA>',
    },
    {
      step_index: 1,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-24T08:01:25Z',
      tool_calls: [{ name: 'run_command', args: { CommandLine: JSON.stringify("bun -e 'console.log(1)'") } }],
    },
    {
      step_index: 2,
      source: 'MODEL',
      type: 'GENERIC',
      created_at: '2026-12-24T08:01:26Z',
      content:
        'Created At: 2026-12-24T08:01:25Z\nTool is running as a background task with task id: sess-1/task-2\nTask Description: bun -e console.log(1)',
    },
    {
      step_index: 3,
      source: 'SYSTEM',
      type: 'SYSTEM_MESSAGE',
      created_at: '2026-12-24T08:03:00Z',
      content:
        '<SYSTEM_MESSAGE>\n[Message] timestamp=2026-12-24T08:03:00Z sender=sess-1/task-2 priority=MESSAGE_PRIORITY_HIGH content=Task id "sess-1/task-2" finished with result:\nok',
    },
    {
      step_index: 4,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-24T08:03:05Z',
      content: 'Measured the baseline.',
    },
    {
      step_index: 5,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      created_at: '2026-12-24T08:04:00Z',
      content: `<USER_REQUEST>\n${report('PR 1: Swap tsgolint for tsrs', 'Merged PR #524')}</USER_REQUEST>`,
    },
    {
      step_index: 6,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      created_at: '2026-12-24T08:04:10Z',
      content:
        '<USER_REQUEST>\n[T3 Code: the agent in T3 thread "abc" sent this message, not the user.]\n\nCI minutes are up.\n</USER_REQUEST>',
    },
    {
      step_index: 7,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      created_at: '2026-12-24T08:07:10Z',
      content: `<USER_REQUEST>\n[T3 Code: scheduled task "scheduled-task:coord" sent this prompt, not the user typing in this chat.]\n\n${'Coordinator check step. '.repeat(20)}\n</USER_REQUEST>`,
    },
  ];
  const thread = read(...antigravityRows);
  expect(linesWith(thread, 'OWNER')).toHaveLength(1);
  expect(linesWith(thread, 'OWNER')[0]).toContain('Speed up lint and CI by 10x');
  expect(linesWith(thread, 'OWNER')[0]).not.toContain('Boilerplate');
  expect(linesWith(thread, 'typed script')).toHaveLength(1);
  expect(linesWith(thread, 'waited 95 s')).toHaveLength(1);
  expect(linesWith(thread, 'answer: Measured the baseline.')).toHaveLength(1);
  expect(linesWith(thread, 'another agent, not the owner')).toHaveLength(1);
  const scheduled = linesWith(thread, 'a scheduled task, not the owner');
  expect(scheduled).toHaveLength(1);
  const snippet = scheduled[0].split('a scheduled task, not the owner: ')[1];
  expect(snippet.endsWith('…')).toBe(true);
  expect(snippet.length).toBe(241);
  expect(thread.reports).toEqual([{ title: 'PR 1: Swap tsgolint for tsrs', text: 'Merged PR #524' }]);
});

test('scheduled task prompts in Claude Code rows are not OWNER and stay intact when short', () => {
  const shortPrompt =
    '[T3 Code: scheduled task "nightly" sent this prompt, not the user typing in this chat.] Check main.';
  const thread = read(row('user', shortPrompt));
  expect(linesWith(thread, 'OWNER')).toEqual([]);
  const scheduled = linesWith(thread, 'a scheduled task, not the owner');
  expect(scheduled).toHaveLength(1);
  expect(scheduled[0]).toContain(shortPrompt);
  expect(scheduled[0].endsWith('…')).toBe(false);
});

test('launched-thread completion notices are not labeled OWNER in Claude Code or Antigravity timelines', () => {
  const notice =
    'The thread you launched, [Speed up bun run playtest](t3-thread://v2/env-1/mcp:84725fb3), ended: completed. Read it with t3_thread_read threadId mcp:84725fb3.';
  const agNotice = {
    step_index: 0,
    source: 'USER_EXPLICIT',
    type: 'USER_INPUT',
    created_at: '2026-12-29T09:23:40Z',
    content: `<USER_REQUEST>\n${notice}\n</USER_REQUEST>`,
  };
  const thread = read(row('user', notice), agNotice, row('user', 'whats next'));
  expect(linesWith(thread, 'OWNER')).toEqual([expect.stringContaining('whats next')]);
  const launched = linesWith(thread, 'a launched thread, not the owner');
  expect(launched).toHaveLength(2);
  expect(launched[0]).toContain('Speed up bun run playtest');
  expect(launched[1]).toContain('mcp:84725fb3');
});

test('truncated Antigravity USER_INPUT rows never leak t3_code_instructions as OWNER', () => {
  const truncatedMidBoilerplate = {
    step_index: 0,
    source: 'USER_EXPLICIT',
    type: 'USER_INPUT',
    created_at: '2026-12-25T23:46:00Z',
    content: '<USER_REQUEST>\n<t3_code_instructions>\n## T3 Code interaction mode: Default\nLong boilerplate cut off',
    truncated_fields: ['content'],
  };
  const truncatedMidRequest = {
    step_index: 1,
    source: 'USER_EXPLICIT',
    type: 'USER_INPUT',
    created_at: '2026-12-25T23:47:00Z',
    content:
      '<USER_REQUEST>\n<t3_code_instructions>\nBoilerplate\n</t3_code_instructions>\n\n<user_request>\n[T3 Code: the agent in T3 thread "coord" sent this message, not the user.]\n\nWave 1B brief cut off before closing tag',
    truncated_fields: ['content'],
  };
  const plainTextRow = {
    step_index: 2,
    source: 'USER_EXPLICIT',
    type: 'USER_INPUT',
    created_at: '2026-12-25T23:48:00Z',
    content: '<t3_code_instructions>\nBoilerplate\n</t3_code_instructions>\nPlain follow-up without XML wrapper',
  };
  const thread = read(truncatedMidBoilerplate, truncatedMidRequest, plainTextRow);
  expect(linesWith(thread, 'OWNER')).toEqual([expect.stringContaining('Plain follow-up without XML wrapper')]);
  expect(linesWith(thread, 't3_code_instructions')).toEqual([]);
  const peer = linesWith(thread, 'another agent, not the owner');
  expect(peer).toHaveLength(1);
  expect(peer[0]).toContain('Wave 1B brief cut off before closing tag');
});

test('findTranscript discovers direct paths, Claude Code sessions, and Antigravity sessions', () => {
  const fakeHome = mkdtempSync(join(tmpdir(), 'thread-home-'));
  try {
    const claudeFile = join(fakeHome, '.claude', 'projects', '-Users-test-app', 'claude-sess.jsonl');
    const antigravityDir = join(
      fakeHome,
      '.t3',
      'userdata',
      'providers',
      'antigravity',
      'profile-hash',
      'antigravity-acp',
      'brain',
      'ag-sess',
      '.system_generated',
      'logs',
    );
    const antigravityFile = join(antigravityDir, 'transcript.jsonl');
    const antigravityFull = join(antigravityDir, 'transcript_full.jsonl');
    mkdirSync(join(fakeHome, '.claude', 'projects', '-Users-test-app'), { recursive: true });
    mkdirSync(antigravityDir, { recursive: true });
    writeFileSync(claudeFile, '');
    writeFileSync(antigravityFile, '');
    writeFileSync(antigravityFull, '');

    expect(findTranscript(claudeFile, fakeHome)).toBe(claudeFile);
    expect(findTranscript('claude-sess', fakeHome)).toBe(claudeFile);
    expect(findTranscript('ag-sess', fakeHome)).toBe(antigravityFile);
    expect(findTranscript('ag-sess', fakeHome, { preferFull: true })).toBe(antigravityFull);
    expect(findTranscript(antigravityFile, fakeHome, { preferFull: true })).toBe(antigravityFull);
    expect(findTranscript('missing-sess', fakeHome)).toBeUndefined();
  } finally {
    rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('context handoffs are not OWNER and parallel Antigravity batch streaming is not a slow tool wait', () => {
  const handoffBody = `Context handoff (full_thread_summary):\nProvider context handoff. Thread: d479e383. ${'Historical item. '.repeat(30)}`;
  const rows = [
    {
      step_index: 0,
      type: 'USER_INPUT',
      created_at: '2026-12-26T20:12:57Z',
      content: `<USER_REQUEST>\n<user_request>\n${handoffBody}\n</user_request>\n</USER_REQUEST>`,
    },
    {
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-26T20:20:32Z',
      tool_calls: [
        { name: 'update_steps', args: {} },
        { name: 'write_file', args: {} },
      ],
    },
    {
      step_index: 2,
      type: 'GENERIC',
      created_at: '2026-12-26T20:20:43Z',
      content: 'Created At: 2026-12-26T20:20:43Z\nCompleted At: 2026-12-26T20:22:04Z\nOK',
    },
    {
      step_index: 3,
      type: 'GENERIC',
      created_at: '2026-12-26T20:22:04Z',
      content: 'Created At: 2026-12-26T20:22:04Z\nCompleted At: 2026-12-26T20:22:05Z\nCreated file.',
    },
    {
      step_index: 4,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-26T20:22:05Z',
      tool_calls: [{ name: 'run_command', args: { CommandLine: JSON.stringify('sleep 25; cat log') } }],
    },
    {
      step_index: 5,
      type: 'GENERIC',
      created_at: '2026-12-26T20:22:06Z',
      content: 'Created At: 2026-12-26T20:22:06Z\nCompleted At: 2026-12-26T20:23:16Z\npass',
    },
    {
      step_index: 6,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-26T20:23:17Z',
      content: 'The wait finished.',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'OWNER')).toEqual([]);
  const handoff = linesWith(thread, 'a context handoff, not the owner');
  expect(handoff).toHaveLength(1);
  expect(handoff[0].split('a context handoff, not the owner: ')[1].length).toBe(241);
  expect(linesWith(thread, 'waited 81 s')).toEqual([]);
  const waitIndex = thread.lines.findIndex((line) => line.includes('waited 70 s: run_command sleep 25; cat log'));
  const answerIndex = thread.lines.findIndex((line) => line.includes('answer: The wait finished.'));
  expect(waitIndex).toBeGreaterThanOrEqual(0);
  expect(answerIndex).toBeGreaterThan(waitIndex);
  expect(linesWith(thread, 'Slept and looked again 1 times')).toHaveLength(1);
});

test('extractAnswer returns an Antigravity subagent send_message payload or final reply without home paths', () => {
  const subagent = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-26T20:07:30Z',
      tool_calls: [
        {
          name: 'send_message',
          args: {
            Recipient: '"parent"',
            Message: JSON.stringify('# Research\n\nChecked `/Users/someone/Developer/app/src/shop/day.ts`.'),
          },
        },
        { name: 'send_message', args: { Recipient: '"parent"', Message: JSON.stringify('   ') } },
      ],
    },
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-26T20:07:32Z',
      content: 'Sent via send_message.',
    },
  ]
    .map((item) => JSON.stringify(item))
    .join('\n');
  expect(extractAnswer(subagent)).toBe('# Research\n\nChecked `src/shop/day.ts`.');

  const directAntigravity = JSON.stringify({
    type: 'PLANNER_RESPONSE',
    created_at: '2026-12-26T20:08:00Z',
    content: 'Plain answer from /Users/someone/Developer/app/AGENTS.md',
  });
  expect(extractAnswer(directAntigravity)).toBe('Plain answer from AGENTS.md');

  const claude = [
    row('assistant', [{ type: 'text', text: 'First pass.' }]),
    row('assistant', [
      {
        type: 'text',
        text: 'Final note in /Users/someone/.t3/worktrees/app/branch-1/docs/designs/machine-lines.md',
      },
    ]),
    row('assistant', [{ type: 'tool_use', id: '1', name: 'Bash', input: { command: 'true' } }]),
    { ...row('assistant', [{ type: 'text', text: 'Meta summary' }]), isMeta: true },
  ]
    .map((item) => JSON.stringify(item))
    .join('\n');
  expect(extractAnswer(claude)).toBe('Final note in docs/designs/machine-lines.md');
  expect(extractAnswer('')).toBe('');
});

test('Antigravity sync failures, background failures, and canceled tasks are listed with reasons while passing commands are not', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T13:12:00Z',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run check') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('cat log.txt') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run test') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('python3 bench.py') } },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T13:12:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T13:12:00Z\nCompleted At: 2026-12-28T13:12:01Z\nCommand exited with code 1.\n\nCommand output:\n  x unicorn(no-new-array): Do not use `new Array(singleArgument)`.\r\nFound 0 warnings and 1 error.\r\n',
    },
    {
      // Passing command whose stdout quotes a non-zero exit message must not be marked failed.
      type: 'GENERIC',
      created_at: '2026-12-28T13:12:00Z',
      exit_code: 0,
      content:
        'Created At: 2026-12-28T13:12:00Z\nCompleted At: 2026-12-28T13:12:01Z\nCommand exited with code 0.\n\nCommand output:\nCommand exited with code 1.\n',
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T13:12:00Z',
      content:
        'Created At: 2026-12-28T13:12:00Z\nTool is running as a background task with task id: sess/task-1\nTask Description: bun run test',
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T13:12:00Z',
      content:
        'Created At: 2026-12-28T13:12:00Z\nTool is running as a background task with task id: sess/task-2\nTask Description: python3 bench.py',
    },
    {
      type: 'SYSTEM_MESSAGE',
      created_at: '2026-12-28T13:12:49Z',
      content:
        "<SYSTEM_MESSAGE>\n[Message] timestamp=2026-12-28T13:12:49Z sender=sess/task-1 content=Task id \"sess/task-1\" finished with result:\nThe tool's output was truncated due to being too long.\nDuration: 49s\nCommand exited with code 1.\n\nCommand output:\n# Unhandled error between tests\n-------------------------------\nerror: Cannot find module 'three/webgpu'\nLog: file:///tmp/task-1.log\n</SYSTEM_MESSAGE>",
    },
    {
      type: 'SYSTEM_MESSAGE',
      created_at: '2026-12-28T13:15:00Z',
      content:
        '<SYSTEM_MESSAGE>\n[Message] timestamp=2026-12-28T13:15:00Z sender=sess/task-2 content=Task id "sess/task-2" was canceled with result:\nTool execution was canceled\nLog: file:///tmp/task-2.log\n</SYSTEM_MESSAGE>',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(
      /failed: run_command bun run check: x unicorn\(no-new-array\): Do not use `new Array\(singleArgument\)`\.$/,
    ),
    expect.stringMatching(/failed: run_command bun run test: error: Cannot find module 'three\/webgpu'$/),
    expect.stringMatching(/failed: run_command python3 bench\.py: canceled$/),
  ]);
  expect(linesWith(thread, 'cat log.txt')).toEqual([]);
});

test('Antigravity compound runs that fail a Bun script mid-chain and oxlint 0-error summaries report the true failure', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T14:03:00Z',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run lint && bun run format:check') } },
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('for c in check lint; do bun run $c; done; echo done') },
        },
        { name: 'read_file', args: { Path: JSON.stringify('/repo/tools/thread.test.mjs') } },
      ],
    },
    {
      // lint passes with "Found 0 warnings and 0 errors.", then format:check fails.
      type: 'GENERIC',
      created_at: '2026-12-28T14:03:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T14:03:00Z\nCompleted At: 2026-12-28T14:03:02Z\nCommand exited with code 1.\n\nCommand output:\nFound 0 warnings and 0 errors.\nFinished in 520ms on 745 files.\nFormat issues found in above 728 files.\nerror: script "format:check" exited with code 1\n',
    },
    {
      // Exit 0 overall because trailing command succeeded, while an earlier Bun script failed with Unicode `×` oxlint output.
      type: 'GENERIC',
      created_at: '2026-12-28T14:03:00Z',
      exit_code: 0,
      content:
        'Created At: 2026-12-28T14:03:00Z\nCompleted At: 2026-12-28T14:03:03Z\nCommand exited with code 0.\n\nCommand output:\n  × unicorn(no-new-array): Do not use `new Array(singleArgument)`.\nerror: script "lint" exited with code 1\ndone\n',
    },
    {
      // Non-shell tool reading a file that quotes a Bun script failure must not be reported as a failed command.
      type: 'GENERIC',
      created_at: '2026-12-28T14:03:00Z',
      content:
        'Created At: 2026-12-28T14:03:00Z\nCompleted At: 2026-12-28T14:03:03Z\nerror: script "shot" exited with code 1\n',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed')).toEqual([
    expect.stringMatching(
      /failed: run_command bun run lint && bun run format:check: Format issues found in above 728 files\.$/,
    ),
    expect.stringMatching(
      /failed behind a pipe, or in a log it read: run_command for c in check lint; do bun run \$c; done; echo done: × unicorn\(no-new-array\): Do not use `new Array\(singleArgument\)`\.$/,
    ),
  ]);
  expect(linesWith(thread, 'read_file')).toEqual([]);
});

test('thread timeline handles Bun PTY test icons, oxfmt failures, and gh pr create heredocs', () => {
  const prCreate =
    'gh pr create --draft --title "Speed up bun run can-merge" --body "$(cat <<\'EOF\'\nTested with:\nbun -e \'console.log(1)\'\nEOF\n)"';
  const whoRanRegex = "bun tools/who-ran.ts 'gh pr create.*<<' --since 2026-12-24";
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T16:14:00Z',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun test tools/github.test.mjs') } },
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun test tools/github.test.mjs && bun run check') },
        },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bunx oxfmt --check tools/can-merge.ts') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify(prCreate) } },
        { name: 'run_command', args: { CommandLine: JSON.stringify(whoRanRegex) } },
      ],
    },
    {
      // Bun PTY output uses `✗` for failing node:test / bun:test cases.
      type: 'GENERIC',
      created_at: '2026-12-28T16:14:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T16:14:00Z\nCompleted At: 2026-12-28T16:14:02Z\nCommand exited with code 1.\n\nCommand output:\n✓ a fetch waits while another worktree holds the refs [500ms]\n✗ fetchBranchHeadsAsync retries ref locks [221.31ms]\n 1 pass\n 1 fail\n',
    },
    {
      // Passing `✓` test whose title contains "fails" must not mask a later oxlint error.
      type: 'GENERIC',
      created_at: '2026-12-28T16:15:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T16:15:00Z\nCompleted At: 2026-12-28T16:15:04Z\nCommand exited with code 1.\n\nCommand output:\n✓ a fetch waits and still fails when there is no origin [506.91ms]\n 1 pass\n 0 fail\n  x typescript(no-base-to-string): bad stringification.\nFound 0 warnings and 1 error.\nerror: script "check" exited with code 1\n',
    },
    {
      // oxfmt --check prints "Format issues found..." before its summary timing line.
      type: 'GENERIC',
      created_at: '2026-12-28T16:17:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T16:17:00Z\nCompleted At: 2026-12-28T16:17:01Z\nCommand exited with code 1.\n\nCommand output:\nChecking formatting...\ntools/can-merge.ts (2ms)\nFormat issues found in above 1 files. Run without `--check` to fix.\nFinished in 29ms on 1 files using 8 threads.\n',
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T16:22:00Z',
      exit_code: 0,
      content:
        'Created At: 2026-12-28T16:22:00Z\nCompleted At: 2026-12-28T16:22:03Z\nCommand exited with code 0.\n\nCommand output:\nhttps://github.com/owner/app/pull/758\n',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(
      /failed: run_command bun test tools\/github\.test\.mjs: 1 test failed, first: fetchBranchHeadsAsync retries ref locks$/,
    ),
    expect.stringMatching(
      /failed: run_command bun test tools\/github\.test\.mjs && bun run check: x typescript\(no-base-to-string\): bad stringification\.$/,
    ),
    expect.stringMatching(
      /failed: run_command bunx oxfmt --check tools\/can-merge\.ts: Format issues found in above 1 files\. Run without `--check` to fix\.$/,
    ),
  ]);
  expect(linesWith(thread, 'typed script')).toEqual([]);
  expect(linesWith(thread, '0 scripts were typed')).toHaveLength(1);
});

test('git commit pre-commit hook test failures name the failing test count and first test', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T17:40:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('git add tools/github.test.mjs && git commit -m "test"') },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T17:40:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T17:40:00Z\nCompleted At: 2026-12-28T17:40:05Z\nCommand exited with code 1.\n\nCommand output:\nbun test v1.4.5\nAssertionError: Missing expected rejection.\n(fail) fetchBranchHeadsAsync retries ref locks [648.12ms]\n 9 pass\n 1 fail\nhusky - pre-commit script failed (code 1)\n',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(
      /failed: run_command git add tools\/github\.test\.mjs && git commit -m "test": 1 test failed, first: fetchBranchHeadsAsync retries ref locks$/,
    ),
  ]);
});

test('gist keeps $(...) and quoted assignments intact and typed-script detection catches /usr/bin/time and for-loop inline scripts', () => {
  const mktempCmd = 'TMPD=$(mktemp -d) && mkdir -p "$TMPD/raw" && bun --preload tools/bake-machine-io.ts open.ts';
  const quotedEnvCmd = 'FOO="hello world" bun tools/check.ts';
  const timedInline = "/usr/bin/time -p bun -e 'console.log(1)'";
  const loopTimedInline = 'for W in 2 4; do\n  /usr/bin/time -l bun -e "console.log(2)"\ndone';
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T18:11:00Z',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: JSON.stringify(mktempCmd) } },
        { name: 'run_command', args: { CommandLine: JSON.stringify(quotedEnvCmd) } },
        { name: 'run_command', args: { CommandLine: JSON.stringify(timedInline) } },
        { name: 'run_command', args: { CommandLine: JSON.stringify(loopTimedInline) } },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T18:11:00Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T18:11:00Z\nCompleted At: 2026-12-28T18:11:01Z\nCommand exited with code 1.\n\nCommand output:\nerror: preload not found "tools/bake-machine-io.ts"\n',
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T18:11:02Z',
      exit_code: 1,
      content:
        'Created At: 2026-12-28T18:11:02Z\nCompleted At: 2026-12-28T18:11:03Z\nCommand exited with code 1.\n\nCommand output:\nerror: check failed\n',
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T18:11:04Z',
      exit_code: 0,
      content:
        'Created At: 2026-12-28T18:11:04Z\nCompleted At: 2026-12-28T18:11:05Z\nCommand exited with code 0.\n\nCommand output:\n1\n',
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T18:11:06Z',
      exit_code: 0,
      content:
        'Created At: 2026-12-28T18:11:06Z\nCompleted At: 2026-12-28T18:11:07Z\nCommand exited with code 0.\n\nCommand output:\n2\n',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(
      /failed: run_command TMPD=\$\(mktemp -d\) && mkdir -p "\$TMPD\/raw".*: error: preload not found "tools\/bake-machine-io\.ts"$/,
    ),
    expect.stringMatching(/failed: run_command bun tools\/check\.ts: error: check failed$/),
  ]);
  expect(linesWith(thread, 'typed script')).toEqual([
    expect.stringContaining("/usr/bin/time -p bun -e 'console.log(1)'"),
    expect.stringContaining('for W in 2 4; do /usr/bin/time -l bun -e "console.log(2)" done'),
  ]);
});

test('failing test:light runs report the failing check instead of an earlier passing boxes Error line', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T20:16:00Z',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run test:light') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run test:light --only boxes,same') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run test:light --only sets') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run check') } },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T20:18:00Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T20:16:00Z',
        'Completed At: 2026-12-28T20:18:00Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '[test:light] boxes...',
        'pass  boxes',
        '0 of 129200 bytes are from another place; over the edge: Error: 2000,860,2049,1180 is no box in a picture of 2048 by 2048',
        '[test:light] boxes done (0.1 s)',
        '[test:light] stored sets (same-sets.ts)...',
        'FAIL  sets',
        "sets/odds-and-ends-shut can't be made from what same-sets.ts says it is made from: put-together.ts failed: ENOBUFS: no buffer space available, write",
        'test:light FAILED: sets',
        'error: script "test:light" exited with code 1',
      ].join('\n'),
    },
    {
      // Non-error-word failure (dot diff) after passing boxes must still report the failing check, not boxes.
      type: 'GENERIC',
      created_at: '2026-12-28T20:19:00Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T20:18:30Z',
        'Completed At: 2026-12-28T20:19:00Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '[test:light] boxes...',
        'pass  boxes',
        '0 of 129200 bytes are from another place; over the edge: Error: 2000,860,2049,1180 is no box in a picture of 2048 by 2048',
        '[test:light] street light (WebGPU + WebGL 2)...',
        'FAIL  same',
        'WebGPU and WebGL 2, 10 h, zoom 1: 9 dots differ',
        '[test:light] street light (WebGPU + WebGL 2) done (5.0 s)',
      ].join('\n'),
    },
    {
      // Truncated tail with only the summary line still surfaces test:light FAILED.
      type: 'GENERIC',
      created_at: '2026-12-28T20:20:00Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T20:19:30Z',
        'Completed At: 2026-12-28T20:20:00Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '0 of 129200 bytes are from another place; over the edge: Error: 2000,860,2049,1180 is no box',
        'test:light FAILED: sets',
      ].join('\n'),
    },
    {
      // Regular `bun run check` prints stderr before `FAIL  types (...)` and must still report the compiler error.
      type: 'GENERIC',
      created_at: '2026-12-28T20:21:00Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T20:20:30Z',
        'Completed At: 2026-12-28T20:21:00Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '--- types ---',
        'src/foo.ts(10,5): error TS2322: Type string is not assignable to type number.',
        'FAIL  types (1.20 s)',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringContaining(
      "test:light FAILED: sets: sets/odds-and-ends-shut can't be made from what same-sets.ts says it is made from: put-together.ts failed: ENOBUFS",
    ),
    expect.stringMatching(/FAIL same: WebGPU and WebGL 2, 10 h, zoom 1: 9 dots differ$/),
    expect.stringMatching(/test:light FAILED: sets$/),
    expect.stringMatching(/error TS2322: Type string is not assignable to type number\.$/),
  ]);
});

test('failing break-it runs report UNNOTICED, DID NOT RUN, and red baselines instead of noticed mutation assertions', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T21:25:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify('bun tools/break-it.ts tools/who-else.test.mjs -- tools/who-else.ts a b'),
          },
        },
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify('bun tools/break-it.ts tools/who-else.test.mjs -- tools/who-else.ts c d'),
          },
        },
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify('bun tools/break-it.ts tools/who-else.test.mjs -- tools/who-else.ts e f'),
          },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T21:25:01Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T21:25:00Z',
        'Completed At: 2026-12-28T21:25:01Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        'tools/who-else.ts:32  const clean = a  ->  const clean = b',
        '    noticed by 1: catches quote error',
        '    Error: expected quote error',
        'tools/who-else.ts:155  if (boundaryRank < bestRank)  ->  if (boundaryRank > bestRank)',
        '    UNNOTICED: every test still passes',
        'tools/who-else.ts:397  new Map(tracked)  ->  tracked',
        '    noticed by 1: isolates untracked files',
        '    expect(received).toEqual(expected) + "same-commit-no-wt"',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T21:25:02Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T21:25:01Z',
        'Completed At: 2026-12-28T21:25:02Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        'the tests have to pass before anything is broken: batched merge-base handles multiple main merges',
        'expect(received).toEqual(expected) - [] + ["side.ts"]',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T21:25:03Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T21:25:02Z',
        'Completed At: 2026-12-28T21:25:03Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        'tools/who-else.ts:10  return  ->  return ((',
        '    DID NOT RUN, so it proves nothing',
        '    SyntaxError: Unexpected end of file',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringContaining(
      'tools/who-else.ts:155 if (boundaryRank < bestRank) -> if (boundaryRank > bestRank) — UNNOTICED: every test still passes',
    ),
    expect.stringMatching(
      /the tests have to pass before anything is broken: batched merge-base handles multiple main merges$/,
    ),
    expect.stringContaining('tools/who-else.ts:10 return -> return (( — DID NOT RUN, so it proves nothing'),
  ]);
});

test('benign headless WebGL CPU-fallback warnings do not shadow a trailing Usage or lint failure', () => {
  const webglFallback = [
    'THREE.WebGPURenderer: WebGPU is not available, running under WebGL2 backend.',
    "Could not start the graphics card. Lighting the shop on the CPU. TypeError: null is not an object (evaluating 'this.gl.getSupportedExtensions')",
    '      at new WebGLExtensions (/repo/node_modules/three/build/three.webgpu.js:70300:35)',
    '✓ TownStage refreshes hudDay [1610.00ms]',
    ' 326 pass',
    ' 0 fail',
  ];
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T22:37:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify(
              'bun test src tools && bun tools/break-it.ts tools/land-page.test.mjs -- file.ts a b c',
            ),
          },
        },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun test src tools && bun run lint') } },
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('echo "must keep going" && bun tools/who-ran.ts a b') },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T22:37:01Z',
      exit_code: 2,
      content: [
        'Created At: 2026-12-28T22:37:00Z',
        'Completed At: 2026-12-28T22:37:01Z',
        'Command exited with code 2.',
        '',
        'Command output:',
        ...webglFallback,
        "Usage: bun tools/break-it.ts <test file>... -- <file> '<text in it>' '<text instead>' ...",
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T22:37:02Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T22:37:01Z',
        'Completed At: 2026-12-28T22:37:02Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        ...webglFallback,
        '  x unicorn(no-new-array): Do not use `new Array(singleArgument)`.',
        'Found 0 warnings and 1 error.',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T22:37:03Z',
      exit_code: 2,
      content: [
        'Created At: 2026-12-28T22:37:02Z',
        'Completed At: 2026-12-28T22:37:03Z',
        'Command exited with code 2.',
        '',
        'Command output:',
        'must keep going',
        'Usage: bun tools/who-ran.ts [<command regex>] [--output <output regex>]',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(/Usage: bun tools\/break-it\.ts <test file>\.\.\./),
    expect.stringMatching(/x unicorn\(no-new-array\): Do not use `new Array\(singleArgument\)`\.$/),
    expect.stringMatching(/Usage: bun tools\/who-ran\.ts \[<command regex>\]/),
  ]);
});

test('Missing dependency or argument lines surface ahead of Bun generic script-exit wrappers', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T23:10:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun run check && bun test tools/walk-frames.test.mjs') },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T23:10:01Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-28T23:10:00Z',
        'Completed At: 2026-12-28T23:10:01Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '$ bun tools/check.ts',
        'Missing node_modules — run "bun install" first.',
        'error: script "check" exited with code 1',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(/Missing node_modules — run "bun install" first\.$/),
  ]);
});

test('Unhandled error between tests with a 1 fail summary reports the syntax or load error instead of generic 1 test failed', () => {
  const crashOutput = [
    'bun test v1.4.5',
    'tools/decisions.test.mjs:',
    '# Unhandled error between tests',
    '-------------------------------',
    '296 |  * Resolves every worktree folder',
    'error: Expected ";" but found "git"',
    ' 0 pass',
    ' 1 fail',
    ' 1 error',
  ].join('\n');
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-28T23:45:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun test tools/decisions.test.mjs && bun run check') },
        },
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun test tools/decisions.test.mjs 2>&1 | tail -20') },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-28T23:45:01Z',
      exit_code: 1,
      content: `Created At: 2026-12-28T23:45:00Z\nCompleted At: 2026-12-28T23:45:01Z\nCommand exited with code 1.\n\nCommand output:\n${crashOutput}\n`,
    },
    {
      // Even behind a pipe (exit 0), the hidden failure still surfaces the exact parse error.
      type: 'GENERIC',
      created_at: '2026-12-28T23:45:02Z',
      exit_code: 0,
      content: `Created At: 2026-12-28T23:45:01Z\nCompleted At: 2026-12-28T23:45:02Z\nCommand exited with code 0.\n\nCommand output:\n${crashOutput}\n`,
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed')).toEqual([
    expect.stringMatching(
      /failed: run_command bun test tools\/decisions\.test\.mjs && bun run check: error: Expected ";" but found "git"$/,
    ),
    expect.stringMatching(
      /failed behind a pipe, or in a log it read: run_command bun test tools\/decisions\.test\.mjs 2>&1 \| tail -20: error: Expected ";" but found "git"$/,
    ),
  ]);
});

test('chained test:changed passing summaries do not shadow trailing break-it line-pin or other failures', () => {
  const likeGithubNotice =
    "GitHub's machine has no ffprobe, so a test that needs it fails there. Put it in 'bun run test:light' (check-light.ts), or test the part that needs no picture.";
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-29T01:19:40Z',
      tool_calls: [
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify(
              "bun run check && bun run test:changed && bun tools/break-it.ts tools/building-parts.test.mjs -- part-maps.ts:293 'if (f !== lastFace)' 'if (false)'",
            ),
          },
        },
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify(
              "bun run test:changed && bun tools/break-it.ts tools/foo.test.mjs -- foo.ts 'a' 'a'",
            ),
          },
        },
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify(
              "bun run test:changed && bun tools/break-it.ts tools/foo.test.mjs -- foo.ts:999 'a' 'b'",
            ),
          },
        },
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun run test:changed && bun tools/custom-check.ts') },
        },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run test:changed') } },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T01:19:47Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T01:19:47Z',
        'Completed At: 2026-12-29T01:19:57Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '$ bun tools/test-changed.ts',
        likeGithubNotice,
        '320 pass, 0 fail, Ran 320 tests across 30 files. [4.98s]',
        'docs/research/art-objects/tools/part-maps.ts:293 has this 0 times on line 293, and it has to be once: if (f !== lastFace)',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T01:19:58Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T01:19:58Z',
        'Completed At: 2026-12-29T01:19:59Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        likeGithubNotice,
        '12 pass, 0 fail, Ran 12 tests across 1 files. [0.20s]',
        'foo.ts: this break changes nothing: a',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T01:19:59Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T01:19:59Z',
        'Completed At: 2026-12-29T01:20:00Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        likeGithubNotice,
        '12 pass, 0 fail, Ran 12 tests across 1 files. [0.20s]',
        'foo.ts:999: file has only 42 lines.',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T01:20:00Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T01:20:00Z',
        'Completed At: 2026-12-29T01:20:01Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '320 pass, 0 fail, Ran 320 tests across 30 files. [4.98s]',
        'custom-check refused to continue',
      ].join('\n'),
    },
    {
      // A test-changed summary that includes a non-zero error count must still surface instead of being filtered as passing.
      type: 'GENERIC',
      created_at: '2026-12-29T01:20:02Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T01:20:02Z',
        'Completed At: 2026-12-29T01:20:03Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        '0 pass, 0 fail, 1 error, Ran 0 tests across 1 files. [0.10s]',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(
      /part-maps\.ts:293 has this 0 times on line 293, and it has to be once: if \(f !== lastFace\)$/,
    ),
    expect.stringMatching(/foo\.ts: this break changes nothing: a$/),
    expect.stringMatching(/foo\.ts:999: file has only 42 lines\.$/),
    expect.stringMatching(/custom-check refused to continue$/),
    expect.stringMatching(/0 pass, 0 fail, 1 error, Ran 0 tests across 1 files\. \[0\.10s\]$/),
  ]);
});

test('exit-0 multi-line commands that hide a Bun module or runtime crash are reported while log readers are ignored', () => {
  const missingPkgOutput = [
    '=== COLD FULL ===',
    "error: Cannot find package 'playwright' from '/tmp/scratch/profile-baseline.ts'",
    '',
    'Bun v1.4.5 (macOS arm64)',
  ].join('\n');
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-29T04:49:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun /tmp/scratch/profile-baseline.ts && echo ok\nrm -rf /tmp/work') },
        },
        { name: 'run_command', args: { CommandLine: JSON.stringify('cat error.log') } },
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('bun tools/who-ran.ts --output "Cannot find package"') },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T04:49:01Z',
      exit_code: 0,
      content: `Created At: 2026-12-29T04:49:00Z\nCompleted At: 2026-12-29T04:49:01Z\nCommand exited with code 0.\n\nCommand output:\n${missingPkgOutput}\n`,
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T04:49:02Z',
      exit_code: 0,
      content: `Created At: 2026-12-29T04:49:01Z\nCompleted At: 2026-12-29T04:49:02Z\nCommand exited with code 0.\n\nCommand output:\n${missingPkgOutput}\n`,
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T04:49:03Z',
      exit_code: 0,
      content: `Created At: 2026-12-29T04:49:02Z\nCompleted At: 2026-12-29T04:49:03Z\nCommand exited with code 0.\n\nCommand output:\n${missingPkgOutput}\n`,
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed')).toEqual([
    expect.stringMatching(
      /failed behind a pipe, or in a log it read: run_command bun \/tmp\/scratch\/profile-baseline\.ts.*: error: Cannot find package 'playwright' from '\/tmp\/scratch\/profile-baseline\.ts'$/,
    ),
  ]);

  // Claude Code rows with exit-0 masked Bun runtime crash also surface.
  const claudeThread = read(
    typed('bun /tmp/scratch/run.ts; rm -rf /tmp/out'),
    row('user', [
      {
        type: 'tool_result',
        tool_use_id: 'bun /tmp/scratch/run.ts; rm -rf /tmp/out',
        content: missingPkgOutput,
        is_error: false,
      },
    ]),
    typed('cat error.log'),
    row('user', [{ type: 'tool_result', tool_use_id: 'cat error.log', content: missingPkgOutput, is_error: false }]),
  );
  expect(linesWith(claudeThread, 'failed')).toEqual([
    expect.stringMatching(
      /failed behind a pipe, or in a log it read: Bash bun \/tmp\/scratch\/run\.ts; rm -rf \/tmp\/out: error: Cannot find package 'playwright'/,
    ),
  ]);
});

test('chained passing break-it runs do not mask a trailing check or script failure behind noticed test names or assertions', () => {
  const passingBreakIt = [
    'docs/research/art-objects/tools/at-machine.ts:43  Math.min(Number(count), slotCapacity)  ->  Number(count)',
    '    noticed by 1: parseMachineSlots cycles cans, clamps counts, supports empty slots, and throws exact CLI errors',
    '    Error: expected values to be strictly deep-equal',
    'docs/research/art-objects/tools/at-machine.ts:46  slots[slot].count >= slotCapacity  ->  slots[slot].count > slotCapacity',
    '    noticed by 1: parseMachineSlots throws exact CLI errors',
    '    Missing expected exception.',
  ];
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-29T07:11:00Z',
      tool_calls: [
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify(
              "bun tools/break-it.ts tools/at-machine.test.mjs -- docs/research/art-objects/tools/at-machine.ts 'a' 'b' && bun run check",
            ),
          },
        },
        {
          name: 'run_command',
          args: {
            CommandLine: JSON.stringify(
              "bun tools/break-it.ts tools/at-machine.test.mjs -- docs/research/art-objects/tools/at-machine.ts 'a' 'b' && bun tools/custom-check.ts",
            ),
          },
        },
      ],
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-29T07:11:04Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T07:11:00Z',
        'Completed At: 2026-12-29T07:11:04Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        ...passingBreakIt,
        '$ bun tools/check.ts',
        'pass  decisions (0.02 s)',
        '--- lint ---',
        '  x typescript(TS2349): This expression is not callable.',
        'FAIL  lint (2.00 s)',
      ].join('\n'),
    },
    {
      // Even when the trailing command exits non-zero without an error keyword, the trailing line wins over an earlier passing break-it block.
      type: 'GENERIC',
      created_at: '2026-12-29T07:11:08Z',
      exit_code: 1,
      content: [
        'Created At: 2026-12-29T07:11:05Z',
        'Completed At: 2026-12-29T07:11:08Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        ...passingBreakIt,
        'custom check exited early',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(/x typescript\(TS2349\): This expression is not callable\.$/),
    expect.stringMatching(/custom check exited early$/),
  ]);
});

test('Antigravity sync GENERIC ERROR and CANCELED steps appear in the timeline even without an exit_code', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-29T17:10:41Z',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun run typecheck') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('git status -s') } },
        { name: 'read_file', args: { Path: JSON.stringify('/repo/missing.ts') } },
        { name: 'edit_file', args: { Path: JSON.stringify('/repo/file.ts') } },
      ],
    },
    {
      type: 'GENERIC',
      status: 'ERROR',
      error:
        'permission check failed for unsandboxed "bun run typecheck": user denied permission to run command:\nbun run typecheck\nProceed without performing this action.',
      created_at: '2026-12-29T17:10:46Z',
      content:
        'Created At: 2026-12-29T17:10:46Z\nCompleted At: 2026-12-29T17:11:02Z\nEncountered error in step execution: permission check failed',
    },
    {
      type: 'GENERIC',
      status: 'CANCELED',
      created_at: '2026-12-29T17:10:46Z',
      content: 'Created At: 2026-12-29T17:10:46Z\nCompleted At: 2026-12-29T17:11:02Z\nStep was canceled',
    },
    {
      type: 'GENERIC',
      status: 'ERROR',
      error: 'file does not exist',
      created_at: '2026-12-29T17:10:47Z',
      content:
        'Created At: 2026-12-29T17:10:47Z\nCompleted At: 2026-12-29T17:10:48Z\nEncountered error in step execution: file does not exist',
    },
    {
      // ERROR row without `content` still stays aligned in the FIFO queue and reports its error headline.
      type: 'GENERIC',
      status: 'ERROR',
      error: 'target text not found\nCheck surrounding lines.',
      created_at: '2026-12-29T17:10:48Z',
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed:')).toEqual([
    expect.stringMatching(
      /failed: run_command bun run typecheck: permission check failed for unsandboxed "bun run typecheck": user denied permission to run command:$/,
    ),
    expect.stringMatching(/failed: run_command git status -s: canceled$/),
    expect.stringMatching(/failed: read_file: file does not exist$/),
    expect.stringMatching(/failed: edit_file: target text not found$/),
  ]);
});

test('a Claude Code non-shell tool reading a Bun script failure line is not marked as a hidden failure', () => {
  const thread = read(
    row('assistant', [{ type: 'tool_use', id: 'read-1', name: 'Read', input: { file_path: 'ci.log' } }]),
    row('user', [
      {
        type: 'tool_result',
        tool_use_id: 'read-1',
        content: 'error: script "shot" exited with code 1\n',
        is_error: false,
      },
    ]),
    row('assistant', [{ type: 'tool_use', id: 'read-2', name: 'Read', input: { file_path: 'missing.log' } }]),
    row('user', [
      {
        type: 'tool_result',
        tool_use_id: 'read-2',
        content: 'File does not exist.',
        is_error: true,
      },
    ]),
  );
  expect(linesWith(thread, 'failed')).toEqual([expect.stringMatching(/failed: Read : File does not exist\.$/)]);
});

test('an Antigravity read_file reading a truncated failed command log is not marked failed, while real read_file errors and shell exit lines still are', () => {
  const rows = [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-30T11:25:04Z',
      tool_calls: [
        { name: 'read_file', args: { Path: JSON.stringify('/logs/steps/19/output.txt') } },
        { name: 'read_file', args: { Path: JSON.stringify('/logs/missing.txt') } },
        { name: 'run_command', args: { CommandLine: JSON.stringify('bun tools/covered.ts --by corner-shop') } },
      ],
    },
    {
      type: 'GENERIC',
      status: 'DONE',
      created_at: '2026-12-30T11:25:09Z',
      content: [
        'Created At: 2026-12-30T11:25:09Z',
        'Completed At: 2026-12-30T11:25:12Z',
        'Showing lines 1-216 of 216',
        'Command exited with code 1.',
        '',
        'Command output:',
        'error: the town has no piece called corner-shop',
      ].join('\n'),
    },
    {
      type: 'GENERIC',
      status: 'ERROR',
      error: 'file does not exist',
      created_at: '2026-12-30T11:25:10Z',
      content: 'Created At: 2026-12-30T11:25:10Z\nCompleted At: 2026-12-30T11:25:11Z\nfile does not exist',
    },
    {
      type: 'GENERIC',
      status: 'DONE',
      created_at: '2026-12-30T11:25:11Z',
      content: [
        'Created At: 2026-12-30T11:25:11Z',
        'Completed At: 2026-12-30T11:25:12Z',
        'Command exited with code 1.',
        '',
        'Command output:',
        'error: the town has no piece called corner-shop',
      ].join('\n'),
    },
  ];
  const thread = read(...rows);
  expect(linesWith(thread, 'failed')).toEqual([
    expect.stringMatching(/failed: read_file: file does not exist$/),
    expect.stringMatching(
      /failed: run_command bun tools\/covered\.ts --by corner-shop: error: the town has no piece called corner-shop$/,
    ),
  ]);
});

test('stubbed delegate completion notices are backfilled from later task_status results in Antigravity and Claude Code transcripts', () => {
  const agTaskId = 'node:delegated-task:command%3A1%3Apr626-opus-code-r1';
  const claudeTaskId = 'node:delegated-task:command%3A2%3Apr625-grok-code-r1';
  const agStub = `Delegated task ${agTaskId} (PR #626 Opus code review (R1)) in child thread thread:1 [completed]. Use task_status with taskId ${agTaskId} to read the result.`;
  const claudeStub = `Delegated task ${claudeTaskId} (PR #625 Grok code review (R1)) in child thread thread:2 [completed]. Use task_status with taskId ${claudeTaskId} to read the result.`;
  const thread = read(
    {
      type: 'USER_INPUT',
      created_at: '2026-12-26T09:42:52Z',
      content: `<USER_REQUEST>\n${report('PR #618 Grok code review (R3)', 'VERDICT: APPROVE')}\n${agStub}\n</USER_REQUEST>`,
    },
    {
      // Still-running or empty summary must leave the stub pending for the completed call.
      type: 'GENERIC',
      created_at: '2026-12-26T09:43:00Z',
      content: `Created At: 2026-12-26T09:43:00Z\nCompleted At: 2026-12-26T09:43:01Z\n${JSON.stringify({ taskId: agTaskId, status: 'working', summary: null })}`,
    },
    {
      type: 'GENERIC',
      created_at: '2026-12-26T09:43:05Z',
      content: `Created At: 2026-12-26T09:43:05Z\nCompleted At: 2026-12-26T09:43:26Z\n${JSON.stringify({ taskId: agTaskId, status: 'completed', summary: '# Review of #626\n\nChecked /Users/someone/Developer/app/src/shop/day.ts.\nVERDICT: APPROVE' })}`,
    },
    row('user', claudeStub),
    row('user', [
      {
        type: 'tool_result',
        tool_use_id: 'status-1',
        content: JSON.stringify({
          taskId: claudeTaskId,
          status: 'completed',
          summary: 'Axes: Standards, Spec.\nVERDICT: APPROVE',
        }),
      },
    ]),
  );

  const folder = mkdtempSync(join(tmpdir(), 'stub-reports-'));
  try {
    const saved = saveReports(folder, thread.reports).map((path) => [basename(path), readFileSync(path, 'utf8')]);
    expect(saved).toEqual([
      ['01-pr-618-grok-code-review-r3.md', 'VERDICT: APPROVE\n'],
      ['02-pr-626-opus-code-review-r1.md', '# Review of #626\n\nChecked src/shop/day.ts.\nVERDICT: APPROVE\n'],
      ['03-pr-625-grok-code-review-r1.md', 'Axes: Standards, Spec.\nVERDICT: APPROVE\n'],
    ]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
