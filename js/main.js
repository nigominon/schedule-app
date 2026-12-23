
import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
    collection,
    addDoc,
    getDocs,
    getDoc,
    deleteDoc,
    updateDoc,
    doc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// =========================
// HTML要素
// =========================

const userEmail = document.getElementById("user-email");
const logoutButton = document.getElementById("logout-button");

const todayTitle = document.getElementById("today-title");
const todayWeekday = document.getElementById("today-weekday");
const todayEventList = document.getElementById("today-event-list");

const addEventButton = document.getElementById("add-event-button");
const quickEventSection = document.getElementById("quick-event-section");
const closeEventFormButton = document.getElementById("close-event-form");

const eventForm = document.getElementById("event-form");
const eventError = document.getElementById("event-error");
const eventSubmit = document.getElementById("event-submit");

const memoDate = document.getElementById("memo-date");
const dailyMemo = document.getElementById("daily-memo");
const memoStatus = document.getElementById("memo-status");
const saveMemoButton = document.getElementById("save-memo-button");

const miniCalendarTitle = document.getElementById("mini-calendar-title");
const miniCalendarGrid = document.getElementById("mini-calendar-grid");
const miniPrevMonthButton = document.getElementById("mini-prev-month");
const miniNextMonthButton = document.getElementById("mini-next-month");

// =========================
// データ
// =========================

let currentUser = null;
let events = [];

let weeklyTimetable = {};

// 教科ごとのメモ
let subjectMemoCache = {};

// メモの読み込み競合を防ぐ番号
let subjectMemoLoadId = 0;
let memoLoadId = 0;

let selectedDate = getTodayString();
let calendarDate = parseDate(selectedDate);

let editingEventId = null;

// =========================
// 日付関連
// =========================

function getTodayString() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function parseDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);

    return new Date(year, month - 1, day);
}

function toDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
    const date = parseDate(dateString);

    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatWeekday(dateString) {
    const date = parseDate(dateString);

    const weekdays = [
        "日曜日",
        "月曜日",
        "火曜日",
        "水曜日",
        "木曜日",
        "金曜日",
        "土曜日"
    ];

    return weekdays[date.getDay()];
}

// =========================
// 表示日変更
// =========================

function changeSelectedDate(dateString) {
    selectedDate = dateString;

    renderEventList();
    renderMiniCalendar();

    if (!editingEventId) {
        document.getElementById("event-date").value = selectedDate;
    }

    loadDailyMemo();
    loadSubjectMemos();
}

// =========================
// 予定取得
// =========================

async function loadEvents() {
    if (!currentUser) return;

    todayEventList.textContent = "予定を読み込み中...";

    try {
        const eventsRef = collection(
            db,
            "users",
            currentUser.uid,
            "events"
        );

        const snapshot = await getDocs(eventsRef);

        events = snapshot.docs.map(item => ({
            id: item.id,
            ...item.data()
        }));

        sortEvents();
        renderEventList();

    } catch (error) {
        console.error("予定取得エラー:", error);

        todayEventList.textContent =
            "予定を取得できませんでした。";
    }
}

// =========================
// 毎週の時間割取得
// =========================

async function loadWeeklyTimetable() {
    if (!currentUser) return;

    try {
        const timetableRef = doc(
            db,
            "users",
            currentUser.uid,
            "timetable",
            "weekly"
        );

        const snapshot = await getDoc(timetableRef);

        if (snapshot.exists()) {
            weeklyTimetable = snapshot.data().schedule || {};
        } else {
            weeklyTimetable = {};
        }

        renderEventList();

    } catch (error) {
        console.error("時間割取得エラー:", error);

        weeklyTimetable = {};
    }
}

// =========================
// 予定の並び替え
// =========================

function sortEvents() {
    events.sort((a, b) => {
        const dateCompare = a.date.localeCompare(b.date);

        if (dateCompare !== 0) {
            return dateCompare;
        }

        return a.startTime.localeCompare(b.startTime);
    });
}

// =========================
// 曜日に対応する時間割を取得
// =========================

function getTimetableForDate(dateString) {
    const date = parseDate(dateString);

    const dayKeys = [
        null,
        "mon",
        "tue",
        "wed",
        "thu",
        "fri",
        null
    ];

    const dayKey = dayKeys[date.getDay()];

    if (!dayKey) {
        return [];
    }

    const daySchedule = weeklyTimetable[dayKey] || {};

    return [1, 2, 3, 4]
        .map(period => ({
            period,
            title: String(daySchedule[period] || "").trim()
        }))
        .filter(item => item.title !== "");
}

// =========================
// 教科メモの読み込み
// =========================

async function loadSubjectMemos() {
    if (!currentUser) return;

    const requestId = ++subjectMemoLoadId;

    const timetableEvents = getTimetableForDate(selectedDate);

    const subjects = [
        ...new Set(timetableEvents.map(item => item.title))
    ];

    subjectMemoCache = {};

    if (subjects.length === 0) {
        renderEventList();
        return;
    }

    try {
        const results = await Promise.all(
            subjects.map(async subject => {
                const subjectId = encodeURIComponent(subject);

                const memoRef = doc(
                    db,
                    "users",
                    currentUser.uid,
                    "subjectMemos",
                    subjectId
                );

                const snapshot = await getDoc(memoRef);

                return {
                    subject,
                    content: snapshot.exists()
                        ? snapshot.data().content || ""
                        : ""
                };
            })
        );

        if (requestId !== subjectMemoLoadId) return;

        results.forEach(item => {
            subjectMemoCache[item.subject] = item.content;
        });

        renderEventList();

    } catch (error) {
        console.error("教科メモ取得エラー:", error);

        if (requestId !== subjectMemoLoadId) return;

        alert("教科メモを読み込めませんでした。");
        renderEventList();
    }
}

// =========================
// 教科メモの保存
// =========================

async function saveSubjectMemo(subject, content, button, status) {
    if (!currentUser) return;

    button.disabled = true;
    status.textContent = "保存中...";

    try {
        const subjectId = encodeURIComponent(subject);

        const memoRef = doc(
            db,
            "users",
            currentUser.uid,
            "subjectMemos",
            subjectId
        );

        if (content.trim() === "") {
            await deleteDoc(memoRef);
        } else {
            await setDoc(memoRef, {
                subject,
                content,
                updatedAt: serverTimestamp()
            });
        }

        subjectMemoCache[subject] = content;

        // 同じ教科のメモ欄をすべて同期
        const memoAreas = todayEventList.querySelectorAll(
            ".subject-memo-input"
        );

        memoAreas.forEach(area => {
            if (area.dataset.subject === subject) {
                area.value = content;
            }
        });

        status.textContent = "保存しました";

    } catch (error) {
        console.error("教科メモ保存エラー:", error);

        status.textContent = "保存に失敗しました";

        alert("教科メモの保存に失敗しました。");

    } finally {
        button.disabled = false;
    }
}

// =========================
// 通常の予定メモ保存
// =========================

async function saveEventMemo(event, content, button, status) {
    if (!currentUser) return;

    button.disabled = true;
    status.textContent = "保存中...";

    try {
        await updateDoc(
            doc(
                db,
                "users",
                currentUser.uid,
                "events",
                event.id
            ),
            {
                memo: content
            }
        );

        events = events.map(item =>
            item.id === event.id
                ? { ...item, memo: content }
                : item
        );

        status.textContent = "保存しました";

    } catch (error) {
        console.error("予定メモ保存エラー:", error);

        status.textContent = "保存に失敗しました";

        alert("予定メモの保存に失敗しました。");

    } finally {
        button.disabled = false;
    }
}

// =========================
// 予定一覧表示
// =========================

function renderEventList() {

    todayEventList.replaceChildren();

    const timetableEvents = getTimetableForDate(selectedDate);

    const dayEvents = events.filter(
        event => event.date === selectedDate
    );

    if (timetableEvents.length === 0 && dayEvents.length === 0) {
        const empty = document.createElement("p");

        empty.className = "empty-schedule";
        empty.textContent = "この日の予定はありません。";

        todayEventList.appendChild(empty);

        return;
    }

    // =========================
    // 時間割
    // =========================

    timetableEvents.forEach(item => {
        const card = document.createElement("div");
        card.className = "event-item timetable-event-item";

        const info = document.createElement("div");
        info.className = "event-info";

        const title = document.createElement("h3");
        title.textContent = item.title;

        const period = document.createElement("p");
        period.textContent = `${item.period}限目`;

        info.append(title, period);

        // 教科メモ入力欄
        const memoArea = document.createElement("textarea");

        memoArea.className = "subject-memo-input";
        memoArea.placeholder = `${item.title}のメモ`;
        memoArea.maxLength = 5000;
        memoArea.value = subjectMemoCache[item.title] || "";
        memoArea.dataset.subject = item.title;

        // 同じ教科の入力欄を同期
        memoArea.addEventListener("input", () => {
            const sameSubjectAreas =
                todayEventList.querySelectorAll(
                    ".subject-memo-input"
                );

            sameSubjectAreas.forEach(area => {
                if (
                    area !== memoArea &&
                    area.dataset.subject === item.title
                ) {
                    area.value = memoArea.value;
                }
            });
        });

        const memoFooter = document.createElement("div");
        memoFooter.className = "memo-footer";

        const status = document.createElement("span");

        const saveButton = document.createElement("button");
        saveButton.type = "button";
        saveButton.className = "primary-button";
        saveButton.textContent = "メモを保存";

        saveButton.addEventListener("click", () => {
            saveSubjectMemo(
                item.title,
                memoArea.value,
                saveButton,
                status
            );
        });

        memoFooter.append(status, saveButton);

        card.append(info, memoArea, memoFooter);

        todayEventList.appendChild(card);
    });

    // =========================
    // 通常の予定
    // =========================

    dayEvents.forEach(event => {
        const card = document.createElement("div");
        card.className = "event-item";

        const info = document.createElement("div");
        info.className = "event-info";

        const title = document.createElement("h3");
        title.textContent = event.title;

        const time = document.createElement("p");
        time.textContent =
            `${event.startTime} ～ ${event.endTime}`;

        info.append(title, time);

        // 予定メモ入力欄
        const memoArea = document.createElement("textarea");

        memoArea.className = "event-memo-input";
        memoArea.placeholder = "この予定のメモ";
        memoArea.maxLength = 1000;
        memoArea.value = event.memo || "";

        const memoFooter = document.createElement("div");
        memoFooter.className = "memo-footer";

        const status = document.createElement("span");
        status.textContent = "予定ごとのメモ";

        const saveMemoButton = document.createElement("button");
        saveMemoButton.type = "button";
        saveMemoButton.className = "primary-button";
        saveMemoButton.textContent = "メモを保存";

        saveMemoButton.addEventListener("click", () => {
            saveEventMemo(
                event,
                memoArea.value,
                saveMemoButton,
                status
            );
        });

        memoFooter.append(status, saveMemoButton);

        const reminder = document.createElement("p");
        reminder.className = "event-reminder";

        reminder.textContent =
            event.reminderMinutes === 0
                ? "通知なし"
                : `${event.reminderMinutes}分前に通知`;

        const actions = document.createElement("div");
        actions.className = "event-actions";

        const editButton = document.createElement("button");

        editButton.type = "button";
        editButton.className = "edit-button";
        editButton.textContent = "編集";

        editButton.addEventListener("click", () => {
            startEditing(event);
        });

        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "delete-button";
        deleteButton.textContent = "削除";

        deleteButton.addEventListener("click", async () => {
            if (!confirm("この予定を削除しますか？")) return;

            deleteButton.disabled = true;

            try {
                await deleteDoc(
                    doc(
                        db,
                        "users",
                        currentUser.uid,
                        "events",
                        event.id
                    )
                );

                events = events.filter(
                    item => item.id !== event.id
                );

                if (editingEventId === event.id) {
                    resetEditMode();
                    closeEventForm();
                }

                renderEventList();

            } catch (error) {
                console.error(error);

                alert("予定の削除に失敗しました。");

                deleteButton.disabled = false;
            }
        });

        actions.append(editButton, deleteButton);

        card.append(
            info,
            memoArea,
            memoFooter,
            reminder,
            actions
        );

        todayEventList.appendChild(card);
    });
}

// =========================
// ミニカレンダー
// =========================

function renderMiniCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    miniCalendarTitle.textContent =
        `${year}年${month + 1}月`;

    miniCalendarGrid.replaceChildren();

    const firstDay = new Date(year, month, 1).getDay();

    const startDate = new Date(year, month, 1 - firstDay);

    for (let i = 0; i < 42; i++) {
        const date = new Date(startDate);

        date.setDate(startDate.getDate() + i);

        const dateString = toDateString(date);

        const button = document.createElement("button");

        button.type = "button";
        button.className = "mini-calendar-day";
        button.textContent = date.getDate();

        if (date.getMonth() !== month) {
            button.classList.add("other-month");
        }

        if (dateString === getTodayString()) {
            button.classList.add("is-today");
        }

        if (dateString === selectedDate) {
            button.classList.add("is-selected");
        }

        button.addEventListener("click", () => {
            if (editingEventId) {
                resetEditMode();
                closeEventForm();
            }

            calendarDate = new Date(
                date.getFullYear(),
                date.getMonth(),
                1
            );

            changeSelectedDate(dateString);
        });

        miniCalendarGrid.appendChild(button);
    }
}

miniPrevMonthButton.addEventListener("click", () => {
    calendarDate = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() - 1,
        1
    );

    renderMiniCalendar();
});

miniNextMonthButton.addEventListener("click", () => {
    calendarDate = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() + 1,
        1
    );

    renderMiniCalendar();
});

// =========================
// 日付ごとのメモ
// =========================

async function loadDailyMemo() {
    if (!currentUser) return;

    const requestId = ++memoLoadId;

    dailyMemo.value = "";
    dailyMemo.disabled = true;
    saveMemoButton.disabled = true;

    memoDate.textContent = formatDate(selectedDate);
    memoStatus.textContent = "読み込み中...";

    try {
        const snapshot = await getDocs(
            collection(
                db,
                "users",
                currentUser.uid,
                "dailyMemos"
            )
        );

        if (requestId !== memoLoadId) return;

        const memoData = snapshot.docs.find(
            item => item.id === selectedDate
        );

        dailyMemo.value = memoData
            ? memoData.data().content || ""
            : "";

        memoStatus.textContent = "保存済み";

    } catch (error) {
        console.error("メモ取得エラー:", error);

        if (requestId !== memoLoadId) return;

        memoStatus.textContent = "メモを読み込めませんでした。";

    } finally {
        if (requestId === memoLoadId) {
            dailyMemo.disabled = false;
            saveMemoButton.disabled = false;
        }
    }
}

dailyMemo.addEventListener("input", () => {
    memoStatus.textContent = "未保存の変更があります";
});

saveMemoButton.addEventListener("click", async () => {
    if (!currentUser) return;

    const saveDate = selectedDate;
    const content = dailyMemo.value;

    saveMemoButton.disabled = true;
    memoStatus.textContent = "保存中...";

    try {
        const memoRef = doc(
            db,
            "users",
            currentUser.uid,
            "dailyMemos",
            saveDate
        );

        if (content.trim() === "") {
            await deleteDoc(memoRef);
        } else {
            await setDoc(memoRef, {
                content,
                updatedAt: serverTimestamp()
            });
        }

        if (selectedDate === saveDate) {
            memoStatus.textContent = "保存しました";
        }

    } catch (error) {
        console.error("メモ保存エラー:", error);

        if (selectedDate === saveDate) {
            memoStatus.textContent = "保存に失敗しました";
        }

        alert("メモの保存に失敗しました。");

    } finally {
        saveMemoButton.disabled = false;
    }
});

// =========================
// 予定フォーム
// =========================

function openEventForm() {
    quickEventSection.hidden = false;

    eventForm.reset();
    editingEventId = null;

    document.getElementById("event-date").value = selectedDate;
    document.getElementById("event-reminder").value = "15";

    eventSubmit.textContent = "予定を登録";
    eventError.textContent = "";

    cancelEditButton.hidden = true;

    quickEventSection.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function closeEventForm() {
    quickEventSection.hidden = true;

    resetEditMode();
}

function startEditing(event) {
    editingEventId = event.id;

    document.getElementById("event-title").value = event.title;
    document.getElementById("event-date").value = event.date;
    document.getElementById("event-start").value = event.startTime;
    document.getElementById("event-end").value = event.endTime;
    document.getElementById("event-memo").value = event.memo || "";

    document.getElementById("event-reminder").value =
        String(event.reminderMinutes);

    eventSubmit.textContent = "変更を保存";
    eventError.textContent = "";

    cancelEditButton.hidden = false;
    quickEventSection.hidden = false;

    quickEventSection.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function resetEditMode() {
    editingEventId = null;

    eventForm.reset();

    document.getElementById("event-reminder").value = "15";
    document.getElementById("event-date").value = selectedDate;

    eventSubmit.textContent = "予定を登録";
    eventError.textContent = "";

    cancelEditButton.hidden = true;
}

// 編集キャンセルボタン
const cancelEditButton = document.createElement("button");

cancelEditButton.type = "button";
cancelEditButton.className = "secondary-button";
cancelEditButton.textContent = "編集をキャンセル";
cancelEditButton.hidden = true;

eventSubmit.parentElement.appendChild(cancelEditButton);

cancelEditButton.addEventListener("click", () => {
    resetEditMode();
    closeEventForm();
});

// 予定追加ボタン
addEventButton.addEventListener("click", () => {
    if (quickEventSection.hidden) {
        openEventForm();
    } else {
        closeEventForm();
    }
});

closeEventFormButton.addEventListener("click", () => {
    closeEventForm();
});

// =========================
// 予定登録・編集
// =========================

eventForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUser) return;

    eventError.textContent = "";

    const title = document.getElementById("event-title").value.trim();
    const date = document.getElementById("event-date").value;
    const startTime = document.getElementById("event-start").value;
    const endTime = document.getElementById("event-end").value;
    const memo = document.getElementById("event-memo").value.trim();

    const reminderMinutes = Number(
        document.getElementById("event-reminder").value
    );

    if (!title || !date || !startTime || !endTime) {
        eventError.textContent =
            "必要な項目をすべて入力してください。";

        return;
    }

    if (title.length > 100) {
        eventError.textContent =
            "予定名は100文字以内で入力してください。";

        return;
    }

    if (memo.length > 1000) {
        eventError.textContent =
            "メモは1000文字以内で入力してください。";

        return;
    }

    const dateObject = parseDate(date);

    if (
        !Number.isFinite(dateObject.getTime()) ||
        toDateString(dateObject) !== date
    ) {
        eventError.textContent =
            "正しい日付を入力してください。";

        return;
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        !timePattern.test(startTime) ||
        !timePattern.test(endTime)
    ) {
        eventError.textContent =
            "正しい時刻を入力してください。";

        return;
    }

    if (startTime >= endTime) {
        eventError.textContent =
            "終了時刻は開始時刻より後にしてください。";

        return;
    }

    if (![0, 5, 10, 15, 30, 60, 1440].includes(reminderMinutes)) {
        eventError.textContent =
            "リマインダーの設定が正しくありません。";

        return;
    }

    eventSubmit.disabled = true;

    const targetEventId = editingEventId;

    try {
        const eventsRef = collection(
            db,
            "users",
            currentUser.uid,
            "events"
        );

        const eventData = {
            title,
            date,
            startTime,
            endTime,
            allDay: false,
            memo,
            reminderMinutes
        };

        if (targetEventId) {
            await updateDoc(
                doc(
                    db,
                    "users",
                    currentUser.uid,
                    "events",
                    targetEventId
                ),
                eventData
            );

            events = events.map(item =>
                item.id === targetEventId
                    ? { ...item, ...eventData }
                    : item
            );

        } else {
            const newEvent = {
                ...eventData,
                createdAt: serverTimestamp()
            };

            const result = await addDoc(eventsRef, newEvent);

            events.push({
                id: result.id,
                ...eventData
            });
        }

        selectedDate = date;

        calendarDate = new Date(
            parseDate(date).getFullYear(),
            parseDate(date).getMonth(),
            1
        );

        sortEvents();

        resetEditMode();
        closeEventForm();

        renderEventList();
        renderMiniCalendar();

        loadDailyMemo();
        loadSubjectMemos();

    } catch (error) {
        console.error("予定保存エラー:", error);

        eventError.textContent = targetEventId
            ? "予定の変更に失敗しました。"
            : "予定の登録に失敗しました。";

    } finally {
        eventSubmit.disabled = false;
    }
});

// =========================
// ログイン状態確認
// =========================

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        location.replace("login.html");
        return;
    }

    currentUser = user;

    userEmail.textContent = user.email || "ユーザー";

    renderEventList();
    renderMiniCalendar();

    await Promise.all([
        loadEvents(),
        loadDailyMemo(),
        loadWeeklyTimetable()
    ]);

    await loadSubjectMemos();
});

// =========================
// ログアウト
// =========================

logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
        await signOut(auth);

        location.replace("login.html");

    } catch (error) {
        console.error(error);

        alert("ログアウトに失敗しました。");

        logoutButton.disabled = false;
    }
});
