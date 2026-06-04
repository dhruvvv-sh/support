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

function renderQuiz() {
  if (quizIdx >= quizDeck.length) { showResult(); return; }
  const c = quizDeck[quizIdx];
  quizAnswered = false;

  const plain = c.s.replace(/<em>/g, "").replace(/<\/em>/g, "");
  const blankSentence = plain.replace(c.w, '<span class="blank"></span>');
  document.getElementById("quizSentence").innerHTML = blankSentence;

  const pool = quizDeck.filter((_, i) => i !== quizIdx);
  const distractors = shuffle(pool).slice(0, 3).map(x => x.w);
  const opts = shuffle([c.w, ...distractors]);

  const container = document.getElementById("quizOptions");
  container.innerHTML = "";
  opts.forEach(opt => {
    const b = document.createElement("button");
    b.className = "quiz-opt";
    b.textContent = opt;
    b.onclick = () => checkAnswer(opt, c.w, b);
    container.appendChild(b);
  });

  document.getElementById("quizFeedback").textContent = "";
  document.getElementById("quizNext").classList.remove("show");
  const p = (quizIdx + 1) / quizDeck.length * 100;
  document.getElementById("quizProg").style.width = p + "%";
  document.getElementById("quizCount").textContent = `${quizIdx + 1} / ${quizDeck.length}`;
}

function checkAnswer(chosen, correct, btn) {
  if (quizAnswered) return;
  quizAnswered = true;
  document.querySelectorAll(".quiz-opt").forEach(b => {
    b.classList.add("locked");
    if (b.textContent === correct) b.classList.add("correct");
  });
  if (chosen === correct) {
    quizScore++;
    document.getElementById("quizFeedback").textContent = "correct.";
  } else {
    btn.classList.add("wrong");
    document.getElementById("quizFeedback").textContent = `not quite — the answer is: ${correct}`;
  }
  document.getElementById("quizNext").classList.add("show");
}

function quizNext() { quizIdx++; renderQuiz(); }

function showResult() {
  document.getElementById("resultScore").textContent = `${quizScore}/${quizDeck.length}`;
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

    if (e.key === "ArrowRight") {
        document.getElementById("flashNext")?.click();
    }

    if (e.key === "ArrowLeft") {
        document.getElementById("flashPrev")?.click();
    }

    if (e.key === " ") {
        e.preventDefault();
        document.querySelector(".card-scene")?.click();
    }
});
init();
