# Chess library spike (M0-02)

Throwaway code that checks whether `chessops` does what `docs/SPEC.md` needs. The findings and decision are in `docs/adr/001-chess-library.md`.

Run it (Node 22.18 or newer):

    npm install
    node --test spike.test.ts

This folder is not part of the product. M0-01 excludes `spikes/` from typecheck, lint and tests.
