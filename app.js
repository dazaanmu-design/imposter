const STORAGE_PLAYERS = "imposterArenaPlayersV4";
const STORAGE_USED_WORDS = "imposterArenaUsedWordsV4";

const state = {
  players: [],
  roles: [],
  word: "",
  imposterWord: "",
  category: "",
  revealIndex: 0,
  timerSeconds: 180,
  timerInitial: 180,
  timerId: null,
  timerRunning: false,
  voteIndex: 0,
  votes: [],
  lastVote: null,
  lastVoteRole: null,
  mrWhiteGuess: null
};

const $ = (id) => document.getElementById(id);
const screens = ["setupScreen", "revealScreen", "playScreen", "resultScreen"];

function allUniqueWords() {
  const words = Object.values(window.WORD_PACKS || {}).flat();
  return [...new Map(words.map((word) => [normalizeKey(word), word])).values()];
}

function getWordsForCategory(category) {
  if (category === "__all") return allUniqueWords();
  return window.WORD_PACKS?.[category] || [];
}

function totalWordCount() {
  return allUniqueWords().length;
}

function usedWordsSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_USED_WORDS) || "[]"));
  } catch {
    return new Set();
  }
}

function saveUsedWords(set) {
  localStorage.setItem(STORAGE_USED_WORDS, JSON.stringify([...set]));
}

function pickRoundWords(category) {
  const pool = getWordsForCategory(category);
  const uniquePool = [...new Map(pool.map((word) => [normalizeKey(word), word])).values()];

  if (uniquePool.length < 2) {
    alert("Kategori ini butuh minimal 2 kata berbeda untuk mode Imposter.");
    return null;
  }

  let used = usedWordsSet();
  let unused = uniquePool.filter((word) => !used.has(normalizeKey(word)));

  if (unused.length < 2) {
    const poolKeys = new Set(uniquePool.map(normalizeKey));
    used = new Set([...used].filter((key) => !poolKeys.has(key)));
    unused = [...uniquePool];
    showToast("Stok kata kategori ini hampir habis. Riwayat kata kategori di-reset otomatis.");
  }

  const civilianWord = pickRandom(unused);
  let imposterCandidates = unused.filter((word) => normalizeKey(word) !== normalizeKey(civilianWord));
  if (imposterCandidates.length === 0) {
    imposterCandidates = uniquePool.filter((word) => normalizeKey(word) !== normalizeKey(civilianWord));
  }
  const imposterWord = pickRandom(imposterCandidates);

  used.add(normalizeKey(civilianWord));
  used.add(normalizeKey(imposterWord));
  saveUsedWords(used);
  updateCategoryInfo();

  return { civilianWord, imposterWord };
}

function normalizeKey(value) {
  return String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeGuess(value) {
  return normalizeKey(value);
}

function showScreen(id) {
  screens.forEach((screenId) => $(screenId).classList.toggle("active", screenId === id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function parsePlayers(input) {
  return input
    .split(/[\n,]/)
    .map((name) => name.trim())
    .filter(Boolean)
    .filter((name, index, arr) => arr.findIndex((x) => x.toLowerCase() === name.toLowerCase()) === index);
}

function getPlayerNamesFromEditor() {
  const inputs = [...document.querySelectorAll(".player-name-input")];
  return inputs
    .map((input) => input.value.trim())
    .filter(Boolean)
    .filter((name, index, arr) => arr.findIndex((x) => x.toLowerCase() === name.toLowerCase()) === index);
}

function syncPlayersInput() {
  const names = getPlayerNamesFromEditor();
  $("playersInput").value = names.join("\n");
  updateRoleLimits();
}

function renderPlayerEditor(players = []) {
  const editor = $("playerEditor");
  const normalized = players.length ? players : ["", "", "", ""];
  editor.innerHTML = normalized.map((name, index) => playerRowTemplate(name, index)).join("");
  bindPlayerRows();
  syncPlayersInput();
}

function playerRowTemplate(name, index) {
  return `
    <div class="player-row" data-index="${index}">
      <span class="player-number">${index + 1}</span>
      <input class="player-name-input" type="text" value="${escapeAttr(name)}" placeholder="Nama pemain ${index + 1}" autocomplete="off" />
      <button class="icon-btn remove-player-btn" type="button" aria-label="Hapus pemain">×</button>
    </div>
  `;
}

function bindPlayerRows() {
  document.querySelectorAll(".player-name-input").forEach((input) => {
    if (input.dataset.bound === "1") return;
    input.dataset.bound = "1";
    input.addEventListener("input", syncPlayersInput);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addPlayerRow();
      }
    });
  });
  document.querySelectorAll(".remove-player-btn").forEach((button) => {
    if (button.dataset.bound === "1") return;
    button.dataset.bound = "1";
    button.addEventListener("click", () => {
      const rows = [...document.querySelectorAll(".player-row")];
      if (rows.length <= 3) {
        showToast("Minimal 3 slot pemain harus tersedia.");
        return;
      }
      button.closest(".player-row")?.remove();
      renumberPlayerRows();
      syncPlayersInput();
    });
  });
}

function renumberPlayerRows() {
  document.querySelectorAll(".player-row").forEach((row, index) => {
    row.dataset.index = String(index);
    row.querySelector(".player-number").textContent = String(index + 1);
    row.querySelector(".player-name-input").placeholder = `Nama pemain ${index + 1}`;
  });
}

function addPlayerRow(name = "") {
  const editor = $("playerEditor");
  const index = document.querySelectorAll(".player-row").length;
  editor.insertAdjacentHTML("beforeend", playerRowTemplate(name, index));
  bindPlayerRows();
  const lastInput = editor.querySelector(".player-row:last-child .player-name-input");
  lastInput?.focus();
  syncPlayersInput();
}

function initCategories() {
  const select = $("categorySelect");
  const categories = Object.keys(window.WORD_PACKS || {});
  select.innerHTML = [
    `<option value="__all">Random Semua Kategori (${totalWordCount()} kata)</option>`,
    ...categories.map((category) => `<option value="${escapeAttr(category)}">${escapeHtml(category)} (${getWordsForCategory(category).length} kata)</option>`)
  ].join("");
  updateCategoryInfo();
  $("wordBankCount").textContent = `${totalWordCount()}+`;
}

function updateCategoryInfo() {
  const category = $("categorySelect")?.value || "__all";
  const pool = getWordsForCategory(category);
  const used = usedWordsSet();
  const unused = pool.filter((word) => !used.has(normalizeKey(word))).length;
  const label = category === "__all" ? "semua kategori" : category;
  if ($("categoryInfo")) {
    $("categoryInfo").textContent = `${unused} dari ${pool.length} kata di ${label} masih belum pernah keluar di browser ini. Setiap ronde memakai 2 kata: kata Crewmate dan kata Imposter.`;
  }
}

function updateRoleLimits() {
  const players = getPlayerNamesFromEditor().length ? getPlayerNamesFromEditor() : parsePlayers($("playersInput")?.value || "");
  const maxHidden = Math.max(1, players.length - 1);
  $("imposterCount").max = String(Math.min(5, maxHidden));
  $("mrWhiteCount").max = String(Math.min(3, maxHidden));
}

function startGame(event) {
  event.preventDefault();
  syncPlayersInput();
  const players = parsePlayers($("playersInput").value);
  const imposterCount = Number($("imposterCount").value);
  const mrWhiteCount = Number($("mrWhiteCount").value);
  const category = $("categorySelect").value;
  const timerMinutes = Number($("timerMinutes").value);

  if (players.length < 3) {
    alert("Minimal 3 pemain ya.");
    return;
  }
  if (imposterCount < 0 || mrWhiteCount < 0) {
    alert("Jumlah role tidak boleh minus.");
    return;
  }
  if (imposterCount + mrWhiteCount < 1) {
    alert("Minimal harus ada 1 Imposter atau 1 Mr White.");
    return;
  }
  if (imposterCount + mrWhiteCount >= players.length) {
    alert("Total Imposter + Mr White harus lebih sedikit dari jumlah pemain.");
    return;
  }

  const words = pickRoundWords(category);
  if (!words) return;

  state.players = players;
  state.category = category;
  state.word = words.civilianWord;
  state.imposterWord = words.imposterWord;
  state.revealIndex = 0;
  state.timerInitial = timerMinutes * 60;
  state.timerSeconds = state.timerInitial;
  state.voteIndex = 0;
  state.votes = [];
  state.lastVote = null;
  state.lastVoteRole = null;
  state.mrWhiteGuess = null;

  const shuffledIndexes = shuffle(players.map((_, i) => i));
  const imposterIndexes = new Set(shuffledIndexes.slice(0, imposterCount));
  const whiteIndexes = new Set(shuffledIndexes.slice(imposterCount, imposterCount + mrWhiteCount));

  state.roles = players.map((name, index) => {
    let role = "CREWMATE";
    if (imposterIndexes.has(index)) role = "IMPOSTER";
    if (whiteIndexes.has(index)) role = "MR_WHITE";
    return { name, role };
  });

  localStorage.setItem(STORAGE_PLAYERS, players.join("\n"));
  resetRevealCard();
  renderReveal();
  showScreen("revealScreen");
}

function resetRevealCard() {
  const card = $("secretCard");
  card.className = "secret-card locked";
  card.querySelector(".lock-content").classList.remove("hidden");
  card.querySelector(".role-content").classList.add("hidden");
  $("revealBtn").classList.remove("hidden");
  $("nextPlayerBtn").classList.add("hidden");
}

function renderReveal() {
  const current = state.roles[state.revealIndex];
  $("currentPlayerName").textContent = current.name;
  $("revealProgress").textContent = `Pemain ${state.revealIndex + 1} dari ${state.players.length}`;
  const progress = ((state.revealIndex) / state.players.length) * 100;
  $("revealBar").style.width = `${progress}%`;
}

function revealRole() {
  const current = state.roles[state.revealIndex];
  const roleLabel = $("roleLabel");
  const card = $("secretCard");

  roleLabel.className = "role-label";
  card.className = "secret-card";

  if (current.role === "CREWMATE") {
    roleLabel.textContent = "KAMU CREWMATE";
    $("secretWord").textContent = state.word;
    $("roleHint").textContent = "Ini kata mayoritas. Saat diskusi, beri clue yang aman dan jangan sebut kata langsung.";
  }

  if (current.role === "IMPOSTER") {
    roleLabel.textContent = "KAMU IMPOSTER";
    roleLabel.classList.add("imposter");
    card.classList.add("imposter-card");
    $("secretWord").textContent = state.imposterWord;
    $("roleHint").textContent = "Kata kamu berbeda dari Crewmate. Dengarkan clue mayoritas dan jangan terlihat berbeda.";
  }

  if (current.role === "MR_WHITE") {
    roleLabel.textContent = "KAMU MR WHITE";
    roleLabel.classList.add("white");
    card.classList.add("white-card");
    $("secretWord").textContent = "Tidak ada kata";
    $("roleHint").textContent = "Kamu tidak mendapat kata, kategori, atau clue apa pun. Kalau ter-vote, tebak kata Crewmate untuk menang.";
  }

  card.querySelector(".lock-content").classList.add("hidden");
  card.querySelector(".role-content").classList.remove("hidden");
  $("revealBtn").classList.add("hidden");
  $("nextPlayerBtn").classList.remove("hidden");
}

function nextReveal() {
  state.revealIndex += 1;
  if (state.revealIndex >= state.players.length) {
    $("revealBar").style.width = "100%";
    renderPlayScreen();
    showScreen("playScreen");
    return;
  }
  resetRevealCard();
  renderReveal();
}

function renderPlayScreen() {
  stopTimer();
  state.timerSeconds = state.timerInitial;
  state.voteIndex = 0;
  state.votes = state.players.map((voter) => ({ voter, target: null }));
  renderTimer();
  renderVoteStep();
  $("voteResult").className = "result-box hidden";
  $("voteResult").innerHTML = "";
}

function renderTimer() {
  const box = $("timerBox");
  if (state.timerInitial === 0) {
    box.textContent = "No Timer";
    box.classList.remove("done");
    return;
  }
  const minutes = Math.floor(state.timerSeconds / 60).toString().padStart(2, "0");
  const seconds = (state.timerSeconds % 60).toString().padStart(2, "0");
  box.textContent = `${minutes}:${seconds}`;
  box.classList.toggle("done", state.timerSeconds === 0);
}

function toggleTimer() {
  if (state.timerInitial === 0) return;
  if (state.timerRunning) {
    stopTimer();
    return;
  }
  state.timerRunning = true;
  state.timerId = setInterval(() => {
    state.timerSeconds = Math.max(0, state.timerSeconds - 1);
    renderTimer();
    if (state.timerSeconds === 0) stopTimer();
  }, 1000);
}

function stopTimer() {
  if (state.timerId) clearInterval(state.timerId);
  state.timerId = null;
  state.timerRunning = false;
}

function resetTimer() {
  stopTimer();
  state.timerSeconds = state.timerInitial;
  renderTimer();
}

function renderVoteStep() {
  const voter = state.players[state.voteIndex];
  const existingTarget = state.votes[state.voteIndex]?.target || null;
  $("currentVoterName").textContent = voter || "Selesai";
  $("voteProgressText").textContent = `${Math.min(state.voteIndex + 1, state.players.length)}/${state.players.length}`;
  $("prevVoteBtn").disabled = state.voteIndex === 0;
  $("finishVoteBtn").textContent = state.votes.every((vote) => vote.target) ? "Hitung Vote" : "Hitung Vote Sekarang";

  const candidates = state.players.filter((name) => name !== voter);
  $("candidateGrid").innerHTML = [
    ...candidates.map((name) => `
      <button class="candidate-card ${existingTarget === name ? "selected" : ""}" type="button" data-target="${escapeAttr(name)}">
        <span>${escapeHtml(name)}</span>
        <small>Vote</small>
      </button>
    `),
    `<button class="candidate-card skip ${existingTarget === "__skip" ? "selected" : ""}" type="button" data-target="__skip"><span>Skip</span><small>Belum yakin</small></button>`
  ].join("");

  document.querySelectorAll(".candidate-card").forEach((button) => {
    button.addEventListener("click", () => chooseVoteTarget(button.dataset.target));
  });

  renderLiveTally();
}

function chooseVoteTarget(target) {
  state.votes[state.voteIndex].target = target;
  renderVoteStep();
  setTimeout(() => {
    if (state.voteIndex < state.players.length - 1) {
      state.voteIndex += 1;
      renderVoteStep();
    } else {
      showToast("Semua pemain sudah vote. Tekan Hitung Vote untuk hasil.");
    }
  }, 180);
}

function previousVote() {
  if (state.voteIndex === 0) return;
  state.voteIndex -= 1;
  renderVoteStep();
}

function renderLiveTally() {
  const completed = state.votes.filter((vote) => vote.target).length;
  const tally = makeTally();
  const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  $("liveVoteTally").innerHTML = `
    <strong>Progress vote: ${completed}/${state.players.length}</strong>
    ${sorted.length ? `<div class="tally-chips">${sorted.map(([name, votes]) => `<span>${escapeHtml(name)} · ${votes}</span>`).join("")}</div>` : `<p class="muted">Belum ada vote yang masuk.</p>`}
  `;
}

function makeTally() {
  const tally = new Map();
  state.votes.forEach(({ target }) => {
    if (target && target !== "__skip") tally.set(target, (tally.get(target) || 0) + 1);
  });
  return tally;
}

function countVotes() {
  const tally = makeTally();
  const resultBox = $("voteResult");
  resultBox.className = "result-box";
  state.lastVote = null;
  state.lastVoteRole = null;
  state.mrWhiteGuess = null;

  if (tally.size === 0) {
    resultBox.classList.add("warning");
    resultBox.innerHTML = `<strong>Belum ada vote valid.</strong><p>Diskusi lagi atau langsung buka hasil ronde.</p><button class="secondary-btn full" onclick="showFinalResult()">Buka Hasil Role</button>`;
    resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }

  const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  const topVotes = sorted[0][1];
  const topNames = sorted.filter(([, votes]) => votes === topVotes).map(([name]) => name);

  if (topNames.length > 1) {
    resultBox.classList.add("warning");
    resultBox.innerHTML = `<strong>Vote seri:</strong> ${topNames.map(escapeHtml).join(", ")} mendapat ${topVotes} vote.<p>Lakukan diskusi ulang atau buka hasil.</p><button class="secondary-btn full" onclick="showFinalResult()">Buka Hasil Role</button>`;
    resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }

  const accused = topNames[0];
  const accusedRole = state.roles.find((player) => player.name === accused)?.role;
  state.lastVote = accused;
  state.lastVoteRole = accusedRole;

  if (accusedRole === "MR_WHITE") {
    resultBox.classList.add("white");
    resultBox.innerHTML = `
      <strong>${escapeHtml(accused)}</strong> mendapat vote terbanyak: ${topVotes} vote.<p>Dia adalah <strong>Mr White</strong>. Beri dia satu kesempatan menebak kata Crewmate.</p>
      <div class="guess-box">
        <input id="mrWhiteGuessInput" type="text" placeholder="Mr White tebak kata Crewmate..." autocomplete="off" />
        <button class="primary-btn full" onclick="submitMrWhiteGuess()">Submit Tebakan Mr White</button>
      </div>
      <button class="secondary-btn full" style="margin-top:10px" onclick="showFinalResult()">Lewati & Buka Hasil</button>
    `;
    resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setTimeout(() => $("mrWhiteGuessInput")?.focus(), 80);
    return;
  }

  if (accusedRole === "IMPOSTER") {
    resultBox.innerHTML = `
      <strong>${escapeHtml(accused)}</strong> mendapat vote terbanyak: ${topVotes} vote.
      <p>Benar, dia adalah <strong>Imposter</strong>. Crewmate menang ronde ini.</p>
      <button class="primary-btn full" onclick="showFinalResult()">Buka Hasil Role</button>
    `;
    resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }

  resultBox.classList.add("danger");
  resultBox.innerHTML = `
    <strong>${escapeHtml(accused)}</strong> mendapat vote terbanyak: ${topVotes} vote.
    <p>Salah, dia adalah <strong>Crewmate</strong>. Imposter / Mr White lolos.</p>
    <button class="primary-btn full" onclick="showFinalResult()">Buka Hasil Role</button>
  `;
  resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function submitMrWhiteGuess() {
  const input = $("mrWhiteGuessInput");
  const guess = input?.value || "";
  if (!guess.trim()) {
    showToast("Isi dulu tebakan Mr White.");
    return;
  }
  state.mrWhiteGuess = {
    player: state.lastVote,
    guess: guess.trim(),
    correct: normalizeGuess(guess) === normalizeGuess(state.word)
  };
  showFinalResult();
}

function showFinalResult() {
  stopTimer();
  const imposters = state.roles.filter((player) => player.role === "IMPOSTER").map((player) => player.name);
  const whites = state.roles.filter((player) => player.role === "MR_WHITE").map((player) => player.name);
  const caughtHidden = state.lastVoteRole === "IMPOSTER" || state.lastVoteRole === "MR_WHITE";

  let title = "Role dibuka";
  if (state.mrWhiteGuess?.correct) title = "Mr White mencuri kemenangan!";
  else if (state.lastVoteRole === "MR_WHITE") title = "Crewmate menang atas Mr White!";
  else if (state.lastVoteRole === "IMPOSTER") title = "Crewmate menang!";
  else if (state.lastVoteRole === "CREWMATE") title = "Imposter dan Mr White lolos!";
  else if (state.lastVote) title = caughtHidden ? "Crewmate menang!" : "Role jahat lolos!";

  $("finalTitle").textContent = title;
  $("finalSummary").innerHTML = `
    <div><strong>Kata Crewmate:</strong> ${escapeHtml(state.word)}</div>
    <div><strong>Kata Imposter:</strong> ${escapeHtml(state.imposterWord)}</div>
    <div><strong>Kategori:</strong> ${escapeHtml(categoryName(state.category))}</div>
    <div><strong>Imposter:</strong> ${imposters.length ? imposters.map(escapeHtml).join(", ") : "Tidak ada"}</div>
    <div><strong>Mr White:</strong> ${whites.length ? whites.map(escapeHtml).join(", ") : "Tidak ada"}</div>
    ${state.lastVote ? `<div><strong>Ter-vote:</strong> ${escapeHtml(state.lastVote)} ${state.lastVoteRole ? `(${roleLabelText(state.lastVoteRole)})` : ""}</div>` : ""}
    ${state.mrWhiteGuess ? `<div><strong>Tebakan Mr White:</strong> ${escapeHtml(state.mrWhiteGuess.guess)} — ${state.mrWhiteGuess.correct ? "Benar" : "Salah"}</div>` : ""}
  `;
  $("roleList").innerHTML = state.roles.map((player) => `
    <div class="role-item">
      <strong>${escapeHtml(player.name)}</strong>
      <span class="role-chip ${roleChipClass(player.role)}">${roleLabelText(player.role)}</span>
    </div>
  `).join("");
  showScreen("resultScreen");
}

function newRoundSamePlayers() {
  renderPlayerEditor(state.players);
  updateRoleLimits();
  $("setupForm").requestSubmit();
}

function randomizeVotes() {
  state.votes = state.players.map((voter) => {
    const candidates = state.players.filter((name) => name !== voter);
    return { voter, target: pickRandom(["__skip", ...candidates]) };
  });
  state.voteIndex = Math.min(state.players.length - 1, state.votes.findIndex((vote) => !vote.target));
  if (state.voteIndex < 0) state.voteIndex = state.players.length - 1;
  renderVoteStep();
  showToast("Vote contoh sudah diacak. Bisa kamu ubah sebelum hitung vote.");
}

function roleLabelText(role) {
  if (role === "IMPOSTER") return "IMPOSTER";
  if (role === "MR_WHITE") return "MR WHITE";
  return "CREWMATE";
}

function roleChipClass(role) {
  if (role === "IMPOSTER") return "bad";
  if (role === "MR_WHITE") return "white";
  return "";
}

function categoryName(category) {
  return category === "__all" ? "Random Semua Kategori" : category;
}

function resetUsedWords() {
  if (!confirm("Reset semua riwayat kata terpakai di browser ini?")) return;
  localStorage.removeItem(STORAGE_USED_WORDS);
  updateCategoryInfo();
  showToast("Riwayat kata terpakai sudah di-reset.");
}

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2800);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

let deferredPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;
  $("installBtn").classList.remove("hidden");
});

async function installApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("installBtn").classList.add("hidden");
}

function boot() {
  if (!window.WORD_PACKS) {
    alert("Word bank gagal dimuat. Pastikan file words.js ikut terupload.");
    return;
  }
  initCategories();
  const savedPlayers = localStorage.getItem(STORAGE_PLAYERS) || localStorage.getItem("imposterArenaPlayersV3");
  const initialPlayers = savedPlayers ? parsePlayers(savedPlayers) : ["Dara", "Kiki", "Rani", "Bimo", "Ayu", "Raka"];
  renderPlayerEditor(initialPlayers);

  $("setupForm").addEventListener("submit", startGame);
  $("addPlayerBtn").addEventListener("click", () => addPlayerRow());
  $("categorySelect").addEventListener("change", updateCategoryInfo);
  $("sampleBtn").addEventListener("click", () => {
    renderPlayerEditor(["Dara", "Kiki", "Rani", "Bimo", "Ayu", "Raka", "Maya", "Fajar"]);
    $("imposterCount").value = "1";
    $("mrWhiteCount").value = "1";
    updateRoleLimits();
  });
  $("resetUsedWordsBtn").addEventListener("click", resetUsedWords);
  $("revealBtn").addEventListener("click", revealRole);
  $("nextPlayerBtn").addEventListener("click", nextReveal);
  $("startTimerBtn").addEventListener("click", toggleTimer);
  $("resetTimerBtn").addEventListener("click", resetTimer);
  $("finishVoteBtn").addEventListener("click", countVotes);
  $("prevVoteBtn").addEventListener("click", previousVote);
  $("randomSuspectBtn").addEventListener("click", randomizeVotes);
  $("newRoundBtn").addEventListener("click", newRoundSamePlayers);
  $("backSetupBtn").addEventListener("click", () => showScreen("setupScreen"));
  $("installBtn").addEventListener("click", installApp);

  updateRoleLimits();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

document.addEventListener("DOMContentLoaded", boot);
window.showFinalResult = showFinalResult;
window.submitMrWhiteGuess = submitMrWhiteGuess;
