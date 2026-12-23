
import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// HTML要素
const userEmail = document.getElementById("user-email");
const logoutButton = document.getElementById("logout-button");

const saveButton = document.getElementById("save-timetable-button");
const message = document.getElementById("timetable-message");

// ログインユーザー
let currentUser = null;

// 曜日
const days = [
    "mon",
    "tue",
    "wed",
    "thu",
    "fri"
];

// 時限
const periods = [1, 2, 3, 4];

// 時間割の入力欄を取得
function getInput(day, period) {
    return document.getElementById(`${day}-${period}`);
}

// 時間割を取得
function getTimetableData() {
    const timetable = {};

    days.forEach(day => {
        timetable[day] = {};

        periods.forEach(period => {
            const input = getInput(day, period);

            timetable[day][period] = input.value.trim();
        });
    });

    return timetable;
}

// 時間割を画面に反映
function renderTimetable(timetable) {
    days.forEach(day => {
        periods.forEach(period => {
            const input = getInput(day, period);

            input.value = timetable?.[day]?.[period] || "";
        });
    });
}

// 時間割を読み込み
async function loadTimetable() {
    if (!currentUser) return;

    message.textContent = "時間割を読み込み中...";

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
            renderTimetable(snapshot.data().schedule);
        } else {
            renderTimetable({});
        }

        message.textContent = "";

    } catch (error) {
        console.error("時間割取得エラー:", error);

        message.textContent =
            "時間割を読み込めませんでした。";
    }
}

// 時間割を保存
saveButton.addEventListener("click", async () => {
    if (!currentUser) return;

    message.textContent = "";

    const timetable = getTimetableData();

    // 授業名の文字数確認
    for (const day of days) {
        for (const period of periods) {
            if (timetable[day][period].length > 100) {
                message.textContent =
                    "授業名は100文字以内で入力してください。";
                return;
            }
        }
    }

    saveButton.disabled = true;
    saveButton.textContent = "保存中...";

    try {
        const timetableRef = doc(
            db,
            "users",
            currentUser.uid,
            "timetable",
            "weekly"
        );

        await setDoc(timetableRef, {
            schedule: timetable,
            updatedAt: serverTimestamp()
        });

        message.style.color = "#3b956b";
        message.textContent = "時間割を保存しました！";

    } catch (error) {
        console.error("時間割保存エラー:", error);

        message.style.color = "#d9534f";
        message.textContent =
            "時間割の保存に失敗しました。";

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "時間割を保存";
    }
});

// ログイン状態確認
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        location.replace("login.html");
        return;
    }

    currentUser = user;

    userEmail.textContent = user.email || "ユーザー";

    await loadTimetable();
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
