import { escapeHtml, formatDate, formatMoney, getTariffTierClass } from './utils.js';
import { getTariff, getTotalBalance } from './storage.js';

const toastContainer = () => document.getElementById('toastContainer');
const modalOverlay = () => document.getElementById('modalOverlay');
const modalTitle = () => document.getElementById('modalTitle');
const modalBody = () => document.getElementById('modalBody');
const modalConfirm = () => document.getElementById('modalConfirm');
const modalCancel = () => document.getElementById('modalCancel');

let modalResolve = null;

export function toast(message, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastContainer().appendChild(el);
    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(40px)';
        setTimeout(() => el.remove(), 300);
    }, 3500);
}

export function showModal({ title, bodyHtml, confirmText = 'OK', cancelText = 'Отмена', showCancel = true }) {
    return new Promise(resolve => {
        modalResolve = resolve;
        modalTitle().textContent = title;
        modalBody().innerHTML = bodyHtml;
        modalConfirm().textContent = confirmText;
        modalCancel().textContent = cancelText;
        modalCancel().style.display = showCancel ? '' : 'none';
        modalOverlay().classList.add('open');
    });
}

export function closeModal(result = false) {
    modalOverlay().classList.remove('open');
    if (modalResolve) {
        modalResolve(result);
        modalResolve = null;
    }
}

export function initModal() {
    modalCancel().addEventListener('click', () => closeModal(false));
    modalConfirm().addEventListener('click', () => closeModal(true));
    modalOverlay().addEventListener('click', e => {
        if (e.target === modalOverlay()) closeModal(false);
    });
}

export function renderStats(currentUser, data) {
    const grid = document.getElementById('statsGrid');
    const total = getTotalBalance(currentUser);
    const activeTariffs = new Set(currentUser.cards.map(c => c.tariffId)).size;
    grid.innerHTML = `
        <div class="stat-card"><div class="label">💳 Карты</div><div class="value">${currentUser.cards.length}</div></div>
        <div class="stat-card"><div class="label">💰 Баланс</div><div class="value">${formatMoney(total)}</div></div>
        <div class="stat-card"><div class="label">📊 Тарифов на картах</div><div class="value">${activeTariffs}</div></div>
        <div class="stat-card"><div class="label">👤 Роль</div><div class="value" style="font-size:18px;">${escapeHtml(currentUser.role)}</div></div>
    `;
    document.getElementById('greeting').textContent = `Добро пожаловать, ${currentUser.fullName}!`;
}

export function renderProfile(currentUser) {
    document.getElementById('profileInfo').innerHTML = `
        <div class="info-grid">
            <span class="key">ФИО</span><span>${escapeHtml(currentUser.fullName)}</span>
            <span class="key">Email</span><span>${escapeHtml(currentUser.email || '—')}</span>
            <span class="key">Телефон</span><span>${escapeHtml(currentUser.phone || '—')}</span>
            <span class="key">Роль</span><span><span class="badge ${escapeHtml(currentUser.role)}">${escapeHtml(currentUser.role)}</span></span>
            <span class="key">Логин</span><span>${escapeHtml(currentUser.username)}</span>
            <span class="key">ID</span><span>${currentUser.id}</span>
        </div>
    `;
    const full = document.getElementById('editFullName');
    const email = document.getElementById('editEmail');
    const phone = document.getElementById('editPhone');
    if (full) full.value = currentUser.fullName || '';
    if (email) email.value = currentUser.email || '';
    if (phone) phone.value = currentUser.phone || '';
}

export function renderCardsVisual(currentUser, data) {
    const el = document.getElementById('cardsVisual');
    if (currentUser.cards.length === 0) {
        el.innerHTML = '';
        return;
    }
    el.innerHTML = currentUser.cards.map(c => {
        const tariff = getTariff(data, c.tariffId);
        const tier = getTariffTierClass(tariff?.name);
        return `
            <div class="bank-card ${tier}">
                <div class="chip"></div>
                <div>
                    <div class="tariff-name">${escapeHtml(tariff?.name || 'Стандарт')}</div>
                    <div class="number">${escapeHtml(c.number)}</div>
                </div>
                <div>
                    <div class="meta"><span>Баланс</span><span>кэшбэк ${tariff?.cashback || 0}%</span></div>
                    <div class="balance">${formatMoney(c.balance)}</div>
                </div>
            </div>
        `;
    }).join('');
}

export function renderCardsTable(currentUser, data, onDelete, onChangeTariff) {
    const el = document.getElementById('cardsList');
    if (currentUser.cards.length === 0) {
        el.innerHTML = '<div class="empty-state">У вас пока нет карт. Нажмите «+ Выпустить карту» и выберите тариф.</div>';
        return;
    }
    let html = '<div class="table-wrap"><table><thead><tr><th>№</th><th>Номер</th><th>Тариф</th><th>Ставка</th><th>Кэшбэк</th><th>Баланс</th><th>Действия</th></tr></thead><tbody>';
    currentUser.cards.forEach(c => {
        const tariff = getTariff(data, c.tariffId);
        html += `<tr>
            <td>${c.id}</td>
            <td>${escapeHtml(c.number)}</td>
            <td>${escapeHtml(tariff?.name || '—')}</td>
            <td>${tariff?.rate ?? '—'}%</td>
            <td>${tariff?.cashback ?? '—'}%</td>
            <td>${formatMoney(c.balance)}</td>
            <td>
                <div class="btn-group">
                    <button class="btn small" data-action="change-tariff" data-id="${c.id}">Сменить тариф</button>
                    <button class="btn danger small" data-action="delete-card" data-id="${c.id}">Удалить</button>
                </div>
            </td>
        </tr>`;
    });
    html += '</tbody></table></div>';
    el.innerHTML = html;
    el.querySelectorAll('[data-action="delete-card"]').forEach(btn => {
        btn.addEventListener('click', () => onDelete(Number(btn.dataset.id)));
    });
    el.querySelectorAll('[data-action="change-tariff"]').forEach(btn => {
        btn.addEventListener('click', () => onChangeTariff(Number(btn.dataset.id)));
    });
}

export function renderTariffs(data) {
    const el = document.getElementById('tariffsList');
    el.innerHTML = `
        <p class="sub">Выберите тариф при выпуске карты или смените его в разделе «Мои карты». Комиссия списывается с выбранной карты.</p>
        <div class="tariff-grid">
            ${data.tariffs.map(t => `
                <div class="tariff-card">
                    <h3>${escapeHtml(t.name)}</h3>
                    <ul>
                        <li>📈 Ставка: <strong>${t.rate}%</strong></li>
                        <li>🎁 Кэшбэк: <strong>${t.cashback}%</strong> на входящие</li>
                        <li>💳 Обслуживание: <strong>${formatMoney(t.fee)}/мес</strong></li>
                    </ul>
                    <div class="fee">${t.fee === 0 ? 'Бесплатное подключение' : 'Подключение: ' + formatMoney(t.fee)}</div>
                </div>
            `).join('')}
        </div>
    `;
}

export function renderTransfers(currentUser) {
    const sel = document.getElementById('transferFrom');
    sel.innerHTML = '';
    if (currentUser.cards.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '— нет карт —';
        sel.appendChild(opt);
        return;
    }
    currentUser.cards.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.number} (${formatMoney(c.balance)})`;
        sel.appendChild(opt);
    });
}

export function renderHistory(currentUser, data, filter = '') {
    const el = document.getElementById('historyList');
    let txs = data.transactions.filter(t => t.userId === currentUser.id);
    if (filter) {
        const q = filter.toLowerCase();
        txs = txs.filter(t =>
            (t.description || '').toLowerCase().includes(q) ||
            t.type.toLowerCase().includes(q)
        );
    }
    if (txs.length === 0) {
        el.innerHTML = '<div class="empty-state">История пуста</div>';
        return;
    }
    let html = '<div class="table-wrap"><table><thead><tr><th>Время</th><th>Операция</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>';
    txs.slice().reverse().forEach(t => {
        const sign = t.type === 'credit' ? '+' : '−';
        const color = t.type === 'credit' ? '#6bcb9a' : '#ff6b6b';
        html += `<tr>
            <td>${formatDate(t.timestamp)}</td>
            <td>${escapeHtml(t.description || t.type)}</td>
            <td style="color:${color};">${sign} ${formatMoney(t.amount)}</td>
            <td><span class="badge ok">${escapeHtml(t.status || 'ok')}</span></td>
        </tr>`;
    });
    html += '</tbody></table></div>';
    el.innerHTML = html;
}

export function renderUsersTable(data, currentUser, onDelete) {
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = data.users.map(u => {
        const roleBadge = u.role === 'admin' ? 'admin' : u.role === 'banker' ? 'banker' : 'user';
        return `<tr>
            <td>${u.id}</td>
            <td>${escapeHtml(u.username)}</td>
            <td>${escapeHtml(u.fullName)}</td>
            <td><span class="badge ${roleBadge}">${escapeHtml(u.role)}</span></td>
            <td>${u.cards.length}</td>
            <td>${u.id !== currentUser.id ? `<button class="btn danger small" data-del-user="${u.id}">🗑</button>` : '—'}</td>
        </tr>`;
    }).join('');
    tbody.querySelectorAll('[data-del-user]').forEach(btn => {
        btn.addEventListener('click', () => onDelete(Number(btn.dataset.delUser)));
    });
}

export function renderBankerTable(data) {
    const tbody = document.getElementById('bankerTableBody');
    tbody.innerHTML = data.users.map(u => {
        const total = getTotalBalance(u);
        return `<tr>
            <td>${u.id}</td>
            <td>${escapeHtml(u.fullName)}</td>
            <td><span class="badge">${escapeHtml(u.role)}</span></td>
            <td>${u.cards.length}</td>
            <td>${formatMoney(total)}</td>
        </tr>`;
    }).join('');
}

export function buildTariffSelectOptions(data, selectedId) {
    return data.tariffs.map(t =>
        `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${escapeHtml(t.name)} — кэшбэк ${t.cashback}%, подключение ${formatMoney(t.fee)}</option>`
    ).join('');
}

export function buildPayFromOptions(cards, excludeId) {
    if (cards.length === 0) return '<option value="">— нет карт для оплаты —</option>';
    return cards
        .filter(c => c.id !== excludeId)
        .map(c => `<option value="${c.id}">${escapeHtml(c.number)} (${formatMoney(c.balance)})</option>`)
        .join('');
}

export function updateSidebar(currentUser, currentPage) {
    const isAdmin = currentUser?.role === 'admin';
    const isBanker = currentUser && (currentUser.role === 'banker' || currentUser.role === 'admin');
    document.querySelectorAll('.sidebar button[data-page]').forEach(btn => {
        const page = btn.dataset.page;
        let show = true;
        if (page === 'pageUsers' && !isAdmin) show = false;
        if (page === 'pageBanker' && !isBanker) show = false;
        btn.style.display = show ? 'flex' : 'none';
        btn.classList.toggle('active', btn.dataset.page === currentPage);
    });
    document.getElementById('sidebar').style.display = currentUser ? '' : 'none';
    document.querySelector('.main-layout').classList.toggle('logged-out', !currentUser);
}

export function showPage(pageId, currentUser) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(pageId);
    if (target) target.classList.add('active');
    const statusBar = document.getElementById('statusBar');
    if (pageId === 'pageLogin' || !currentUser) {
        statusBar.innerHTML = `<span class="dot"></span> ${pageId === 'pageLogin' ? 'Вход в систему' : 'Выход выполнен'}`;
    } else {
        statusBar.innerHTML = `<span class="dot"></span> ${escapeHtml(currentUser.fullName)} (${escapeHtml(currentUser.role)})`;
    }
    return pageId;
}
