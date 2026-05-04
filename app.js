const EXAM_SIZE = 30;
const PASS_MARK = Math.ceil(EXAM_SIZE * 0.75);
const QUESTIONS = typeof buildHardQuestionBank === "function" ? buildHardQuestionBank() : buildQuestionBank();
const EXAM_BLUEPRINT = [
  { topic: "Meteorologija", count: 10 },
  { topic: "Skrydžio naudojant UAS vykdymas", count: 10 },
  { topic: "Techniniai ir su naudojimu susiję antžeminės rizikos mažinimo būdai", count: 10 },
];
const TOPICS = [...new Set(QUESTIONS.map((question) => question.topic))];

let currentExam = [];
let lastMissedConcepts = new Set();
let examSubmitted = false;

const els = {
  bankCount: document.querySelector("#bankCount"),
  topicChips: document.querySelector("#topicChips"),
  progressSummary: document.querySelector("#progressSummary"),
  clearProgress: document.querySelector("#clearProgress"),
  startExam: document.querySelector("#startExam"),
  topStartExam: document.querySelector("#topStartExam"),
  startLearning: document.querySelector("#startLearning"),
  examView: document.querySelector("#examView"),
  learningView: document.querySelector("#learningView"),
  examForm: document.querySelector("#examForm"),
  answeredCount: document.querySelector("#answeredCount"),
  submitExam: document.querySelector("#submitExam"),
  newExam: document.querySelector("#newExam"),
  reviewMissed: document.querySelector("#reviewMissed"),
  topicFilter: document.querySelector("#topicFilter"),
  learningGrid: document.querySelector("#learningGrid"),
  questionTemplate: document.querySelector("#questionTemplate"),
};

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function groupedByConcept() {
  const groups = new Map();
  QUESTIONS.forEach((question) => {
    if (!groups.has(question.conceptId)) groups.set(question.conceptId, []);
    groups.get(question.conceptId).push(question);
  });
  return [...groups.values()];
}

function makeExam() {
  const allGroups = groupedByConcept();
  const usedConcepts = new Set();
  const groups = EXAM_BLUEPRINT.flatMap(({ topic, count }) => {
    const topicGroups = shuffle(allGroups.filter((group) => group[0].topic === topic));
    const picked = topicGroups.filter((group) => !usedConcepts.has(group[0].conceptId)).slice(0, count);
    picked.forEach((group) => usedConcepts.add(group[0].conceptId));
    return picked;
  });

  if (groups.length < EXAM_SIZE) {
    const remainder = shuffle(allGroups.filter((group) => !usedConcepts.has(group[0].conceptId))).slice(0, EXAM_SIZE - groups.length);
    groups.push(...remainder);
  }

  return shuffle(groups).map((group, index) => {
    const picked = shuffle(group)[0];
    return {
      ...picked,
      examNumber: index + 1,
      shuffledOptions: shuffle(picked.options),
    };
  });
}

function optionId(question, optionIndex) {
  return `${question.id}-${optionIndex}`;
}

function renderQuestion(question, index, mode = "exam", selected = null) {
  const node = els.questionTemplate.content.firstElementChild.cloneNode(true);
  const pill = node.querySelector(".pill");
  const source = node.querySelector(".source");
  const title = node.querySelector("h3");
  const options = node.querySelector(".options");
  const explanation = node.querySelector(".explanation");
  const optionList = question.shuffledOptions || question.options;

  pill.textContent = `${index + 1}. ${question.topic}`;
  source.textContent = question.sourceLabel;
  title.textContent = question.question;
  explanation.textContent = question.explanation;

  optionList.forEach((option, optionIndex) => {
    const label = document.createElement("label");
    label.className = "option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = question.id;
    input.value = option.text;
    input.disabled = mode !== "exam" || examSubmitted;
    input.id = optionId(question, optionIndex);

    if (selected === option.text) input.checked = true;
    if (mode === "learning") {
      node.classList.add("revealed");
      if (option.correct) label.classList.add("correct");
    }

    const span = document.createElement("span");
    span.textContent = option.text;
    label.append(input, span);
    options.append(label);
  });

  return node;
}

function updateAnsweredCount() {
  const answered = currentExam.filter((question) => {
    return els.examForm.querySelector(`input[name="${question.id}"]:checked`);
  }).length;
  els.answeredCount.textContent = `${answered} / ${EXAM_SIZE} atsakyta`;
}

function startExam() {
  currentExam = makeExam();
  examSubmitted = false;
  lastMissedConcepts = new Set();
  els.examForm.innerHTML = "";
  els.reviewMissed.hidden = true;
  els.submitExam.disabled = false;

  currentExam.forEach((question, index) => {
    els.examForm.append(renderQuestion(question, index, "exam"));
  });

  els.examView.hidden = false;
  els.learningView.hidden = true;
  updateAnsweredCount();
  els.examView.scrollIntoView({ behavior: "smooth", block: "start" });
}

function submitExam() {
  if (examSubmitted) return;

  const answers = currentExam.map((question) => {
    const selected = els.examForm.querySelector(`input[name="${question.id}"]:checked`);
    const selectedText = selected ? selected.value : null;
    const correctText = question.options.find((option) => option.correct).text;
    return {
      question,
      selectedText,
      correctText,
      correct: selectedText === correctText,
    };
  });

  const unanswered = answers.filter((answer) => !answer.selectedText).length;
  if (unanswered && !window.confirm(`Dar neatsakyta klausimų: ${unanswered}. Ar pateikti vis tiek?`)) {
    return;
  }

  const score = answers.filter((answer) => answer.correct).length;
  const passed = score >= PASS_MARK;
  lastMissedConcepts = new Set(
    answers.filter((answer) => !answer.correct).map((answer) => answer.question.conceptId)
  );

  examSubmitted = true;
  els.submitExam.disabled = true;
  els.reviewMissed.hidden = lastMissedConcepts.size === 0;

  answers.forEach((answer) => {
    const card = els.examForm.querySelector(`input[name="${answer.question.id}"]`).closest(".question-card");
    card.classList.add("revealed");
    card.querySelectorAll(".option").forEach((label) => {
      const input = label.querySelector("input");
      input.disabled = true;
      if (input.value === answer.correctText) label.classList.add("correct");
      if (input.checked && input.value !== answer.correctText) label.classList.add("incorrect");
    });
  });

  const result = document.createElement("section");
  result.className = `result${passed ? "" : " failed"}`;
  result.innerHTML = `
    <h2>${passed ? "Išlaikyta" : "Dar verta pasimokyti"}</h2>
    <p>Rezultatas: <strong>${score} / ${EXAM_SIZE}</strong>. Reikia bent <strong>${PASS_MARK} / ${EXAM_SIZE}</strong> (${Math.round((PASS_MARK / EXAM_SIZE) * 100)} %).</p>
  `;
  els.examForm.prepend(result);
  saveAttempt(score, passed);
  renderProgress();
  result.scrollIntoView({ behavior: "smooth", block: "center" });
}

function saveAttempt(score, passed) {
  const attempts = JSON.parse(localStorage.getItem("a2Attempts") || "[]");
  attempts.unshift({
    score,
    passed,
    date: new Date().toISOString(),
  });
  localStorage.setItem("a2Attempts", JSON.stringify(attempts.slice(0, 20)));
}

function renderProgress() {
  const attempts = JSON.parse(localStorage.getItem("a2Attempts") || "[]");
  if (!attempts.length) {
    els.progressSummary.textContent = "Dar nėra išsaugotų bandymų.";
    return;
  }

  const best = Math.max(...attempts.map((attempt) => attempt.score));
  const passedCount = attempts.filter((attempt) => attempt.passed).length;
  const latest = attempts[0];
  els.progressSummary.textContent = `Bandymų: ${attempts.length}. Geriausias rezultatas: ${best}/${EXAM_SIZE}. Išlaikyta: ${passedCount}. Paskutinis: ${latest.score}/${EXAM_SIZE}.`;
}

function renderLearning(conceptFilter = null) {
  const topic = els.topicFilter.value;
  let questions = QUESTIONS;
  if (topic !== "Visos temos") questions = questions.filter((question) => question.topic === topic);
  if (conceptFilter) questions = questions.filter((question) => conceptFilter.has(question.conceptId));

  els.learningGrid.innerHTML = "";
  questions.forEach((question, index) => {
    els.learningGrid.append(renderQuestion(question, index, "learning"));
  });

  els.learningView.hidden = false;
  els.examView.hidden = true;
  els.learningView.scrollIntoView({ behavior: "smooth", block: "start" });
}

function initFilters() {
  els.topicFilter.innerHTML = "";
  ["Visos temos", ...TOPICS].forEach((topic) => {
    const option = document.createElement("option");
    option.value = topic;
    option.textContent = topic;
    els.topicFilter.append(option);
  });

  const countsByTopic = TOPICS.map((topic) => ({
    topic,
    count: QUESTIONS.filter((question) => question.topic === topic).length,
  }));
  els.topicChips.innerHTML = "";
  countsByTopic.forEach(({ topic, count }) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = `${topic}: ${count}`;
    els.topicChips.append(chip);
  });
}

function validateBank() {
  const broken = QUESTIONS.filter((question) => {
    return question.options.length !== 4 || question.options.filter((option) => option.correct).length !== 1;
  });
  if (QUESTIONS.length < 200 || broken.length) {
    console.warn("Klausimų banko validacija nepavyko", { total: QUESTIONS.length, broken });
  }
}

els.bankCount.textContent = QUESTIONS.length;
els.startExam.addEventListener("click", startExam);
els.topStartExam.addEventListener("click", startExam);
els.newExam.addEventListener("click", startExam);
els.submitExam.addEventListener("click", submitExam);
els.startLearning.addEventListener("click", () => renderLearning());
els.topicFilter.addEventListener("change", () => renderLearning());
els.examForm.addEventListener("change", updateAnsweredCount);
els.reviewMissed.addEventListener("click", () => {
  els.topicFilter.value = "Visos temos";
  renderLearning(lastMissedConcepts);
});
els.clearProgress.addEventListener("click", () => {
  localStorage.removeItem("a2Attempts");
  renderProgress();
});

validateBank();
initFilters();
renderProgress();
