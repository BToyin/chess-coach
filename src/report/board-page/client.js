// The board page's script (M1-13 AC4, AC7). `render.ts` inlines it after `step` (from
// `step.ts`). It does no chess: it draws the boards, arrows and captions computed in Node and
// embedded as JSON, and binds the buttons, keys and move list to `step`.
(() => {
  const data = JSON.parse(document.getElementById("page-data").textContent);
  const SIZE = 100;
  const MARGIN = 30;
  const PIECES = {
    K: "wK",
    Q: "wQ",
    R: "wR",
    B: "wB",
    N: "wN",
    P: "wP",
    k: "bK",
    q: "bQ",
    r: "bR",
    b: "bB",
    n: "bN",
    p: "bP",
  };
  const VIEW_NAMES = { allowed: "What your move allowed", better: "The better move" };
  const white = data.orientation === "white";
  const lengths = data.blunders.map((b) => ({
    allowed: b.allowed.steps.length,
    better: b.betterLine.steps.length,
  }));
  const card = document.querySelector(".card");
  const board = document.getElementById("board");
  const caption = document.getElementById("caption");
  const captionView = document.getElementById("caption-view");
  const counter = document.getElementById("counter");
  const moves = document.getElementById("moves");
  const prev = document.getElementById("prev");
  const next = document.getElementById("next");
  let state = { blunder: 0, view: "allowed", step: 0 };

  /** Top-left corner of a square (a1 = 0) on the board, from the owner's side. */
  const corner = (square) => {
    const file = square % 8;
    const rank = Math.floor(square / 8);
    return [MARGIN + (white ? file : 7 - file) * SIZE, (white ? 7 - rank : rank) * SIZE];
  };
  const centre = (square) => corner(square).map((v) => v + SIZE / 2);
  const point = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

  const arrowShape = (arrow) => {
    const [x1, y1] = centre(arrow.from);
    const [x2, y2] = centre(arrow.to);
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const shaft = SIZE * 0.09;
    const head = SIZE * 0.24;
    const headLength = SIZE * 0.42;
    const tip = [x2 - ux * SIZE * 0.08, y2 - uy * SIZE * 0.08];
    const base = [tip[0] - ux * headLength, tip[1] - uy * headLength];
    const side = (p, w) => [p[0] - uy * w, p[1] + ux * w];
    const points = [
      side([x1, y1], shaft),
      side(base, shaft),
      side(base, head),
      tip,
      side(base, -head),
      side(base, -shaft),
      side([x1, y1], -shaft),
    ];
    return `<polygon class="arrow arrow-${arrow.kind}" points="${points.map(point).join(" ")}"/>`;
  };

  const drawBoard = (position) => {
    const parts = [];
    for (let square = 0; square < 64; square++) {
      const [x, y] = corner(square);
      const light = (Math.floor(square / 8) + (square % 8)) % 2 === 1;
      parts.push(
        `<rect class="${light ? "sq-light" : "sq-dark"}" x="${x}" y="${y}" width="${SIZE}" height="${SIZE}"/>`,
      );
    }
    for (const square of position.lastMove || []) {
      const [x, y] = corner(square);
      parts.push(`<rect class="last-move" x="${x}" y="${y}" width="${SIZE}" height="${SIZE}"/>`);
    }
    if (position.check !== null) {
      const [cx, cy] = centre(position.check);
      parts.push(`<circle class="check" cx="${cx}" cy="${cy}" r="${SIZE * 0.48}"/>`);
    }
    for (let square = 0; square < 64; square++) {
      const piece = PIECES[position.board[square]];
      if (!piece) continue;
      const [x, y] = corner(square);
      parts.push(
        `<use href="#piece-${piece}" x="${x}" y="${y}" width="${SIZE}" height="${SIZE}"/>`,
      );
    }
    if (position.arrow) parts.push(arrowShape(position.arrow));
    for (let i = 0; i < 8; i++) {
      const file = "abcdefgh"[white ? i : 7 - i];
      const rank = String(white ? 8 - i : i + 1);
      parts.push(
        `<text class="coord" x="${MARGIN + i * SIZE + SIZE / 2}" y="${8 * SIZE + 28}" text-anchor="middle">${file}</text>`,
      );
      parts.push(
        `<text class="coord" x="${MARGIN / 2}" y="${i * SIZE + SIZE / 2 + 10}" text-anchor="middle">${rank}</text>`,
      );
    }
    board.innerHTML = parts.join("");
  };

  const draw = () => {
    const blunder = data.blunders[state.blunder];
    const line = state.view === "allowed" ? blunder.allowed : blunder.betterLine;
    const position = line.steps[state.step];
    drawBoard(position);
    card.dataset.view = state.view;
    captionView.textContent = VIEW_NAMES[state.view];
    caption.textContent = position.caption;
    const total = line.moves.length;
    counter.textContent =
      state.step === 0 ? `Start · ${total} moves` : `Move ${state.step} of ${total}`;
    prev.disabled = state.step === 0;
    next.disabled = state.step === line.steps.length - 1;
    board.setAttribute("aria-label", `Chess board. ${position.caption}`);
    moves.replaceChildren(
      ...line.moves.map((label, i) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "move";
        button.textContent = label;
        if (state.step === i + 1) button.setAttribute("aria-current", "step");
        button.addEventListener("click", () => dispatch({ type: "goto", step: i + 1 }));
        item.append(button);
        return item;
      }),
    );
    for (const tab of document.querySelectorAll(".tab")) {
      tab.setAttribute("aria-pressed", String(tab.dataset.view === state.view));
    }
    for (const pick of document.querySelectorAll(".pick")) {
      pick.setAttribute("aria-pressed", String(Number(pick.dataset.blunder) === state.blunder));
    }
    for (const facts of document.querySelectorAll(".facts")) {
      facts.hidden = Number(facts.dataset.blunder) !== state.blunder;
    }
  };

  const dispatch = (action) => {
    // `step` is the pure function from step.ts, inlined before this script.
    state = step(state, action, lengths);
    draw();
  };

  prev.addEventListener("click", () => dispatch({ type: "previous" }));
  next.addEventListener("click", () => dispatch({ type: "next" }));
  for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => dispatch({ type: "view", view: tab.dataset.view }));
  }
  for (const pick of document.querySelectorAll(".pick")) {
    pick.addEventListener("click", () =>
      dispatch({ type: "blunder", blunder: Number(pick.dataset.blunder) }),
    );
  }
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") dispatch({ type: "previous" });
    else if (event.key === "ArrowRight") dispatch({ type: "next" });
    else return;
    event.preventDefault();
  });
  draw();
})();
