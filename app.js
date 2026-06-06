let knownWords = load("knownWords", []);
let missedWords = load("missedWords", []);
let favorites = load("favorites", []);
let selectedCats = new Set(CATS);
let currentDeck = [];
let flashIdx = 0;
let flashFlipped = false;

let quizDeck = [];
let quizIdx = 0;
let quizScore = 0;
let quizAnswered = false;

let revFilter = "All";

function init() {
  const cg = document.getElementById("catGrid");

  ["All", ...CATS].forEach(cat => {
    const p = document.createElement("button");
    p.className = "cat-pill" + (cat === "All" ? " sel" : "");
    p.textContent = cat.toLowerCase();
    p.onclick = () => toggleCat(cat, p);
    cg.appendChild(p);
  });

  buildReviewFilter();

  updateStats();   // <- add this
}
function updateStats() {
    const stats = document.getElementById("stats");

    if (!stats) return;

    const mastery = ALL.length
        ? Math.round((knownWords.length / ALL.length) * 100)
        : 0;

    stats.innerHTML = `
    <div class="stat">
        <span class="stat-number">${knownWords.length}</span>
        <span class="stat-label">Known</span>
    </div>

    <div class="stat">
        <span class="stat-number">${missedWords.length}</span>
        <span class="stat-label">Learning</span>
    </div>

    <div class="stat">
        <span class="stat-number">${mastery}%</span>
        <span class="stat-label">Mastery</span>
    </div>
    `;
}
function markCard(known) {
    const word = currentDeck[flashIdx].w;

    if (known) {
        if (!knownWords.includes(word)) {
            knownWords.push(word);
            save("knownWords", knownWords);
        }
    } else {
        if (!missedWords.includes(word)) {
            missedWords.push(word);
            save("missedWords", missedWords);
        }
    }

    updateStats();

    if (flashIdx < currentDeck.length - 1) {
        flashIdx++;
        renderFlash();
    }
}
function toggleCat(cat, el) {
  if (cat === "All") {
    selectedCats = new Set(CATS);

    document.querySelectorAll(".cat-pill").forEach((p, i) => {
      p.classList.toggle("sel", i === 0);
    });
  } else {
    selectedCats = new Set([cat]);

    document.querySelectorAll(".cat-pill").forEach(p => {
      p.classList.remove("sel");
    });

    el.classList.add("sel");
  }
}
function getFiltered() { return ALL.filter(c => selectedCats.has(c.cat)); }

function goHome() {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("home").classList.add("active");
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function startMode(mode) {
  const filtered = getFiltered();
  if (!filtered.length) return;
  if (mode === "flash") {
    currentDeck = shuffle([...filtered]);
    flashIdx = 0; flashFlipped = false;
    renderFlash();
    showScreen("flash");
  } else if (mode === "quiz") {
    quizDeck = shuffle([...filtered]);
    quizIdx = 0; quizScore = 0; quizAnswered = false;
    renderQuiz();
    showScreen("quiz");
  } else if (mode === "review") {
    renderReview();
    showScreen("review");
  }
}

function renderFlash() {
  const c = currentDeck[flashIdx];
  document.getElementById("flashWord").textContent = c.w;
  const tag = document.getElementById("flashTag");
  tag.textContent = c.cat.toLowerCase();
  tag.className = "tag " + c.type;
  document.getElementById("flashSentence").innerHTML = c.s + `<small>${c.cat}</small>`;
  const p = (flashIdx + 1) / currentDeck.length * 100;
  document.getElementById("flashProg").style.width = p + "%";
  document.getElementById("flashCount").textContent = `${flashIdx + 1} / ${currentDeck.length}`;
  document.getElementById("flashPrev").disabled = flashIdx === 0;
  document.getElementById("flashNext").disabled = flashIdx === currentDeck.length - 1;
  flashFlipped = false;
  document.getElementById("card3d").classList.remove("flipped");
}

function flipCard() { flashFlipped = !flashFlipped; document.getElementById("card3d").classList.toggle("flipped", flashFlipped); }
function flashNav(dir) { flashIdx = Math.max(0, Math.min(currentDeck.length - 1, flashIdx + dir)); renderFlash(); }
function shuffleDeck() { currentDeck = shuffle([...currentDeck]); flashIdx = 0; renderFlash(); }

function buildQuizSentence(card) {
  const { s, w } = card;
  if (/<em>/i.test(s)) {
    return s.replace(/<em>([^<]*)<\/em>/gi, '<span class="blank" data-part="$1"></span>');
  }
  const plain = s.replace(/<[^>]+>/g, "");
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(escaped, "i");
  if (re.test(plain)) {
    return plain.replace(re, '<span class="blank" data-part="$&"></span>');
  }
  return plain + ' <span class="blank" data-part=""></span>';
}

function getQuizDistractors(current, deck, count = 3) {
  const others = deck.filter(c => c.w !== current.w);
  const sameCat = others.filter(c => c.cat === current.cat);
  const sameType = others.filter(c => c.type === current.type);
  const pool = sameCat.length >= count ? sameCat
    : sameType.length >= count ? sameType
    : others;
  return shuffle([...pool]).slice(0, count).map(c => c.w);
}

function revealBlanks(correct, chosen) {
  const isCorrect = chosen === correct;
  document.querySelectorAll("#quizSentence .blank").forEach(b => {
    b.textContent = b.dataset.part;
    b.classList.add("filled", isCorrect ? "correct" : "wrong");
  });
}

function renderQuiz() {
  if (quizIdx >= quizDeck.length) { showResult(); return; }
  const c = quizDeck[quizIdx];
  quizAnswered = false;

  document.getElementById("quizSentence").innerHTML = buildQuizSentence(c);

  const tag = document.getElementById("quizTag");
  tag.textContent = c.cat.toLowerCase();
  tag.className = "tag " + c.type;

  const opts = shuffle([c.w, ...getQuizDistractors(c, quizDeck)]);

  const container = document.getElementById("quizOptions");
  container.innerHTML = "";
  opts.forEach((opt, i) => {
    const b = document.createElement("button");
    b.className = "quiz-opt";
    b.innerHTML = `<span class="quiz-opt-num">${i + 1}</span><span class="quiz-opt-text">${opt}</span>`;
    b.onclick = () => checkAnswer(opt, c, b);
    container.appendChild(b);
  });

  document.getElementById("quizFeedback").textContent = "";
  document.getElementById("quizFeedback").className = "quiz-feedback";
  document.getElementById("quizNext").classList.remove("show");
  const p = (quizIdx + 1) / quizDeck.length * 100;
  document.getElementById("quizProg").style.width = p + "%";
  document.getElementById("quizCount").textContent = `${quizIdx + 1} / ${quizDeck.length}`;
}

function checkAnswer(chosen, card, btn) {
  if (quizAnswered) return;
  quizAnswered = true;
  const correct = card.w;

  document.querySelectorAll(".quiz-opt").forEach(b => {
    b.classList.add("locked");
    if (b.querySelector(".quiz-opt-text").textContent === correct) b.classList.add("correct");
  });

  revealBlanks(correct, chosen);

  if (chosen === correct) {
    quizScore++;
    if (!knownWords.includes(correct)) {
      knownWords.push(correct);
      save("knownWords", knownWords);
    }
    const idx = missedWords.indexOf(correct);
    if (idx !== -1) {
      missedWords.splice(idx, 1);
      save("missedWords", missedWords);
    }
    document.getElementById("quizFeedback").textContent = "correct — see how it fits in the sentence.";
    document.getElementById("quizFeedback").className = "quiz-feedback correct-msg";
  } else {
    btn.classList.add("wrong");
    if (!missedWords.includes(correct)) {
      missedWords.push(correct);
      save("missedWords", missedWords);
    }
    document.getElementById("quizFeedback").textContent = `not quite — the answer is "${correct}".`;
    document.getElementById("quizFeedback").className = "quiz-feedback wrong-msg";
  }

  updateStats();
  document.getElementById("quizNext").classList.add("show");
}

function quizNext() { quizIdx++; renderQuiz(); }

function showResult() {
  const pct = quizDeck.length ? Math.round(quizScore / quizDeck.length * 100) : 0;
  document.getElementById("resultScore").textContent = `${quizScore}/${quizDeck.length}`;
  document.getElementById("resultPct").textContent = `${pct}%`;
  showScreen("result");
}

function buildReviewFilter() {
  const rf = document.getElementById("reviewFilter");
  ["All", ...CATS].forEach(cat => {
    const p = document.createElement("button");
    p.className = "rev-pill" + (cat === "All" ? " sel" : "");
    p.textContent = cat.toLowerCase();
    p.onclick = () => {
      revFilter = cat;
      document.querySelectorAll(".rev-pill").forEach(x => {
        x.classList.toggle("sel", x.textContent === cat.toLowerCase() || (cat === "All" && x.textContent === "all"));
      });
      renderReview();
    };
    rf.appendChild(p);
  });
}

function renderReview() {
  const filtered = ALL.filter(c => revFilter === "All" ? selectedCats.has(c.cat) : c.cat === revFilter);
  document.getElementById("reviewCount").textContent = `${filtered.length} words`;
  const byGroup = {};
  filtered.forEach(c => { if (!byGroup[c.cat]) byGroup[c.cat] = []; byGroup[c.cat].push(c); });
  const list = document.getElementById("reviewList");
  list.innerHTML = "";
  Object.entries(byGroup).forEach(([group, items]) => {
    const div = document.createElement("div");
    div.className = "review-group";
    div.innerHTML = `<div class="review-group-title">${group}</div>`;
    items.forEach(c => {
      const row = document.createElement("div");
      row.className = "review-item";
      row.innerHTML = `<div class="review-word">${c.w}</div><div class="review-sentence">${c.s}</div>`;
      div.appendChild(row);
    });
    list.appendChild(div);
  });
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
document.addEventListener("keydown", (e) => {
    if (document.getElementById("flash").classList.contains("active")) {
        if (e.key === "ArrowRight") document.getElementById("flashNext")?.click();
        if (e.key === "ArrowLeft") document.getElementById("flashPrev")?.click();
        if (e.key === " ") {
            e.preventDefault();
            document.querySelector(".card-scene")?.click();
        }
    }

    if (document.getElementById("quiz").classList.contains("active")) {
        if (quizAnswered && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            document.getElementById("quizNext")?.click();
            return;
        }
        if (!quizAnswered) {
            const num = parseInt(e.key, 10);
            if (num >= 1 && num <= 4) {
                const opts = document.querySelectorAll(".quiz-opt");
                opts[num - 1]?.click();
            }
        }
    }
});
init();
