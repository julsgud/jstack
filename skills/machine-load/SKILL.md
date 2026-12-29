---
name: machine-load
description: Report current CPU, memory, disk and pressure for this machine and every linked T3 Code environment as a compact table, using T3 Code's t3_environment_links and t3_environment_read. Use when the user asks for machine load, CPU or memory use, disk space on their machines, or which machine is least loaded.
---

# Machine load report

Report the current load on this machine and each machine linked to it in T3 Code.

## Steps

1. Call `t3_environment_read` with no arguments. This reads this machine; its name is the result's `label`.
2. Call `t3_environment_links`. For each link whose `status` is `reachable`, call `t3_environment_read` with its `environmentId`; its name is the link's `label`. Make these calls side by side.
3. Take the figures from each result's `machine` field.

## Output

Reply with only a compact table, one row per machine, this machine first:

| Machine | CPU used | Memory available / total | Disk free | Pressure |
|---|---|---|---|---|
| `label` | `cpuUsedPercent`% | `memoryAvailableGb` / `memoryTotalGb` GB | `diskFreeGb` GB | any of `memory`, `cpu`, `io`, `disk` that is not `none`, else "none" |

- A link that is not `reachable`, or a read that fails, gets a row that says "unavailable" and why in one short phrase (its `status` or `lastError`).
- Asked which machine is least loaded, add one line after the table naming it, by memory pressure first, then CPU used.
- Do not add commentary beyond the table unless the user asks.
- Do not spawn subagents. Each read is a single tool call.
