# cburnett chess pieces

The twelve SVG files in this folder are the **cburnett** chess pieces by
[Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), licensed under the
[GNU General Public License, version 2 or later (GPLv2+)](https://www.gnu.org/licenses/gpl-2.0.txt).

## Source

Copied unchanged (byte for byte) from the Lichess server repository, `lichess-org/lila`:

- Repository: https://github.com/lichess-org/lila
- Commit: `00c993442cb49106bf8d51c6ff9ca0b44cc2f01e` (the tip of `master` when copied, 2026-12-21)
- Folder: https://github.com/lichess-org/lila/tree/00c993442cb49106bf8d51c6ff9ca0b44cc2f01e/public/piece/cburnett
- Each file was downloaded from
  `https://raw.githubusercontent.com/lichess-org/lila/00c993442cb49106bf8d51c6ff9ca0b44cc2f01e/public/piece/cburnett/<name>.svg`

## Licence, as checked at the source

The licence was read from the repository's `COPYING.md` at the same commit
(https://github.com/lichess-org/lila/blob/00c993442cb49106bf8d51c6ff9ca0b44cc2f01e/COPYING.md),
which lists the exception:

> public/piece/cburnett | [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett) | [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt)

GPLv2+ means "version 2 of the GPL or, at your option, any later version". This repository is
GPL-3.0-or-later (see `LICENSE` at the root), so the pieces are used here under GPL version 3,
as the "or later" clause allows.

## How they are used

`src/report/board-page/pieces.ts` reads these files and inlines each one as an SVG `<symbol>`
in the board page that `coach report --last` writes (M1-13). The page footer credits the set and
its author.

## SHA-256 of the copied files

```
48ff9dba84dae861b1a81ac58f4647e05cee8a827acad1618bf11beaedcce60d  bB.svg
2dc3caba39a67a707ebc27f4e41b727dd5252f4f49da695fc15cc2589dd92a47  bK.svg
72e1565fbc9024015dcb6ee28d918c876523119f6f552c0a40d3118c13a67e13  bN.svg
93e11e46deceff0768211a28df3e39c6d3427aa172bdb5e3928b025bd2858587  bP.svg
2d0162d1fe776ac5a4d307d4f6e5960804273edc0d3743f1c97a158f5a64c4b1  bQ.svg
5928b86919ae815f5d35dea8a25f5a84c3f8839468a137e429d42f618185cbcd  bR.svg
8bf4f38cc170686775f81158934301942b07e3f1162e76c6305e76d66aaa0910  wB.svg
09837f1f99dae2d05c2a0bfb5ce0fb9f37a95b124de44f428a08ae18d7b7c557  wK.svg
43d8bed9cd40836335072a20f52d30237e6e2cbe304ffb13e258fa1d576c156a  wN.svg
a8bd79f344ea69a577cdd7b11cbab7bbebfc157cce01c6d29b8f2edf1c44068e  wP.svg
9c0a960b360e08cea48eedab54e852107145de289b81a82fe27942045e2ab665  wQ.svg
05746153e11de3ff4a43d6725f704e226e5d5b49c6ff170ed598d3e9883f2cd5  wR.svg
```
