import { isSupabaseConfigured, supabase } from "./supabaseClient.js";

const adminIdInput = document.querySelector("#adminIdInput");
const adminPasswordInput = document.querySelector("#adminPasswordInput");
const adminLoginButton = document.querySelector("#adminLoginButton");
const adminLoginMessage = document.querySelector("#adminLoginMessage");
const adminLoginPanel = document.querySelector("#adminLoginPanel");
const adminDashboard = document.querySelector("#adminDashboard");
const adminMeetingList = document.querySelector("#adminMeetingList");
const adminLogoutButton = document.querySelector("#adminLogoutButton");

let currentAdminId = "";
let currentAdminPassword = "";

function showMessage(message) {
  adminLoginMessage.textContent = message;
}

function renderEmptyMeetingList(message) {
  adminMeetingList.innerHTML = "";

  const emptyText = document.createElement("p");
  emptyText.className = "admin-empty";
  emptyText.textContent = message;
  adminMeetingList.append(emptyText);
}

async function loadMeetings() {
  const { data, error } = await supabase
    .from("meetings")
    .select("id, title, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  adminMeetingList.innerHTML = "";

  if (!data.length) {
    renderEmptyMeetingList("생성된 모임이 없습니다.");
    return;
  }

  data.forEach((meeting) => {
    const item = document.createElement("div");
    item.className = "admin-meeting-item";

    const info = document.createElement("div");
    info.className = "admin-meeting-info";

    const title = document.createElement("p");
    title.className = "admin-meeting-title";
    title.textContent = meeting.title;

    const meta = document.createElement("p");
    meta.className = "admin-meeting-meta";
    meta.textContent = new Date(meeting.created_at).toLocaleString("ko-KR");

    const deleteButton = document.createElement("button");
    deleteButton.className = "admin-delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "삭제";
    deleteButton.addEventListener("click", () => {
      deleteMeeting(meeting.id, meeting.title, deleteButton);
    });

    info.append(title, meta);
    item.append(info, deleteButton);
    adminMeetingList.append(item);
  });
}

async function deleteMeeting(meetingId, meetingTitle, button) {
  const confirmed = window.confirm(`'${meetingTitle}' 모임을 삭제할까요?`);

  if (!confirmed) {
    return;
  }

  button.disabled = true;

  try {
    const { data, error } = await supabase.rpc("delete_meeting_as_admin", {
      p_admin_id: currentAdminId,
      p_password: currentAdminPassword,
      p_meeting_id: meetingId
    });

    if (error) {
      throw error;
    }

    if (!data) {
      renderEmptyMeetingList("관리자 인증에 실패했습니다. 다시 로그인해 주세요.");
      return;
    }

    await loadMeetings();
  } catch (error) {
    console.error(error);
    button.disabled = false;
  }
}

async function showDashboard(adminId, password) {
  currentAdminId = adminId;
  currentAdminPassword = password;
  adminLoginPanel.hidden = true;
  adminDashboard.hidden = false;
  renderEmptyMeetingList("모임 목록을 불러오는 중입니다.");
  await loadMeetings();
}

async function loginAdmin() {
  const adminId = adminIdInput.value.trim();
  const password = adminPasswordInput.value;

  showMessage("");

  if (!adminId || !password) {
    showMessage("ID와 PASSWORD를 입력해 주세요.");
    return;
  }

  if (!isSupabaseConfigured) {
    showMessage("Supabase 환경변수가 설정되지 않았습니다.");
    return;
  }

  adminLoginButton.disabled = true;

  try {
    const { data, error } = await supabase.rpc("verify_admin_login", {
      p_admin_id: adminId,
      p_password: password
    });

    if (error) {
      throw error;
    }

    if (!data) {
      showMessage("관리자 정보가 올바르지 않습니다.");
      adminLoginButton.disabled = false;
      return;
    }

    sessionStorage.setItem("adminLogin", "true");
    await showDashboard(adminId, password);
  } catch (error) {
    console.error(error);
    showMessage("로그인 중 문제가 발생했습니다.");
    adminLoginButton.disabled = false;
  }
}

adminLoginButton.addEventListener("click", loginAdmin);

adminLogoutButton.addEventListener("click", () => {
  sessionStorage.removeItem("adminLogin");
  window.location.href = "/index.html";
});

adminPasswordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    loginAdmin();
  }
});
