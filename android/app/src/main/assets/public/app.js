// --- STATE & STORAGE ---
let topics = JSON.parse(localStorage.getItem('studyTopics')) || [];
let sprints = Number(localStorage.getItem('studySprints')) || 0;

let timeLeft = 25 * 60;
let timerId = null;
let mode = "focus";

function playChime() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
}

function switchMode(newMode) {
    clearInterval(timerId);
    timerId = null;
    endTime = null;
    mode = newMode;
    timeLeft = mode === "focus" ? 25 * 60 : 5 * 60;
    document.getElementById("focusModeBtn").classList.toggle("active", mode === "focus");
    document.getElementById("breakModeBtn").classList.toggle("active", mode === "break");
    updateTimerUi();
}

document.getElementById("focusModeBtn").onclick = () => switchMode("focus");
document.getElementById("breakModeBtn").onclick = () => switchMode("break");


// --- DOM ELEMENTS ---
const timerDisplay = document.getElementById("timerDisplay");
const activeTopicEl = document.getElementById("activeTopic");
const streakBadge = document.getElementById("streakBadge");
const topicForm = document.getElementById("topicForm");
const topicList = document.getElementById("topicList");

//POMODORO TIMER
function updateTimerUi() {
    const mins = String(Math.floor(timeLeft / 60)).padStart(2, "0");
    const secs = String(timeLeft % 60).padStart(2, "0");
    timerDisplay.textContent = `${mins}:${secs}`;
}

document.getElementById("startBtn").onclick = () => {
    if (timerId) return;
    endTime = Date.now() + timeLeft * 1000;
    timerId = setInterval(() => {
        const remaining = Math.round((endTime - Date.now()) / 1000);

        if (remaining > 0) {
            timeLeft = remaining;
            updateTimerUi();
        } else {
            timeLeft = 0;
            updateTimerUi();
            clearInterval(timerId);
            timerId = null;
            endTime = null;
            playChime();

            if (mode === "focus") {
              sprints++;
              localStorage.setItem("studySprints", sprints);
              renderStreak();
              alert("Sprint complete! Rate your topic below."); 
              switchMode("break") ;
            } else {
                alert("Break over! Ready for your next sprint?");
                switchMode("focus");
            }
        }
    }, 250);
};

document.getElementById("pauseBtn").onclick = () => {
    if (!timerId) return;
    clearInterval(timerId);
    timerId = null;
    timeLeft = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    endTime = null;
    updateTimerUi();
};

document.getElementById("resetBtn").onclick = () => {
    switchMode(mode);
};

//SPACED REPITITION ENGINE
function getNextReviewDate(daysToAdd) {
    const date = new Date();
    date.setDate(date.getDate() + daysToAdd);
    return date.toISOString().split("T")[0];
}

function saveAndRender() {
    localStorage.setItem("studyTopics", JSON.stringify(topics));
    renderTopics();
}

topicForm.onsubmit = (e) => {
    e.preventDefault();
    const newTopic = {
        id: Date.now(),
        subject: document.getElementById("subjectInput").value.trim(),
        topic: document.getElementById("topicInput").value.trim(),
        examDate: document.getElementById("examDateInput").value,
        inetrval: 1,
        nextReview: new Date().toISOString().split("T")[0]
    };
    topics.push(newTopic);
    topicForm.reset();
    saveAndRender();
};

window.selectForFocus = (id) => {
    const item = topics.find((t) => t.id === id);
    if (item) activeTopicEl.textContent = `Focusing on: ${item.subject} - ${item.topic}`;
};

window.rateTopic = (id, difficulty) => {
    const item = topics.find((t) => t.id === id);
    if(!item) return;

    //Spaced reptition logic: Hard resets to ! day; Easy doubles the interval
    const currentInterval = item.interval || 1;
    item.interval = difficulty === "hard" ? 1 : currentInterval * 2;
    item.nextReview = getNextReviewDate(item.interval);
    saveAndRender();
};

window.deleteTopic = (id) => {
    topics = topics.filter((t) => t.id !== id);
    saveAndRender();
};

function getExamCountdown(examDateStr) {
    if (!examDateStr) return "";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exam = new Date(examDateStr + "T00:00:00");
    const days = Math.round((exam - today) / (1000 * 60 * 60 * 24));

    if (days < 0) return `<span class="exam-badge">Exam Passed</span>`;
    if (days === 0) return `<span class="exam-badge urgent">Exam Today!</span>`;
    if (days <= 3) return `<span class="exam-badge urgent">${days}d left</span>`;
    if (days <= 7) return `<span class="exam-badge soon">${days}d left</span>`;
    return `<span class="exam-badge">${days}d left</span>`;
}

function renderTopics() {
    const today = new Date().toISOString().split("T")[0];
    const sorted = [...topics].sort((a, b) =>
         (a.nextReview || today).localeCompare(b.nextReview || today)
    );

    if (sorted.length === 0) {
        topicList.innerHTML = `<p style="color:#94a3b8; font-size: 0.9rem;">No topics yet. Add one above!</p>`;
        return;
    }
    
    topicList.innerHTML = sorted
         .map((t) => {
            const gap = t.interval || 1;
            const reviewDate = t.nextReview || today;
            const isDue = t.nextReview <= today; 
            const countdownBadge = getExamCountdown(t.examDate);

            return `
            <li class="topic-item ${isDue ? "due" : ""}">
              <div class="topic-top">
                <strong>${t.subject}: ${t.topic}</strong>
                <span>${isDue ? "Due Now" : reviewDate}</span>
              </div>
              <div class="topic-meta">Exam: ${t.examDate} ${countdownBadge} . Gap: ${gap}d</div>
              <div class="topic-actions">
                <button class="focus-btn" onclick="selectForFocus(${t.id})">Focus</button>
                <button class="hard-btn" onclick="rateTopic(${t.id}, 'hard')">Hard (1d)</button>
                <button class="easy-btn" onclick="rateTopic(${t.id}, 'easy')">Easy (${gap * 2}d)</button>
                <button class="del-btn" onclick="deleteTopic(${t.id})">❌</button>
              </div>
            </li>
            `;
         })
         .join("")
}

function renderStreak() {
    streakBadge.textContent = `🔥 ${sprints} Sprints`;
}

//Init
updateTimerUi();
renderStreak();
renderTopics();