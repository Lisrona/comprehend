# context/ — intent inbox for /design-doc

Drop anything here that captures design *thinking* that never made it into the repo: the raw material `/design-doc` reconciles against merge history.

## What to put here

| Source | How to capture it |
|---|---|
| Zoom / meeting recordings | Export the transcript as `.txt` or `.vtt` |
| Slack threads | Copy the thread into a `.md` file (include dates/participants) |
| Brainstorm docs | Export Google Docs / Notion pages as markdown or plain text |
| Whiteboard sessions | A photo is fine (`.png`/`.jpg`) — it will be read visually |
| Ad-hoc design chats | Paste into a dated `.md` file |

## Naming convention (loose, but helps dating)

```
YYYY-MM-DD-<topic>.<ext>
2026-06-14-auth-redesign-zoom.txt
2026-07-02-slack-thread-caching-strategy.md
```

Dates in filenames let the reconciler order proposals against merge history. Undated files still work — they're just harder to place on the timeline.

## What NOT to put here

- Anything already in the repo (specs in `plans/`, ADRs in `docs/adr/`, `.claude/plans/` artefacts) — those are discovered automatically.
- Final documentation — that's the *output*, in `docs/design/`.

Files here are processed read-only and tracked by hash in `docs/design/.docstate.json`, so `/design-doc update` only re-reads what's new or changed.
