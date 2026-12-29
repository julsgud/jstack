# Verify again

Use when an open pull request needs its verification run on a new head, for example after main is merged into it, and nothing else about it changes. CI fails without it.

1. Run the spec's Verification checks on the head with the `verify` skill, in a fresh session from a family that didn't write the change.
2. Post the report on the pull request, headed `### Verify of <short head>: <pass|fail|incomplete>`, and tell whoever asked. On `fail` or `incomplete`, say what failed; the fix belongs to the playbook that pull request runs, not to this one.
