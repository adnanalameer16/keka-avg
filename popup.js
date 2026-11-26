const monthInput = document.getElementById("monthInput");
const daysLeftRow = document.getElementById("daysLeftRow");
const daysLeftInput = document.getElementById("daysLeftInput");
const summaryEl = document.getElementById("summary");
const detailsEl = document.getElementById("details");

const now = new Date();
monthInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

let lastData = null;
const fmt = (mins) => `${Math.floor(mins / 60)}h ${mins % 60}m`;

function renderSummary() {
  if (!lastData) return;
  const { year, month, countedDays, totalMinutes, isCurrentMonth } = lastData;

  const truncatedHours = Math.floor(totalMinutes / 60);
  const avgDec = truncatedHours / countedDays;
  const avgH = Math.floor(avgDec);
  const avgM = Math.round((avgDec - avgH) * 60);

  let lines = [
    `Month: ${year}-${month}${isCurrentMonth ? " (excl. today)" : ""}`,
    `Counted Days: ${countedDays}`,
    `Total (truncated): ${truncatedHours} hrs (${totalMinutes % 60}m dropped)`,
    `Keka Avg: ${avgH}h ${avgM}m`
  ];

  const daysLeft = Math.max(0, parseInt(daysLeftInput.value, 10) || 0);
  if (daysLeft > 0) {
    const targetMins = (countedDays + daysLeft) * 540;
    const neededTotal = Math.max(0, targetMins - totalMinutes);
    const perDay = Math.ceil(neededTotal / daysLeft);
    lines.push(`Total Needed (${daysLeft}d): ${fmt(neededTotal)}`);
    lines.push(`Per Day Needed: ${fmt(perDay)}`);
  }

  summaryEl.textContent = lines.join("\n");
}

daysLeftInput.addEventListener("input", renderSummary);

document.getElementById("calcBtn").addEventListener("click", async () => {
  summaryEl.textContent = "Fetching Keka logs...";
  detailsEl.textContent = "";
  daysLeftRow.style.display = "none";
  lastData = null;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab.url || !tab.url.includes("keka.com")) {
    summaryEl.textContent = "Please switch to your Keka tab first.";
    return;
  }

  const [year, month] = monthInput.value.split("-");

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: fetchAndCalculateKeka,
    args: [year, month]
  });

  if (result.error) {
    summaryEl.textContent = result.error;
  } else {
    lastData = result;
    daysLeftInput.value = result.autoDaysLeft;
    daysLeftRow.style.display = "flex";
    renderSummary();
    detailsEl.textContent = result.details;
  }
});

async function fetchAndCalculateKeka(year, month) {
  try {
    const token = localStorage.getItem("access_token");
    if (!token) return { error: "Error: access_token not found. Make sure you are logged into Keka." };

    const headers = { Authorization: `Bearer ${token}` };
    const origin = window.location.origin;
    const yNum = Number(year);
    const mNum = Number(month);
    const lastDay = new Date(yNum, mNum, 0).getDate();
    const fromDate = `${year}-${month}-01`;
    const toDate = `${year}-${month}-${String(lastDay).padStart(2, "0")}`;

    const [sumRes, reqRes] = await Promise.all([
      fetch(`${origin}/k/attendance/api/mytime/attendance/summary/${fromDate}`, { headers }),
      fetch(`${origin}/k/attendance/api/mytime/attendance/attendancerequests?fromDate=${fromDate}&toDate=${toDate}`, { headers })
    ]);

    if (!sumRes.ok) return { error: `API Error (${sumRes.status}). Try refreshing Keka.` };

    const sumJson = await sumRes.json();
    const reqJson = reqRes.ok ? await reqRes.json() : { data: { wfhRequests: [] } };

    const wfhMap = {};
    for (const r of (reqJson.data?.wfhRequests || [])) {
      wfhMap[r.requestDate.slice(0, 10)] = r.dayCount;
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const isCurrentMonth = (yNum === now.getFullYear() && mNum === now.getMonth() + 1);

    const fmt = (mins) => `${Math.floor(mins / 60)}h ${mins % 60}m`;
    const dayMap = {};
    let totalMinutes = 0;
    let countedDays = 0;
    const lines = [];

    for (const day of (sumJson.data || [])) {
      const dateStr = day.attendanceDate.slice(0, 10);
      dayMap[dateStr] = day;

      // Exclude today and any future dates when calculating the current month
      if (isCurrentMonth && dateStr >= todayStr) continue;
      if (day.isNonWorkingDay) continue;
      if (wfhMap[dateStr] === 1.0) continue;

      const entries = (day.timeEntries || []).filter(e => !e.isDeleted);
      const bioPunches = entries
        .filter(e => e.premiseName !== "WFH" && e.attendanceLogSource !== 2)
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

      if (bioPunches.length < 2) continue;

      const firstIn = new Date(bioPunches[0].timestamp);
      const lastOut = new Date(bioPunches[bioPunches.length - 1].timestamp);
      const bioMins = Math.round((lastOut - firstIn) / 60000);

      const hasWfhPunch = entries.some(e => e.premiseName === "WFH" || e.attendanceLogSource === 2);
      const hasLeave = (day.leaveDayDuration > 0) ||
                       (day.leaveDetails && day.leaveDetails.length > 0) ||
                       (day.leaveDayStatuses && day.leaveDayStatuses.length > 0);
      const isHalfDay = wfhMap[dateStr] === 0.5 || hasWfhPunch || hasLeave;

      const credited = isHalfDay ? 540 + Math.trunc((bioMins - 270) / 2) : bioMins;

      totalMinutes += credited;
      countedDays++;
      lines.push(`${dateStr}: ${fmt(bioMins)}${isHalfDay ? ` (Half -> ${fmt(credited)})` : ""}`);
    }

    if (countedDays === 0) return { error: "No completed biometric days found for this month." };

    // Auto-count remaining working days (today through end of month)
    let autoDaysLeft = 0;
    if (isCurrentMonth) {
      for (let d = now.getDate(); d <= lastDay; d++) {
        const dStr = `${year}-${month}-${String(d).padStart(2, "0")}`;
        if (dayMap[dStr]) {
          if (!dayMap[dStr].isNonWorkingDay) autoDaysLeft++;
        } else {
          const dow = new Date(yNum, mNum - 1, d).getDay();
          if (dow !== 0 && dow !== 6) autoDaysLeft++;
        }
      }
    }

    return {
      year,
      month,
      countedDays,
      totalMinutes,
      autoDaysLeft,
      isCurrentMonth,
      details: lines.join("\n")
    };
  } catch (err) {
    return { error: `Error: ${err.message}` };
  }
}
