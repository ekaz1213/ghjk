import {
    loadData, saveData, getUserById, getCardByNumber, getTariff,
    getTotalBalance, addTransaction, addAudit, applyCashback
} from './storage.js';
import {
    authenticateUser, createSession, getSession, clearSession,
    hashUserPassword, verifyPassword
} from './auth.js';
import { generateCardNumber } from './utils.js';
import {
    toast, showModal, closeModal, initModal,
    renderStats, renderProfile, renderCardsVisual, renderCardsTable,
    renderTariffs, renderTransfers, renderHistory,
    renderUsersTable, renderBankerTable, updateSidebar, showPage,
    buildTariffSelectOptions, buildPayFromOptions
} from './ui.js';

let data = null;
let currentUser = null;
let currentPage = 'pageLogin';
let historyFilter = '';

async function init() {
    data = await loadData();
    initModal();
    bindEvents();

    const session = getSession();
    if (session) {
        const user = getUserById(data, session.userId);
        if (user) {
            currentUser = user;
            navigate('pageMain');
        } else {
            clearSession();
        }
    } else {
        navigate('pageLogin');
    }
}

function navigate(pageId) {
    currentPage = showPage(pageId, currentUser);
    updateSidebar(currentUser, currentPage);
    if (currentUser && pageId !== 'pageLogin') renderAll();
}

function renderAll() {
    if (!currentUser) return;
    renderStats(currentUser, data);
    renderProfile(currentUser);
    renderCardsVisual(currentUser, data);
    renderCardsTable(currentUser, data, deleteCard, openChangeTariffModal);
    renderTariffs(data);
    renderTransfers(currentUser);
    renderHistory(currentUser, data, historyFilter);
    renderUsersTable(data, currentUser, adminDeleteUser);
    renderBankerTable(data);
    updateSidebar(currentUser, currentPage);
}

function bindEvents() {
    document.querySelectorAll('.sidebar button[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!currentUser) return navigate('pageLogin');
            navigate(btn.dataset.page);
        });
    });

    document.getElementById('logoutBtn').addEventListener('click', () => {
        currentUser = null;
        clearSession();
        navigate('pageLogin');
        toast('Вы вышли из системы', 'warning');
    });

    document.getElementById('loginBtn').addEventListener('click', handleLogin);
    ['loginUser', 'loginPass'].forEach(id => {
        document.getElementById(id).addEventListener('keydown', e => {
            if (e.key === 'Enter') handleLogin();
        });
    });

    document.getElementById('addCardBtn').addEventListener('click', openAddCardModal);
    document.getElementById('transferBtn').addEventListener('click', handleTransfer);
    document.getElementById('createUserBtn').addEventListener('click', handleCreateUser);
    document.getElementById('bankerAddFunds').addEventListener('click', handleBankerTopUp);
    document.getElementById('bankerDeleteUser').addEventListener('click', handleBankerDelete);
    document.getElementById('saveProfileBtn').addEventListener('click', handleSaveProfile);
    document.getElementById('changePassBtn').addEventListener('click', openChangePasswordModal);
    document.getElementById('exportHistoryBtn').addEventListener('click', exportHistory);
    document.getElementById('historySearch').addEventListener('input', e => {
        historyFilter = e.target.value.trim();
        renderHistory(currentUser, data, historyFilter);
    });
}

async function handleLogin() {
    const username = document.getElementById('loginUser').value;
    const password = document.getElementById('loginPass').value;
    const result = await authenticateUser(data.users, username, password);
    if (!result.ok) {
        toast(result.error, 'error');
        return;
    }
    currentUser = result.user;
    createSession(currentUser.id);
    document.getElementById('loginPass').value = '';
    navigate('pageMain');
    toast(`Добро пожаловать, ${currentUser.fullName}!`);
}

async function openAddCardModal() {
    if (!currentUser) return;
    if (currentUser.cards.length >= 5) {
        toast('Максимум 5 карт на пользователя', 'warning');
        return;
    }

    const defaultTariff = data.tariffs[0]?.id || 1;
    const payOptions = currentUser.cards.length > 0
        ? `<div class="form-group"><label>Оплатить комиссию с карты</label><select id="modalPayFrom">${buildPayFromOptions(currentUser.cards)}</select></div>`
        : '<p style="font-size:13px;color:rgba(255,255,255,0.4);margin-top:8px;">Первая карта: тариф «Стандарт» бесплатен. Платные тарифы требуют пополнения.</p>';

    const ok = await showModal({
        title: '💳 Выпуск новой карты',
        bodyHtml: `
            <div class="form-group"><label>Тариф</label><select id="modalTariff">${buildTariffSelectOptions(data, defaultTariff)}</select></div>
            ${payOptions}
            <p id="tariffHint" style="font-size:12px;color:rgba(255,255,255,0.35);margin-top:12px;"></p>
        `,
        confirmText: 'Выпустить',
        cancelText: 'Отмена'
    });
    if (!ok) return;

    const tariffId = parseInt(document.getElementById('modalTariff').value);
    const tariff = getTariff(data, tariffId);
    if (!tariff) return;

    let payCard = null;
    if (tariff.fee > 0 && currentUser.cards.length > 0) {
        const payFromEl = document.getElementById('modalPayFrom');
        if (payFromEl) {
            const payId = parseInt(payFromEl.value);
            payCard = currentUser.cards.find(c => c.id === payId);
            if (!payCard || (payCard.balance || 0) < tariff.fee) {
                toast(`Недостаточно средств для тарифа «${tariff.name}» (${tariff.fee} ₽)`, 'error');
                return;
            }
        } else {
            toast(`Для тарифа «${tariff.name}» нужна карта с ${tariff.fee} ₽`, 'error');
            return;
        }
    } else if (tariff.fee > 0 && currentUser.cards.length === 0 && tariffId !== 1) {
        toast('Для платного тарифа сначала выпустите карту «Стандарт» и пополните баланс', 'warning');
        return;
    }

    const newCard = {
        id: data.nextCardId++,
        number: generateCardNumber(),
        tariffId,
        balance: 0,
        createdAt: Date.now()
    };
    currentUser.cards.push(newCard);

    if (payCard && tariff.fee > 0) {
        payCard.balance -= tariff.fee;
        addTransaction(data, {
            userId: currentUser.id,
            type: 'debit',
            amount: tariff.fee,
            description: `Комиссия за подключение тарифа «${tariff.name}»`,
            meta: { cardId: payCard.id }
        });
    }

    addTransaction(data, {
        userId: currentUser.id,
        type: 'credit',
        amount: 0,
        description: `Открытие карты (${tariff.name})`,
        meta: { cardId: newCard.id }
    });

    saveData(data);
    renderAll();
    toast(`Карта ${newCard.number} выпущена — тариф «${tariff.name}»`);
}

async function openChangeTariffModal(cardId) {
    const card = currentUser.cards.find(c => c.id === cardId);
    if (!card) return;

    const ok = await showModal({
        title: 'Смена тарифа',
        bodyHtml: `
            <p style="margin-bottom:16px;font-size:14px;color:rgba(255,255,255,0.5);">Карта: ${card.number}</p>
            <div class="form-group"><label>Новый тариф</label><select id="modalTariff">${buildTariffSelectOptions(data, card.tariffId)}</select></div>
            <div class="form-group"><label>Оплатить комиссию с этой карты</label><input type="checkbox" id="modalPayHere" checked style="width:auto;margin-top:8px;" /></div>
        `,
        confirmText: 'Сменить',
        cancelText: 'Отмена'
    });
    if (!ok) return;

    const newTariffId = parseInt(document.getElementById('modalTariff').value);
    if (newTariffId === card.tariffId) {
        toast('Тариф уже активен', 'warning');
        return;
    }

    const oldTariff = getTariff(data, card.tariffId);
    const newTariff = getTariff(data, newTariffId);
    const feeDiff = Math.max(0, (newTariff?.fee || 0) - (oldTariff?.fee || 0));

    if (feeDiff > 0 && document.getElementById('modalPayHere').checked) {
        if ((card.balance || 0) < feeDiff) {
            toast(`Недостаточно средств. Нужно ${feeDiff} ₽`, 'error');
            return;
        }
        card.balance -= feeDiff;
        addTransaction(data, {
            userId: currentUser.id,
            type: 'debit',
            amount: feeDiff,
            description: `Смена тарифа на «${newTariff.name}»`,
            meta: { cardId: card.id }
        });
    }

    card.tariffId = newTariffId;
    saveData(data);
    renderAll();
    toast(`Тариф изменён на «${newTariff.name}»`);
}

async function deleteCard(cardId) {
    const ok = await showModal({
        title: 'Удаление карты',
        bodyHtml: '<p>Вы уверены, что хотите удалить эту карту? Баланс будет потерян.</p>',
        confirmText: 'Удалить',
        cancelText: 'Отмена'
    });
    if (!ok) return;
    const idx = currentUser.cards.findIndex(c => c.id === cardId);
    if (idx !== -1) {
        currentUser.cards.splice(idx, 1);
        saveData(data);
        renderAll();
        toast('Карта удалена', 'warning');
    }
}

function handleTransfer() {
    const fromId = parseInt(document.getElementById('transferFrom').value);
    const toNumber = document.getElementById('transferTo').value.trim();
    const amount = parseFloat(document.getElementById('transferAmount').value);

    if (!fromId || isNaN(fromId)) return toast('Выберите карту отправителя', 'error');
    if (!toNumber) return toast('Введите номер карты получателя', 'error');
    if (!amount || amount <= 0) return toast('Введите корректную сумму', 'error');

    const fromCard = currentUser.cards.find(c => c.id === fromId);
    if (!fromCard) return toast('Карта не найдена', 'error');
    if ((fromCard.balance || 0) < amount) return toast('Недостаточно средств', 'error');

    const target = getCardByNumber(data, toNumber);
    if (!target) return toast('Карта получателя не найдена', 'error');
    if (target.card.id === fromCard.id) return toast('Нельзя перевести на ту же карту', 'error');

    fromCard.balance -= amount;
    target.card.balance = (target.card.balance || 0) + amount;

    addTransaction(data, {
        userId: currentUser.id,
        type: 'debit',
        amount,
        description: `Перевод на карту ${toNumber}`,
        meta: { cardId: fromCard.id }
    });
    addTransaction(data, {
        userId: target.user.id,
        type: 'credit',
        amount,
        description: `Поступление от ${currentUser.fullName}`,
        meta: { cardId: target.card.id }
    });

    const cashback = applyCashback(data, target.user, target.card, amount, `перевод от ${currentUser.fullName}`);

    saveData(data);
    document.getElementById('transferResult').innerHTML = `<span style="color:#6bcb9a;">✅ Перевод ${amount.toFixed(2)} ₽ выполнен${cashback ? ` · кэшбэк получателю +${cashback.toFixed(2)} ₽` : ''}</span>`;
    renderAll();
    toast('Перевод выполнен');
}

async function handleCreateUser() {
    if (!currentUser || currentUser.role !== 'admin') return toast('Доступно только администратору', 'error');

    const login = document.getElementById('newUserLogin').value.trim();
    const pass = document.getElementById('newUserPass').value;
    const full = document.getElementById('newUserFull').value.trim();
    const role = document.getElementById('newUserRole').value;

    if (!login || !pass || !full) return toast('Заполните все поля', 'error');
    if (pass.length < 6) return toast('Пароль минимум 6 символов', 'error');
    if (data.users.some(u => u.username === login)) return toast('Логин уже занят', 'error');

    const { salt, hash } = await hashUserPassword(pass);
    data.users.push({
        id: data.nextUserId++,
        username: login,
        passwordSalt: salt,
        passwordHash: hash,
        role,
        fullName: full,
        phone: '',
        email: '',
        cards: []
    });
    addAudit(data, currentUser.id, 'create_user', { login, role });
    saveData(data);
    renderAll();
    document.getElementById('newUserLogin').value = '';
    document.getElementById('newUserPass').value = '';
    document.getElementById('newUserFull').value = '';
    toast('Пользователь создан');
}

async function adminDeleteUser(userId) {
    if (!currentUser || currentUser.role !== 'admin') return;
    if (userId === currentUser.id) return toast('Нельзя удалить себя', 'error');
    const ok = await showModal({
        title: 'Удаление пользователя',
        bodyHtml: `<p>Удалить пользователя ID ${userId}?</p>`,
        confirmText: 'Удалить',
        cancelText: 'Отмена'
    });
    if (!ok) return;
    data.users = data.users.filter(u => u.id !== userId);
    addAudit(data, currentUser.id, 'delete_user', { userId });
    saveData(data);
    renderAll();
    toast('Пользователь удалён', 'warning');
}

function handleBankerTopUp() {
    if (!currentUser || !['banker', 'admin'].includes(currentUser.role)) {
        return toast('Доступно только банкирам', 'error');
    }
    const userId = parseInt(document.getElementById('bankerUserId').value);
    const amount = parseFloat(document.getElementById('bankerAmount').value);
    if (!userId || isNaN(userId)) return toast('Введите ID пользователя', 'error');
    if (!amount || amount <= 0) return toast('Введите сумму', 'error');

    const user = getUserById(data, userId);
    if (!user) return toast('Пользователь не найден', 'error');
    if (user.cards.length === 0) return toast('У пользователя нет карт', 'error');

    const card = user.cards[0];
    card.balance = (card.balance || 0) + amount;
    addTransaction(data, {
        userId: user.id,
        type: 'credit',
        amount,
        description: `Пополнение банкиром (${currentUser.fullName})`,
        meta: { cardId: card.id }
    });
    applyCashback(data, user, card, amount, 'пополнение банкиром');
    addAudit(data, currentUser.id, 'top_up', { userId, amount });
    saveData(data);
    document.getElementById('bankerResult').innerHTML = `<span style="color:#6bcb9a;">✅ ${amount.toFixed(2)} ₽ зачислено на ${card.number}</span>`;
    renderAll();
    toast('Баланс пополнен');
}

async function handleBankerDelete() {
    if (!currentUser || !['banker', 'admin'].includes(currentUser.role)) return;
    const userId = parseInt(document.getElementById('bankerUserId').value);
    if (!userId || userId === currentUser.id) return toast('Некорректный ID', 'error');
    const ok = await showModal({
        title: 'Удаление пользователя',
        bodyHtml: `<p>Удалить пользователя ID ${userId}?</p>`,
        confirmText: 'Удалить',
        cancelText: 'Отмена'
    });
    if (!ok) return;
    data.users = data.users.filter(u => u.id !== userId);
    addAudit(data, currentUser.id, 'banker_delete', { userId });
    saveData(data);
    renderAll();
    document.getElementById('bankerResult').textContent = 'Пользователь удалён';
    toast('Пользователь удалён', 'warning');
}

function handleSaveProfile() {
    currentUser.fullName = document.getElementById('editFullName').value.trim() || currentUser.fullName;
    currentUser.phone = document.getElementById('editPhone').value.trim();
    currentUser.email = document.getElementById('editEmail').value.trim();
    saveData(data);
    renderAll();
    toast('Профиль сохранён');
}

async function openChangePasswordModal() {
    const ok = await showModal({
        title: 'Смена пароля',
        bodyHtml: `
            <div class="form-group"><label>Текущий пароль</label><input type="password" id="modalOldPass" autocomplete="current-password" /></div>
            <div class="form-group"><label>Новый пароль</label><input type="password" id="modalNewPass" autocomplete="new-password" /></div>
            <div class="form-group"><label>Повторите пароль</label><input type="password" id="modalNewPass2" autocomplete="new-password" /></div>
        `,
        confirmText: 'Сохранить',
        cancelText: 'Отмена'
    });
    if (!ok) return;

    const oldP = document.getElementById('modalOldPass').value;
    const newP = document.getElementById('modalNewPass').value;
    const newP2 = document.getElementById('modalNewPass2').value;

    if (newP.length < 6) return toast('Новый пароль минимум 6 символов', 'error');
    if (newP !== newP2) return toast('Пароли не совпадают', 'error');

    const valid = await verifyPassword(oldP, currentUser.passwordSalt, currentUser.passwordHash);
    if (!valid) return toast('Неверный текущий пароль', 'error');

    const { salt, hash } = await hashUserPassword(newP);
    currentUser.passwordSalt = salt;
    currentUser.passwordHash = hash;
    saveData(data);
    toast('Пароль изменён');
}

function exportHistory() {
    const txs = data.transactions.filter(t => t.userId === currentUser.id);
    if (txs.length === 0) return toast('Нечего экспортировать', 'warning');
    const rows = [['ID', 'Дата', 'Тип', 'Сумма', 'Описание', 'Статус']];
    txs.forEach(t => {
        rows.push([t.id, new Date(t.timestamp).toISOString(), t.type, t.amount, t.description || '', t.status || 'ok']);
    });
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `history_${currentUser.username}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('История экспортирована');
}

init();
