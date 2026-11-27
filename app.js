const currentTimeEl = document.getElementById("current-time");
const scheduleInput = document.getElementById("schedule-input");
const travelMinutesInput = document.getElementById("travel-minutes");
const applyBtn = document.getElementById("apply-btn");
const resetBtn = document.getElementById("reset-btn");
const warningArea = document.getElementById("warning");
const resultArea = document.getElementById("result");

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const STORAGE_KEY = "departureCalculatorSettings";
const DEFAULT_SCHEDULE_TEXT = "08:30, 12:10, 15:40, 18:20, 21:00";
const DEFAULT_TRAVEL_MINUTES = 15;
const IMMEDIATE_THRESHOLD_SECONDS = 179;

// ===== 순수 계산 함수 =====

function parseScheduleInput(rawText) {
  const tokens = rawText
    .split(/[\r\n,]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);

  const uniqueValidMap = new Map();
  const invalidTokens = [];

  for (const token of tokens) {
    const match = TIME_PATTERN.exec(token);
    if (!match) {
      invalidTokens.push(token);
      continue;
    }

    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const totalSeconds = hours * 3600 + minutes * 60;

    if (!uniqueValidMap.has(totalSeconds)) {
      uniqueValidMap.set(totalSeconds, token);
    }
  }

  const validTimes = Array.from(uniqueValidMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([totalSeconds, timeText]) => ({ timeText, totalSeconds }));

  return {
    isEmpty: tokens.length === 0,
    validTimes,
    invalidTokens,
  };
}

function validateTravelMinutes(rawValue) {
  const trimmed = String(rawValue).trim();
  if (trimmed === "") {
    return { valid: false, travelMinutes: null, error: "이동 시간을 입력해 주세요." };
  }

  const travelMinutes = Number(trimmed);
  if (!Number.isFinite(travelMinutes) || travelMinutes < 0 || !Number.isInteger(travelMinutes)) {
    return {
      valid: false,
      travelMinutes: null,
      error: "이동 시간은 0 이상의 정수로 입력해 주세요.",
    };
  }

  return { valid: true, travelMinutes, error: null };
}

function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, totalSeconds);
  const totalMinutes = Math.floor(safeSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatCurrentTime(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function selectSchedules(validTimes, travelMinutes, now) {
  const nowTotalSeconds =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const travelSeconds = travelMinutes * 60;

  const available = validTimes
    .map((item) => {
      const departureTotalSeconds = item.totalSeconds - travelSeconds;
      return {
        targetTimeText: item.timeText,
        departureTotalSeconds,
      };
    })
    .filter(
      (item) =>
        item.departureTotalSeconds >= 0 &&
        item.departureTotalSeconds >= nowTotalSeconds
    );

  if (available.length === 0) {
    return {
      first: null,
      second: null,
      badgeText: "일정 종료",
      remainingText: "오늘 탑승 가능 일정 종료",
      statusType: "ended",
    };
  }

  const firstItem = available[0];
  const remainingSeconds = firstItem.departureTotalSeconds - nowTotalSeconds;
  const isImmediate = remainingSeconds <= IMMEDIATE_THRESHOLD_SECONDS;
  const remainingMinutes = Math.floor(remainingSeconds / 60);
  const remainingRemainderSeconds = remainingSeconds % 60;

  const first = {
    targetTimeText: firstItem.targetTimeText,
    departureTimeText: formatTime(firstItem.departureTotalSeconds),
    remainingSeconds,
  };

  const second =
    available.length >= 2
      ? {
          targetTimeText: available[1].targetTimeText,
          departureTimeText: formatTime(available[1].departureTotalSeconds),
        }
      : null;

  return {
    first,
    second,
    badgeText: isImmediate ? "지금 출발" : "출발 예정",
    remainingText: isImmediate
      ? "지금 바로 출발"
      : `${remainingMinutes}분 ${remainingRemainderSeconds}초 뒤 출발`,
    statusType: isImmediate ? "now" : "upcoming",
  };
}

function buildWarningMessage(travelValidation, parsedSchedule) {
  const messages = [];

  if (!travelValidation.valid) {
    messages.push(travelValidation.error);
  }

  if (parsedSchedule.isEmpty) {
    messages.push("시간표를 1개 이상 입력해 주세요. (24시간제 HH:MM 형식)");
  } else if (parsedSchedule.invalidTokens.length > 0) {
    const invalidList = parsedSchedule.invalidTokens.join(", ");
    if (parsedSchedule.validTimes.length === 0) {
      messages.push(`유효한 HH:MM 형식의 시각이 없습니다. 잘못된 입력: ${invalidList}`);
    } else {
      messages.push(`잘못된 형식의 입력은 제외되었습니다: ${invalidList}`);
    }
  }

  return messages.join(" / ");
}

// ===== localStorage 보조 함수 =====

function loadSavedSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.scheduleText === "string" &&
      (typeof parsed.travelMinutes === "number" || typeof parsed.travelMinutes === "string")
    ) {
      return {
        scheduleText: parsed.scheduleText,
        travelMinutes: String(parsed.travelMinutes),
      };
    }
    return null;
  } catch (_error) {
    return null;
  }
}

function saveSettings(scheduleText, travelMinutes) {
  try {
    const payload = JSON.stringify({ scheduleText, travelMinutes });
    window.localStorage.setItem(STORAGE_KEY, payload);
  } catch (_error) {
    // 저장 실패 시에도 앱 동작 유지
  }
}

function clearSavedSettings() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (_error) {
    // 삭제 실패 시에도 앱 동작 유지
  }
}

// ===== DOM 렌더링 함수 =====

function renderCurrentTime(timeText) {
  currentTimeEl.textContent = timeText;
}

function renderWarning(message) {
  warningArea.textContent = message;
}

function createTimeRow(labelText, valueText) {
  const row = document.createElement("div");
  row.className = "time-row";

  const label = document.createElement("span");
  label.textContent = labelText;

  const value = document.createElement("strong");
  value.textContent = valueText;

  row.append(label, value);
  return row;
}

function renderScheduleResult(selection) {
  resultArea.innerHTML = "";

  const firstCard = document.createElement("article");
  firstCard.className = "schedule-card primary";

  const firstHeader = document.createElement("div");
  firstHeader.className = "card-header";

  const firstTitle = document.createElement("span");
  firstTitle.className = "card-title";
  firstTitle.textContent = "1순위 추천 일정";

  const badge = document.createElement("span");
  badge.className = `status-badge ${selection.statusType}`;
  badge.textContent = selection.badgeText;

  firstHeader.append(firstTitle, badge);
  firstCard.append(firstHeader);

  const remainingEl = document.createElement("p");
  remainingEl.className = `remaining-time ${selection.statusType}`;
  remainingEl.textContent = selection.remainingText;
  firstCard.append(remainingEl);

  if (selection.first) {
    firstCard.append(
      createTimeRow("목표 시각", selection.first.targetTimeText),
      createTimeRow("출발 기준 시각", selection.first.departureTimeText)
    );
  } else {
    const endedNote = document.createElement("p");
    endedNote.className = "empty-note";
    endedNote.textContent = "현재 시각 이후 출발 가능한 일정이 없습니다.";
    firstCard.append(endedNote);
  }

  const secondCard = document.createElement("article");
  secondCard.className = "schedule-card";

  const secondHeader = document.createElement("div");
  secondHeader.className = "card-header";

  const secondTitle = document.createElement("span");
  secondTitle.className = "card-title";
  secondTitle.textContent = "2순위 다음 일정";

  secondHeader.append(secondTitle);
  secondCard.append(secondHeader);

  if (selection.second) {
    secondCard.append(
      createTimeRow("다음 목표 시각", selection.second.targetTimeText),
      createTimeRow("출발 기준 시각", selection.second.departureTimeText)
    );
  } else {
    const emptyNote = document.createElement("p");
    emptyNote.className = "empty-note";
    emptyNote.textContent = "다음 일정이 없습니다.";
    secondCard.append(emptyNote);
  }

  resultArea.append(firstCard, secondCard);
}

function clearScheduleResult() {
  resultArea.innerHTML = "";
}

// ===== 상태 관리 및 이벤트 =====

let appliedState = {
  canCalculate: false,
  validTimes: [],
  travelMinutes: DEFAULT_TRAVEL_MINUTES,
};

function updateDisplay() {
  const now = new Date();
  renderCurrentTime(formatCurrentTime(now));

  if (!appliedState.canCalculate) {
    return;
  }

  const selection = selectSchedules(
    appliedState.validTimes,
    appliedState.travelMinutes,
    now
  );
  renderScheduleResult(selection);
}

function applyInputs(shouldSave) {
  const travelValidation = validateTravelMinutes(travelMinutesInput.value);
  const parsedSchedule = parseScheduleInput(scheduleInput.value);
  const warningMessage = buildWarningMessage(travelValidation, parsedSchedule);

  renderWarning(warningMessage);

  if (!travelValidation.valid || parsedSchedule.validTimes.length === 0) {
    appliedState = {
      canCalculate: false,
      validTimes: [],
      travelMinutes: DEFAULT_TRAVEL_MINUTES,
    };
    clearScheduleResult();
    return;
  }

  appliedState = {
    canCalculate: true,
    validTimes: parsedSchedule.validTimes,
    travelMinutes: travelValidation.travelMinutes,
  };

  if (shouldSave) {
    saveSettings(scheduleInput.value, travelValidation.travelMinutes);
  }

  updateDisplay();
}

function handleApply() {
  applyInputs(true);
}

function handleReset() {
  clearSavedSettings();
  scheduleInput.value = DEFAULT_SCHEDULE_TEXT;
  travelMinutesInput.value = String(DEFAULT_TRAVEL_MINUTES);
  applyInputs(false);
}

function initializeApp() {
  const saved = loadSavedSettings();
  if (saved) {
    scheduleInput.value = saved.scheduleText;
    travelMinutesInput.value = saved.travelMinutes;
  } else {
    scheduleInput.value = DEFAULT_SCHEDULE_TEXT;
    travelMinutesInput.value = String(DEFAULT_TRAVEL_MINUTES);
  }

  applyInputs(false);
}

applyBtn.addEventListener("click", handleApply);
resetBtn.addEventListener("click", handleReset);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    updateDisplay();
  }
});

initializeApp();
setInterval(updateDisplay, 1000);
