import { isSupabaseConfigured, supabase } from "./supabaseClient.js";

const joinCalendarTitle = document.querySelector("#joinCalendarTitle");
const joinCalendarGrid = document.querySelector("#joinCalendarGrid");
const joinPrevMonthButton = document.querySelector("#joinPrevMonthButton");
const joinNextMonthButton = document.querySelector("#joinNextMonthButton");
const joinMeetingButton = document.querySelector("#joinMeetingButton");
const participantNameInput = document.querySelector("#participantNameInput");
const joinTimeList = document.querySelector("#joinTimeList");
const joinMessage = document.querySelector("#joinMessage");

const today = new Date();
const searchParams = new URLSearchParams(window.location.search);
const meetingId = searchParams.get("id");
const meetingToken = searchParams.get("token");
const rawMeetingData = searchParams.get("meeting");
const selectedDateKeys = new Set();
const selectedDateTimes = new Map();

let meetingData = null;
let visibleYear = today.getFullYear();
let visibleMonth = today.getMonth();

try {
  meetingData = rawMeetingData ? JSON.parse(rawMeetingData) : null;
} catch {
  meetingData = null;
}

function getDateKey(year, month, date) {
  const monthText = String(month + 1).padStart(2, "0");
  const dateText = String(date).padStart(2, "0");

  return `${year}-${monthText}-${dateText}`;
}

function renderJoinCalendar(year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0).getDate();
  const startWeekday = firstDay.getDay();

  joinCalendarTitle.textContent = `${year}년 ${month + 1}월`;
  joinCalendarGrid.innerHTML = "";

  for (let index = 0; index < startWeekday; index += 1) {
    const emptyCell = document.createElement("button");
    emptyCell.className = "calendar-day is-empty";
    emptyCell.type = "button";
    emptyCell.tabIndex = -1;
    joinCalendarGrid.append(emptyCell);
  }

  for (let date = 1; date <= lastDate; date += 1) {
    const dayButton = document.createElement("button");
    const dateKey = getDateKey(year, month, date);
    const isToday =
      year === today.getFullYear() &&
      month === today.getMonth() &&
      date === today.getDate();

    dayButton.className = "calendar-day";
    dayButton.type = "button";
    dayButton.textContent = date;
    dayButton.dataset.dateKey = dateKey;
    dayButton.setAttribute("aria-label", `${year}년 ${month + 1}월 ${date}일`);
    dayButton.setAttribute("aria-pressed", "false");

    if (isToday) {
      dayButton.classList.add("is-today");
    }

    if (selectedDateKeys.has(dateKey)) {
      dayButton.classList.add("is-selected");
      dayButton.setAttribute("aria-pressed", "true");
    }

    dayButton.addEventListener("click", () => {
      if (selectedDateKeys.has(dateKey)) {
        selectedDateKeys.delete(dateKey);
        selectedDateTimes.delete(dateKey);
      } else {
        selectedDateKeys.add(dateKey);
        selectedDateTimes.set(dateKey, {
          startTime: "09:00",
          endTime: "18:00"
        });
      }

      renderJoinCalendar(visibleYear, visibleMonth);
      renderJoinTimeList();
    });

    joinCalendarGrid.append(dayButton);
  }
}

function renderJoinTimeList() {
  const selectedDates = [...selectedDateKeys].sort();

  joinTimeList.innerHTML = "";

  if (selectedDates.length === 0) {
    const emptyText = document.createElement("p");
    emptyText.className = "time-empty";
    emptyText.textContent = "날짜를 선택하면 시간을 입력할 수 있습니다.";
    joinTimeList.append(emptyText);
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

    joinTimeList.append(timeItem);
  });

  joinTimeList.querySelectorAll(".time-input").forEach((input) => {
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

function showJoinMessage(message) {
  joinMessage.textContent = message;
}

function normalizeMeeting(meeting) {
  if (!meeting) {
    return null;
  }

  const participants = meeting.participants || [];

  return {
    name: meeting.name,
    hostName: meeting.hostName || "모임 생성자",
    hostDates: meeting.hostDates || meeting.availableDates || [],
    participants: participants.map((participant, index) => {
      if (Array.isArray(participant)) {
        return {
          name: `참가자 ${index + 1}`,
          dates: participant
        };
      }

      return {
        name: participant.name || `참가자 ${index + 1}`,
        dates: participant.dates || []
      };
    })
  };
}

function getSharedDateKeys(meeting, participantDates) {
  const sharedDateKeys = new Set(meeting.hostDates);
  const participantGroups = [
    ...meeting.participants.map((participant) => participant.dates),
    participantDates
  ];

  participantGroups.forEach((dates) => {
    const dateSet = new Set(dates);

    [...sharedDateKeys].forEach((dateKey) => {
      if (!dateSet.has(dateKey)) {
        sharedDateKeys.delete(dateKey);
      }
    });
  });

  return [...sharedDateKeys].sort();
}

async function joinMeetingInSupabase(participantName, availability) {
  if (!meetingId) {
    throw new Error("초대 링크에 모임 ID가 없습니다. 모임 상세 페이지에서 초대 링크를 다시 생성해 주세요.");
  }

  const { data: participant, error: participantError } = await supabase
    .from("participants")
    .insert({
      meeting_id: meetingId,
      name: participantName,
      role: "guest"
    })
    .select("id")
    .single();

  if (participantError) {
    throw participantError;
  }

  const availabilityRows = availability.map((item) => ({
    meeting_id: meetingId,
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

  window.location.href = `/meeting.html?id=${meetingId}&token=${meetingToken || ""}`;
}

async function joinMeeting() {
  showJoinMessage("");

  const participantName = participantNameInput.value.trim();
  const availability = getSelectedAvailability();
  const participantDates = availability.map((item) => item.date);

  if (!participantName) {
    showJoinMessage("이름을 입력해 주세요.");
    return;
  }

  if (participantDates.length === 0) {
    showJoinMessage("가능한 날짜를 하나 이상 선택해 주세요.");
    return;
  }

  if (hasInvalidTimeRange(availability)) {
    showJoinMessage("각 날짜의 종료 시간은 시작 시간보다 늦어야 합니다.");
    return;
  }

  joinMeetingButton.disabled = true;

  try {
    if (isSupabaseConfigured) {
      await joinMeetingInSupabase(participantName, availability);
      return;
    }

    const meeting = normalizeMeeting(meetingData);

    if (!meeting) {
      showJoinMessage("모임 정보를 찾을 수 없습니다. 초대 링크를 다시 확인해 주세요.");
      joinMeetingButton.disabled = false;
      return;
    }

    const sharedDateKeys = getSharedDateKeys(meeting, participantDates);
    const joinedMeeting = {
      ...meeting,
      hostDates: sharedDateKeys,
      participants: [
        ...meeting.participants,
        {
          name: participantName,
          dates: participantDates,
          availability
        }
      ].map((participant) => ({
        ...participant,
        dates: sharedDateKeys
      }))
    };
    const encodedMeeting = encodeURIComponent(JSON.stringify(joinedMeeting));

    window.location.href = `/meeting.html?meeting=${encodedMeeting}`;
  } catch (error) {
    console.error(error);
    showJoinMessage(error.message || "모임 참가 중 문제가 발생했습니다.");
    joinMeetingButton.disabled = false;
  }
}

function initializeJoinPage() {
  const meeting = normalizeMeeting(meetingData);

  if (isSupabaseConfigured && !meetingId) {
    showJoinMessage("초대 링크에 모임 ID가 없습니다. 모임 상세 페이지에서 초대 링크를 다시 생성해 주세요.");
  }

  if (meeting?.hostDates.length > 0) {
    const firstAvailableDateKey = [...meeting.hostDates].sort()[0];
    const [year, month] = firstAvailableDateKey.split("-").map(Number);

    visibleYear = year;
    visibleMonth = month - 1;
  }

  renderJoinCalendar(visibleYear, visibleMonth);
}

joinPrevMonthButton.addEventListener("click", () => {
  visibleMonth -= 1;

  if (visibleMonth < 0) {
    visibleMonth = 11;
    visibleYear -= 1;
  }

  renderJoinCalendar(visibleYear, visibleMonth);
});

joinNextMonthButton.addEventListener("click", () => {
  visibleMonth += 1;

  if (visibleMonth > 11) {
    visibleMonth = 0;
    visibleYear += 1;
  }

  renderJoinCalendar(visibleYear, visibleMonth);
});

joinMeetingButton.addEventListener("click", joinMeeting);

initializeJoinPage();
renderJoinTimeList();
