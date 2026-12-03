const testWrapper = document.querySelector(".test-wrapper");
const testArea = document.querySelector("#test-area");
const originParagraph = document.querySelector("#origin-text p");
let originText = originParagraph.textContent;
const resetButton = document.querySelector("#reset");
const theTimer = document.querySelector(".timer");
const wpmDisplay = document.querySelector("#wpm");
const errorDisplay = document.querySelector("#errors");
const typingStatus = document.querySelector("#typing-status");
const scoreList = document.querySelector("#high-scores");
const storageMessage = document.querySelector("#storage-message");

// Choose a new passage each time the test is reset.
const paragraphs = [
    "Small steps can lead to big changes. Set a clear goal, practice every day, and take time to notice the progress you make.",
    "The morning sun warmed the quiet street. A dog waited by the front door while its owner searched for a missing set of keys.",
    "Learning to type takes patience and focus. Start at a steady pace, watch your accuracy, and let your speed improve with practice.",
    "A good team shares ideas and listens carefully. When a challenge appears, each person can help turn a difficult task into a clear plan.",
    "The library was calm on a rainy afternoon. I found a seat near the window, opened my notebook, and began working on a new idea.",
    "Computers follow the instructions we give them. Writing clear code and checking each result can make a simple project useful and reliable."
];

const storageKey = "timedTypingTest.topThree.v1";
const testState = {
    interval: null,
    startTime: 0,
    elapsedTime: 0,
    started: false,
    finished: false,
    errors: 0,
    previousInput: ""
};

// Keep only valid saved scores, ordered from fastest to slowest.
function rankFastestRuns(scores) {
    return scores
        .filter(score => score !== null && typeof score === "object"
            && Number.isFinite(score.elapsedTime) && score.elapsedTime > 0
            && Number.isFinite(score.wpm) && score.wpm >= 0
            && Number.isInteger(score.errors) && score.errors >= 0)
        .sort((a, b) => a.elapsedTime - b.elapsedTime)
        .slice(0, 3);
}

function readStoredRuns() {
    try {
        const savedScores = JSON.parse(localStorage.getItem(storageKey) || "[]");
        return Array.isArray(savedScores) ? rankFastestRuns(savedScores) : [];
    } catch (error) {
        storageMessage.textContent = "Saved scores are unavailable. You can still take the test.";
        return [];
    }
}

let topScores = readStoredRuns();

function renderPodium() {
    scoreList.replaceChildren();

    if (topScores.length === 0) {
        const emptyScore = document.createElement("li");
        emptyScore.className = "empty-scores";
        emptyScore.textContent = "Complete a test to set your first score.";
        scoreList.append(emptyScore);
        return;
    }

    topScores.forEach(score => {
        const item = document.createElement("li");
        const time = document.createElement("strong");
        const details = document.createElement("span");
        time.textContent = buildClockText(score.elapsedTime);
        details.textContent = `${score.wpm} WPM \u00b7 ${score.errors} error${score.errors === 1 ? "" : "s"}`;
        item.append(time, details);
        scoreList.append(item);
    });
}

function recordFinishedRun() {
    // Reload before saving so another open tab's scores are also considered.
    const latestScores = readStoredRuns();
    if (latestScores.length > 0) {
        topScores = latestScores;
    }

    topScores = rankFastestRuns([...topScores, {
        elapsedTime: testState.elapsedTime,
        wpm: measureTypingPace(),
        errors: testState.errors
    }]);

    try {
        localStorage.setItem(storageKey, JSON.stringify(topScores));
        storageMessage.textContent = "";
    } catch (error) {
        storageMessage.textContent = "Your scores are shown for this visit, but this browser could not save them.";
    }

    renderPodium();
}

// Add leading zero to numbers 9 or below (purely for aesthetics):
function padClockDigits(number) {
    return String(number).padStart(2, "0");
}

function buildClockText(milliseconds) {
    const totalHundredths = Math.floor(milliseconds / 10);
    const minutes = Math.floor(totalHundredths / 6000);
    const seconds = Math.floor(totalHundredths / 100) % 60;
    const hundredths = totalHundredths % 100;
    return `${padClockDigits(minutes)}:${padClockDigits(seconds)}:${padClockDigits(hundredths)}`;
}

function measureTypingPace() {
    const totalSeconds = testState.elapsedTime / 1000;
    if (totalSeconds === 0) {
        return 0;
    }
    return Math.round((testArea.value.length / 5) / (totalSeconds / 60));
}

// Run a standard minute/second/hundredths timer:
function refreshRaceClock() {
    // Measure actual elapsed time so a delayed interval does not slow the clock.
    testState.elapsedTime = Math.max(1, performance.now() - testState.startTime);
    theTimer.textContent = buildClockText(testState.elapsedTime);
    wpmDisplay.textContent = measureTypingPace();
}

// Count newly entered mismatches; deleting or keeping an old typo adds no errors.
function tallyFreshTypos(currentInput) {
    const previousInput = testState.previousInput;
    let firstChanged = 0;

    while (firstChanged < previousInput.length && firstChanged < currentInput.length
        && previousInput[firstChanged] === currentInput[firstChanged]) {
        firstChanged++;
    }

    let previousEnd = previousInput.length;
    let currentEnd = currentInput.length;

    while (previousEnd > firstChanged && currentEnd > firstChanged
        && previousInput[previousEnd - 1] === currentInput[currentEnd - 1]) {
        previousEnd--;
        currentEnd--;
    }

    for (let index = firstChanged; index < currentEnd; index++) {
        if (currentInput[index] !== originText[index]) {
            testState.errors++;
        }
    }

    testState.previousInput = currentInput;
    errorDisplay.textContent = testState.errors;
}

function paintTypingFeedback(state, message) {
    testWrapper.classList.remove("is-correct", "is-error", "is-complete");
    if (state) {
        testWrapper.classList.add(state);
    }
    // Avoid repeating the same screen reader announcement for every character.
    if (typingStatus.textContent !== message) {
        typingStatus.textContent = message;
    }
}

// Match the text entered with the provided text on the page:
function checkPassageMatch() {
    if (testState.finished || !testState.started) {
        return;
    }

    const textEntered = testArea.value;
    tallyFreshTypos(textEntered);
    refreshRaceClock();

    if (textEntered === originText) {
        clearInterval(testState.interval);
        testState.interval = null;
        testState.finished = true;
        testArea.readOnly = true;
        paintTypingFeedback("is-complete", "Complete! Your time is recorded. Select Start Over to try another passage.");
        recordFinishedRun();
    } else if (originText.startsWith(textEntered)) {
        paintTypingFeedback("is-correct", "Looking good. Keep going!");
    } else {
        paintTypingFeedback("is-error", "A character does not match. Check your typing and correct it to continue.");
    }
}

// Start the timer:
function beginTypingRun() {
    if (!testState.started && !testState.finished && testArea.value.length > 0) {
        testState.started = true;
        testState.startTime = performance.now();
        testState.interval = setInterval(refreshRaceClock, 10);
    }
}

// Reset everything:
function prepareNextRun(focusInput = true) {
    clearInterval(testState.interval);
    testState.interval = null;
    testState.startTime = 0;
    testState.elapsedTime = 0;
    testState.started = false;
    testState.finished = false;
    testState.errors = 0;
    testState.previousInput = "";

    testArea.value = "";
    testArea.readOnly = false;
    theTimer.textContent = "00:00:00";
    wpmDisplay.textContent = "0";
    errorDisplay.textContent = "0";
    paintTypingFeedback("", "Ready when you are.");

    // Avoid immediately repeating the same passage.
    const choices = paragraphs.filter(paragraph => paragraph !== originText);
    originText = choices[Math.floor(Math.random() * choices.length)];
    originParagraph.textContent = originText;

    if (focusInput) {
        testArea.focus();
    }
}

// Event listeners for keyboard input and the reset button:
testArea.addEventListener("input", () => {
    beginTypingRun();
    checkPassageMatch();
});
resetButton.addEventListener("click", () => prepareNextRun());

// Display saved scores and a random passage when the page first opens.
renderPodium();
prepareNextRun(false);
