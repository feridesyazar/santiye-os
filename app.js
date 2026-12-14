'use strict';

// ========================================
// ŞANTİYEOS – APPLICATION MANAGEMENT
// ========================================

console.info('ŞantiyeOS app.js – 23.5.4.1 corrected build');

const STORE_KEY = 'santiye-os-v1';

let teamNames = [];
let teamRecords = [];
let employees = [];
let attendanceBusy = false;
let dataReady = false;
let teamManagementBusy = false;


// ========================================
// 1. SUPABASE DATA LOADING & MAPPING
// ========================================

async function loadSupabaseData() {

    dataReady = false;

    const [
        teamsResult,
        employeesResult,
        attendanceResult
    ] = await Promise.all([
        getTeams(),
        getEmployees(),
        getAttendance()
    ]);

    if (
        teamsResult.error ||
        employeesResult.error ||
        attendanceResult.error
    ) {
        console.error(
            teamsResult.error ||
            employeesResult.error ||
            attendanceResult.error
        );

        return false;
    }

    const teams = [...teamsResult.data].sort((a, b) =>
        String(a.id).localeCompare(
            String(b.id),
            'en',
            { numeric: true }
        )
    );

    teamRecords = teams;
    teamNames = teams.map(t => t.name);

    employees = employeesResult.data.map(e => ({

    id: e.id,

    name: e.full_name ?? e.name ?? '',

    number: String(e.employee_number ?? ''),

    teamId: e.team_id,

    team: teams.findIndex(
        t => String(t.id) === String(e.team_id)
    ) + 1,

    isActive: e.is_active

}));

    state.attendance = {};

    attendanceResult.data.forEach(a => {

        const date = a.attendance_date;

        if (!date) return;

        state.attendance[date] ??= {};

        state.attendance[date][a.employee_id] = {

            id: a.id,
            status: a.status,
            note: a.notes ?? '',
            absentReason: a.absence_reason ?? '',

            checkIn: a.check_in,
            checkOut: a.check_out,

            checkInLatitude: a.check_in_latitude,
            checkInLongitude: a.check_in_longitude,
            checkInAccuracy: a.check_in_accuracy,

            checkOutLatitude: a.check_out_latitude,
            checkOutLongitude: a.check_out_longitude,
            checkOutAccuracy: a.check_out_accuracy,

            checkInAddress: a.check_in_address,
            checkInCity: a.check_in_city,
            checkInCountry: a.check_in_country,

            checkOutAddress: a.check_out_address,
            checkOutCity: a.check_out_city,
            checkOutCountry: a.check_out_country
        };
    });

    console.log('Teams loaded:', teamNames.length);
    console.log('Employees loaded:', employees.length);
    console.log('Attendance loaded:', attendanceResult.data.length);

    // FIELD REPORTS DATA LOADING

const reportsResult = await getFieldReports();

if (reportsResult.error) {

    console.error(
        'Field Reports Error:',
        reportsResult.error
    );

    return false;

}

state.reports = reportsResult.data.map(r => ({

    id: r.id,

    kind: r.title,

    teamId: r.team_id,

    team: teamRecords.findIndex(
        t => String(t.id) === String(r.team_id)
    ) + 1,

    details: r.description,

    date: r.report_date,

    at: r.created_at

}));

console.log(
    'Field Reports loaded:',
    state.reports.length
);

dataReady = true;

return true;
}


// ========================================
// 2. LOCAL DATE & APPLICATION STATE
// ========================================

function localDate() {

    const now = new Date();

    return `${now.getFullYear()}-${String(
        now.getMonth() + 1
    ).padStart(2, '0')}-${String(
        now.getDate()
    ).padStart(2, '0')}`;
}

function initialState() {

    return {
        attendance: {},
        reports: [],
        activity: []
    };
}

function loadState() {

    try {

        const parsed = JSON.parse(
            localStorage.getItem(STORE_KEY)
        );

        if (parsed && typeof parsed === 'object') {

            return {
                ...initialState(),

                reports: Array.isArray(parsed.reports)
                    ? parsed.reports : [],

                activity: Array.isArray(parsed.activity)
                    ? parsed.activity : []
            };
        }

    } catch (error) {
        console.warn(error);
    }

    return initialState();
}

let state = loadState();

const legacyFieldReports = state.reports.filter(
    report => report.id == null
);

if (legacyFieldReports.length > 0) {

    localStorage.setItem(
        'santiye-os-legacy-reports',
        JSON.stringify(legacyFieldReports)
    );

}

let selectedDate = localDate();
let activePage = 'dashboard';
let toastTimer;


// ========================================
// 3. HELPER FUNCTIONS
// ========================================

const $ = s => document.querySelector(s);

const el = (tag, cls, text) => {

    const n = document.createElement(tag);

    if (cls) n.className = cls;

    if (text !== undefined) {
        n.textContent = text;
    }

    return n;
};

const esc = v => String(v ?? '').replace(
    /[&<>"']/g,
    c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c])
);

function persist() {

    try {

        localStorage.setItem(
            STORE_KEY,
            JSON.stringify({
                reports: state.reports.filter(
                report => report.id == null
                ),
                activity: state.activity
            })
        );

    } catch (error) {

        console.warn(error);

        toast('Tarayıcı depolaması kullanılamıyor.');
    }
}

function toast(message) {

    const t = $('#toast');

    t.textContent = message;
    t.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(
        () => t.classList.remove('show'),
        2600
    );
}

function percentage(value, total) {

    return total ? value / total * 100 : 0;
}

function formatTime(iso) {

    if (!iso) return '—';

    const date = new Date(iso);

    if (Number.isNaN(date.getTime())) {
        return '—';
    }

    return date.toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function logAction(message) {

    state.activity.unshift({
        message,
        at: new Date().toISOString()
    });

    state.activity = state.activity.slice(0, 30);
}


// ========================================
// 4. ATTENDANCE SUMMARY
// ========================================

function recordsForDate() {

    return state.attendance[selectedDate] || {};
}

function getActiveEmployees() {

    return employees.filter(
        employee => employee.isActive === true
    );
}

function getEmployeesForSelectedDate() {

    return employees.filter(e =>

        e.isActive === true ||

        (
            selectedDate < localDate() &&
            !!recordsForDate()[e.id]
        )
    );
}

function getSummary(list = employees) {

    const current = recordsForDate();

    const present = list.filter(
        e => current[e.id]?.status === 'present'
    ).length;

    const absent = list.filter(
        e => current[e.id]?.status === 'absent'
    ).length;

    return {
        total: list.length,
        present,
        absent,
        pending: list.length - present - absent
    };
}


// ========================================
// 5. WORKING HOURS CALCULATION
// ========================================

function calculateWorkingHours(checkIn, checkOut) {

    if (!checkIn || !checkOut) return '—';

    const start = new Date(checkIn);
    const end = new Date(checkOut);

    const hours = (end - start) / 3600000;

    if (!Number.isFinite(hours) || hours < 0) {
        return '—';
    }

    return hours.toFixed(2);
}


// ========================================
// 6. NAVIGATION
// ========================================

function goto(page) {

    activePage = page;

    for (const section of document.querySelectorAll('.page')) {

        section.classList.toggle(
            'active',
            section.id === `page-${page}`
        );
    }

    for (const button of document.querySelectorAll('[data-page]')) {

        button.classList.toggle(
            'active',
            button.dataset.page === page
        );
    }

    $('#crumb-page').textContent = ({
        dashboard: 'Genel Bakış',
        attendance: 'Günlük Yoklama',
        teams: 'Ekipler',
        reports: 'Saha Bildirimleri'
    })[page];

    refresh();

    window.scrollTo({
        top: 0,
        behavior: 'instant'
    });
}


// ========================================
// 7. DASHBOARD KPI
// ========================================

function renderKpis() {

    const s = getSummary(
        getEmployeesForSelectedDate()
    );

    $('#kpis').innerHTML = [

        ['Toplam Çalışan', s.total,
            `${teamNames.length} ekipteki personel`, '♧', 'blue'],

        ['Gelen', s.present,
            'İşe geldi', '✓', 'green'],

        ['Gelmeyen', s.absent,
            'İşe gelmedi', '×', 'red'],

        ['Bekleyen', s.pending,
            'Henüz işaretlenmedi', '◷', 'orange']

    ].map(([label, value, desc, icon, color]) => `

        <div class="kpi kpi-${color}">

            <div class="kpi-head">
                <span>${esc(label)}</span>
                <span class="kpi-icon">${icon}</span>
            </div>

            <div class="kpi-number">${value}</div>

            <div class="kpi-meta">${esc(desc)}</div>

        </div>

    `).join('');
}


// ========================================
// 8. TEAM OVERVIEW
// ========================================

function renderTeamOverview() {

    $('#team-overview').innerHTML =
        teamNames.map((name, i) => {

            const s = getSummary(
                getEmployeesForSelectedDate().filter(
                    e => e.team === i + 1
                )
            );

            return `

                <div class="team-line">

                    <div class="team-top">

                        <strong>${esc(name)}</strong>

                        <span>
                            ${s.present} geldi ·
                            ${s.absent} gelmedi ·
                            ${s.pending} bekliyor
                        </span>

                    </div>

                    <div class="track">

                        <div class="present"
                            style="width:${percentage(s.present, s.total)}%">
                        </div>

                        <div class="absent"
                            style="width:${percentage(s.absent, s.total)}%">
                        </div>

                        <div class="pending"
                            style="width:${percentage(s.pending, s.total)}%">
                        </div>

                    </div>

                </div>

            `;

        }).join('');
}


// ========================================
// 9. ACTIVITY FEED
// ========================================

function renderActivity() {

    const feed = $('#activity-feed');

    if (!state.activity.length) {

        feed.innerHTML = `
            <div class="empty">
                Henüz işlem yapılmadı.
            </div>
        `;

        return;
    }

    feed.innerHTML = state.activity.slice(0, 5)
        .map(a => `

            <div class="activity">

                <span class="bubble">◷</span>

                <div>
                    <strong>${esc(a.message)}</strong>
                    <p>İşlem kaydı</p>
                </div>

                <time>${esc(formatTime(a.at))}</time>

            </div>

        `).join('');
}


// ========================================
// 10. COMPLETION SUMMARY
// ========================================

function renderCompletion() {

    const s = getSummary(
        getEmployeesForSelectedDate()
    );

    const percent = Math.round(
        percentage(s.present + s.absent, s.total)
    );

    $('#completion-summary').innerHTML = `

        <div class="summary-flex">

            <div class="round-stat"
                style="--progress:${percent}%">

                <span>${percent}%</span>

            </div>

            <div class="summary-text">

                <b>
                    ${s.present + s.absent} /
                    ${s.total} kişi işlendi
                </b>

                <p>
                    Yoklaması tamamlanmamış
                    <strong>${s.pending}</strong>
                    kişi bulunuyor.
                </p>

            </div>

        </div>

    `;
}


// ========================================
// 11. FIELD REPORTS
// ========================================

function reportMarkup(report) {

    return `

        <div class="report-line">

            <span class="pill report">
                ${esc(report.kind)}
            </span>

            <p>

                <strong>
                    ${esc(teamNames[report.team - 1] || 'Ekip')}
                </strong>

                · ${esc(report.details)}

            </p>

            <p>
                ${esc(new Date(report.at).toLocaleString('tr-TR'))}
            </p>

        </div>

    `;
}

function renderRecentReports() {

    $('#recent-reports').innerHTML =
        state.reports.length

        ? state.reports.slice(0, 3)
            .map(reportMarkup).join('')

        : '<div class="empty">Henüz saha bildirimi bulunmuyor.</div>';
}


// ========================================
// 12. ATTENDANCE USER INTERFACE
// ========================================

function formatLocation(latitude, longitude, accuracy) {

    if (latitude == null || longitude == null) {
        return 'Konum kaydı yok';
    }

    return `${Number(latitude).toFixed(6)},
            ${Number(longitude).toFixed(6)}
            ${accuracy != null
                ? `(±${Math.round(accuracy)} m)`
                : ''}`;
}

function renderMapLink(latitude, longitude) {

    const url = getMapLink(latitude, longitude);

    if (!url) return '';

    return `
        <a href="${esc(url)}"
           target="_blank"
           rel="noopener noreferrer"
           class="map-link">
           📍 Haritada Görüntüle
        </a>
    `;
}

function renderAttendance() {

    const filtered = getFilteredEmployees();

    const data = recordsForDate();

    $('#attendance-rows').innerHTML = filtered.map(e => {

        const entry = data[e.id] || {};

        const hours = calculateWorkingHours(
            entry.checkIn,
            entry.checkOut
        );

        const disabled =
            attendanceBusy || !dataReady || !e.isActive;

        return `

            <tr data-id="${esc(e.id)}">

                <td>

                    <div class="person-cell">

                        <span class="person-icon">
                            ${esc(String(e.id).padStart(2, '0'))}
                        </span>

                        <div>
                            <strong>${esc(e.name)}</strong>
                            <small>${esc(e.number)}</small>
                        </div>

                    </div>

                </td>

                <td>
                    ${esc(teamNames[e.team - 1] || 'Atanmamış')}
                </td>

                <td>

                    <div class="status-actions">

                        <button
                            data-status="present"
                            class="${entry.status === 'present' ? 'is-present' : ''}"
                            type="button"
                            ${disabled ? 'disabled' : ''}>

                            ✓ Geldi

                        </button>

                        <button
                            data-status="absent"
                            class="${entry.status === 'absent' ? 'is-absent' : ''}"
                            type="button"
                            ${disabled ? 'disabled' : ''}>

                            × Gelmedi

                        </button>

                        <button
                            data-status="checkout"
                            type="button"

                            ${disabled ||
                              !entry.checkIn ||
                              entry.checkOut ||
                              entry.status !== 'present' ||
                              selectedDate !== localDate()
                              ? 'disabled' : ''}>

                            Çıkış Yap

                        </button>

                    </div>

                    <div style="font-size:12px;margin-top:8px">

                        Giriş: ${esc(formatTime(entry.checkIn))}

                        <br>

                        Çıkış: ${esc(formatTime(entry.checkOut))}

                        <br>

                        Çalışma: ${esc(hours)}
                        ${hours !== '—' ? 'saat' : ''}

                        <br><br>

                        <strong>Giriş Adresi:</strong><br>

                        ${esc(entry.checkInAddress || 'Adres kaydı yok')}

                        <br>

                        <strong>Giriş GPS:</strong><br>

                        ${esc(formatLocation(
                            entry.checkInLatitude,
                            entry.checkInLongitude,
                            entry.checkInAccuracy
                        ))}

                        <br>

                        ${renderMapLink(
                            entry.checkInLatitude,
                            entry.checkInLongitude
                        )}

                        <br><br>

                        <strong>Çıkış Adresi:</strong><br>

                        ${esc(entry.checkOutAddress || 'Adres kaydı yok')}

                        <br>

                        <strong>Çıkış GPS:</strong><br>

                        ${esc(formatLocation(
                            entry.checkOutLatitude,
                            entry.checkOutLongitude,
                            entry.checkOutAccuracy
                        ))}

                        <br>

                        ${renderMapLink(
                            entry.checkOutLatitude,
                            entry.checkOutLongitude
                        )}

                    </div>

                </td>

                <td>

                    <input
                        class="note-input"
                        data-note="true"
                        value="${esc(entry.note || '')}"
                        placeholder="İsteğe bağlı not..."
                        maxlength="160"
                        aria-label="${esc(e.name)} not"
                        ${disabled ? 'disabled' : ''}>

                </td>

            </tr>

        `;

    }).join('') ||

        '<tr><td colspan="4" class="empty">Çalışan bulunamadı.</td></tr>';

    const s = getSummary(filtered);

    $('#attendance-footer').textContent =

        `${filtered.length} çalışan listeleniyor ·
         ${s.present} geldi ·
         ${s.absent} gelmedi ·
         ${s.pending} bekliyor ·
         Tarih: ${selectedDate}`;
}


// ========================================
// 13. ATTENDANCE SAVE INTEGRATION
// ========================================

async function updateAttendance(employeeId, change) {

    if (attendanceBusy) return;

    if (!dataReady) {
        toast('Verileri yenilemek için sayfayı yenileyin.');
        return;
    }

    const employee = employees.find(
        e => String(e.id) === String(employeeId)
    );

    if (!employee || employee.isActive !== true) {

        toast('Pasif çalışan için yoklama işlemi yapılamaz.');

        return;
    }

    const date = selectedDate;

    const existing =
        state.attendance[date]?.[employeeId] || {};

    const status = change.status ?? existing.status;

    if (!['present', 'absent'].includes(status)) {

        toast('Önce yoklama durumunu seçin.');

        return;
    }

    if (existing.checkIn && change.status === 'absent') {

        toast('Giriş yapılmış kayıt doğrudan devamsızlığa çevrilemez.');

        return;
    }

    const record = {

        employee_id: employee.id,

        attendance_date: date,

        status: status,

        notes: change.note ?? existing.note ?? '',

        check_in: existing.checkIn ?? null,

        check_out: existing.checkOut ?? null
    };

    if (
        change.status === 'present' &&
        !record.check_in &&
        date === localDate()
    ) {

        attendanceBusy = true;
        renderAttendance();

        try {

            toast('Konum bilgisi alınıyor...');

            const location = await getCurrentLocation();

            record.check_in = new Date().toISOString();

            record.check_in_latitude = location.latitude;
            record.check_in_longitude = location.longitude;
            record.check_in_accuracy = location.accuracy;

            const address =
                await getAttendanceAddress(location);

            if (address) {

                record.check_in_address = address.fullAddress;
                record.check_in_city = address.city;
                record.check_in_country = address.country;
            }

        } catch (error) {

            console.warn('GPS Error:', error.message);

            toast(error.message);

            return;

        } finally {

            attendanceBusy = false;
            renderAttendance();
        }
    }

    if (change.status === 'present') {
        record.absence_reason = null;
    }

    if (change.status === 'absent') {

        record.check_in = null;
        record.check_out = null;
    }

    attendanceBusy = true;

    renderAttendance();

    try {

        const result = existing.id

            ? await updateAttendanceRecord(
                existing.id,
                record
            )

            : await insertAttendance(record);

        if (result.error || !result.data?.length) {

            console.error(
                'Attendance Save Error:',
                result.error
            );

            toast(
                result.error?.message
                ? 'Kayıt hatası: ' + result.error.message
                : 'Yoklama kaydedilemedi.'
            );

            return;
        }

        if (!(await loadSupabaseData())) {

            toast('Kayıt yapıldı ancak veriler yenilenemedi.');

            return;
        }

        logAction('Yoklama güncellendi.');

        refresh();

        toast('Yoklama Supabase kaydedildi.');

    } catch (error) {

        dataReady = false;

        console.error(error);

        toast('Bağlantı hatası. Sayfayı yenileyin.');

    } finally {

        attendanceBusy = false;

        renderAttendance();
    }
}


// ========================================
// 14. CHECK-OUT INTEGRATION
// ========================================

async function handleCheckOut(employeeId) {

    const employee = employees.find(
        e => String(e.id) === String(employeeId)
    );

    if (!employee || employee.isActive !== true) {

        toast('Pasif çalışan için çıkış işlemi yapılamaz.');

        return;
    }

    if (attendanceBusy || !dataReady) return;

    const entry =
        state.attendance[selectedDate]?.[employeeId];

    if (selectedDate !== localDate()) {

        toast('Bugünün tarihini seçin.');

        return;
    }

    if (
        !entry?.id ||
        !entry.checkIn ||
        entry.status !== 'present'
    ) {

        toast('Önce giriş kaydı oluşturun.');

        return;
    }

    if (entry.checkOut) {

        toast('Çıkış zaten kaydedilmiş.');

        return;
    }

    const checkInTime =
        new Date(entry.checkIn).getTime();

    if (
        !Number.isFinite(checkInTime) ||
        checkInTime > Date.now()
    ) {

        toast('Giriş saati geçersiz.');

        return;
    }

    attendanceBusy = true;

    renderAttendance();

    try {

        toast('Çıkış konumu alınıyor...');

        let location;

        try {

            location = await getCurrentLocation();

        } catch (error) {

            console.warn('GPS Error:', error.message);

            toast(error.message);

            return;
        }

        const address =
            await getAttendanceAddress(location);

        const result = await updateAttendanceRecord(
            entry.id,
            {
                check_out: new Date().toISOString(),

                check_out_latitude: location.latitude,
                check_out_longitude: location.longitude,
                check_out_accuracy: location.accuracy,

                check_out_address:
                    address?.fullAddress ?? null,

                check_out_city:
                    address?.city ?? null,

                check_out_country:
                    address?.country ?? null
            }
        );

        if (result.error || !result.data?.length) {

            console.error(
                'Check-out Error:',
                result.error
            );

            toast(
                result.error?.message
                ? 'Çıkış hatası: ' + result.error.message
                : 'Çıkış kaydedilemedi.'
            );

            return;
        }

        if (!(await loadSupabaseData())) {

            toast('Çıkış kaydedildi ancak ekran yenilenemedi.');

            return;
        }

        logAction('Çalışan çıkışı kaydedildi.');

        refresh();

        toast('Çıkış başarıyla kaydedildi.');

    } catch (error) {

        dataReady = false;

        console.error(error);

        toast('Bağlantı hatası. Sayfayı yenileyin.');

    } finally {

        attendanceBusy = false;

        renderAttendance();
    }
}


// ========================================
// 15. TEAMS
// ========================================

function renderTeams() {

    $('#team-cards').innerHTML =
        teamNames.map((name, i) => {

            const members = employees.filter(
                e => e.team === i + 1
            );

            const attendanceMembers =
                getEmployeesForSelectedDate().filter(
                    e => e.team === i + 1
                );

            const s = getSummary(attendanceMembers);

            return `

                <article class="team-card">

                    <div class="team-card-head">

                        <div class="team-emblem">♧</div>

                        <span class="subtle-tag">
                            EKİP ${i + 1}
                        </span>

                    </div>

                    <h2>${esc(name)}</h2>

                    <p>
                        Bu ekibe bağlı ${members.length}
                        çalışan bulunuyor.
                    </p>

                    <div class="track"
                        style="margin:15px 0">

                        <div class="present"
                            style="width:${percentage(s.present, s.total)}%">
                        </div>

                        <div class="absent"
                            style="width:${percentage(s.absent, s.total)}%">
                        </div>

                    </div>

                    <div class="team-count">
                        ${s.present} geldi ·
                        ${s.absent} gelmedi ·
                        ${s.pending} bekliyor
                    </div>

                </article>

            `;

        }).join('');
}

function renderReports() {

    function renderReports() {

    $('#reports-list').innerHTML =

        state.reports.length

        ? state.reports.map(report => `

            <div class="report-management-item">

                ${reportMarkup(report)}

                <button
                    type="button"
                    class="report-edit-btn"
                    data-id="${esc(report.id)}">

                    Düzenle

                </button>

            </div>

        `).join('')

        : '<div class="empty">Henüz bildirim yok.</div>';

}
}


// ========================================
// 16. DASHBOARD REFRESH
// ========================================

function refresh() {

    renderTeamManagement();
    refreshTeamFilterOptions();

    renderKpis();
    renderTeamOverview();
    renderActivity();
    renderCompletion();
    renderRecentReports();
    renderAttendance();
    renderTeams();
    renderEmployeeManagement();
    renderReports();

    $('#dashboard-subtitle').textContent =

        `${new Date(selectedDate + 'T12:00:00')
            .toLocaleDateString('tr-TR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            })}

        · Ekiplerin güncel yoklama ve saha durumu`;
}


// ========================================
// 17. APPLICATION INITIALIZATION
// ========================================

function init() {

    $('#work-date').value = selectedDate;

    refreshTeamFilterOptions();

    for (const button of document.querySelectorAll('[data-page]')) {

        button.addEventListener(
            'click',
            () => goto(button.dataset.page)
        );
    }

    for (const button of document.querySelectorAll('[data-go]')) {

        button.addEventListener(
            'click',
            () => goto(button.dataset.go)
        );
    }

    $('#work-date').addEventListener('change', e => {

        if (e.target.value) {

            selectedDate = e.target.value;

            refresh();
        }
    });

    $('#employee-search').addEventListener(
        'input',
        renderAttendance
    );

    $('#attendance-team').addEventListener(
        'change',
        renderAttendance
    );

    $('#attendance-rows').addEventListener('click', e => {

        const b = e.target.closest('button[data-status]');

        if (!b || b.disabled || attendanceBusy) return;

        const row = b.closest('tr[data-id]');

        if (!row) return;

        if (b.dataset.status === 'checkout') {

            handleCheckOut(row.dataset.id);

            return;
        }

        updateAttendance(row.dataset.id, {

            status: b.dataset.status
        });
    });

    $('#attendance-rows').addEventListener('change', e => {

        if (!e.target.matches('[data-note]')) return;

        const row = e.target.closest('tr[data-id]');

        if (!row) return;

        updateAttendance(row.dataset.id, {

            note: e.target.value.trim()
        });
    });

    // Field Reports – Local Demo

    $('#report-form').addEventListener('submit', async e => {

    e.preventDefault();

    if (!dataReady) return;

    const details = $('#report-details').value.trim();

    const kind = $('#report-kind').value;

    const teamIndex = Number($('#report-team').value);

    const team = teamRecords[teamIndex - 1];

    if (!details || !kind) {

        toast('Rapor bilgilerini doldurun.');

        return;

    }

    if (!team || team.is_active !== true) {

        toast('Aktif bir ekip seçin.');

        return;

    }

    const submitButton = e.currentTarget.querySelector(
        'button[type="submit"]'
    );

    if (submitButton?.disabled) return;

    if (submitButton) submitButton.disabled = true;

    const report = {

        report_date: selectedDate,

        team_id: team.id,

        title: kind,

        description: details

    };

    try {

        const reportId =
    $('#report-form').dataset.reportId;

if (reportId) {

    const existingReport = state.reports.find(
        r => String(r.id) === String(reportId)
    );

    if (!existingReport) {

        toast('Rapor bulunamadı.');

        return;

    }

    report.report_date = existingReport.date;

}

const result = reportId

    ? await updateFieldReport(reportId, report)

    : await insertFieldReport(report);

        if (result.error || !result.data?.length) {

            console.error(result.error);

            toast('Saha raporu kaydedilemedi.');

            return;

        }

        resetFieldReportForm();

        if (!(await loadSupabaseData())) {

            toast('Rapor kaydedildi. Sayfayı yenileyin.');

            return;

        }

        logAction('Saha raporu oluşturuldu.');

        persist();

        refresh();

        toast('Saha raporu başarıyla kaydedildi.');

    } catch (error) {

        console.error(error);

        toast('Rapor kayıt bağlantı hatası.');

    } finally {

        if (submitButton) {

            submitButton.disabled = false;

        }

    }

});
}


// ========================================
// 18. AUTHENTICATION & SESSION MANAGEMENT
// ========================================

let recoveryMode = false;

supabaseClient.auth.onAuthStateChange((event) => {

    if (event === 'PASSWORD_RECOVERY') {

        recoveryMode = true;

        showLoginScreen();
    }
});

function showLoginScreen() {

    $('#app-screen').hidden = true;
    $('#login-screen').hidden = false;

    $('#login-password').value = '';
    $('#user-email').textContent = '';
}

async function showApplication(session) {

    if (!session || recoveryMode) {

        showLoginScreen();

        return;
    }

    const loaded = await loadSupabaseData();

    if (!loaded) {

        showLoginScreen();

        $('#login-message').textContent =
            'Veriler yüklenemedi. Yetkinizi kontrol edin.';

        return;
    }

    $('#user-email').textContent =
        session.user.email || '';

    init();

    $('#login-screen').hidden = true;
$('#app-screen').hidden = false;

refresh();
}


// ========================================
// 19. LOGIN / LOGOUT EVENT HANDLING
// ========================================

document.addEventListener(
    'DOMContentLoaded',
    async () => {

        const loginForm = $('#login-form');
        const loginButton = $('#login-button');
        const loginMessage = $('#login-message');
        const logoutButton = $('#logout-button');
        const forgotButton = $('#forgot-password');

        // Login Event

        loginForm.addEventListener(
            'submit',
            async (e) => {

                e.preventDefault();

                const email =
                    $('#login-email').value.trim();

                const password =
                    $('#login-password').value;

                loginButton.disabled = true;
                loginButton.textContent = 'Giriş yapılıyor...';

                loginMessage.textContent = '';

                try {

                    const { data, error } =
                        await login(email, password);

                    if (error) {

                        loginMessage.textContent =
                            'Giriş başarısız. Bilgilerinizi kontrol edin.';

                        return;
                    }

                    $('#login-password').value = '';

                    window.location.reload();

                } catch (error) {

                    console.error(error);

                    loginMessage.textContent =
                        'Bağlantı hatası oluştu.';

                } finally {

                    loginButton.disabled = false;
                    loginButton.textContent = 'Giriş Yap';
                }
            }
        );

        // Logout Event

        logoutButton.addEventListener(
            'click',
            async () => {

                logoutButton.disabled = true;

                try {

                    const { error } = await logout();

                    if (error) {

                        toast('Oturum kapatılamadı.');

                        return;
                    }

                    showLoginScreen();

                    window.location.reload();

                } catch (error) {

                    console.error(error);

                    toast('Bağlantı hatası oluştu.');

                } finally {

                    logoutButton.disabled = false;
                }
            }
        );

        // Password Reset Event

        forgotButton.addEventListener(
            'click',
            async () => {

                const email =
                    $('#login-email').value.trim();

                if (!email ||
                    !$('#login-email').checkValidity()) {

                    loginMessage.style.color = '#dc2626';

                    loginMessage.textContent =
                        'Geçerli e-posta adresinizi girin.';

                    return;
                }

                forgotButton.disabled = true;

                try {

                    const { error } =
                        await resetPassword(email);

                    if (error) {

                        loginMessage.style.color = '#dc2626';

                        loginMessage.textContent =
                            'Şifre sıfırlama isteği gönderilemedi.';

                        return;
                    }

                    loginMessage.style.color = '#16803c';

                    loginMessage.textContent =
                        'E-posta kutunuzu kontrol edin.';

                } catch (error) {

                    console.error(error);

                    loginMessage.textContent =
                        'Bağlantı hatası oluştu.';

                } finally {

                    forgotButton.disabled = false;
                }
            }
        );

        // Automatic Session Check

        try {

            const { data, error } = await checkSession();

            if (error) {

                showLoginScreen();

                return;
            }

            if (data.session && !recoveryMode) {

                await showApplication(data.session);

            } else {

                showLoginScreen();
            }

        } catch (error) {

            console.error(error);

            showLoginScreen();

            loginMessage.textContent =
                'Oturum kontrolü başarısız.';
        }
    }
);


// ========================================
// 20. AUTHENTICATION STATE MONITORING
// ========================================

supabaseClient.auth.onAuthStateChange((event) => {

    if (event === 'SIGNED_OUT') {

        dataReady = false;

        teamNames = [];
        teamRecords = [];
        employees = [];

        state = initialState();

        showLoginScreen();

        setTimeout(() => {
            window.location.reload();
        }, 0);
    }
});


// ========================================
// 21. CSV EXPORT FUNCTION
// ========================================

function exportAttendanceCSV() {

    if (!dataReady) {

        toast('Veriler henüz hazır değil.');

        return;
    }

    const data = recordsForDate();

    const headers = [

        'Tarih',
        'Personel Numarası',
        'Çalışan',
        'Ekip',
        'Durum',
        'Giriş Saati',
        'Çıkış Saati',
        'Çalışma Süresi (Saat)',
        'Giriş Adresi',
        'Çıkış Adresi',
        'Not'
    ];

    const rows = getFilteredEmployees().map(employee => {

        const entry = data[employee.id] || {};

        const status = {
            present: 'Geldi',
            absent: 'Gelmedi'
        }[entry.status] || 'Bekliyor';

        return [

            selectedDate,
            employee.number,
            employee.name,
            teamNames[employee.team - 1] || '',
            status,
            formatTime(entry.checkIn),
            formatTime(entry.checkOut),

            calculateWorkingHours(
                entry.checkIn,
                entry.checkOut
            ).replace('.', ','),

            entry.checkInAddress || '',
            entry.checkOutAddress || '',
            entry.note || ''
        ];
    });

    function csvEscape(value) {

        let text = String(value ?? '');

        if (/^[\s]*[=+\-@]/.test(text)) {

            text = "'" + text;
        }

        return '"' + text.replace(/"/g, '""') + '"';
    }

    const csv = [headers, ...rows]
        .map(row => row.map(csvEscape).join(';'))
        .join('\r\n');

    const blob = new Blob(
        ['\uFEFF', csv],
        { type: 'text/csv;charset=utf-8;' }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download =
        `SantiyeOS_Yoklama_${selectedDate}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    toast('CSV raporu indirildi.');
}

document.addEventListener('DOMContentLoaded', () => {

    document.getElementById('export-csv')
        .addEventListener('click', exportAttendanceCSV);
});


// ========================================
// 22. EXCEL EXPORT FUNCTION
// ========================================

function exportAttendanceExcel() {

    if (!dataReady) {

        toast('Veriler henüz hazır değil.');

        return;
    }

    if (typeof XLSX === 'undefined') {

        toast('Excel kütüphanesi yüklenemedi.');

        return;
    }

    try {

        const data = recordsForDate();

        const rows = getFilteredEmployees().map(employee => {

            const entry = data[employee.id] || {};

            const status = {
                present: 'Geldi',
                absent: 'Gelmedi'
            }[entry.status] || 'Bekliyor';

            const hours = calculateWorkingHours(
                entry.checkIn,
                entry.checkOut
            );

            return {

                'Tarih': selectedDate,

                'Personel Numarası': employee.number,

                'Çalışan': employee.name,

                'Ekip': teamNames[employee.team - 1] || '',

                'Durum': status,

                'Giriş Saati': formatTime(entry.checkIn),

                'Çıkış Saati': formatTime(entry.checkOut),

                'Çalışma Süresi (Saat)':
                    hours === '—' ? '' : Number(hours),

                'Giriş Adresi':
                    entry.checkInAddress || '',

                'Çıkış Adresi':
                    entry.checkOutAddress || '',

                'Not': entry.note || ''
            };
        });

        const worksheet =
            XLSX.utils.json_to_sheet(rows);

        worksheet['!cols'] = [

            { wch: 15 },
            { wch: 22 },
            { wch: 28 },
            { wch: 18 },
            { wch: 15 },
            { wch: 15 },
            { wch: 15 },
            { wch: 25 },
            { wch: 55 },
            { wch: 55 },
            { wch: 35 }
        ];

        if (worksheet['!ref']) {

            worksheet['!autofilter'] = {
                ref: worksheet['!ref']
            };
        }

        const workbook = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(
            workbook,
            worksheet,
            'Günlük Yoklama'
        );

        XLSX.writeFile(
            workbook,
            `SantiyeOS_Yoklama_${selectedDate}.xlsx`
        );

        toast('Excel raporu oluşturuldu.');

    } catch (error) {

        console.error('Excel Export Error:', error);

        toast('Excel raporu oluşturulamadı.');
    }
}

document.addEventListener('DOMContentLoaded', () => {

    document.getElementById('export-excel')
        .addEventListener('click', exportAttendanceExcel);
});


// ========================================
// 23. EXPORT FILTER INTEGRATION
// ========================================

function getFilteredEmployees() {

    const query = $('#employee-search')
        .value.toLocaleLowerCase('tr-TR').trim();

    const filter = $('#attendance-team').value;

    return getEmployeesForSelectedDate().filter(employee =>

        (filter === 'all' ||
         String(employee.team) === filter) &&

        (
            employee.name
                .toLocaleLowerCase('tr-TR')
                .includes(query) ||

            employee.number
                .toLowerCase()
                .includes(query)
        )
    );
}


// ========================================
// 24. EMPLOYEE MANAGEMENT
// ========================================

function renderEmployeeManagement() {

    const teamSelect = $('#employee-team');

    const previousTeam = teamSelect.value;

    teamSelect.innerHTML =
        '<option value="">Ekip seçin</option>';

    teamRecords.forEach(team => {

        const option = document.createElement('option');

        option.value = team.id;

        option.textContent =
            team.name +
            (team.is_active === true ? '' : ' (Pasif)');

        option.disabled = team.is_active !== true;

        teamSelect.appendChild(option);
    });

    if (Array.from(teamSelect.options).some(
        o => o.value === previousTeam && !o.disabled
    )) {

        teamSelect.value = previousTeam;
    }

    $('#employee-management-rows').innerHTML =
        employees.map(employee => `

            <tr>

                <td>${esc(employee.number)}</td>

                <td>${esc(employee.name)}</td>

                <td>
                    ${esc(teamNames[employee.team - 1] || '')}
                </td>

                <td>

                    <span class="employee-status ${employee.isActive ? 'active' : 'inactive'}">

                        ${employee.isActive ? 'Aktif' : 'Pasif'}

                    </span>

                </td>

                <td>

                    <button
                        type="button"
                        class="employee-edit-btn"
                        data-id="${esc(String(employee.id))}">
                        Düzenle
                    </button>

                    <button
                        type="button"
                        class="employee-status-btn ${employee.isActive ? 'deactivate' : 'reactivate'}"
                        data-id="${esc(String(employee.id))}">
                        ${employee.isActive ? 'Pasifleştir' : 'Aktifleştir'}
                    </button>

                </td>

            </tr>

        `).join('');
}


// ========================================
// CREATE / UPDATE EMPLOYEE
// ========================================

async function handleEmployeeSave(event) {

    event.preventDefault();

    if (!dataReady) {

        toast('Veriler henüz hazır değil.');

        return;
    }

    const employeeId = $('#employee-id').value;
    const name = $('#employee-name').value.trim();
    const number = $('#employee-number').value.trim();
    const teamId = $('#employee-team').value;

    const team = teamRecords.find(
        t => String(t.id) === teamId
    );

    if (!name || !number || !team) {

        toast('Lütfen tüm alanları doldurun.');

        return;
    }

    if (team.is_active !== true) {

        toast('Pasif ekibe çalışan atanamaz.');

        return;
    }

    const duplicate = employees.some(e =>

        e.number.toLowerCase() === number.toLowerCase() &&

        String(e.id) !== employeeId
    );

    if (duplicate) {

        toast('Bu personel numarası zaten mevcut.');

        return;
    }

    const saveButton = $('#employee-save');

    if (saveButton.disabled) return;

    saveButton.disabled = true;

    try {

        const employee = {

            full_name: name,
            employee_number: number,
            team_id: team.id
        };

        let result;

        if (employeeId) {

            result = await updateEmployee(
                employeeId,
                employee
            );

        } else {

            result = await insertEmployee(employee);
        }

        if (result.error || !result.data?.length) {

            console.error(
                'Employee Save Error:',
                result.error
            );

            toast(
                result.error?.message ||
                'Çalışan kaydedilemedi.'
            );

            return;
        }

        resetEmployeeForm();

        if (!(await loadSupabaseData())) {

            toast('İşlem başarılı. Sayfayı yenileyin.');

            return;
        }

        refresh();

        toast(

            employeeId

                ? 'Çalışan başarıyla güncellendi.'

                : 'Çalışan başarıyla kaydedildi.'
        );

    } catch (error) {

        console.error('Employee Save Error:', error);

        toast('Çalışan kayıt hatası.');

    } finally {

        saveButton.disabled = false;
    }
}


// ========================================
// EMPLOYEE FORM EVENTS
// ========================================

document.addEventListener('DOMContentLoaded', () => {

    $('#employee-form').addEventListener(
        'submit',
        handleEmployeeSave
    );

    $('#employee-cancel').addEventListener(
        'click',
        resetEmployeeForm
    );
});


// ========================================
// EMPLOYEE FORM EDIT MODE
// ========================================

function editEmployee(employeeId) {

    const employee = employees.find(
        e => String(e.id) === String(employeeId)
    );

    if (!employee) {

        toast('Çalışan bulunamadı.');

        return;
    }

    $('#employee-id').value = employee.id;

    $('#employee-name').value = employee.name;

    $('#employee-number').value = employee.number;

    const team = getTeamById(employee.teamId);

    $('#employee-team').value =
        team?.is_active === true
            ? String(team.id)
            : '';

    $('#employee-save').textContent =
        'Değişiklikleri Kaydet';

    $('#employee-form').scrollIntoView({

        behavior: 'smooth',

        block: 'center'
    });
}

document.addEventListener('click', function(event) {

    const button =
        event.target.closest('.employee-edit-btn');

    if (!button) return;

    editEmployee(button.dataset.id);
});


// ========================================
// EMPLOYEE FORM RESET
// ========================================

function resetEmployeeForm() {

    $('#employee-form').reset();

    $('#employee-id').value = '';

    $('#employee-save').textContent = 'Çalışan Kaydet';
}


// ========================================
// EMPLOYEE STATUS HANDLER
// ========================================

async function handleEmployeeStatus(employeeId) {

    const employee = employees.find(
        e => String(e.id) === String(employeeId)
    );

    if (!employee) {

        toast('Çalışan bulunamadı.');

        return;
    }

    const newStatus = !employee.isActive;

    const assignedTeam = getTeamById(employee.teamId);

    if (newStatus && assignedTeam?.is_active !== true) {

        toast('Çalışanı aktifleştirmeden önce aktif bir ekibe atayın.');

        return;
    }

    const confirmed = window.confirm(

        newStatus

            ? 'Çalışanı aktifleştirmek istiyor musunuz?'

            : 'Çalışanı pasifleştirmek istiyor musunuz?'
    );

    if (!confirmed) return;

    try {

        const { data, error } = await updateEmployeeStatus(
            employee.id,
            newStatus
        );

        if (error || !data?.length) {

            console.error(error);

            toast('Çalışan durumu değiştirilemedi.');

            return;
        }

        resetEmployeeForm();

        if (!(await loadSupabaseData())) {

            toast('Durum kaydedildi. Sayfayı yenileyin.');

            return;
        }

        refresh();

        toast(

            newStatus

                ? 'Çalışan başarıyla aktifleştirildi.'

                : 'Çalışan başarıyla pasifleştirildi.'
        );

    } catch (error) {

        console.error(error);

        toast('Durum güncelleme hatası.');
    }
}


// ========================================
// EMPLOYEE STATUS BUTTON EVENT
// ========================================

document.addEventListener('click', async function(event) {

    const button = event.target.closest(
        '.employee-status-btn:not(.team-status-btn)'
    );

    if (!button || button.disabled) return;

    button.disabled = true;

    try {

        await handleEmployeeStatus(button.dataset.id);

    } finally {

        button.disabled = false;
    }
});


// ========================================
// 25. TEAM MANAGEMENT APPLICATION LOGIC
// ========================================

function renderTeamManagement() {

    const rows = $('#team-management-rows') ||

        document.querySelector('.team-management table tbody');

    if (!rows) {

        console.error(
            'Ekip yönetimi tablosu bulunamadı: team-management-rows'
        );

        return;
    }

    rows.innerHTML = teamRecords.map((team, index) => {

        const count = employees.filter(
            e => e.team === index + 1
        ).length;

        const active = team.is_active === true;

        return `

            <tr>

                <td>${esc(team.name)}</td>

                <td>${count}</td>

                <td>

                    <span class="employee-status ${active ? 'active' : 'inactive'}">

                        ${active ? 'Aktif' : 'Pasif'}

                    </span>

                </td>

                <td>

                    <button
                        type="button"
                        class="team-edit-btn"
                        data-id="${esc(String(team.id))}">

                        Düzenle

                    </button>

                    <button
                        type="button"
                        class="team-status-btn employee-status-btn ${active ? 'deactivate' : 'reactivate'}"
                        data-id="${esc(String(team.id))}">

                        ${active ? 'Pasifleştir' : 'Aktifleştir'}

                    </button>

                </td>

            </tr>

        `;

    }).join('');
}


// ========================================
// RESET TEAM FORM
// ========================================

function resetTeamForm() {

    $('#team-form').reset();

    $('#team-id').value = '';

    $('#team-save').textContent = 'Ekip Kaydet';
}


// ========================================
// EDIT TEAM
// ========================================

function editTeam(teamId) {

    const team = teamRecords.find(
        t => String(t.id) === String(teamId)
    );

    if (!team) return;

    $('#team-id').value = team.id;

    $('#team-name').value = team.name;

    $('#team-save').textContent =
        'Değişiklikleri Kaydet';

    $('#team-form').scrollIntoView({

        behavior: 'smooth',

        block: 'center'
    });
}


// ========================================
// CREATE / UPDATE TEAM
// ========================================

async function handleTeamSave(event) {

    event.preventDefault();

    if (!dataReady || teamManagementBusy) return;

    const id = $('#team-id').value;

    const name = $('#team-name').value.trim();

    if (!name) {

        toast('Ekip adını girin.');

        return;
    }

    const duplicate = teamRecords.some(t =>

        t.name.toLocaleLowerCase('tr-TR') ===
        name.toLocaleLowerCase('tr-TR') &&

        String(t.id) !== id
    );

    if (duplicate) {

        toast('Bu ekip adı zaten mevcut.');

        return;
    }

    teamManagementBusy = true;

    $('#team-save').disabled = true;

    try {

        const result = id

            ? await updateTeam(id, {
                name: name
            })

            : await insertTeam({
                name: name,
                is_active: true
            });

        if (result.error || !result.data?.length) {

            console.error('Team Save Error:', result.error);

            toast(
                result.error?.message ||
                'Ekip kaydedilemedi.'
            );

            return;
        }

        resetTeamForm();

        if (!(await loadSupabaseData())) {

            toast('Ekip kaydedildi. Sayfayı yenileyin.');

            return;
        }

        refresh();

        toast(

            id

                ? 'Ekip başarıyla güncellendi.'

                : 'Ekip başarıyla oluşturuldu.'
        );

    } catch (error) {

        console.error(error);

        toast('Ekip kayıt hatası.');

    } finally {

        teamManagementBusy = false;

        $('#team-save').disabled = false;
    }
}


// ========================================
// DEACTIVATE / REACTIVATE TEAM
// ========================================

async function handleTeamStatus(teamId) {

    if (!dataReady || teamManagementBusy) return;

    const index = teamRecords.findIndex(
        t => String(t.id) === String(teamId)
    );

    if (index === -1) return;

    const team = teamRecords[index];

    const newStatus = !team.is_active;

    const activeEmployees = employees.filter(

        e => e.team === index + 1 &&

             e.isActive === true
    );

    if (!newStatus && activeEmployees.length > 0) {

        toast('Aktif çalışanı bulunan ekip pasifleştirilemez.');

        return;
    }

    const confirmed = window.confirm(

        newStatus

            ? 'Ekibi aktifleştirmek istiyor musunuz?'

            : 'Ekibi pasifleştirmek istiyor musunuz?'
    );

    if (!confirmed) return;

    teamManagementBusy = true;

    try {

        const result = await updateTeamStatus(
            team.id,
            newStatus
        );

        if (result.error || !result.data?.length) {

            console.error(result.error);

            toast('Ekip durumu değiştirilemedi.');

            return;
        }

        resetTeamForm();

        if (!(await loadSupabaseData())) {

            toast('Ekip durumu kaydedildi. Sayfayı yenileyin.');

            return;
        }

        refresh();

        toast(

            newStatus

                ? 'Ekip başarıyla aktifleştirildi.'

                : 'Ekip başarıyla pasifleştirildi.'
        );

    } catch (error) {

        console.error(error);

        toast('Ekip durum güncelleme hatası.');

    } finally {

        teamManagementBusy = false;
    }
}


// ========================================
// TEAM MANAGEMENT EVENTS
// ========================================

document.addEventListener('DOMContentLoaded', () => {

    $('#team-form')?.addEventListener(

        'submit',

        handleTeamSave
    );

    $('#team-cancel')?.addEventListener(

        'click',

        resetTeamForm
    );
});

document.addEventListener('click', event => {

    if (teamManagementBusy) return;

    const editButton =
        event.target.closest('.team-edit-btn');

    const statusButton =
        event.target.closest('.team-status-btn');

    if (editButton) {

        editTeam(editButton.dataset.id);
    }

    if (statusButton) {

        handleTeamStatus(statusButton.dataset.id);
    }
});


// ========================================
// 26. DYNAMIC TEAM FILTER OPTIONS
// ========================================

function refreshTeamFilterOptions() {

    const attendanceSelect = $('#attendance-team');

    const reportSelect = $('#report-team');

    if (!attendanceSelect || !reportSelect) {

        console.error('Ekip filtre alanları bulunamadı.');

        return;
    }

    const attendanceValue = attendanceSelect.value;

    const reportValue = reportSelect.value;

    attendanceSelect.innerHTML =
        '<option value="all">Tüm ekipler</option>';

    reportSelect.innerHTML = '';

    teamRecords.forEach((team, index) => {

        const value = String(index + 1);

        const attendanceOption =
            document.createElement('option');

        attendanceOption.value = value;

        attendanceOption.textContent = team.name;

        attendanceSelect.appendChild(attendanceOption);

        if (team.is_active === true) {

            const reportOption =
                document.createElement('option');

            reportOption.value = value;

            reportOption.textContent = team.name;

            reportSelect.appendChild(reportOption);
        }
    });

    attendanceSelect.value = attendanceValue;

    if (!attendanceSelect.value) {

        attendanceSelect.value = 'all';
    }

    reportSelect.value = reportValue;

    if (
        !reportSelect.value &&
        reportSelect.options.length > 0
    ) {

        reportSelect.selectedIndex = 0;
    }
}
// ========================================
// 23.6 EMPLOYEE & TEAM ASSIGNMENT
// ========================================

// Find Team by Database ID

function getTeamById(teamId) {

    return teamRecords.find(
        team => String(team.id) === String(teamId)
    );

}


// Get Employees Assigned to Team

function getTeamEmployees(teamId) {

    return employees.filter(
        employee =>
            String(employee.teamId) === String(teamId)
    );

}


// Get Active Teams

function getActiveTeams() {

    return teamRecords.filter(
        team => team.is_active === true
    );

}


// Get Active Team Members

function getActiveTeamEmployees(teamId) {

    return getTeamEmployees(teamId).filter(
        employee => employee.isActive === true
    );

}
// ========================================
// 23.8 PASSWORD VISIBILITY TOGGLE
// ========================================

function initializePasswordToggle() {

    const toggle = document.getElementById(
        'toggle-password'
    );

    const password = document.getElementById(
        'login-password'
    );

    const slash = document.getElementById(
        'password-eye-slash'
    );

    if (!toggle || !password) return;

    toggle.addEventListener('click', () => {

        const showPassword =
            password.type === 'password';

        password.type =
            showPassword ? 'text' : 'password';

        toggle.setAttribute(
            'aria-pressed',
            String(showPassword)
        );

        toggle.setAttribute(
            'aria-label',
            showPassword
                ? 'Şifreyi gizle'
                : 'Şifreyi göster'
        );

        if (slash) {
            slash.style.display =
                showPassword ? 'block' : 'none';
        }

    });

}

initializePasswordToggle();

// ========================================
// 24.5 FIELD REPORT MANAGEMENT
// ========================================

function editFieldReport(reportId) {

    const report = state.reports.find(
        r => String(r.id) === String(reportId)
    );

    if (!report) return;

    const team = getTeamById(report.teamId);

    if (!team || !team.is_active) {

        toast('Raporun ekibi aktif değil.');

        return;

    }

    const form = $('#report-form');

    form.dataset.reportId = report.id;

    $('#report-kind').value = report.kind;

    $('#report-team').value = String(report.team);

    $('#report-details').value = report.details;

    const button = form.querySelector(
        'button[type="submit"]'
    );

    if (button) {

        button.dataset.originalText ??=
            button.textContent;

        button.textContent =
            'Değişiklikleri Kaydet';

    }

    form.scrollIntoView({
        behavior: 'smooth'
    });

}


function resetFieldReportForm() {

    const form = $('#report-form');

    form.reset();

    delete form.dataset.reportId;

    const button = form.querySelector(
        'button[type="submit"]'
    );

    if (button?.dataset.originalText) {

        button.textContent =
            button.dataset.originalText;

    }

}


document.addEventListener('click', event => {

    const button = event.target.closest(
        '.report-edit-btn'
    );

    if (!button) return;

    editFieldReport(button.dataset.id);

});
// ========================================
// END OF ŞANTİYEOS APPLICATION
// ========================================