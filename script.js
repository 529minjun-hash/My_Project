import { isSupabaseConfigured, supabase } from "./supabaseClient.js";

const meetingNameInput = document.querySelector("#meetingNameInput");
const hostNameInput = document.querySelector("#hostNameInput");
const createMeetingButton = document.querySelector("#createMeetingButton");
const calendarTitle = document.querySelector("#calendarTitle");
const calendarGrid = document.querySelector("#calendarGrid");
const prevMonthButton = document.querySelector("#prevMonthButton");
const nextMonthButton = document.querySelector("#nextMonthButton");
const timeList = document.querySelector("#timeList");

const today = new Date();
let visibleYear = today.getFullYear();
let visibleMonth = today.getMonth();
const selectedDateKeys = new Set();
const selectedDateTimes = new Map();

function getDateKey(year, month, date) {
  const monthText = String(month + 1).padStart(2, "0");
  const dateText = String(date).padStart(2, "0");

  return `${year}-${monthText}-${dateText}`;
}

function renderCalendar(year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0).getDate();
  const startWeekday = firstDay.getDay();

  calendarTitle.textContent = `${year}년 ${month + 1}월`;
  calendarGrid.innerHTML = "";

  for (let index = 0; index < startWeekday; index += 1) {
    const emptyCell = document.createElement("button");
    emptyCell.className = "calendar-day is-empty";
    emptyCell.type = "button";
    emptyCell.tabIndex = -1;
    calendarGrid.append(emptyCell);
  }

  for (let date = 1; date <= lastDate; date += 1) {
    const dayButton = document.createElement("button");
    const isToday =
      year === today.getFullYear() &&
      month === today.getMonth() &&
      date === today.getDate();

    dayButton.className = isToday ? "calendar-day is-today" : "calendar-day";
    dayButton.type = "button";
    dayButton.textContent = date;
    dayButton.dataset.dateKey = getDateKey(year, month, date);
    dayButton.setAttribute("aria-label", `${year}년 ${month + 1}월 ${date}일`);
    dayButton.setAttribute("aria-pressed", "false");

    if (selectedDateKeys.has(dayButton.dataset.dateKey)) {
      dayButton.classList.add("is-selected");
      dayButton.setAttribute("aria-pressed", "true");
    }

    dayButton.addEventListener("click", () => {
      if (selectedDateKeys.has(dayButton.dataset.dateKey)) {
        selectedDateKeys.delete(dayButton.dataset.dateKey);
        selectedDateTimes.delete(dayButton.dataset.dateKey);
      } else {
        selectedDateKeys.add(dayButton.dataset.dateKey);
        selectedDateTimes.set(dayButton.dataset.dateKey, {
          startTime: "09:00",
          endTime: "18:00"
        });
      }

      renderCalendar(visibleYear, visibleMonth);
      renderTimeList();
    });

    calendarGrid.append(dayButton);
  }
}

function renderTimeList() {
  const selectedDates = [...selectedDateKeys].sort();

  timeList.innerHTML = "";

  if (selectedDates.length === 0) {
    const emptyText = document.createElement("p");
    emptyText.className = "time-empty";
    emptyText.textContent = "날짜를 선택하면 시간을 입력할 수 있습니다.";
    timeList.append(emptyText);
    return;
  }

  selectedDates.forEach((dateKey) => {
    const time = selectedDateTimes.get(dateKey) || {
      startTime: "09:00",
      endTime: "18:00"
    };
    const timeItem = document.createElement("div");
    timeItem.className = "time-item";
    timeItem.innerHTML = `
      <p class="time-date">${dateKey}</p>
      <div class="time-input-row">
        <label class="time-input-label">
          시작
          <input class="time-input" type="time" value="${time.startTime}" data-date="${dateKey}" data-kind="start">
        </label>
        <label class="time-input-label">
          종료
          <input class="time-input" type="time" value="${time.endTime}" data-date="${dateKey}" data-kind="end">
        </label>
      </div>
    `;

    timeList.append(timeItem);
  });

  timeList.querySelectorAll(".time-input").forEach((input) => {
    input.addEventListener("input", () => {
      const dateKey = input.dataset.date;
      const time = selectedDateTimes.get(dateKey) || {
        startTime: "09:00",
        endTime: "18:00"
      };

      if (input.dataset.kind === "start") {
        time.startTime = input.value;
      } else {
        time.endTime = input.value;
      }

      selectedDateTimes.set(dateKey, time);
    });
  });
}

function getSelectedAvailability() {
  return [...selectedDateKeys].sort().map((dateKey) => ({
    date: dateKey,
    ...(selectedDateTimes.get(dateKey) || {
      startTime: "09:00",
      endTime: "18:00"
    })
  }));
}

function hasInvalidTimeRange(availability) {
  return availability.some((item) => !item.startTime || !item.endTime || item.startTime >= item.endTime);
}

async function createMeetingInSupabase(meetingName, hostName, availability) {
  const { data: meeting, error: meetingError } = await supabase
    .from("meetings")
    .insert({ title: meetingName })
    .select("id, share_token")
    .single();

  if (meetingError) {
    throw meetingError;
  }

  const { data: participant, error: participantError } = await supabase
    .from("participants")
    .insert({
      meeting_id: meeting.id,
      name: hostName,
      role: "host"
    })
    .select("id")
    .single();

  if (participantError) {
    throw participantError;
  }

  const availabilityRows = availability.map((item) => ({
    meeting_id: meeting.id,
    participant_id: participant.id,
    available_date: item.date,
    start_time: item.startTime,
    end_time: item.endTime
  }));

  const { error: availabilityError } = await supabase
    .from("availability_dates")
    .insert(availabilityRows);

  if (availabilityError) {
    throw availabilityError;
  }

  window.location.href = `/meeting.html?id=${meeting.id}&token=${meeting.share_token}`;
}

async function createMeeting() {
  const meetingName = meetingNameInput.value.trim();
  const hostName = hostNameInput.value.trim();
  const availability = getSelectedAvailability();

  if (!meetingName || !hostName || availability.length === 0 || hasInvalidTimeRange(availability)) {
    return;
  }

  createMeetingButton.disabled = true;

  try {
    if (isSupabaseConfigured) {
      await createMeetingInSupabase(meetingName, hostName, availability);
      return;
    }

    const meeting = {
      name: meetingName,
      hostName,
      hostDates: availability.map((item) => item.date),
      hostAvailability: availability,
      participants: []
    };

    sessionStorage.setItem("createdMeeting", JSON.stringify(meeting));
    window.location.href = "/meeting.html";
  } catch (error) {
    console.error(error);
    createMeetingButton.disabled = false;
  }
}

prevMonthButton.addEventListener("click", () => {
  visibleMonth -= 1;

  if (visibleMonth < 0) {
    visibleMonth = 11;
    visibleYear -= 1;
  }

  renderCalendar(visibleYear, visibleMonth);
});

nextMonthButton.addEventListener("click", () => {
  visibleMonth += 1;

  if (visibleMonth > 11) {
    visibleMonth = 0;
    visibleYear += 1;
  }

  renderCalendar(visibleYear, visibleMonth);
});

createMeetingButton.addEventListener("click", createMeeting);

renderCalendar(visibleYear, visibleMonth);
renderTimeList();
