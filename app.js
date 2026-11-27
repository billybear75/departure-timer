const targetTimeInput = document.getElementById("target-time");
const travelMinutesInput = document.getElementById("travel-minutes");
const calculateBtn = document.getElementById("calculate-btn");
const resultArea = document.getElementById("result");

function validateInputs(targetTimeValue, travelMinutesRaw) {
  if (!targetTimeValue) {
    return { valid: false, error: "목표 시각을 입력해 주세요." };
  }

  if (travelMinutesRaw.trim() === "") {
    return { valid: false, error: "이동 시간을 입력해 주세요." };
  }

  const travelMinutes = Number(travelMinutesRaw);
  if (Number.isNaN(travelMinutes) || travelMinutes < 0) {
    return { valid: false, error: "이동 시간은 0 이상의 숫자로 입력해 주세요." };
  }

  return { valid: true, targetTimeValue, travelMinutes };
}

function formatTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function calculateDepartureStatus(targetTimeValue, travelMinutes, now) {
  const [targetHours, targetMinutes] = targetTimeValue.split(":").map(Number);
  const targetTotalMinutes = targetHours * 60 + targetMinutes;
  const departureTotalMinutes = targetTotalMinutes - travelMinutes;
  const nowTotalMinutes = now.getHours() * 60 + now.getMinutes();
  const diffMinutes = departureTotalMinutes - nowTotalMinutes;

  const departureTimeText = formatTime(departureTotalMinutes);

  if (diffMinutes >= 1) {
    return {
      departureTimeText,
      statusText: `${diffMinutes}분 뒤 출발`,
      statusClass: "upcoming",
    };
  }

  if (diffMinutes === 0) {
    return {
      departureTimeText,
      statusText: "지금 출발",
      statusClass: "now",
    };
  }

  return {
    departureTimeText,
    statusText: `${Math.abs(diffMinutes)}분 지남 (놓침)`,
    statusClass: "missed",
  };
}

function renderError(message) {
  resultArea.className = "result error";
  resultArea.textContent = message;
}

function renderResult(departureTimeText, statusText, statusClass) {
  resultArea.className = "result";
  resultArea.innerHTML = "";

  const timeEl = document.createElement("p");
  timeEl.className = "result-time";
  timeEl.textContent = `출발 기준 시각: ${departureTimeText}`;

  const statusEl = document.createElement("p");
  statusEl.className = `result-status ${statusClass}`;
  statusEl.textContent = statusText;

  resultArea.append(timeEl, statusEl);
}

function handleCalculate() {
  const validation = validateInputs(targetTimeInput.value, travelMinutesInput.value);
  if (!validation.valid) {
    renderError(validation.error);
    return;
  }

  const calculation = calculateDepartureStatus(
    validation.targetTimeValue,
    validation.travelMinutes,
    new Date()
  );

  renderResult(
    calculation.departureTimeText,
    calculation.statusText,
    calculation.statusClass
  );
}

calculateBtn.addEventListener("click", handleCalculate);
