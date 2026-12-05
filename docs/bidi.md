# Automatic bidirectional text in Pi

This branch adds Persian, Arabic and Hebrew display support to Pi's terminal UI.
`سلام من deep seek هستم` is an RTL paragraph containing the LTR phrase `deep seek`;
`hi im deepseek` remains LTR. Soft wraps inherit the direction determined before
wrapping. Borders, list markers, table columns and fenced code retain their layout.

## Try the fork

Requires Node >=22.19.0. Clone the feature branch, or use this checkout:

```bash
git clone --branch feat/bidi https://github.com/mahziyarng98/pi.git pi-bidi
cd pi-bidi
npm ci --ignore-scripts
node packages/tui/test/bidi-demo.ts
node packages/tui/test/bidi-demo.ts --alt
```

The demo uses Pi's actual TUI components and needs no model credentials. Type into
the editor, move the caret with the keyboard, resize the terminal, and press Enter
to display the submitted logical text. Ctrl+C exits.

To run the coding agent from source, hydrate its model data and build the workspace
as described in the root README, then run:

```bash
node packages/coding-agent/dist/cli.js
```

This command is separate from an installed `pi`; no global install is needed.
`PI_BIDI=auto` is the default; `on` forces software rendering and `off` uses native
terminal behavior. See [terminal setup](../packages/coding-agent/docs/terminal-setup.md#persian-arabic-and-hebrew-text)
for detection and editing limits.

Kitty requires `force_ltr=yes`; its default RTL word reversal conflicts with
software visual-order output. `PI_BIDI=on` alone does not fix this. From the
checkout, open a separate test window without modifying your configuration:

```bash
kitty -o force_ltr=yes node packages/tui/test/bidi-demo.ts
# After building the workspace:
kitty -o force_ltr=yes node packages/coding-agent/dist/cli.js
```

Default Kitty is unsupported by this path. Use a font containing Arabic
presentation forms. Individual glyphs remain one terminal cell each; appearance
depends on the font and does not match full browser shaping in every font.

## How it works

Prose components analyze a whole logical paragraph using the Unicode Bidirectional
Algorithm before wrapping. Zero-cell APC metadata carries resolved levels and
one-to-one joining forms alongside logical text. The renderer reorders styled
graphemes within declared regions immediately before extracting the hardware caret.
Clipping selects visual cells and retains their original levels and joining context.
Search highlighting operates on logical text without splitting its paragraph.

The implementation is TypeScript with a pinned MIT `bidi-js` dependency. Arabic
forms and joining types come from checksum-pinned Unicode 16.0.0 data, under the
Unicode data license. There is no native runtime dependency or lam-alef contraction.
Font-dependent OpenType shaping and browser-equivalent visual editing are outside
this change. UBA data in bidi-js is Unicode 13.0.0.

## Verification

```bash
npm run check
cd packages/tui
node --test test/bidi-*.test.ts
node --test test/*.test.ts
```

Focused tests cover mixed scripts, continuation direction, brackets and digits,
joining and ZWNJ/ZWJ, graphemes, ANSI and OSC8 styles, caret mapping in both screen
modes, clipping, overlays, prose structure, resizing and logical submission.

Graphical captures of the demo used a temporary DejaVu Sans Mono font override:

| Terminal | Capture | Observed requirement |
|---|---|---|
| Alacritty 0.17.0 | [Demo](assets/bidi/alacritty.png) | Software order; font affects connections |
| foot 1.28.0 | [Demo](assets/bidi/foot.png) | Software order; font affects connections |
| Ghostty 1.4.0 | [Demo](assets/bidi/ghostty.png) | Software order; font affects connections |
| Kitty 0.49.2 | [Demo](assets/bidi/kitty-force-ltr.png) | `force_ltr=yes`; default Kitty fails |

These demonstrate paragraph order, fixed layout and the display limits of that
font. Native VTE/Konsole/mlterm behavior has not been graphically verified.

## Upstream submission

Pi requires a maintainer's `lgtm` approval before opening an upstream PR; see
[CONTRIBUTING.md](../CONTRIBUTING.md#before-submitting-a-pr). The branch is published
for review independently of that approval. Run the full upstream `./test.sh` suite
as well as `npm run check` before submitting an approved PR.
