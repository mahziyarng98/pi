# Automatic paragraph direction in Pi

Status: approved in conversation, including the mixed Persian/English screenshot.
Target: `earendil-works/pi`, current `main` (1.8.0), fork branch `feat/bidi`.

## Behavior

`سلام من deep seek هستم` reads right to left, with `deep seek` remaining left to
right. `hi im deepseek` stays left to right. Persian paragraphs align to the right
of their content area. English paragraphs align to the left. A wrapped paragraph
keeps its original direction even when a continuation starts with Latin text or
digits. Digits, parentheses, combining marks, emoji and styles retain their order.

Direction is determined by the first strong Unicode character of a paragraph,
using the Unicode Bidirectional Algorithm (UBA). It is not language detection.
Markdown code blocks keep source order. Table cells, list bodies, blockquotes,
headings and editor text are separate content regions; borders and margins never
participate in reordering.

## Approach

The user selected an upstream-first change to `packages/tui`, rather than an
independent wrapper or a replacement agent. A PTY filter cannot reliably reconstruct
paragraphs from full-screen cursor-addressed output. Changing terminals does not
meet the requested behavior.

Analyze each complete logical paragraph before wrapping. Keep its resolved UBA
levels for each wrapped slice. Attach internal zero-width APC metadata to content
regions, following Pi's existing cursor-marker convention. Reorder and shape those
regions immediately before extracting the hardware cursor and writing the frame.
Components, transcript search, editor buffers, submissions, tools, exports and
session storage continue to use logical Unicode. Render caches store logical text
with metadata, not reversed text. Screen diffing compares actual output.

RTL padding belongs inside its content region so it moves before the text during
reordering. Layout padding, bullets and borders are outside the region. Clipping
must retain a region's levels with an adjusted logical offset and balanced markers.
Search highlighting must not split a single UBA region into independently reversed
fragments.

## Terminal behavior

`PI_BIDI=auto` is the default. Known terminals without native BiDi receive software
reordering and one-to-one Arabic presentation forms. Terminal identity is detected
from `TERM`, `TERM_PROGRAM` and terminal-specific environment variables. A known
native BiDi terminal receives logical text; `PI_BIDI=on` forces software rendering
and `PI_BIDI=off` disables the feature. Environment detection is heuristic, including
through SSH and multiplexers, so the overrides are documented. Do not assume that
reversing unshaped Arabic works merely because a terminal uses HarfBuzz.

Use pinned `bidi-js` for UBA. Generate Arabic presentation forms and joining types
from pinned Unicode data with the Unicode license. No native runtime dependency,
no lam-alef contraction, no package renaming or provider changes. An ASCII-only
render follows the existing path. The feature is controlled by the environment;
adding a settings-menu entry is not required for this contribution.

## Limits

Logical/visual coordinate mapping for mouse dragging and visual arrow-key navigation
is a follow-up. Keyboard editing remains in logical order; the displayed caret must
track the edited character. Terminal-owned copy (Shift+drag) returns visual text.
Document these limits explicitly. Do not claim browser-equivalent editing, shaping
for every script, or universal terminal detection.

## Validation and publication

Add unit and xterm integration tests for first-strong direction, mixed Persian and
English, wrapped continuations, Arabic joining/ZWNJ/ZWJ, brackets and digits,
ANSI/OSC8, cursor mapping, balanced clipping and stable borders. Preserve existing
LTR output. Test current Pi interactively in the four installed terminals. Use no
real model API or paid tokens to verify display.

Run the repository's checks and targeted TUI tests. Build before tests that consume
`dist`. Keep the original `pi` installation and user settings intact. Publish the
feature branch in a real GitHub fork, with reproduction instructions, evidence and
a concise patch description. Upstream `CONTRIBUTING.md` requires maintainer `lgtm`
approval before creating a PR; publish the fork and comparison link if that approval
is absent. Never submit an unapproved PR or an automated issue to bypass the gate.
