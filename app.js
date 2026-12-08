let knownWords = load("knownWords", []);
let missedWords = load("missedWords", []);
let favorites = load("favorites", []);
let wordMeta = loadJSON("wordMeta", {});
let dailyLog = loadJSON("dailyLog", { date: "", learned: [] });
let selectedCats = new Set(CATS);
let currentDeck = [];
let flashIdx = 0;
let flashFlipped = false;

let quizDeck = [];
let quizIdx = 0;
let quizScore = 0;
let quizAnswered = false;
let quizHadMistake = false;
let quizAwaitingChoice = false;

let revFilter = "All";
let sessionStartKnown = new Set();
let sessionNewlyKnown = [];
let sessionMode = "quiz";
let sessionCards = [];

const SRS_GAP_MS = [0, 3 * 60000, 15 * 60000, 60 * 60000, 6 * 3600000, 24 * 3600000];

function getScopeWords() {
  return ALL.filter(c => selectedCats.has(c.cat));
}

function setWordStatus(word, status) {
  const knownIdx = knownWords.indexOf(word);
  const missedIdx = missedWords.indexOf(word);

  if (status === "known") {
    if (knownIdx === -1) knownWords.push(word);
    if (missedIdx !== -1) missedWords.splice(missedIdx, 1);
  } else if (status === "learning") {
    if (missedIdx === -1) missedWords.push(word);
    if (knownIdx !== -1) knownWords.splice(knownIdx, 1);
  }

  save("knownWords", knownWords);
  save("missedWords", missedWords);
}

function getWordStatus(word) {
  if (knownWords.includes(word)) return "known";
  if (missedWords.includes(word)) return "learning";
  return "new";
}

function getWordMeta(word) {
  if (!wordMeta[word]) wordMeta[word] = { streak: 0, nextDue: 0 };
  return wordMeta[word];
}

function recordReview(word, correct) {
  const meta = getWordMeta(word);
  meta.lastSeen = Date.now();
  if (correct) {
    meta.streak = Math.min(meta.streak + 1, SRS_GAP_MS.length - 1);
    meta.nextDue = Date.now() + SRS_GAP_MS[meta.streak];
  } else {
    meta.streak = 0;
    meta.nextDue = Date.now();
  }
  save("wordMeta", wordMeta);
}

function buildStudyDeck(cards) {
  const now = Date.now();
  const due = [], learning = [], fresh = [], known = [];
  cards.forEach(c => {
    const status = getWordStatus(c.w);
    if (status !== "new" && getWordMeta(c.w).nextDue <= now) due.push(c);
    else if (status === "learning") learning.push(c);
    else if (status === "new") fresh.push(c);
    else known.push(c);
  });
  due.sort((a, b) => getWordMeta(a.w).nextDue - getWordMeta(b.w).nextDue);
  return [...due, ...shuffle(learning), ...shuffle(fresh), ...shuffle(known)];
}

function startSession() {
  sessionStartKnown = new Set(knownWords);
  sessionNewlyKnown = [];
}

function onWordLearned(word) {
  if (!sessionStartKnown.has(word) && !sessionNewlyKnown.includes(word)) {
    sessionNewlyKnown.push(word);
    recordDailyLearned(word);
  }
}

function localDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function recordDailyLearned(word) {
  const today = localDateKey();
  if (dailyLog.date !== today) dailyLog = { date: today, learned: [] };
  if (!dailyLog.learned.includes(word)) dailyLog.learned.push(word);
  save("dailyLog", dailyLog);
}

function getTodayLearnedCount() {
  const today = localDateKey();
  return dailyLog.date === today ? dailyLog.learned.length : 0;
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const btn = document.getElementById("themeToggle");
  if (btn) btn.textContent = theme === "dark" ? "☀" : "◐";
}

function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  save("theme", next);
}

function init() {
  const cg = document.getElementById("catGrid");

  ["All", ...CATS].forEach(cat => {
    const p = document.createElement("button");
    p.className = "cat-pill" + (cat === "All" ? " sel" : "");
    p.textContent = cat === "All" ? "All categories" : cat;
    p.setAttribute("aria-pressed", String(cat === "All"));
    p.onclick = () => toggleCat(cat, p);
    cg.appendChild(p);
  });

  buildReviewFilter();
  applyTheme(loadJSON("theme", "light"));
  updateStats();
  updateStudyModes();
}

function updateStats() {
  const scope = getScopeWords();
  const scopeSet = new Set(scope.map(c => c.w));
  const knownInScope = knownWords.filter(w => scopeSet.has(w)).length;
  const learningInScope = missedWords.filter(w => scopeSet.has(w)).length;
  const newInScope = Math.max(0, scope.length - knownInScope - learningInScope);
  const mastery = scope.length ? Math.round(knownInScope / scope.length * 100) : 0;
  const total = scope.length || 1;

  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set("statPct", `${mastery}%`);
  set("statKnown", knownInScope);
  set("statLearning", learningInScope);
  set("statNew", newInScope);
  set("statScope", `${knownInScope + learningInScope + newInScope} words in filter`);

  const segKnown = document.getElementById("statSegKnown");
  const segLearning = document.getElementById("statSegLearning");
  const knownPct = knownInScope / total * 100;
  const learningPct = learningInScope / total * 100;
  if (segKnown) segKnown.style.width = knownInScope ? `${Math.max(knownPct, 0.8)}%` : "0%";
  if (segLearning) segLearning.style.width = learningInScope ? `${Math.max(learningPct, 0.8)}%` : "0%";
}

function showResetConfirm() {
  const confirm = document.getElementById("statConfirm");
  const legend = document.getElementById("statsLegend");
  const btn = document.getElementById("statResetBtn");
  if (confirm) confirm.hidden = false;
  if (legend) legend.hidden = true;
  if (btn) btn.hidden = true;
}

function cancelReset() {
  const confirm = document.getElementById("statConfirm");
  const legend = document.getElementById("statsLegend");
  const btn = document.getElementById("statResetBtn");
  if (confirm) confirm.hidden = true;
  if (legend) legend.hidden = false;
  if (btn) btn.hidden = false;
}

function updateStudyModes() {
  const scope = getScopeWords();
  const now = Date.now();

  const learningRow = document.getElementById("learningModeRow");
  if (learningRow) {
    const learning = scope.filter(c => missedWords.includes(c.w));
    const due = learning.filter(c => getWordMeta(c.w).nextDue <= now);
    learningRow.style.display = learning.length ? "flex" : "none";
    learningRow.querySelector(".learning-count").textContent = learning.length;
    const dueEl = learningRow.querySelector(".due-count");
    if (dueEl) dueEl.textContent = due.length;
  }

  const unknownRow = document.getElementById("unknownModeRow");
  if (unknownRow) {
    const count = scope.filter(c => getWordStatus(c.w) === "new").length;
    unknownRow.style.display = count ? "flex" : "none";
    unknownRow.querySelector(".unknown-count").textContent = count;
  }
}

function confirmReset() {
  knownWords = [];
  missedWords = [];
  wordMeta = {};
  dailyLog = { date: "", learned: [] };
  save("knownWords", knownWords);
  save("missedWords", missedWords);
  save("wordMeta", wordMeta);
  save("dailyLog", dailyLog);
  cancelReset();
  updateStats();
  updateStudyModes();
}

function markCard(known) {
  const word = currentDeck[flashIdx].w;
  setWordStatus(word, known ? "known" : "learning");
  recordReview(word, known);
  if (known) onWordLearned(word);
  updateStats();
  updateStudyModes();

  if (flashIdx < currentDeck.length - 1) {
    flashIdx++;
    renderFlash();
  } else {
    showFlashResult();
  }
}
function toggleCat(cat, el) {
  if (cat === "All") {
    selectedCats = new Set(CATS);

    document.querySelectorAll(".cat-pill").forEach((p, i) => {
      p.classList.toggle("sel", i === 0);
      p.setAttribute("aria-pressed", String(i === 0));
    });
  } else {
    selectedCats = new Set([cat]);

    document.querySelectorAll(".cat-pill").forEach(p => {
      p.classList.remove("sel");
      p.setAttribute("aria-pressed", "false");
    });

    el.classList.add("sel");
    el.setAttribute("aria-pressed", "true");
  }
  updateStats();
  updateStudyModes();
}
function getFiltered() { return ALL.filter(c => selectedCats.has(c.cat)); }

function goHome() {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("home").classList.add("active");
  updateStats();
  updateStudyModes();
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function startMode(mode, deckOverride) {
  const filtered = deckOverride || getFiltered();
  if (!filtered.length) return;
  const notice = document.getElementById("quizUnavailable");
  notice.hidden = true;
  if (mode === "quiz" && !filtered.some(c => QUIZ_EXPLANATIONS[c.w])) {
    notice.hidden = false;
    goHome();
    return;
  }
  startSession();
  if (mode === "flash" || mode === "quiz") {
    sessionMode = mode;
    sessionCards = [...filtered];
  }
  if (mode === "flash") {
    currentDeck = buildStudyDeck([...filtered]);
    flashIdx = 0; flashFlipped = false;
    renderFlash();
    showScreen("flash");
  } else if (mode === "quiz") {
    quizDeck = buildStudyDeck(filtered.filter(c => QUIZ_EXPLANATIONS[c.w]));
    quizIdx = 0; quizScore = 0; quizAnswered = false;
    renderQuiz();
    showScreen("quiz");
  } else if (mode === "review") {
    const search = document.getElementById("reviewSearch");
    if (search) search.value = "";
    renderReview();
    showScreen("review");
  }
}

function startLearningMode(mode) {
  const learning = getFiltered().filter(c => missedWords.includes(c.w));
  if (!learning.length) return;
  startMode(mode, learning);
}

function startUnknownMode(mode) {
  const unknown = getFiltered().filter(c => getWordStatus(c.w) === "new");
  if (!unknown.length) return;
  startMode(mode, shuffle([...unknown]));
}

function renderFlash() {
  const c = currentDeck[flashIdx];
  document.getElementById("flashWord").textContent = c.w;
  document.getElementById("flashCategory").textContent = c.cat;
  const p = (flashIdx + 1) / currentDeck.length * 100;
  document.getElementById("flashProg").style.width = p + "%";
  document.getElementById("flashCount").textContent = `${flashIdx + 1} / ${currentDeck.length}`;
  document.getElementById("flashPrev").disabled = flashIdx === 0;
  document.getElementById("flashNext").disabled = flashIdx === currentDeck.length - 1;
  flashFlipped = false;
  document.getElementById("card3d").classList.remove("flipped");
  const scene = document.querySelector(".card-scene");
  scene.setAttribute("aria-pressed", "false");
  scene.setAttribute("aria-label", `${c.w}. Reveal category`);
  document.getElementById("flashFront").setAttribute("aria-hidden", "false");
  document.getElementById("flashBack").setAttribute("aria-hidden", "true");
}

function flipCard() {
  flashFlipped = !flashFlipped;
  document.getElementById("card3d").classList.toggle("flipped", flashFlipped);
  const card = currentDeck[flashIdx];
  const scene = document.querySelector(".card-scene");
  scene.setAttribute("aria-pressed", String(flashFlipped));
  scene.setAttribute("aria-label", flashFlipped ? `${card.w}: ${card.cat}. Show word` : `${card.w}. Reveal category`);
  document.getElementById("flashFront").setAttribute("aria-hidden", String(flashFlipped));
  document.getElementById("flashBack").setAttribute("aria-hidden", String(!flashFlipped));
}
function flashNav(dir) { flashIdx = Math.max(0, Math.min(currentDeck.length - 1, flashIdx + dir)); renderFlash(); }
function shuffleDeck() { currentDeck = shuffle([...currentDeck]); flashIdx = 0; renderFlash(); }

function quizAnswer(card) {
  return [...card.s.matchAll(/<em>(.*?)<\/em>/gi)].map(match => match[1]).join(" … ");
}

function normalizeQuizAnswer(value) {
  return value.toLocaleLowerCase().trim().replace(/[’‘]/g, "'").replace(/\s+/g, " ").replace(/[.,;:!?]+$/g, "");
}

function renderQuiz() {
  if (quizIdx >= quizDeck.length) { showResult(); return; }
  const card = quizDeck[quizIdx];
  quizAnswered = false;
  quizHadMistake = false;
  quizAwaitingChoice = false;
  document.getElementById("quizSentence").textContent = card.s.replace(/<\/?em>/gi, "");
  document.getElementById("quizForm").reset();
  document.getElementById("quizSubmit").disabled = false;
  document.getElementById("quizFeedback").textContent = "";
  document.getElementById("quizFeedback").className = "quiz-feedback";
  document.getElementById("quizRetryActions").hidden = true;
  const next = document.getElementById("quizNext");
  next.hidden = true;
  next.classList.remove("show");
  document.getElementById("quizProg").style.width = ((quizIdx + 1) / quizDeck.length * 100) + "%";
  document.getElementById("quizCount").textContent = `${quizIdx + 1} / ${quizDeck.length}`;
}

function submitQuiz(event) {
  event.preventDefault();
  if (quizAnswered || quizAwaitingChoice) return;
  const card = quizDeck[quizIdx];
  const selected = document.querySelector('input[name="relationship"]:checked');
  const word = document.getElementById("quizWord").value;
  const feedback = document.getElementById("quizFeedback");
  if (!selected || !word.trim()) {
    feedback.textContent = "Choose a relationship and enter a word or phrase first.";
    feedback.className = "quiz-feedback wrong-msg";
    return;
  }
  const [relationship, reason] = QUIZ_EXPLANATIONS[card.w];
  if (selected.value === relationship && normalizeQuizAnswer(word) === normalizeQuizAnswer(quizAnswer(card))) {
    quizAnswered = true;
    if (!quizHadMistake) {
      quizScore++;
      recordReview(card.w, true);
      if (getWordStatus(card.w) === "known" || getWordMeta(card.w).streak >= 2) {
        setWordStatus(card.w, "known");
        onWordLearned(card.w);
      } else setWordStatus(card.w, "learning");
    }
    feedback.textContent = `Correct. ${reason}`;
    feedback.className = "quiz-feedback correct-msg";
    finishQuizQuestion();
  } else {
    if (!quizHadMistake) {
      quizHadMistake = true;
      setWordStatus(card.w, "learning");
      recordReview(card.w, false);
    }
    quizAwaitingChoice = true;
    document.getElementById("quizSubmit").disabled = true;
    feedback.textContent = "Not quite. Try again, or show the answer and reason.";
    feedback.className = "quiz-feedback wrong-msg";
    document.getElementById("quizRetryActions").hidden = false;
    updateStats();
    updateStudyModes();
  }
}

function retryQuestion() {
  quizAwaitingChoice = false;
  document.getElementById("quizSubmit").disabled = false;
  document.getElementById("quizRetryActions").hidden = true;
  document.getElementById("quizFeedback").textContent = "Try another answer.";
  document.getElementById("quizWord").focus();
}

function revealAnswer() {
  if (!quizAwaitingChoice || quizAnswered) return;
  const card = quizDeck[quizIdx];
  const [relationship, reason] = QUIZ_EXPLANATIONS[card.w];
  quizAnswered = true;
  document.getElementById("quizFeedback").textContent = `Answer: ${relationship} — “${quizAnswer(card)}”. ${reason}`;
  document.getElementById("quizFeedback").className = "quiz-feedback";
  finishQuizQuestion();
}

function finishQuizQuestion() {
  document.getElementById("quizSubmit").disabled = true;
  document.getElementById("quizRetryActions").hidden = true;
  const next = document.getElementById("quizNext");
  next.hidden = false;
  next.classList.add("show");
  updateStats();
  updateStudyModes();
}

function quizNext() { quizIdx++; renderQuiz(); }

function showResult() {
  const pct = quizDeck.length ? Math.round(quizScore / quizDeck.length * 100) : 0;
  document.getElementById("resultLabel").textContent = "correct on the first try";
  document.getElementById("resultScore").textContent = `${quizScore}/${quizDeck.length}`;
  document.getElementById("resultPct").textContent = `${pct}%`;

  const summary = document.getElementById("resultSummary");
  const todayCount = getTodayLearnedCount();
  const sessionCount = sessionNewlyKnown.length;

  if (sessionCount > 0) {
    summary.textContent = sessionCount === 1
      ? "you learned 1 new word this session"
      : `you learned ${sessionCount} new words this session`;
    summary.hidden = false;
  } else {
    summary.hidden = true;
  }

  const daily = document.getElementById("resultDaily");
  if (todayCount > 0) {
    daily.textContent = todayCount === 1
      ? "1 word learned today"
      : `${todayCount} words learned today`;
    daily.hidden = false;
  } else {
    daily.hidden = true;
  }

  showScreen("result");
}

function showFlashResult() {
  document.getElementById("resultScore").textContent = "✓";
  document.getElementById("resultPct").textContent = `${currentDeck.length} cards in this session`;
  document.getElementById("resultLabel").textContent = "session complete";
  document.getElementById("resultSummary").hidden = true;
  document.getElementById("resultDaily").hidden = true;
  showScreen("result");
}

function retrySession() { startMode(sessionMode, sessionCards); }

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
  const query = (document.getElementById("reviewSearch")?.value || "").trim().toLowerCase();
  let filtered = ALL.filter(c => revFilter === "All" ? selectedCats.has(c.cat) : c.cat === revFilter);

  if (query) {
    filtered = filtered.filter(c => {
      const plain = c.s.replace(/<[^>]+>/g, "").toLowerCase();
      return c.w.toLowerCase().includes(query) || plain.includes(query);
    });
  }

  document.getElementById("reviewCount").textContent = query
    ? `${filtered.length} match${filtered.length === 1 ? "" : "es"}`
    : `${filtered.length} words`;

  const list = document.getElementById("reviewList");
  list.innerHTML = "";

  if (!filtered.length) {
    list.innerHTML = `<p class="review-empty">${query ? "no words match your search" : "no words in this filter"}</p>`;
    return;
  }

  const byGroup = {};
  filtered.forEach(c => { if (!byGroup[c.cat]) byGroup[c.cat] = []; byGroup[c.cat].push(c); });

  Object.entries(byGroup).forEach(([group, items]) => {
    const div = document.createElement("div");
    div.className = "review-group";
    div.innerHTML = `<div class="review-group-title">${group}</div>`;
    items.forEach(c => {
      const status = getWordStatus(c.w);
      const badge = status === "new" ? "" : `<span class="word-status ${status}">${status}</span>`;
      const row = document.createElement("div");
      row.className = "review-item";
      row.innerHTML = `<div class="review-word">${c.w}${badge}</div><div class="review-sentence">${c.s}</div>`;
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
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
    if (document.getElementById("flash").classList.contains("active")) {
        if (e.key === "ArrowRight") document.getElementById("flashNext")?.click();
        if (e.key === "ArrowLeft") document.getElementById("flashPrev")?.click();
        if (e.key === " ") {
            e.preventDefault();
            document.querySelector(".card-scene")?.click();
        }
        if (e.key === "k" || e.key === "K") markCard(true);
        if (e.key === "l" || e.key === "L") markCard(false);
    }


});
init();
