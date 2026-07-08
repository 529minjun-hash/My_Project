import { isSupabaseConfigured, supabase } from "./supabaseClient.js";

const detailMeetingName = document.querySelector("#detailMeetingName");
const detailCalendarTitle = document.querySelector("#detailCalendarTitle");
const detailCalendarGrid = document.querySelector("#detailCalendarGrid");
const detailPrevMonthButton = document.querySelector("#detailPrevMonthButton");
const detailNextMonthButton = document.querySelector("#detailNextMonthButton");
const inviteButton = document.querySelector("#inviteButton");
const inviteLinkPanel = document.querySelector("#inviteLinkPanel");
const inviteLinkInput = document.querySelector("#inviteLinkInput");
const inviteLinkOpen = document.querySelector("#inviteLinkOpen");
const participantsList = document.querySelector("#participantsList");
const dateTimeDetail = document.querySelector("#dateTimeDetail");
const dateTimeTitle = document.querySelector("#dateTimeTitle");
const dateTimeList = document.querySelector("#dateTimeList");
const nearestAvailableSummary = document.querySelector("#nearestAvailableSummary");
const mostTimeOverlapSummary = document.querySelector("#mostTimeOverlapSummary");
const mostDateOverlapSummary = document.querySelector("#mostDateOverlapSummary");

const today = new Date();
const searchParams = new URLSearchParams(window.location.search);
const meetingId = searchParams.get("id");
const meetingToken = searchParams.get("token");
const rawMeetingData = searchParams.get("meeting");

let meeting = null;
let visibleDateKeys = new Set();
let detailVisibleYear = today.getFullYear();
let detailVisibleMonth = today.getMonth();
let realtimeChannel = null;
let refreshTimer = null;
let selectedDetailDateKey = "";

function getDateKey(year, month, date) {
  const monthText = String(month + 1).padStart(2, "0");
  const dateText = String(date).padStart(2, "0");

  return `${year}-${monthText}-${dateText}`;
}

function timeToMinutes(timeText) {
  const [hour, minute] = timeText.split(":").map(Number);

  return hour * 60 + minute;
}

function minutesToTime(minutes) {
  const hourText = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minuteText = String(minutes % 60).padStart(2, "0");

  return `${hourText}:${minuteText}`;
}

function getTodayKey() {
  return getDateKey(today.getFullYear(), today.getMonth(), today.getDate());
}

function normalizeMeeting(meetingData) {
  if (!meetingData) {
    return null;
  }

  const hostDates = meetingData.hostDates || meetingData.availableDates || [];
  const participants = (meetingData.participants || []).map((participant, index) => {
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
  });
  const visibleDates = [...getOverlappedDateKeys({
    hostDates,
    participants
  })].sort();
  const sharedDates = participants.length > 0 ? visibleDates : hostDates;

  return {
    name: meetingData.name,
    hostName: meetingData.hostName || "모임 생성자",
    hostDates: sharedDates,
    participants: participants.map((participant) => ({
      ...participant,
      dates: sharedDates
    }))
  };
}

function getOverlappedDateKeys(meetingData) {
  if (!meetingData) {
    return new Set();
  }

  const overlappedDates = new Set(meetingData.hostDates);

  meetingData.participants.forEach((participant) => {
    const participantDateSet = new Set(participant.dates || participant);

    [...overlappedDates].forEach((dateKey) => {
      if (!participantDateSet.has(dateKey)) {
        overlappedDates.delete(dateKey);
      }
    });
  });

  return overlappedDates;
}

async function loadMeetingFromSupabase(id) {
  const { data: meetingRow, error: meetingError } = await supabase
    .from("meetings")
    .select("id, title, share_token")
    .eq("id", id)
    .single();

  if (meetingError) {
    throw meetingError;
  }

  const { data: participantRows, error: participantError } = await supabase
    .from("participants")
    .select("id, name, role, created_at")
    .eq("meeting_id", id)
    .order("created_at", { ascending: true });

  if (participantError) {
    throw participantError;
  }

  const { data: commonDateRows, error: commonDateError } = await supabase
    .from("meeting_common_dates")
    .select("available_date")
    .eq("meeting_id", id)
    .order("available_date", { ascending: true });

  if (commonDateError) {
    throw commonDateError;
  }

  const { data: availabilityRows, error: availabilityError } = await supabase
    .from("availability_dates")
    .select("participant_id, available_date, start_time, end_time")
    .eq("meeting_id", id)
    .order("available_date", { ascending: true });

  if (availabilityError) {
    throw availabilityError;
  }

  const host = participantRows.find((participant) => participant.role === "host") || participantRows[0];
  const guests = participantRows.filter((participant) => participant.id !== host?.id);
  const participantById = new Map(participantRows.map((participant) => [participant.id, participant]));
  const availabilityByDate = {};

  availabilityRows.forEach((row) => {
    const participant = participantById.get(row.participant_id);

    if (!participant) {
      return;
    }

    if (!availabilityByDate[row.available_date]) {
      availabilityByDate[row.available_date] = [];
    }

    availabilityByDate[row.available_date].push({
      name: participant.name,
      startTime: row.start_time.slice(0, 5),
      endTime: row.end_time.slice(0, 5)
    });
  });

  return {
    id: meetingRow.id,
    token: meetingRow.share_token,
    name: meetingRow.title,
    hostName: host?.name || "모임 생성자",
    commonDates: commonDateRows.map((row) => row.available_date),
    availabilityByDate,
    availabilityRows: availabilityRows.map((row) => ({
      participantId: row.participant_id,
      date: row.available_date,
      startTime: row.start_time.slice(0, 5),
      endTime: row.end_time.slice(0, 5)
    })),
    participants: guests.map((participant) => ({
      name: participant.name,
      dates: []
    }))
  };
}

function loadFallbackMeeting() {
  let savedMeeting = null;

  try {
    savedMeeting = rawMeetingData
      ? JSON.parse(rawMeetingData)
      : JSON.parse(sessionStorage.getItem("createdMeeting") || "null");
  } catch {
    savedMeeting = null;
  }

  return normalizeMeeting(savedMeeting);
}

function renderParticipants() {
  participantsList.innerHTML = "";

  if (!meeting) {
    return;
  }

  const participantNames = [
    meeting.hostName,
    ...meeting.participants.map((participant) => participant.name)
  ];

  participantNames.forEach((name) => {
    const participantItem = document.createElement("li");
    participantItem.className = "participants-item";
    participantItem.textContent = name;
    participantsList.append(participantItem);
  });
}

function renderAvailableCalendar(year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0).getDate();
  const startWeekday = firstDay.getDay();

  detailCalendarTitle.textContent = `${year}년 ${month + 1}월`;
  detailCalendarGrid.innerHTML = "";

  for (let index = 0; index < startWeekday; index += 1) {
    const emptyCell = document.createElement("div");
    emptyCell.className = "calendar-day is-empty";
    detailCalendarGrid.append(emptyCell);
  }

  for (let date = 1; date <= lastDate; date += 1) {
    const dayCell = document.createElement("div");
    const dateKey = getDateKey(year, month, date);
    const isToday =
      year === today.getFullYear() &&
      month === today.getMonth() &&
      date === today.getDate();

    dayCell.className = "calendar-day detail-day";
    dayCell.textContent = date;

    if (isToday) {
      dayCell.classList.add("is-today");
    }

    if (visibleDateKeys.has(dateKey)) {
      dayCell.classList.add("is-available");
      dayCell.tabIndex = 0;
      dayCell.setAttribute("role", "button");
      dayCell.setAttribute("aria-label", `${year}년 ${month + 1}월 ${date}일 가능`);

      if (dateKey === selectedDetailDateKey) {
        dayCell.classList.add("is-selected");
      }

      dayCell.addEventListener("click", () => {
        selectedDetailDateKey = dateKey;
        renderDateTimeDetails(dateKey);
        renderAvailableCalendar(detailVisibleYear, detailVisibleMonth);
      });

      dayCell.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectedDetailDateKey = dateKey;
          renderDateTimeDetails(dateKey);
          renderAvailableCalendar(detailVisibleYear, detailVisibleMonth);
        }
      });
    } else {
      dayCell.classList.add("is-unavailable");
      dayCell.setAttribute("aria-label", `${year}년 ${month + 1}월 ${date}일 선택 불가`);
    }

    detailCalendarGrid.append(dayCell);
  }
}

function renderDateTimeDetails(dateKey) {
  const rows = meeting?.availabilityByDate?.[dateKey] || [];

  dateTimeTitle.textContent = `${dateKey} 가능한 시간`;
  dateTimeList.innerHTML = "";

  if (rows.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.textContent = "표시할 시간 정보가 없습니다.";
    dateTimeList.append(emptyItem);
  } else {
    rows.forEach((row) => {
      const timeItem = document.createElement("li");
      timeItem.textContent = `${row.name}: ${row.startTime} - ${row.endTime}`;
      dateTimeList.append(timeItem);
    });
  }

  dateTimeDetail.hidden = false;
}

function getNearestAvailableDate() {
  const todayKey = getTodayKey();
  const futureDates = [...visibleDateKeys]
    .filter((dateKey) => dateKey >= todayKey)
    .sort();

  return futureDates[0] || [...visibleDateKeys].sort()[0] || "";
}

function getMostDateOverlap() {
  const availabilityByDate = meeting?.availabilityByDate || {};
  const dateCounts = Object.entries(availabilityByDate).map(([dateKey, rows]) => ({
    dateKey,
    count: rows.length
  }));

  dateCounts.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }

    return a.dateKey.localeCompare(b.dateKey);
  });

  return dateCounts[0] || null;
}

function getMostTimeOverlap() {
  const availabilityByDate = meeting?.availabilityByDate || {};
  let bestOverlap = null;

  Object.entries(availabilityByDate).forEach(([dateKey, rows]) => {
    const timePoints = [...new Set(rows.flatMap((row) => [
      timeToMinutes(row.startTime),
      timeToMinutes(row.endTime)
    ]))].sort((a, b) => a - b);

    for (let index = 0; index < timePoints.length - 1; index += 1) {
      const start = timePoints[index];
      const end = timePoints[index + 1];

      if (start >= end) {
        continue;
      }

      const count = rows.filter((row) => (
        timeToMinutes(row.startTime) <= start &&
        timeToMinutes(row.endTime) >= end
      )).length;

      const duration = end - start;

      if (
        count > 0 &&
        (
          !bestOverlap ||
          count > bestOverlap.count ||
          (count === bestOverlap.count && duration > bestOverlap.duration) ||
          (count === bestOverlap.count && duration === bestOverlap.duration && dateKey < bestOverlap.dateKey)
        )
      ) {
        bestOverlap = {
          dateKey,
          start,
          end,
          count,
          duration
        };
      }
    }
  });

  return bestOverlap;
}

function renderMeetingSummary() {
  const nearestDate = getNearestAvailableDate();
  const mostDateOverlap = getMostDateOverlap();
  const mostTimeOverlap = getMostTimeOverlap();

  nearestAvailableSummary.textContent = nearestDate || "아직 겹치는 날짜가 없습니다.";

  mostDateOverlapSummary.textContent = mostDateOverlap
    ? `${mostDateOverlap.dateKey} (${mostDateOverlap.count}명 가능)`
    : "아직 선택된 날짜가 없습니다.";

  mostTimeOverlapSummary.textContent = mostTimeOverlap
    ? `${mostTimeOverlap.dateKey} ${minutesToTime(mostTimeOverlap.start)}-${minutesToTime(mostTimeOverlap.end)} (${mostTimeOverlap.count}명 가능)`
    : "아직 겹치는 시간이 없습니다.";
}

async function initializeMeetingPage() {
  await refreshMeeting();
  subscribeToMeetingChanges();
}

async function refreshMeeting() {
  try {
    meeting = isSupabaseConfigured && meetingId
      ? await loadMeetingFromSupabase(meetingId)
      : loadFallbackMeeting();
  } catch (error) {
    console.error(error);
    meeting = null;
  }

  if (!meeting) {
    detailMeetingName.textContent = "생성된 모임이 없습니다";
    renderAvailableCalendar(detailVisibleYear, detailVisibleMonth);
    return;
  }

  if (meeting.commonDates) {
    visibleDateKeys = new Set(meeting.commonDates);
  } else {
    sessionStorage.setItem("createdMeeting", JSON.stringify(meeting));
    visibleDateKeys = getOverlappedDateKeys(meeting);
  }

  if (selectedDetailDateKey && !visibleDateKeys.has(selectedDetailDateKey)) {
    selectedDetailDateKey = "";
    dateTimeDetail.hidden = true;
  }

  const firstAvailableDateKey =
    [...visibleDateKeys].sort()[0] ||
    [...(meeting.hostDates || [])].sort()[0] ||
    meeting.commonDates?.[0];

  if (firstAvailableDateKey) {
    const [year, month] = firstAvailableDateKey.split("-").map(Number);

    detailVisibleYear = year;
    detailVisibleMonth = month - 1;
  }

  detailMeetingName.textContent = meeting.name;
  renderParticipants();
  renderAvailableCalendar(detailVisibleYear, detailVisibleMonth);
  renderMeetingSummary();

  if (selectedDetailDateKey) {
    renderDateTimeDetails(selectedDetailDateKey);
  }
}

function scheduleRefreshMeeting() {
  window.clearTimeout(refreshTimer);

  refreshTimer = window.setTimeout(() => {
    refreshMeeting();
  }, 250);
}

function subscribeToMeetingChanges() {
  if (!isSupabaseConfigured || !meetingId || realtimeChannel) {
    return;
  }

  realtimeChannel = supabase
    .channel(`meeting-${meetingId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "participants",
        filter: `meeting_id=eq.${meetingId}`
      },
      scheduleRefreshMeeting
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "availability_dates",
        filter: `meeting_id=eq.${meetingId}`
      },
      scheduleRefreshMeeting
    )
    .subscribe();
}

function createInviteLink() {
  if (!meeting) {
    return;
  }

  const inviteUrl = meeting.id
    ? `${window.location.origin}/join.html?id=${meeting.id}&token=${meeting.token || meetingToken || ""}`
    : `${window.location.origin}/join.html?meeting=${encodeURIComponent(JSON.stringify(meeting))}`;

  inviteLinkInput.value = inviteUrl;
  inviteLinkOpen.href = inviteUrl;
  inviteLinkPanel.hidden = false;
}

detailPrevMonthButton.addEventListener("click", () => {
  detailVisibleMonth -= 1;

  if (detailVisibleMonth < 0) {
    detailVisibleMonth = 11;
    detailVisibleYear -= 1;
  }

  renderAvailableCalendar(detailVisibleYear, detailVisibleMonth);
});

detailNextMonthButton.addEventListener("click", () => {
  detailVisibleMonth += 1;

  if (detailVisibleMonth > 11) {
    detailVisibleMonth = 0;
    detailVisibleYear += 1;
  }

  renderAvailableCalendar(detailVisibleYear, detailVisibleMonth);
});

inviteButton.addEventListener("click", createInviteLink);

window.addEventListener("beforeunload", () => {
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel);
  }
});

initializeMeetingPage();
