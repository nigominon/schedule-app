
import { auth } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const registerForm = document.getElementById("register-form");
const loginForm = document.getElementById("login-form");

const errorMessage = document.getElementById("error-message");

function showError(message) {
    errorMessage.textContent = message;
}

function getErrorMessage(error) {
    switch (error.code) {
        case "auth/email-already-in-use":
            return "このメールアドレスは既に登録されています。";

        case "auth/invalid-email":
            return "メールアドレスの形式が正しくありません。";

        case "auth/weak-password":
            return "パスワードは6文字以上にしてください。";

        case "auth/invalid-credential":
            return "メールアドレスまたはパスワードが違います。";

        case "auth/network-request-failed":
            return "ネットワークエラーが発生しました。";

        default:
            return "エラーが発生しました。もう一度お試しください。";
    }
}

// 新規登録
if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        showError("");

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("password-confirm").value;

        const button = document.getElementById("register-button");

        if (password !== confirmPassword) {
            showError("パスワードが一致しません。");
            return;
        }

        button.disabled = true;

        try {
            await createUserWithEmailAndPassword(
                auth,
                email,
                password
            );

            location.href = "index.html";

        } catch (error) {
            showError(getErrorMessage(error));
            button.disabled = false;
        }
    });
}

// ログイン
if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        showError("");

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        const button = document.getElementById("login-button");

        button.disabled = true;

        try {
            await signInWithEmailAndPassword(
                auth,
                email,
                password
            );

            location.href = "index.html";

        } catch (error) {
            showError(getErrorMessage(error));
            button.disabled = false;
        }
    });
}
