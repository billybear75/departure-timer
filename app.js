const todayDateEl = document.getElementById("today-date");
const stationNameEl = document.getElementById("station-name");
const currentTimeEl = document.getElementById("current-time");
const settingsPanelEl = document.getElementById("settings-panel");
const travelMinutesInput = document.getElementById("travel-minutes");
const tabButtons = document.querySelectorAll(".tab-btn");
const trainGridEl = document.getElementById("train-grid");
const resetBtn = document.getElementById("reset-btn");
const warningArea = document.getElementById("warning");
const resultArea = document.getElementById("result");

const STORAGE_KEY = "departureCalculatorSettings";
const DEFAULT_TRAVEL_MINUTES = 15;
const IMMEDIATE_THRESHOLD_SECONDS = 179;
const TIME_PATTERN = /^([01]\d|2[0-4]):([0-5]\d)$/;
const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];
const VALID_TABS = ["weekday", "saturday", "holiday"];

// ===== 순수 계산 함수 =====

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTodayHeader(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const dayName = DAY_NAMES[date.getDay()];
  return `${year}.${month}.${day} (${dayName})`;
}

function getScheduleTypeForDate(date, holidays) {
  const dateKey = formatDateKey(date);
  const dayOfWeek = date.getDay();

  if (holidays.includes(dateKey) || dayOfWeek === 0) {
    return "holiday";
  }
  if (dayOfWeek === 6) {
    return "saturday";
  }
  return "weekday";
}

function getNowTotalSeconds(date) {
  return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
}

function parseTimeToSeconds(timeText) {
  const match = TIME_PATTERN.exec(String(timeText));
  if (!match) {
    return null;
  }
  return Number(match[1]) * 3600 + Number(match[2]) * 60;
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
  if (hours >= 24) {
    return `${String(hours % 24).padStart(2, "0")}:${String(minutes).padStart(2, "0")} (익일)`;
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatDisplayTime(timeText) {
  const totalSeconds = parseTimeToSeconds(timeText);
  return totalSeconds === null ? timeText : formatTime(totalSeconds);
}

function formatCurrentTime(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function buildTrainGridItems(scheduleTimes, travelMinutes, now) {
  const nowTotalSeconds = getNowTotalSeconds(now);
  const travelSeconds = travelMinutes * 60;

  return scheduleTimes.map((timeText) => {
    const trainTotalSeconds = parseTimeToSeconds(timeText);
    const departureTotalSeconds =
      trainTotalSeconds === null ? -1 : trainTotalSeconds - travelSeconds;

    return {
      timeText,
      departureTotalSeconds,
      isDisabled: departureTotalSeconds < nowTotalSeconds,
    };
  });
}

function evaluateSelectedTrain(scheduleTimes, selectedTrainTime, travelMinutes, now) {
  const unselectedResult = {
    isSelected: false,
    isExpired: false,
    first: null,
    second: null,
    isLastTrain: false,
    badgeText: "선택 대기",
    remainingText: "열차 시간을 선택해 주세요",
    statusType: "idle",
  };

  if (!selectedTrainTime) {
    return unselectedResult;
  }

  const selectedIndex = scheduleTimes.indexOf(selectedTrainTime);
  if (selectedIndex === -1) {
    return { ...unselectedResult, isExpired: true };
  }

  const trainTotalSeconds = parseTimeToSeconds(selectedTrainTime);
  if (trainTotalSeconds === null) {
    return { ...unselectedResult, isExpired: true };
  }

  const travelSeconds = travelMinutes * 60;
  const departureTotalSeconds = trainTotalSeconds - travelSeconds;
  const remainingSeconds = departureTotalSeconds - getNowTotalSeconds(now);

  if (remainingSeconds < 0) {
    return { ...unselectedResult, isExpired: true };
  }

  const isImmediate = remainingSeconds <= IMMEDIATE_THRESHOLD_SECONDS;
  const totalMinutes = Math.floor(remainingSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const remainingText = isImmediate
    ? "지금 바로 출발"
    : totalMinutes >= 60
    ? `${hours}시간 ${String(mins).padStart(2, "0")}분 뒤 출발`
    : `${totalMinutes}분 뒤 출발`;

  const first = {
    targetTimeText: formatDisplayTime(selectedTrainTime),
    departureTimeText: formatTime(departureTotalSeconds),
    remainingSeconds,
  };

  const nextTrainTime =
    selectedIndex + 1 < scheduleTimes.length ? scheduleTimes[selectedIndex + 1] : null;
  let second = null;
  if (nextTrainTime !== null) {
    const nextTrainSeconds = parseTimeToSeconds(nextTrainTime);
    if (nextTrainSeconds !== null) {
      second = {
        targetTimeText: formatDisplayTime(nextTrainTime),
        departureTimeText: formatTime(nextTrainSeconds - travelSeconds),
      };
    }
  }

  return {
    isSelected: true,
    isExpired: false,
    first,
    second,
    isLastTrain: second === null,
    badgeText: isImmediate ? "지금 출발" : "출발 예정",
    remainingText,
    statusType: isImmediate ? "now" : "upcoming",
  };
}

// ===== localStorage 보조 함수 =====

function loadSavedSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed;
    }
    return null;
  } catch (_error) {
    return null;
  }
}

function saveSettings(travelMinutes, savedDate, tabKey, selectedTrainTime) {
  try {
    const payload = JSON.stringify({
      travelMinutes,
      savedDate,
      tabKey,
      selectedTrainTime,
    });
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

function renderTodayDate(dateText, dayType) {
  todayDateEl.textContent = dateText;
  todayDateEl.className =
    dayType === "holiday"
      ? "today-date holiday"
      : dayType === "saturday"
      ? "today-date saturday"
      : "today-date";
}

function renderCurrentTime(timeText) {
  currentTimeEl.textContent = timeText;
}

function renderWarning(message) {
  warningArea.textContent = message;
}

function renderTabButtons(activeTab) {
  tabButtons.forEach((button) => {
    const isActive = button.dataset.tab === activeTab;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
}

function renderTrainGrid(gridItems, selectedTrainTime) {
  trainGridEl.innerHTML = "";
  const fragment = document.createDocumentFragment();

  for (const item of gridItems) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "train-btn";
    button.dataset.time = item.timeText;
    button.textContent = formatDisplayTime(item.timeText);
    button.disabled = item.isDisabled;

    const isSelected = !item.isDisabled && item.timeText === selectedTrainTime;
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));

    fragment.appendChild(button);
  }

  trainGridEl.appendChild(fragment);
}

function syncTrainGridStates(gridItems, selectedTrainTime) {
  const buttons = trainGridEl.querySelectorAll(".train-btn");
  if (buttons.length !== gridItems.length) {
    renderTrainGrid(gridItems, selectedTrainTime);
    return;
  }

  gridItems.forEach((item, index) => {
    const button = buttons[index];
    button.disabled = item.isDisabled;
    const isSelected = !item.isDisabled && item.timeText === selectedTrainTime;
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
}

function createTrainIconSvg() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "train-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const body = document.createElementNS(svgNS, "rect");
  body.setAttribute("x", "5");
  body.setAttribute("y", "3");
  body.setAttribute("width", "14");
  body.setAttribute("height", "14");
  body.setAttribute("rx", "3");

  const windshield = document.createElementNS(svgNS, "path");
  windshield.setAttribute("d", "M5 10h14");

  const leftLight = document.createElementNS(svgNS, "circle");
  leftLight.setAttribute("cx", "8.5");
  leftLight.setAttribute("cy", "13.5");
  leftLight.setAttribute("r", "1");
  leftLight.setAttribute("fill", "currentColor");
  leftLight.setAttribute("stroke", "none");

  const rightLight = document.createElementNS(svgNS, "circle");
  rightLight.setAttribute("cx", "15.5");
  rightLight.setAttribute("cy", "13.5");
  rightLight.setAttribute("r", "1");
  rightLight.setAttribute("fill", "currentColor");
  rightLight.setAttribute("stroke", "none");

  const tracks = document.createElementNS(svgNS, "path");
  tracks.setAttribute("d", "M8 17l-2 4M16 17l2 4M7 20h10");

  svg.append(body, windshield, leftLight, rightLight, tracks);
  return svg;
}

function createTimeRow(labelText, valueText, withTrainIcon = false) {
  const row = document.createElement("div");
  row.className = "time-row";

  const label = document.createElement("span");
  label.textContent = labelText;

  const value = document.createElement("strong");
  value.textContent = valueText;

  if (withTrainIcon) {
    const valueWrapper = document.createElement("span");
    valueWrapper.className = "time-value-with-icon";
    valueWrapper.append(createTrainIconSvg(), value);
    row.append(label, valueWrapper);
  } else {
    row.append(label, value);
  }

  return row;
}

function renderScheduleResult(evaluation) {
  resultArea.innerHTML = "";

  const firstCard = document.createElement("article");
  firstCard.className = "schedule-card primary";

  const firstHeader = document.createElement("div");
  firstHeader.className = "card-header";

  const firstTitle = document.createElement("span");
  firstTitle.className = "card-title";
  firstTitle.textContent = "선택 열차";

  const badge = document.createElement("span");
  badge.className = `status-badge ${evaluation.statusType}`;
  badge.textContent = evaluation.badgeText;

  firstHeader.append(firstTitle, badge);
  firstCard.append(firstHeader);

  const remainingEl = document.createElement("p");
  remainingEl.className = `remaining-time ${evaluation.statusType}`;
  remainingEl.textContent = evaluation.remainingText;
  firstCard.append(remainingEl);

  if (evaluation.isSelected && evaluation.first) {
    firstCard.append(
      createTimeRow("목표 열차 시각", evaluation.first.targetTimeText, true),
      createTimeRow("출발 기준 시각", evaluation.first.departureTimeText)
    );
  }

  const secondCard = document.createElement("article");
  secondCard.className = "schedule-card";

  const secondHeader = document.createElement("div");
  secondHeader.className = "card-header";

  const secondTitle = document.createElement("span");
  secondTitle.className = "card-title";
  secondTitle.textContent = "2순위 다음 열차";

  secondHeader.append(secondTitle);
  secondCard.append(secondHeader);

  if (!evaluation.isSelected) {
    const emptyNote = document.createElement("p");
    emptyNote.className = "empty-note";
    emptyNote.textContent = "-";
    secondCard.append(emptyNote);
  } else if (evaluation.second) {
    secondCard.append(
      createTimeRow("다음 열차 시각", evaluation.second.targetTimeText),
      createTimeRow("출발 기준 시각", evaluation.second.departureTimeText)
    );
  } else {
    const lastTrainNote = document.createElement("p");
    lastTrainNote.className = "empty-note";
    lastTrainNote.textContent = "다음 열차 없음 (막차)";
    secondCard.append(lastTrainNote);
  }

  resultArea.append(firstCard, secondCard);
}

// ===== 상태 관리 및 이벤트 =====

let appState = {
  travelMinutes: DEFAULT_TRAVEL_MINUTES,
  activeTab: "weekday",
  selectedTrainTime: null,
  selectedDateKey: null,
};

function getActiveScheduleTimes() {
  return TIMETABLE_DATA.schedules[appState.activeTab] || [];
}

function persistState(now) {
  saveSettings(
    appState.travelMinutes,
    formatDateKey(now),
    appState.selectedTrainTime ? appState.activeTab : null,
    appState.selectedTrainTime
  );
}

function updateDisplay() {
  const now = new Date();
  const todayDateKey = formatDateKey(now);
  const todayType = getScheduleTypeForDate(now, TIMETABLE_DATA.holidays);

  renderTodayDate(formatTodayHeader(now), todayType);
  renderCurrentTime(formatCurrentTime(now));

  if (appState.selectedTrainTime !== null && appState.selectedDateKey !== todayDateKey) {
    appState.selectedTrainTime = null;
    appState.selectedDateKey = null;
    persistState(now);
  }

  const activeSchedule = getActiveScheduleTimes();
  const evaluation = evaluateSelectedTrain(
    activeSchedule,
    appState.selectedTrainTime,
    appState.travelMinutes,
    now
  );

  if (evaluation.isExpired) {
    appState.selectedTrainTime = null;
    appState.selectedDateKey = null;
    persistState(now);
  }

  const gridItems = buildTrainGridItems(activeSchedule, appState.travelMinutes, now);
  syncTrainGridStates(gridItems, appState.selectedTrainTime);
  renderScheduleResult(evaluation);
}

function handleTabClick(event) {
  const button = event.currentTarget;
  const nextTab = button.dataset.tab;
  if (!VALID_TABS.includes(nextTab)) {
    return;
  }

  const now = new Date();
  if (nextTab !== appState.activeTab) {
    appState.activeTab = nextTab;
    appState.selectedTrainTime = null;
    appState.selectedDateKey = null;
    persistState(now);

    renderTabButtons(appState.activeTab);
    const gridItems = buildTrainGridItems(
      getActiveScheduleTimes(),
      appState.travelMinutes,
      now
    );
    renderTrainGrid(gridItems, appState.selectedTrainTime);
    updateDisplay();
  }
}

function handleTrainGridClick(event) {
  const button = event.target.closest(".train-btn");
  if (!button || button.disabled) {
    return;
  }

  const clickedTime = button.dataset.time;
  const now = new Date();
  const evaluation = evaluateSelectedTrain(
    getActiveScheduleTimes(),
    clickedTime,
    appState.travelMinutes,
    now
  );

  if (!evaluation.isSelected || evaluation.isExpired) {
    updateDisplay();
    return;
  }

  appState.selectedTrainTime = clickedTime;
  appState.selectedDateKey = formatDateKey(now);
  persistState(now);
  settingsPanelEl.open = false;
  updateDisplay();
}

function handleTravelMinutesInput() {
  const validation = validateTravelMinutes(travelMinutesInput.value);
  if (!validation.valid) {
    renderWarning(validation.error);
    return;
  }

  renderWarning("");
  const now = new Date();
  appState.travelMinutes = validation.travelMinutes;
  persistState(now);
  updateDisplay();
}

function handleReset() {
  const now = new Date();
  clearSavedSettings();

  appState = {
    travelMinutes: DEFAULT_TRAVEL_MINUTES,
    activeTab: getScheduleTypeForDate(now, TIMETABLE_DATA.holidays),
    selectedTrainTime: null,
    selectedDateKey: null,
  };

  travelMinutesInput.value = String(DEFAULT_TRAVEL_MINUTES);
  renderWarning("");
  renderTabButtons(appState.activeTab);

  const gridItems = buildTrainGridItems(
    getActiveScheduleTimes(),
    appState.travelMinutes,
    now
  );
  renderTrainGrid(gridItems, appState.selectedTrainTime);
  updateDisplay();
}

function initializeApp() {
  const now = new Date();
  const todayDateKey = formatDateKey(now);
  const todayTab = getScheduleTypeForDate(now, TIMETABLE_DATA.holidays);

  stationNameEl.textContent = TIMETABLE_DATA.stationName;

  let travelMinutes = DEFAULT_TRAVEL_MINUTES;
  let activeTab = todayTab;
  let selectedTrainTime = null;
  let selectedDateKey = null;

  const saved = loadSavedSettings();
  if (saved) {
    const travelValidation = validateTravelMinutes(saved.travelMinutes);
    if (travelValidation.valid) {
      travelMinutes = travelValidation.travelMinutes;
    }

    if (
      saved.savedDate === todayDateKey &&
      VALID_TABS.includes(saved.tabKey) &&
      typeof saved.selectedTrainTime === "string"
    ) {
      const savedSchedule = TIMETABLE_DATA.schedules[saved.tabKey] || [];
      const savedEval = evaluateSelectedTrain(
        savedSchedule,
        saved.selectedTrainTime,
        travelMinutes,
        now
      );

      if (savedEval.isSelected && !savedEval.isExpired) {
        activeTab = saved.tabKey;
        selectedTrainTime = saved.selectedTrainTime;
        selectedDateKey = todayDateKey;
      }
    }
  }

  appState = {
    travelMinutes,
    activeTab,
    selectedTrainTime,
    selectedDateKey,
  };

  travelMinutesInput.value = String(appState.travelMinutes);
  renderWarning("");
  renderTabButtons(appState.activeTab);

  const gridItems = buildTrainGridItems(
    getActiveScheduleTimes(),
    appState.travelMinutes,
    now
  );
  renderTrainGrid(gridItems, appState.selectedTrainTime);
  updateDisplay();
}

tabButtons.forEach((button) => {
  button.addEventListener("click", handleTabClick);
});
trainGridEl.addEventListener("click", handleTrainGridClick);
travelMinutesInput.addEventListener("input", handleTravelMinutesInput);
resetBtn.addEventListener("click", handleReset);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    updateDisplay();
  }
});

initializeApp();
setInterval(updateDisplay, 1000);
