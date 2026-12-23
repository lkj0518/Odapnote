const STORAGE_KEY = "odapnote.questions.v1";
const subjects = ["한국사", "영어", "행정법", "전공"];
const colors = ["#9485e5", "#e7a17d", "#65b49a", "#78a5d2", "#db8ea8", "#c39a5d"];
const state = {
  questions: [],
  view: "all",
  filter: "all",
  subject: null,
  search: "",
  revealed: new Set(),
};

const $ = (selector) => document.querySelector(selector);
const questionList = $("#question-list");
const dialog = $("#entry-dialog");
const form = $("#entry-form");
let toastTimer;

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function readQuestions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("저장된 학습 데이터 형식이 올바르지 않습니다.");
    return parsed.filter((item) =>
      item && typeof item.id === "string" && typeof item.question === "string" &&
      typeof item.answer === "string" && typeof item.subject === "string"
    ).map((item) => ({
      id: item.id,
      question: item.question,
      answer: item.answer,
      reason: typeof item.reason === "string" ? item.reason : "",
      subject: item.subject,
      difficulty: ["쉬움", "보통", "어려움"].includes(item.difficulty) ? item.difficulty : "보통",
      createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString(),
      mastered: item.mastered === true,
    }));
  } catch (error) {
    showToast(`학습 데이터를 불러오지 못했어요: ${error.message}`, true);
    return [];
  }
}

function saveQuestions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.questions));
    return true;
  } catch (error) {
    showToast(`저장에 실패했어요: ${error.message}`, true);
    return false;
  }
}

function showToast(message, isError = false) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "날짜 없음";
  return new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function isDue(item) {
  if (item.mastered) return false;
  const created = new Date(item.createdAt);
  if (Number.isNaN(created.getTime())) return true;
  return created.toDateString() !== new Date().toDateString();
}

function getDueQuestions() {
  return state.questions.filter(isDue);
}

function uniqueSubjects() {
  return [...new Set([...subjects, ...state.questions.map((item) => item.subject)])];
}

function renderSubjects() {
  const counts = state.questions.reduce((map, item) => map.set(item.subject, (map.get(item.subject) || 0) + 1), new Map());
  $("#subject-list").innerHTML = uniqueSubjects().map((subject, index) => `
    <button class="subject-button${state.subject === subject ? " selected" : ""}" type="button" data-subject="${escapeHTML(subject)}">
      <span class="subject-dot" style="background:${colors[index % colors.length]}"></span>
      <span>${escapeHTML(subject)}</span><span class="subject-amount">${counts.get(subject) || 0}</span>
    </button>
  `).join("");
  $("#subject-options").innerHTML = uniqueSubjects().map((subject) => `<option value="${escapeHTML(subject)}"></option>`).join("");
}

function getVisibleQuestions() {
  return state.questions.filter((item) => {
    if (state.view === "review" && !isDue(item)) return false;
    if (state.view === "mastered" && !item.mastered) return false;
    if (state.subject && item.subject !== state.subject) return false;
    if (state.filter === "review" && item.mastered) return false;
    if (state.filter === "mastered" && !item.mastered) return false;
    const query = state.search.trim().toLocaleLowerCase("ko");
    if (query && !`${item.question} ${item.answer} ${item.reason} ${item.subject}`.toLocaleLowerCase("ko").includes(query)) return false;
    return true;
  }).sort((a, b) => {
    if (state.view === "review") return new Date(a.createdAt) - new Date(b.createdAt);
    if ($("#sort-select").value === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
    if ($("#sort-select").value === "difficulty") {
      const rank = { 어려움: 0, 보통: 1, 쉬움: 2 };
      return rank[a.difficulty] - rank[b.difficulty] || new Date(b.createdAt) - new Date(a.createdAt);
    }
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

function renderStats() {
  const total = state.questions.length;
  const mastered = state.questions.filter((item) => item.mastered).length;
  const due = getDueQuestions().length;
  const progress = total ? Math.round((mastered / total) * 100) : 0;
  $("#stat-total").innerHTML = `${total}<span>개</span>`;
  $("#stat-review").innerHTML = `${due}<span>개</span>`;
  $("#stat-mastered").innerHTML = `${mastered}<span>개</span>`;
  $("#nav-total").textContent = total;
  $("#nav-review").textContent = due;
  $("#filter-all-count").textContent = total;
  $("#filter-review-count").textContent = state.questions.filter((item) => !item.mastered).length;
  $("#filter-mastered-count").textContent = mastered;
  $("#progress-percent").textContent = `${progress}%`;
  $("#progress-fill").style.width = `${progress}%`;
}

function renderQuestion(item) {
  const isRevealed = state.revealed.has(item.id);
  return `
    <article class="question-card">
      <div class="card-top">
        <div class="card-meta">
          <span class="subject-tag">${escapeHTML(item.subject)}</span>
          <span class="difficulty-tag">${escapeHTML(item.difficulty)}</span>
          <span class="card-date">${formatDate(item.createdAt)}</span>
        </div>
        <div class="card-menu">
          <span class="status-tag${item.mastered ? " mastered" : ""}">${item.mastered ? "완벽히 익힘" : "복습 필요"}</span>
          <button class="icon-button delete-button" type="button" data-delete="${escapeHTML(item.id)}" aria-label="이 문제 삭제">×</button>
        </div>
      </div>
      <p class="question-text">${escapeHTML(item.question)}</p>
      <button class="answer-toggle" type="button" data-reveal="${escapeHTML(item.id)}" aria-expanded="${isRevealed}">
        ${isRevealed ? "정답 숨기기" : "정답 확인하기"}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      ${isRevealed ? `<div class="answer-panel"><span class="answer-label">정답</span>${escapeHTML(item.answer)}${item.reason ? `<p class="reason-copy"><strong>틀린 이유</strong> · ${escapeHTML(item.reason)}</p>` : ""}</div>` : ""}
      <div class="card-actions"><button class="master-button${item.mastered ? " done" : ""}" type="button" data-master="${escapeHTML(item.id)}">${item.mastered ? "✓ 익힘 완료 · 다시 복습하기" : "✓ 이제 알겠어요"}</button></div>
    </article>
  `;
}

function renderList() {
  const visible = getVisibleQuestions();
  $("#list-count").textContent = visible.length;
  if (visible.length) {
    questionList.innerHTML = visible.map(renderQuestion).join("");
    return;
  }
  let title = "아직 기록한 오답이 없어요";
  let copy = "틀린 문제를 기록하면 이곳에서 다시 복습할 수 있어요.";
  if (state.search || state.subject || state.filter !== "all" || state.view !== "all") {
    title = state.view === "review" ? "오늘 복습할 문제가 없어요" : "조건에 맞는 문제가 없어요";
    copy = state.view === "review" ? "새로 기록한 문제는 내일부터 복습 목록에 표시돼요." : "검색어나 필터를 바꿔서 다시 찾아보세요.";
  }
  questionList.innerHTML = `<div class="empty-state"><div class="empty-illustration"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.75h7.3L19 8.4v11.85H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"/><path d="M14 4v5h5M9 13h6M9 16.5h4"/></svg></div><h3>${title}</h3><p>${copy}</p>${!state.questions.length ? '<button class="primary-button" type="button" data-add-first>첫 오답 기록하기 <span>→</span></button>' : ""}</div>`;
}

function renderPageState() {
  const nav = state.subject ? `과목 · ${state.subject}` : ({ all: "전체 오답", review: "오늘 복습", mastered: "완벽히 익힘" }[state.view]);
  $("#breadcrumb-current").textContent = nav;
  $("#list-title").textContent = state.subject ? `${state.subject} 오답 노트` : ({ all: "나의 오답 노트", review: "오늘 복습할 문제", mastered: "완벽히 익힌 문제" }[state.view]);
  $("#list-subtitle").textContent = state.view === "review" ? "오래된 오답부터 다시 풀어보고 기억을 다져요." : "틀린 문제를 모아보고 다시 복습해요.";
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("active", !state.subject && button.dataset.view === state.view));
  document.querySelectorAll(".filter-tab").forEach((button) => button.classList.toggle("active", button.dataset.filter === state.filter));
}

function render() {
  renderStats();
  renderSubjects();
  renderPageState();
  renderList();
}

function openEntryDialog() {
  form.reset();
  dialog.showModal();
  $("#question-input").focus();
}

$("#today-label").textContent = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" }).format(new Date());
state.questions = readQuestions();
render();

$("#open-form").addEventListener("click", openEntryDialog);
document.querySelectorAll(".close-dialog").forEach((button) => button.addEventListener("click", () => dialog.close()));
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const question = $("#question-input").value.trim();
  const subject = $("#subject-input").value.trim();
  const answer = $("#answer-input").value.trim();
  if (!question || !subject || !answer) {
    showToast("문제, 과목, 정답을 모두 입력해 주세요.", true);
    return;
  }
  const item = {
    id: crypto.randomUUID(),
    question,
    answer,
    reason: $("#reason-input").value.trim(),
    subject,
    difficulty: $("#difficulty-input").value,
    createdAt: new Date().toISOString(),
    mastered: false,
  };
  state.questions.unshift(item);
  if (!saveQuestions()) {
    state.questions.shift();
    return;
  }
  state.view = "all";
  state.filter = "all";
  state.subject = null;
  state.search = "";
  $("#search-input").value = "";
  dialog.close();
  render();
  showToast("오답을 기록했어요. 내일부터 복습할 수 있어요.");
});

document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => {
  state.view = button.dataset.view;
  state.subject = null;
  state.filter = state.view === "review" ? "review" : state.view === "mastered" ? "mastered" : "all";
  render();
}));
document.querySelectorAll(".filter-tab").forEach((button) => button.addEventListener("click", () => {
  state.filter = button.dataset.filter;
  if (state.view !== "all") state.view = "all";
  state.subject = null;
  render();
}));
$("#subject-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-subject]");
  if (!button) return;
  state.subject = state.subject === button.dataset.subject ? null : button.dataset.subject;
  state.view = "all";
  state.filter = "all";
  render();
});
$("#search-input").addEventListener("input", (event) => {
  state.search = event.target.value;
  renderList();
});
$("#sort-select").addEventListener("change", renderList);
questionList.addEventListener("click", (event) => {
  const revealButton = event.target.closest("[data-reveal]");
  if (revealButton) {
    const id = revealButton.dataset.reveal;
    if (state.revealed.has(id)) state.revealed.delete(id);
    else state.revealed.add(id);
    renderList();
    return;
  }
  if (event.target.closest("[data-add-first]")) {
    openEntryDialog();
    return;
  }
  const masterButton = event.target.closest("[data-master]");
  if (masterButton) {
    const item = state.questions.find((question) => question.id === masterButton.dataset.master);
    if (!item) return;
    item.mastered = !item.mastered;
    if (!saveQuestions()) {
      item.mastered = !item.mastered;
      return;
    }
    render();
    showToast(item.mastered ? "완벽히 익힌 문제로 표시했어요!" : "복습 목록으로 옮겼어요.");
    return;
  }
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) {
    const index = state.questions.findIndex((question) => question.id === deleteButton.dataset.delete);
    if (index < 0) return;
    const [removed] = state.questions.splice(index, 1);
    if (!saveQuestions()) {
      state.questions.splice(index, 0, removed);
      return;
    }
    state.revealed.delete(removed.id);
    render();
    showToast("오답 기록을 삭제했어요.");
  }
});
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    $("#search-input").focus();
  }
});
