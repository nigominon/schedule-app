
import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
    collection,
    addDoc,
    getDocs,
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

const backToTodayButton = document.getElementById("back-to-today");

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
const miniTodayButton = document.getElementById("mini-today-button");

// =========================
// データ
// =========================

let currentUser = null;
let events = [];

let selectedDate = getTodayString();

let calendarDate = parseDate(selectedDate);

let editingEventId = null;

// メモの読み込み競合を防ぐための番号
let memoLoadId = 0;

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
// 予定一覧表示
// =========================

function renderEventList() {
    todayTitle.textContent = formatDate(selectedDate);
    todayWeekday.textContent = formatWeekday(selectedDate);

    todayEventList.replaceChildren();

    const dayEvents = events.filter(
        event => event.date === selectedDate
    );

    if (dayEvents.length === 0) {
        const empty = document.createElement("p");

        empty.className = "empty-schedule";
        empty.textContent = "この日の予定はありません。";

        todayEventList.appendChild(empty);

        return;
    }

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

        const memo = document.createElement("p");
        memo.className = "event-memo";
        memo.textContent = event.memo || "";

        const reminder = document.createElement("p");
        reminder.className = "event-reminder";

        reminder.textContent =
            event.reminderMinutes === 0
                ? "通知なし"
                : `${event.reminderMinutes}分前に通知`;

        info.append(title, time, memo, reminder);

        const actions = document.createElement("div");
        actions.className = "event-actions";

        // 編集ボタン
        const editButton = document.createElement("button");

        editButton.type = "button";
        editButton.className = "edit-button";
        editButton.textContent = "編集";

        editButton.addEventListener("click", () => {
            startEditing(event);
        });

        // 削除ボタン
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

        card.append(info, actions);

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

    // 月初の曜日
    const firstDay = new Date(year, month, 1).getDay();

    // 42マス表示
    const startDate = new Date(year, month, 1 - firstDay);

    for (let i = 0; i < 42; i++) {
        const date = new Date(startDate);

        date.setDate(startDate.getDate() + i);

        const dateString = toDateString(date);

        const button = document.createElement("button");

        button.type = "button";
        button.className = "mini-calendar-day";
        button.textContent = date.getDate();

        // 当月以外
        if (date.getMonth() !== month) {
            button.classList.add("other-month");
        }

        // 今日
        if (dateString === getTodayString()) {
            button.classList.add("is-today");
        }

        // 選択中の日付
        if (dateString === selectedDate) {
            button.classList.add("is-selected");
        }

        button.addEventListener("click", () => {
            if (editingEventId) {
                resetEditMode();
                closeEventForm();
            }

            // 選択した日付の月にカレンダーを合わせる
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

// 前の月
miniPrevMonthButton.addEventListener("click", () => {
    calendarDate = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() - 1,
        1
    );

    renderMiniCalendar();
});

// 次の月
miniNextMonthButton.addEventListener("click", () => {
    calendarDate = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() + 1,
        1
    );

    renderMiniCalendar();
});

// 今日
miniTodayButton.addEventListener("click", () => {
    const today = getTodayString();

    calendarDate = parseDate(today);

    if (editingEventId) {
        resetEditMode();
        closeEventForm();
    }

    changeSelectedDate(today);
});

// 今日に戻るボタン
backToTodayButton.addEventListener("click", () => {
    const today = getTodayString();

    calendarDate = parseDate(today);

    if (editingEventId) {
        resetEditMode();
        closeEventForm();
    }

    changeSelectedDate(today);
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
        const memoRef = doc(
            db,
            "users",
            currentUser.uid,
            "dailyMemos",
            selectedDate
        );

        const snapshot = await getDocs(
            collection(
                db,
                "users",
                currentUser.uid,
                "dailyMemos"
            )
        );

        // 読み込み中に日付が変更された場合は反映しない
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

// メモ入力時
dailyMemo.addEventListener("input", () => {
    memoStatus.textContent = "未保存の変更があります";
});

// メモ保存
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

        // 保存中に日付が変わっていない場合だけ表示を更新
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

// フォームを閉じる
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

    // 必須項目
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

    // 日付確認
    const dateObject = parseDate(date);

    if (
        !Number.isFinite(dateObject.getTime()) ||
        toDateString(dateObject) !== date
    ) {
        eventError.textContent =
            "正しい日付を入力してください。";

        return;
    }

    // 時刻確認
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

    // 編集中のIDを保存しておく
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
        loadDailyMemo()
    ]);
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
