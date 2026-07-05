import { hashPassword, generateSalt } from './utils.js';

const SESSION_KEY = 'lgb_session';
const LOGIN_ATTEMPTS_KEY = 'lgb_login_attempts';
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

export async function hashUserPassword(password, existingSalt) {
    const salt = existingSalt || generateSalt();
    const hash = await hashPassword(password, salt);
    return { salt, hash };
}

export async function verifyPassword(password, salt, storedHash) {
    const hash = await hashPassword(password, salt);
    return hash === storedHash;
}

/** Migrate plain-text password to salted hash */
export async function migrateUserPassword(user) {
    if (user.passwordHash && user.passwordSalt) return false;
    if (!user.password) return false;
    const { salt, hash } = await hashUserPassword(user.password);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    delete user.password;
    return true;
}

export function createSession(userId) {
    const session = {
        userId,
        token: crypto.randomUUID(),
        expiresAt: Date.now() + SESSION_TTL_MS
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
}

export function getSession() {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const session = JSON.parse(raw);
        if (Date.now() > session.expiresAt) {
            clearSession();
            return null;
        }
        session.expiresAt = Date.now() + SESSION_TTL_MS;
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        return session;
    } catch {
        return null;
    }
}

export function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
}

function getLoginAttempts() {
    try {
        const raw = localStorage.getItem(LOGIN_ATTEMPTS_KEY);
        return raw ? JSON.parse(raw) : { count: 0, lockedUntil: 0 };
    } catch {
        return { count: 0, lockedUntil: 0 };
    }
}

function saveLoginAttempts(data) {
    localStorage.setItem(LOGIN_ATTEMPTS_KEY, JSON.stringify(data));
}

export function checkLoginLockout() {
    const att = getLoginAttempts();
    if (att.lockedUntil > Date.now()) {
        const mins = Math.ceil((att.lockedUntil - Date.now()) / 60000);
        return { locked: true, message: `Слишком много попыток. Подождите ${mins} мин.` };
    }
    return { locked: false };
}

export function recordFailedLogin() {
    const att = getLoginAttempts();
    att.count += 1;
    if (att.count >= MAX_ATTEMPTS) {
        att.lockedUntil = Date.now() + LOCKOUT_MS;
        att.count = 0;
    }
    saveLoginAttempts(att);
}

export function clearLoginAttempts() {
    localStorage.removeItem(LOGIN_ATTEMPTS_KEY);
}

export async function authenticateUser(users, username, password) {
    const lock = checkLoginLockout();
    if (lock.locked) return { ok: false, error: lock.message };

    const user = users.find(u => u.username === username.trim());
    if (!user) {
        recordFailedLogin();
        return { ok: false, error: 'Неверный логин или пароль' };
    }

    let valid = false;
    if (user.passwordHash && user.passwordSalt) {
        valid = await verifyPassword(password, user.passwordSalt, user.passwordHash);
    } else if (user.password) {
        valid = user.password === password;
    }

    if (!valid) {
        recordFailedLogin();
        return { ok: false, error: 'Неверный логин или пароль' };
    }

    clearLoginAttempts();
    return { ok: true, user };
}
