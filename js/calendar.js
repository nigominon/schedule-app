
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
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// HTML要素
const userEmail = document.getElementById("user-email");
const logoutButton = document.getElementById("logout-button");

const eventForm = document.getElementById("event-form");
const eventList = document.getElementById("event-list");
const eventError = document.getElementById("event-error");
const eventSubmit = document.getElementById("event-submit");
const eventCancel = document.getElementById("event-cancel");

const calendarTitle = document.getElementById("calendar-title");
const calendarGrid = document.getElementById("calendar-grid");

const prevMonthButton = document.getElementById("prev-month");
const nextMonthButton = document.getElementById("next-month");
const todayButton = document.getElementById("today-button");

const selectedDateTitle = document.getElementById("selected-date-title");

// ログインユーザー
let currentUser = null;

// 予定データ
let events = [];

// 編集中の予定ID
let editingEventId = null;

// 今日の日付
function getTodayString() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// 日付文字列からDateを作成
function parseDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Date(year, month - 1, day);
}

// Dateから日付文字列を作成
function toDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// 日本語の日付表示
function formatDate(dateString) {
    const date = parseDate(dateString);
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

// カレンダーの状態
let currentMonth = new Date();
currentMonth = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth(),
    1
);

let selectedDate = getTodayString();

// 予定を取得
async function loadEvents() {
    if (!currentUser) return;

    eventList.textContent = "読み込み中...";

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

        events.sort((a, b) => {
            const dateCompare = a.date.localeCompare(b.date);
            if (dateCompare !== 0) return dateCompare;
            return a.startTime.localeCompare(b.startTime);
        });

        renderCalendar();
        renderEventList();

    } catch (error) {
        console.error("予定取得エラー:", error);
        eventList.textContent = "予定を取得できませんでした。";
    }
}

// カレンダーを描画
function renderCalendar() {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();

    calendarTitle.textContent = `${year}年 ${month + 1}月`;
    calendarGrid.replaceChildren();

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const previousLastDate = new Date(year, month, 0).getDate();
    const today = getTodayString();

    for (let i = 0; i < 42; i++) {
        let day;
        let dateObject;
        let isCurrentMonth = true;

        if (i < firstDay) {
            day = previousLastDate - firstDay + i + 1;
            dateObject = new Date(year, month - 1, day);
            isCurrentMonth = false;

        } else if (i >= firstDay + lastDate) {
            day = i - firstDay - lastDate + 1;
            dateObject = new Date(year, month + 1, day);
            isCurrentMonth = false;

        } else {
            day = i - firstDay + 1;
            dateObject = new Date(year, month, day);
        }

        const dateString = toDateString(dateObject);

        const dayEvents = events.filter(
            event => event.date === dateString
        );

        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "calendar-day";

        if (!isCurrentMonth) cell.classList.add("other-month");
        if (dateString === today) cell.classList.add("is-today");
        if (dateString === selectedDate) cell.classList.add("is-selected");

        const dayNumber = document.createElement("span");
        dayNumber.className = "day-number";
        dayNumber.textContent = day;
        cell.appendChild(dayNumber);

        const preview = document.createElement("div");
        preview.className = "calendar-event-preview";

        dayEvents.slice(0, 2).forEach(event => {
            const eventName = document.createElement("div");
            eventName.className = "calendar-event-name";
            eventName.textContent = event.title;
            preview.appendChild(eventName);
        });

        if (dayEvents.length > 2) {
            const more = document.createElement("div");
            more.className = "calendar-more";
            more.textContent = `+${dayEvents.length - 2}件`;
            preview.appendChild(more);
        }

        cell.appendChild(preview);

        cell.addEventListener("click", () => {
            selectedDate = dateString;

            if (!isCurrentMonth) {
                currentMonth = new Date(
                    dateObject.getFullYear(),
                    dateObject.getMonth(),
                    1
                );
            }

            renderCalendar();
            renderEventList();

            if (!editingEventId) {
                document.getElementById("event-date").value = selectedDate;
            }
        });

        calendarGrid.appendChild(cell);
    }
}

// 編集フォームを通常状態に戻す
function resetEditMode() {
    editingEventId = null;
    eventForm.reset();

    document.getElementById("event-reminder").value = "15";
    document.getElementById("event-date").value = selectedDate;

    eventSubmit.textContent = "予定を登録";
    eventCancel.hidden = true;
    eventError.textContent = "";
}

// 編集を開始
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
    eventCancel.hidden = false;
    eventError.textContent = "";

    eventForm.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

// 選択日の予定を表示
function renderEventList() {
    selectedDateTitle.textContent =
        `${formatDate(selectedDate)} の予定`;

    eventList.replaceChildren();

    const dayEvents = events.filter(
        event => event.date === selectedDate
    );

    if (dayEvents.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-schedule";
        empty.textContent = "この日の予定はありません。";
        eventList.appendChild(empty);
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
        time.textContent = `${event.startTime} ～ ${event.endTime}`;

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

        // ボタンをまとめる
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
                }

                renderCalendar();
                renderEventList();

            } catch (error) {
                console.error(error);
                alert("予定の削除に失敗しました。");
                deleteButton.disabled = false;
            }
        });

        actions.append(editButton, deleteButton);
        card.append(info, actions);
        eventList.appendChild(card);
    });
}

// 前月
prevMonthButton.addEventListener("click", () => {
    currentMonth = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() - 1,
        1
    );
    renderCalendar();
});

// 翌月
nextMonthButton.addEventListener("click", () => {
    currentMonth = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() + 1,
        1
    );
    renderCalendar();
});

// 今日に戻る
todayButton.addEventListener("click", () => {
    const today = new Date();

    currentMonth = new Date(
        today.getFullYear(),
        today.getMonth(),
        1
    );

    selectedDate = getTodayString();

    if (!editingEventId) {
        document.getElementById("event-date").value = selectedDate;
    }

    renderCalendar();
    renderEventList();
});

// 予定登録・編集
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

    // 必須項目の確認
    if (!title || !date || !startTime || !endTime) {
        eventError.textContent =
            "必要な項目をすべて入力してください。";
        return;
    }

    // 予定名の文字数確認
    if (title.length > 100) {
        eventError.textContent =
            "予定名は100文字以内で入力してください。";
        return;
    }

    // メモの文字数確認
    if (memo.length > 1000) {
        eventError.textContent =
            "メモは1000文字以内で入力してください。";
        return;
    }

    // 日付の形式確認
    const dateObject = parseDate(date);

    if (
        !Number.isFinite(dateObject.getTime()) ||
        toDateString(dateObject) !== date
    ) {
        eventError.textContent =
            "正しい日付を入力してください。";
        return;
    }

    // 時刻の形式確認
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        !timePattern.test(startTime) ||
        !timePattern.test(endTime)
    ) {
        eventError.textContent =
            "正しい時刻を入力してください。";
        return;
    }

    // 時刻の前後関係確認
    if (startTime >= endTime) {
        eventError.textContent =
            "終了時刻は開始時刻より後にしてください。";
        return;
    }

    // リマインダーの値確認
    if (![0, 5, 10, 15, 30, 60, 1440].includes(reminderMinutes)) {
        eventError.textContent =
            "リマインダーの設定が正しくありません。";
        return;
    }

    eventSubmit.disabled = true;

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

        if (editingEventId) {
            // 既存予定を更新
            await updateDoc(
                doc(
                    db,
                    "users",
                    currentUser.uid,
                    "events",
                    editingEventId
                ),
                eventData
            );

            events = events.map(item =>
                item.id === editingEventId
                    ? { ...item, ...eventData }
                    : item
            );

        } else {
            // 新しい予定を登録
            const newEvent = {
                ...eventData,
                createdAt: serverTimestamp()
            };

            const result = await addDoc(eventsRef, newEvent);

            events.push({
                id: result.id,
                ...newEvent
            });
        }

        selectedDate = date;

        const selectedDateObject = parseDate(date);

        currentMonth = new Date(
            selectedDateObject.getFullYear(),
            selectedDateObject.getMonth(),
            1
        );

        resetEditMode();

        renderCalendar();
        renderEventList();

    } catch (error) {
        console.error("予定保存エラー:", error);

        eventError.textContent = editingEventId
            ? "予定の変更に失敗しました。"
            : "予定の登録に失敗しました。";

    } finally {
        eventSubmit.disabled = false;
    }
});

// 編集キャンセル
eventCancel.addEventListener("click", () => {
    resetEditMode();
});

// ログイン状態確認
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        location.replace("login.html");
        return;
    }

    currentUser = user;

    userEmail.textContent = user.email || "ユーザー";

    document.getElementById("event-date").value = selectedDate;

    await loadEvents();
});

// ログアウト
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
