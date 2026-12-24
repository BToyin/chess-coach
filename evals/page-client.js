// The review page's script (M2-04 AC2): shows one example at a time and keeps the answers.
// `page.ts` puts it inside the page. Without it, every example is shown one under the other.
(() => {
  const KEY = "chess-coach:example-review-2b";
  const cards = [...document.querySelectorAll(".example")];
  const ids = cards.map((card) => card.dataset.id);
  const byId = (id) => document.getElementById(id);
  const [prev, next, skip, text, status] = ["prev", "next", "skip", "text", "status"].map(byId);
  let answers = {};
  let at = 0;

  // Storage can be blocked, for example for a file opened from disk. The page works without it.
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const id of ids) {
      if (["yes", "no", "not sure"].includes(saved[id])) answers[id] = saved[id];
    }
  } catch {
    answers = {};
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(answers));
    } catch {
      // The answers stay on the page and in the text box.
    }
  };

  /** The next example without an answer after this one, starting over at the end; -1 if none. */
  const unanswered = () => {
    for (let i = 1; i <= ids.length; i++) {
      const index = (at + i) % ids.length;
      if (!answers[ids[index]]) return index;
    }
    return -1;
  };

  const draw = () => {
    const done = ids.filter((id) => answers[id]);
    cards.forEach((card, i) => {
      card.hidden = i !== at;
      for (const button of card.querySelectorAll(".answer")) {
        button.setAttribute("aria-pressed", String(button.dataset.answer === answers[ids[i]]));
      }
    });
    byId("count").textContent = `${done.length} of ${ids.length} answered`;
    byId("bar").value = done.length;
    text.value = done.map((id) => `${id} ${answers[id]}`).join(", ");
    prev.disabled = at === 0;
    next.disabled = at === cards.length - 1;
    next.classList.toggle("ready", Boolean(answers[ids[at]]) && !next.disabled);
    skip.disabled = [-1, at].includes(unanswered());
  };

  const go = (index) => {
    at = index;
    draw();
    cards[at].querySelector("h2").focus({ preventScroll: true });
    cards[at].scrollIntoView({ block: "start" });
  };

  cards.forEach((card, i) => {
    for (const button of card.querySelectorAll(".answer")) {
      button.addEventListener("click", () => {
        answers[ids[i]] = button.dataset.answer;
        status.textContent = "";
        save();
        draw();
      });
    }
  });
  prev.addEventListener("click", () => go(at - 1));
  next.addEventListener("click", () => go(at + 1));
  skip.addEventListener("click", () => go(unanswered()));

  byId("copy").addEventListener("click", async () => {
    if (!text.value) {
      status.textContent = "Nothing to copy yet. Answer an example first.";
      return;
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(text.value);
      copied = true;
    } catch {
      text.focus();
      text.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
    }
    status.textContent = copied
      ? "Copied. Paste it into your reply."
      : "Your browser blocked copying. The text below is selected, so copy it from there.";
  });

  byId("nav").hidden = false;
  const first = ids.findIndex((id) => !answers[id]);
  at = first === -1 ? 0 : first;
  draw();
})();
