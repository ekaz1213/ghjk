import { migrateUserPassword } from './auth.js';

export const STORAGE_KEY = 'liquidGlassBank_v2';

export function defaultData() {
    return {
        users: [
            {
                id: 1,
                username: 'admin',
                password: 'admin123',
                role: 'admin',
                fullName: 'Системный администратор',
                phone: '+7 (999) 999-99-99',
                email: 'admin@liquidglass.bank',
                cards: []
            },
            {
                id: 2,
                username: 'banker',
                password: 'banker123',
                role: 'banker',
                fullName: 'Иван Банкиров',
                phone: '+7 (999) 888-88-88',
                email: 'banker@liquidglass.bank',
                cards: []
            }
        ],
        tariffs: [
            { id: 1, name: 'Стандарт', rate: 0.5, cashback: 1, fee: 0, color: 'standard' },
            { id: 2, name: 'Золотой', rate: 1.0, cashback: 3, fee: 500, color: 'gold' },
            { id: 3, name: 'Платиновый', rate: 1.5, cashback: 5, fee: 1500, color: 'platinum' },
            { id: 4, name: 'VIP', rate: 2.0, cashback: 7, fee: 3000, color: 'vip' }
        ],
        transactions: [],
        auditLog: [],
        nextUserId: 3,
        nextCardId: 1,
        nextTxId: 1,
        version: 2
    };
}

export async function loadData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const d = JSON.parse(raw);
            mergeDefaults(d);
            await migrateAllPasswords(d);
            return d;
        }
        const legacy = localStorage.getItem('liquidGlassBank');
        if (legacy) {
            const d = JSON.parse(legacy);
            mergeDefaults(d);
            d.version = 2;
            await migrateAllPasswords(d);
            saveData(d);
            return d;
        }
    } catch { /* ignore */ }
    const d = defaultData();
    await migrateAllPasswords(d);
    saveData(d);
    return d;
}

function mergeDefaults(d) {
    const def = defaultData();
    if (!d.transactions) d.transactions = [];
    if (!d.auditLog) d.auditLog = [];
    if (!d.tariffs) d.tariffs = def.tariffs;
    if (!d.nextUserId) d.nextUserId = 3;
    if (!d.nextCardId) d.nextCardId = 1;
    if (!d.nextTxId) d.nextTxId = 1;
    d.users.forEach(u => {
        if (!u.cards) u.cards = [];
        if (!u.email) u.email = '';
    });
}

async function migrateAllPasswords(d) {
    let changed = false;
    for (const u of d.users) {
        if (await migrateUserPassword(u)) changed = true;
    }
    if (changed) saveData(d);
}

export function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function getUserById(data, id) {
    return data.users.find(u => u.id === id);
}

export function getCardByNumber(data, number) {
    for (const u of data.users) {
        const card = u.cards.find(c => c.number === number);
        if (card) return { card, user: u };
    }
    return null;
}

export function getTariff(data, tariffId) {
    return data.tariffs.find(t => t.id === tariffId);
}

export function getTotalBalance(user) {
    return user.cards.reduce((sum, c) => sum + (c.balance || 0), 0);
}

export function addTransaction(data, { userId, type, amount, description, status = 'ok', meta = {} }) {
    const tx = {
        id: data.nextTxId++,
        userId,
        type,
        amount,
        description,
        timestamp: Date.now(),
        status,
        ...meta
    };
    data.transactions.push(tx);
    return tx;
}

export function addAudit(data, actorId, action, details) {
    data.auditLog.push({
        id: data.auditLog.length + 1,
        actorId,
        action,
        details,
        timestamp: Date.now()
    });
}

/** Apply cashback based on card tariff for credit operations */
export function applyCashback(data, user, card, creditAmount, description) {
    const tariff = getTariff(data, card.tariffId);
    if (!tariff || !tariff.cashback || creditAmount <= 0) return 0;
    const cashback = Math.round(creditAmount * tariff.cashback) / 100;
    if (cashback <= 0) return 0;
    card.balance = (card.balance || 0) + cashback;
    addTransaction(data, {
        userId: user.id,
        type: 'credit',
        amount: cashback,
        description: `Кэшбэк ${tariff.cashback}% — ${description}`,
        status: 'ok',
        meta: { cardId: card.id, isCashback: true }
    });
    return cashback;
}
