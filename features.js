(() => {
  const nextDay = () => {
    const date = new Date(`${todayISO()}T00:00:00`);
    date.setDate(date.getDate() + 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  const shiftDate = (dateString, days) => {
    const date = new Date(`${dateString}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const branchCode = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  const firstNames = ['Aditya','Anisa','Arif','Aulia','Bagas','Bella','Daffa','Dewi','Fajar','Farah','Gilang','Hana','Intan','Kevin','Laras','Naufal','Putri','Rafi','Salsa','Yoga'];
  const lastNames = ['Firmansyah','Kusuma','Pratama','Wibowo','Santoso','Permata','Saputra','Wijaya','Mahendra','Lestari','Ramadhan','Amelia','Hidayat','Anggraini','Nugraha','Puspita','Setiawan','Maharani','Kurniawan','Utami','Prakoso','Siregar','Yulianto','Suryani','Halim','Kusnadi','Utomo','Wulandari','Gunawan','Maulana','Safitri'];

  function seedDummyMembers() {
    db.branches.forEach((branch, branchIndex) => {
      const code = branchCode(branch.name);
      const counts = () => {
        const rows = db.members.filter(member => member.branch === branch.name);
        return { total: rows.length, active: rows.filter(member => member.status === 'Aktif').length, expired: rows.filter(member => member.status === 'Kedaluwarsa').length };
      };
      let sequence = 1;
      while (true) {
        const count = counts();
        if (count.total >= 100 && count.active >= 70 && count.expired >= 30) break;
        const status = count.active < 70 ? 'Aktif' : count.expired < 30 ? 'Kedaluwarsa' : 'Aktif';
        let id;
        do { id = `DM-${code}-${String(sequence).padStart(4, '0')}`; sequence++; } while (db.members.some(member => member.id === id));
        const serial = Number(id.slice(-4));
        const packageName = serial % 3 === 0 ? 'Elite Annual' : serial % 2 === 0 ? 'Premium Monthly' : 'Basic Monthly';
        const pkg = db.packages.find(item => item.name === packageName) || db.packages[0] || { duration: '1 bulan' };
        const months = membershipMonths(pkg.duration) || 1;
        const name = `${firstNames[(serial + branchIndex * 3) % firstNames.length]} ${lastNames[(serial * 7 + branchIndex) % lastNames.length]}`;
        const start = status === 'Aktif' ? shiftDate(todayISO(), -(serial % 20)) : addMonths(shiftDate(todayISO(), -(30 + serial % 170)), -months);
        const end = status === 'Aktif' ? addMonths(start, months) : shiftDate(todayISO(), -(30 + serial % 170));
        db.members.push({ id, name, email: `${id.toLowerCase()}@demo.forma.fit`, phone: `0812 90${String(branchIndex + 1)} ${String(1000 + serial).slice(-4)}`, branch: branch.name, package: pkg.name, start, end, status, ptSessionsLeft: status === 'Aktif' && serial % 4 === 0 ? 2 + serial % 7 : 0 });
      }
    });
  }

  function seedDummyTransactionsAndCheckins() {
    const methods = ['QRIS','Transfer Bank','Kartu Kredit','Tunai'];
    db.members.forEach(member => {
      const alreadyHasTransaction = db.transactions.some(transaction => transaction.memberId === member.id || (transaction.member === member.name && transaction.branch === member.branch));
      if (!alreadyHasTransaction) {
        const code = branchCode(member.branch);
        const serial = Number(String(member.id).match(/(\d+)$/)?.[1] || 1);
        const pkg = db.packages.find(item => item.name === member.package);
        const status = member.status === 'Aktif' && serial % 10 === 0 ? 'Menunggu' : 'Lunas';
        const date = member.status === 'Aktif' ? member.start : shiftDate(member.end, -1);
        const id = `TRX-DM-${code}-${String(serial).padStart(4, '0')}`;
        db.transactions.push({ id, member: member.name, memberId: member.id, description: member.package, date, amount: Number(pkg?.price || 750000), method: methods[serial % methods.length], status, branch: member.branch, membershipKind: 'Pembelian membership', entitlementKind: 'Pembelian membership', packageName: member.package, membershipApplied: status === 'Lunas', membershipStart: member.start, membershipEnd: member.end });
      }
      const serial = Number(String(member.id).match(/(\d+)$/)?.[1] || 1);
      if (member.id.startsWith('DM-') && member.status === 'Aktif' && serial % 2 === 0 && !db.checkins.some(checkin => checkin.id === member.id)) {
        const hour = 6 + serial % 14;
        db.checkins.push({ member: member.name, id: member.id, time: `${String(hour).padStart(2, '0')}:${String(serial % 60).padStart(2, '0')}`, date: todayISO(), branch: member.branch, method: serial % 3 === 0 ? 'Manual' : 'QR Code', status: 'Valid' });
      }
    });
    db.transactions.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
  }

  seedDummyMembers();
  db.checkins ||= [];
  db.transactions ||= [];
  db.classes ||= [];
  seedDummyTransactionsAndCheckins();

  if (!Array.isArray(db.ptSchedules)) {
    db.ptSchedules = [
      { id: 'PTJ-001', memberId: 'FM-24081', trainer: 'Andi Wijaya', branch: 'Senopati', date: nextDay(), time: '08:00', duration: 60, status: 'Terjadwal' },
      { id: 'PTJ-002', memberId: 'FM-24077', trainer: 'Maya Sari', branch: 'Kemang', date: nextDay(), time: '10:00', duration: 60, status: 'Terjadwal' }
    ];
  }
  if (!Array.isArray(db.ptLogs)) db.ptLogs = [];
  if (!Array.isArray(db.personalTrainers)) db.personalTrainers = [];
  if (!Array.isArray(db.instructors)) db.instructors = [];
  function addRosterSeed(roster, name, branch, prefix) {
    const personName = String(name || '').trim();
    if (!personName || !branch || roster.some(item => String(item.name || '').toLowerCase() === personName.toLowerCase() && item.branch === branch)) return;
    roster.push({ id: `${prefix}-${branchCode(branch)}-${String(roster.length + 1).padStart(3, '0')}`, name: personName, branch, status: 'Aktif' });
  }
  db.ptSchedules.forEach(schedule => addRosterSeed(db.personalTrainers, schedule.trainer, schedule.branch, 'PT'));
  db.classes.forEach(item => addRosterSeed(db.instructors, item.trainer, item.branch, 'INS'));
  db.users.filter(user => user.role === 'Personal Trainer').forEach(user => {
    const branches = (user.branches || []).includes('*') ? db.branches.map(branch => branch.name) : (user.branches || []);
    branches.forEach(branch => addRosterSeed(db.personalTrainers, user.name, branch, 'PT'));
  });
  persist();

  let activeBranch = localStorage.getItem('formaActiveBranch') || 'Semua cabang';
  let chartPeriod = '7d';
  let calendarCursor = new Date();
  calendarCursor.setDate(1);

  const permittedBranches = () => userBranchNames();
  const visibleBranches = () => activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
  const branchMatches = branch => permittedBranches().includes(branch) && (activeBranch === 'Semua cabang' || activeBranch === branch);
  const scopedMembers = () => db.members.filter(member => branchMatches(member.branch));
  const classKey = item => [item.date, item.time, item.branch, item.name].join('::');
  const branchSelect = (name = 'branch') => {
    const branches = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
    return `<div class="form-field"><label for="f-${name}">Cabang</label><select id="f-${name}" name="${name}" required>${branches.map(branch => `<option ${branch === activeBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
  };
  const linkedSelect = (label, name, rows, branch, emptyLabel = 'Belum ada data personil', labelForRow = row => row.name) => {
    const matches = rows.filter(row => row.branch === branch && row.status !== 'Nonaktif');
    return `<div class="form-field"><label for="f-${name}">${esc(label)}</label><select id="f-${name}" name="${name}" required><option value="">${matches.length ? 'Pilih ' + esc(label.toLowerCase()) : esc(emptyLabel)}</option>${matches.map(row => `<option value="${esc(row.id)}">${esc(labelForRow(row))}</option>`).join('')}</select></div>`;
  };
  const refreshLinkedSelect = (select, rows, branch, label, valueForRow, labelForRow) => {
    if (!select) return;
    const previous = select.value;
    const matches = rows.filter(row => row.branch === branch && row.status !== 'Nonaktif');
    select.innerHTML = `<option value="">${matches.length ? `Pilih ${label}` : 'Belum ada data personil'}</option>${matches.map(row => `<option value="${esc(valueForRow(row))}">${esc(labelForRow(row))}</option>`).join('')}`;
    if (matches.some(row => String(valueForRow(row)) === previous)) select.value = previous;
  };

  function updateBranchSwitch() {
    const host = document.getElementById('branchSwitch');
    if (!host) return;
    const branches = permittedBranches();
    const current = branches.length <= 1 ? (branches[0] || 'Tanpa akses') : activeBranch;
    if (branches.length <= 1) {
      host.innerHTML = `<span class="branch-icon">⌖</span><span class="branch-static"><small>LOKASI AKTIF</small><strong id="activeBranchLabel">${esc(current)}</strong></span>`;
      return;
    }
    host.innerHTML = `<span class="branch-icon">⌖</span><label class="branch-switch-control"><small for="branchSelector">LOKASI AKTIF</small><select id="branchSelector" aria-label="Pilih cabang"><option value="Semua cabang" ${activeBranch === 'Semua cabang' ? 'selected' : ''}>Semua cabang</option>${branches.map(branch => `<option value="${esc(branch)}" ${activeBranch === branch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></label><span id="activeBranchLabel" hidden>${esc(current)}</span>`;
  }

  function withBranchScope(renderPage) {
    const keys = ['members', 'classes', 'transactions', 'checkins', 'branches', 'ptSchedules', 'ptLogs', 'personalTrainers', 'instructors'];
    const saved = {};
    const allowed = permittedBranches();
    keys.forEach(key => {
      if (!Array.isArray(db[key])) return;
      saved[key] = db[key];
      const field = key === 'branches' ? 'name' : 'branch';
      db[key] = db[key].filter(row => allowed.includes(row[field]) && (activeBranch === 'Semua cabang' || row[field] === activeBranch));
    });
    try {
      return renderPage();
    } finally {
      Object.entries(saved).forEach(([key, rows]) => { db[key] = rows; });
    }
  }

  chart = function () {
    const today = new Date(`${todayISO()}T00:00:00Z`);
    const items = [];
    if (chartPeriod === 'month') {
      const year = today.getUTCFullYear();
      const month = today.getUTCMonth();
      const dayCount = today.getUTCDate();
      for (let first = 1; first <= dayCount; first += 7) {
        const last = Math.min(dayCount, first + 6);
        const from = `${year}-${String(month + 1).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
        const to = `${year}-${String(month + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
        const value = db.transactions.filter(transaction => transaction.status === 'Lunas' && transaction.date >= from && transaction.date <= to).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        items.push({ label: `${first}–${last}`, value });
      }
    } else {
      today.setUTCDate(today.getUTCDate() - 6);
      for (let index = 0; index < 7; index++) {
        const date = new Date(today);
        date.setUTCDate(date.getUTCDate() + index);
        const key = date.toISOString().slice(0, 10);
        const value = db.transactions.filter(transaction => transaction.status === 'Lunas' && transaction.date === key).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        items.push({ label: date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }), value });
      }
    }
    const maximum = Math.max(1, ...items.map(item => item.value));
    const average = items.reduce((sum, item) => sum + item.value, 0) / Math.max(1, items.length);
    const x = index => items.length === 1 ? 335 : 45 + index * (590 / (items.length - 1));
    const y = value => 150 - (value / maximum) * 110;
    const points = items.map((item, index) => `${x(index).toFixed(1)} ${y(item.value).toFixed(1)}`);
    const line = `M${points.join(' L')}`;
    const area = `${line} L${x(items.length - 1).toFixed(1)} 165 L${x(0).toFixed(1)} 165Z`;
    const targetY = y(average).toFixed(1);
    const amountLabel = value => value >= 1000000 ? `${(value / 1000000).toFixed(value >= 10000000 ? 0 : 1)} jt` : value >= 1000 ? `${Math.round(value / 1000)} rb` : String(Math.round(value));
    const grid = [1, .75, .5, .25].map((fraction, index) => {
      const row = 25 + index * 40;
      return `<line class="chart-grid" x1="42" y1="${row}" x2="640" y2="${row}"/><text x="2" y="${row + 3}">${amountLabel(maximum * fraction)}</text>`;
    }).join('');
    const labels = items.map((item, index) => `<text x="${x(index).toFixed(1)}" y="184" text-anchor="middle">${esc(item.label)}</text>`).join('');
    return `<div class="chart-wrap"><svg class="chart-svg" viewBox="0 0 650 200" preserveAspectRatio="none" role="img" aria-label="Grafik pendapatan ${chartPeriod === 'month' ? 'bulan berjalan' : '7 hari terakhir'} dari transaksi demo"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#9bb484" stop-opacity=".23"/><stop offset="1" stop-color="#9bb484" stop-opacity="0"/></linearGradient></defs>${grid}<path class="chart-area" d="${area}"/><path class="chart-line" d="${line}"/><path class="chart-line2" d="M45 ${targetY} L635 ${targetY}"/>${labels}</svg></div>`;
  };

  Object.keys(pages).forEach(route => {
    if (route === 'login') return;
    const page = pages[route];
    pages[route] = () => withBranchScope(page);
  });

  const originalDashboardPage = pages.dashboard;
  pages.dashboard = () => originalDashboardPage().replace('Performa seluruh cabang', activeBranch === 'Semua cabang' ? 'Performa seluruh cabang' : `Performa ${esc(activeBranch)}`);

  const originalUsersPage = pages.users;
  pages.users = () => originalUsersPage().replace(/(<button class="link-button" data-action="edit-user" data-id="([^"]+)">Ubah akses<\/button>)/g, '$1<button class="link-button" data-action="reset-user-password" data-id="$2">Reset sandi</button>');

  function calendarPage() {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    const monthLabel = calendarCursor.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    const firstDay = new Date(year, month, 1);
    const dayCount = new Date(year, month + 1, 0).getDate();
    const offset = (firstDay.getDay() + 6) % 7;
    const cellCount = Math.ceil((offset + dayCount) / 7) * 7;
    const classesByDate = new Map();
    db.classes.forEach(item => {
      const group = classesByDate.get(item.date) || [];
      group.push(item);
      classesByDate.set(item.date, group);
    });
    const weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    const cells = Array.from({ length: cellCount }, (_, index) => {
      const dayNumber = index - offset + 1;
      const date = new Date(year, month, dayNumber);
      const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const currentMonth = date.getMonth() === month;
      const events = classesByDate.get(dateKey) || [];
      const eventMarkup = events.map(item => {
        const category = item.category === 'YOGA' ? 'yoga' : item.category === 'CARDIO' ? 'cardio' : item.category === 'PILATES' ? 'pilates' : '';
        return `<button type="button" class="calendar-event ${category}" data-action="class-detail" data-id="${esc(classKey(item))}" title="Lihat detail ${esc(item.name)}"><b>${esc(item.time)}</b> ${esc(item.name)}<small>${esc(item.branch)} · ${esc(item.trainer)}</small></button>`;
      }).join('');
      return `<div class="calendar-day ${currentMonth ? '' : 'outside-month'} ${dateKey === todayISO() ? 'today' : ''}"><div class="calendar-day-number"><b>${date.getDate()}</b>${events.length ? `<span>${events.length} kelas</span>` : ''}</div>${eventMarkup}</div>`;
    }).join('');
    return `${heading('Kelas & Jadwal','Lihat semua kelas pada kalender. Nama kelas tampil pada tanggalnya, termasuk jadwal ganda.',btn('＋ Jadwalkan kelas','add-class',true))}<section class="panel"><div class="panel-head"><div><h2 class="panel-title">Kalender kelas</h2><p class="panel-subtitle">${activeBranch === 'Semua cabang' ? 'Seluruh cabang yang dapat Anda akses' : `Cabang ${esc(activeBranch)}`}</p></div><div class="calendar-toolbar"><button class="button button-sm" data-action="calendar-prev" aria-label="Bulan sebelumnya">‹</button><strong class="calendar-month">${esc(monthLabel)}</strong><button class="button button-sm" data-action="calendar-next" aria-label="Bulan berikutnya">›</button><button class="button button-sm" data-action="calendar-today">Hari ini</button></div></div><div class="calendar-grid">${weekdays.map(day => `<div class="calendar-weekday">${day}</div>`).join('')}${cells}</div><div class="calendar-legend"><span>Strength</span><span class="yoga">Yoga</span><span class="cardio">Cardio</span><span class="pilates">Pilates</span></div></section>`;
  }
  pages.classes = () => withBranchScope(calendarPage);

  function personalTrainerPage() {
    const schedules = db.ptSchedules.slice().sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const logs = db.ptLogs.slice().sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`));
    const members = scopedMembers();
    const sessionsLeft = members.reduce((sum, member) => sum + Number(member.ptSessionsLeft || 0), 0);
    const upcoming = schedules.filter(schedule => schedule.status !== 'Selesai').length;
    const logged = logs.reduce((sum, log) => sum + Number(log.sessions || 1), 0);
    const scheduleRows = schedules.map(schedule => {
      const member = db.members.find(item => item.id === schedule.memberId);
      const complete = schedule.status === 'Selesai';
      return `<tr><td>${dateFmt(schedule.date)}<small style="display:block;color:#92978e;margin-top:3px">${esc(schedule.time)} · ${Number(schedule.duration || 60)} menit</small></td><td><div class="member-cell"><span class="mini-avatar green">${member ? esc(idInitials(member.name)) : 'PT'}</span><span><strong>${member ? esc(member.name) : 'Anggota tidak ditemukan'}</strong><small>${member ? esc(member.id) : esc(schedule.memberId)}</small></span></div></td><td>${esc(schedule.trainer)}</td><td>${esc(schedule.branch)}</td><td><span class="pt-status ${complete ? 'done' : ''}">${complete ? 'Selesai' : 'Terjadwal'}</span></td><td>${complete ? '<span class="badge badge-neutral">Tercatat</span>' : `<button class="button button-sm" data-action="log-pt-session" data-id="${esc(schedule.id)}">Catat penggunaan</button>`}</td></tr>`;
    }).join('') || '<tr><td colspan="6"><div class="empty-state">Belum ada jadwal PT untuk cabang ini.</div></td></tr>';
    const logRows = logs.map(log => `<tr><td>${esc(log.id)}</td><td>${dateFmt(log.date)}${log.time ? `<small style="display:block;color:#92978e;margin-top:3px">${esc(log.time)}</small>` : ''}</td><td><strong>${esc(log.member)}</strong><small style="display:block;color:#92978e;margin-top:3px">${esc(log.memberId)}</small></td><td>${esc(log.trainer)}</td><td>${esc(log.branch)}</td><td><span class="badge badge-neutral">-${Number(log.sessions || 1)} sesi</span></td></tr>`).join('') || '<tr><td colspan="6"><div class="empty-state">Log penggunaan sesi PT akan tampil di sini.</div></td></tr>';
    return `${heading('Personal Trainer','Atur jadwal latihan dan catat pemakaian sesi PT anggota.',btn('＋ Jadwalkan PT','add-pt-schedule',true))}<div class="pt-summary">${stat('Sesi PT tersisa',sessionsLeft,'♧','Anggota','di cabang ini')}${stat('Jadwal belum selesai',upcoming,'◷','Sesi','terjadwal')}${stat('Sesi telah digunakan',logged,'✓','Total','log penggunaan')}</div><section class="panel table-panel pt-table"><div class="panel-head"><div><h2 class="panel-title">Jadwal Personal Trainer</h2><p class="panel-subtitle">Tandai penggunaan setelah sesi latihan selesai; sisa sesi anggota akan berkurang satu.</p></div></div><div class="table-wrap"><table><thead><tr><th>TANGGAL & WAKTU</th><th>ANGGOTA</th><th>TRAINER</th><th>CABANG</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${scheduleRows}</tbody></table></div></section><section class="panel table-panel pt-table" style="margin-top:15px"><div class="panel-head"><div><h2 class="panel-title">Log Penggunaan Sesi PT</h2><p class="panel-subtitle">${logs.length} catatan penggunaan pada cabang yang dipilih</p></div></div><div class="table-wrap"><table><thead><tr><th>ID LOG</th><th>TANGGAL</th><th>ANGGOTA</th><th>TRAINER</th><th>CABANG</th><th>PENGGUNAAN</th></tr></thead><tbody>${logRows}</tbody></table></div></section>`;
  }
  pages.pt = () => withBranchScope(personalTrainerPage);

  function personnelTable(title, subtitle, roster, addAction) {
    const rows = roster.map(person => `<tr><td><div class="member-cell"><span class="mini-avatar green">${esc(idInitials(person.name))}</span><span><strong>${esc(person.name)}</strong><small>${esc(person.id)}</small></span></div></td><td>${esc(person.branch)}</td><td><span class="badge ${person.status === 'Aktif' ? 'badge-active' : 'badge-neutral'}">${esc(person.status || 'Aktif')}</span></td><td><button class="link-button" data-action="toggle-personnel" data-id="${esc(person.id)}">${person.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button></td></tr>`).join('') || '<tr><td colspan="4"><div class="empty-state">Belum ada personil pada cabang ini.</div></td></tr>';
    const addLabel = addAction === 'add-personal-trainer' ? '＋ Tambah Personal Trainer' : '＋ Tambah Instruktur';
    return `<section class="panel table-panel personnel-panel"><div class="panel-head"><div><h2 class="panel-title">${title}</h2><p class="panel-subtitle">${subtitle}</p></div><button class="button button-primary" data-action="${addAction}">${addLabel}</button></div><div class="table-wrap"><table><thead><tr><th>NAMA PERSONIL</th><th>CABANG</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }
  function personnelPage() {
    return `${heading('Gym Personil','Kelola Personal Trainer dan instruktur kelas di setiap cabang.')}<div class="personnel-grid">${personnelTable('Personal Trainer','Personil yang dapat dipilih untuk jadwal PT.',db.personalTrainers,'add-personal-trainer')}${personnelTable('Instruktur','Personil yang dapat dipilih saat menjadwalkan kelas.',db.instructors,'add-instructor')}</div>`;
  }
  pages.personnel = () => withBranchScope(personnelPage);

  const originalCheckinPage = pages.checkin;
  pages.checkin = () => originalCheckinPage().replace('Cabang Senopati aktif', `Cabang ${activeBranch === 'Semua cabang' ? 'seluruh cabang' : esc(activeBranch)} aktif`);
  const originalMembersPage = pages.members;
  pages.members = () => originalMembersPage().replace('Data anggota dari seluruh cabang', activeBranch === 'Semua cabang' ? 'Data anggota dari seluruh cabang' : `Data anggota cabang ${esc(activeBranch)}`);

  const originalRender = render;
  render = function (...args) {
    const branches = permittedBranches();
    if (branches.length === 1) activeBranch = branches[0];
    else if (!branches.includes(activeBranch) && activeBranch !== 'Semua cabang') activeBranch = 'Semua cabang';
    if (!branches.length) activeBranch = 'Tanpa akses';
    localStorage.setItem('formaActiveBranch', activeBranch);
    const result = originalRender(...args);
    updateBranchSwitch();
    if (currentPage === 'checkin') {
      document.querySelectorAll('#pageContent tbody tr').forEach(row => {
        const memberId = row.cells[1]?.textContent.trim();
        const member = db.members.find(item => item.id === memberId);
        const cell = row.cells[0];
        if (!member || !cell || cell.querySelector('.checkin-avatar')) return;
        const avatar = document.createElement('span');
        avatar.className = 'checkin-avatar';
        avatar.innerHTML = member.photoData ? `<img src="${member.photoData}" alt="Foto ${esc(member.name)}" />` : esc(idInitials(member.name));
        cell.classList.add('checkin-member-cell');
        cell.prepend(avatar);
      });
    }
    const period = document.getElementById('dashboardPeriod');
    if (period) period.value = chartPeriod;
    return result;
  };

  const originalDoAction = doAction;
  function renderWithActionToast(message) {
    persist();
    render();
    showToast(message);
  }
  function tempPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#';
    const values = new Uint32Array(12);
    crypto.getRandomValues(values);
    return Array.from(values, value => chars[value % chars.length]).join('');
  }
  function showPhotoEditor(member) {
    const card = document.getElementById('memberCard');
    if (!card) return;
    const editor = document.createElement('div');
    editor.className = 'member-photo-upload';
    editor.innerHTML = `<div class="member-photo-preview" id="memberPhotoPreview">${member.photoData ? `<img src="${member.photoData}" alt="Foto ${esc(member.name)}" />` : esc(idInitials(member.name))}</div><div class="member-photo-copy"><strong>Foto anggota</strong><small>Pilih foto profil anggota. Gambar akan diperkecil dan disimpan pada browser ini.</small><input type="file" accept="image/*" data-member-photo="${esc(member.id)}" aria-label="Unggah foto anggota ${esc(member.name)}" /></div>`;
    card.insertAdjacentElement('afterend', editor);
  }

  doAction = function (action, id) {
    if (action === 'class-detail') {
      const item = db.classes.find(candidate => classKey(candidate) === id);
      if (!item) { showToast('Detail kelas tidak ditemukan.'); return; }
      const remaining = Math.max(0, Number(item.capacity || 0) - Number(item.booked || 0));
      const categoryClass = item.category === 'YOGA' ? 'yoga' : item.category === 'CARDIO' ? 'cardio' : item.category === 'PILATES' ? 'pilates' : '';
      modal('Detail kelas', `<div class="class-detail-hero ${categoryClass}"><span>${esc(item.category)}</span><h3>${esc(item.name)}</h3><p>${esc(item.branch)}</p></div><div class="class-detail-grid"><div><small>TANGGAL</small><strong>${dateFmt(item.date)}</strong></div><div><small>WAKTU</small><strong>${esc(item.time)}</strong></div><div><small>INSTRUKTUR</small><strong>${esc(item.trainer)}</strong></div><div><small>KAPASITAS</small><strong>${Number(item.booked || 0)} / ${Number(item.capacity || 0)} peserta</strong></div><div><small>SISA TEMPAT</small><strong>${remaining} peserta</strong></div></div><div class="modal-actions"><button class="button" data-action="close-modal">Tutup</button></div>`);
      return;
    }
    if (action === 'member-detail') {
      originalDoAction(action, id);
      const member = db.members.find(item => item.id === id);
      if (member) showPhotoEditor(member);
      return;
    }
    if (action === 'calendar-prev' || action === 'calendar-next') {
      calendarCursor.setMonth(calendarCursor.getMonth() + (action === 'calendar-prev' ? -1 : 1));
      render();
      return;
    }
    if (action === 'calendar-today') {
      calendarCursor = new Date();
      calendarCursor.setDate(1);
      render();
      return;
    }
    if (action === 'add-personal-trainer' || action === 'add-instructor') {
      const isTrainer = action === 'add-personal-trainer';
      const roster = isTrainer ? db.personalTrainers : db.instructors;
      const roleLabel = isTrainer ? 'Personal Trainer' : 'Instruktur';
      formModal(`Tambah ${roleLabel}`, field('Nama lengkap','name',`Nama ${roleLabel.toLowerCase()}`) + branchSelect(), values => {
        const name = String(values.name || '').trim();
        if (!name || !branchMatches(values.branch)) { showToast('Nama dan cabang personil harus valid.'); return; }
        if (roster.some(person => person.name.toLowerCase() === name.toLowerCase() && person.branch === values.branch)) { showToast(`${roleLabel} ini sudah terdaftar di cabang ${values.branch}.`); return; }
        roster.push({ id: `${isTrainer ? 'PT' : 'INS'}-${Date.now()}`, name, branch: values.branch, status: 'Aktif' });
        showToast(`${roleLabel} berhasil ditambahkan.`);
      });
      return;
    }
    if (action === 'toggle-personnel') {
      const person = [...db.personalTrainers, ...db.instructors].find(item => item.id === id);
      if (!person || !branchMatches(person.branch)) { showToast('Personil tidak ditemukan pada cabang aktif.'); return; }
      person.status = person.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
      renderWithActionToast(`${person.name} sekarang ${person.status.toLowerCase()}.`);
      return;
    }
    if (action === 'manual-checkin') {
      const members = scopedMembers().filter(member => member.status === 'Aktif');
      if (!members.length) { showToast('Tidak ada anggota aktif pada cabang yang dipilih.'); return; }
      const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      const initialBranch = branchOptions[0] || '';
      const branchField = `<div class="form-field"><label for="f-branch">Cabang</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option value="${esc(branch)}" ${branch === initialBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
      formModal('Check-in manual', branchField + linkedSelect('Pilih anggota','member',members,initialBranch,'Tidak ada anggota aktif pada cabang ini', member => `${member.name} · ${member.id}`) + '<div class="checkin-preview" id="checkinPreview" aria-live="polite"></div>', values => {
        const member = members.find(item => item.id === values.member && item.branch === values.branch && branchMatches(item.branch));
        if (!member) { showToast('Anggota tidak ditemukan pada cabang aktif.'); return; }
        db.checkins.unshift({ member: member.name, id: member.id, time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), date: todayISO(), branch: member.branch, method: 'Manual', status: 'Valid' });
        showToast(`Check-in ${member.name} berhasil dicatat.`);
      });
      const form = document.getElementById('dataForm');
      const select = form.querySelector('[name="member"]');
      const preview = document.getElementById('checkinPreview');
      const updatePreview = () => {
        const member = members.find(item => item.id === select.value);
        if (!member) { preview.innerHTML = '<span class="checkin-preview-empty">Pilih anggota untuk menampilkan foto profil.</span>'; return; }
        preview.innerHTML = `<span class="checkin-photo">${member.photoData ? `<img src="${member.photoData}" alt="Foto ${esc(member.name)}" />` : esc(idInitials(member.name))}</span><span><strong>${esc(member.name)}</strong><small>${esc(member.id)} · ${esc(member.branch)}</small></span>`;
      };
      form.querySelector('[name="branch"]')?.addEventListener('change', event => {
        refreshLinkedSelect(select, members, event.target.value, 'anggota', item => item.id, item => `${item.name} · ${item.id}`);
        updatePreview();
      });
      select.addEventListener('change', updatePreview);
      updatePreview();
      return;
    }
    if (action === 'add-pt-schedule') {
      const members = scopedMembers();
      if (!members.length) { showToast('Tidak ada anggota di cabang aktif untuk dijadwalkan.'); return; }
      const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      const initialBranch = branchOptions[0] || '';
      const branchField = `<div class="form-field"><label for="f-branch">Cabang</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option value="${esc(branch)}" ${branch === initialBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
      formModal('Jadwalkan sesi Personal Trainer', branchField + linkedSelect('Anggota','member',members,initialBranch,'Tidak ada anggota aktif pada cabang ini', member => `${member.name} · ${member.id}`) + linkedSelect('Personal Trainer','trainer',db.personalTrainers,initialBranch) + field('Tanggal','date',todayISO(),'date') + field('Waktu','time','08:00','time') + field('Durasi (menit)','duration','60','number'), values => {
        const memberId = String(values.member).split(' · ').pop();
        const member = db.members.find(item => item.id === memberId);
        const trainer = db.personalTrainers.find(item => item.id === values.trainer && item.branch === values.branch);
        if (!member || member.branch !== values.branch || !branchMatches(member.branch) || !trainer) { showToast('Pilih anggota dan Personal Trainer pada cabang yang sama.'); return; }
        db.ptSchedules.unshift({ id: `PTJ-${Date.now()}`, memberId, trainer: trainer.name, branch: member.branch, date: values.date, time: values.time, duration: Number(values.duration || 60), status: 'Terjadwal' });
        showToast('Jadwal PT berhasil ditambahkan.');
      });
      const form = document.getElementById('dataForm');
      form.querySelector('[name="branch"]')?.addEventListener('change', event => {
        refreshLinkedSelect(form.querySelector('[name="member"]'), members, event.target.value, 'anggota', item => item.id, item => `${item.name} · ${item.id}`);
        refreshLinkedSelect(form.querySelector('[name="trainer"]'), db.personalTrainers, event.target.value, 'Personal Trainer', item => item.id, item => item.name);
      });
      return;
    }
    if (action === 'log-pt-session') {
      const schedule = db.ptSchedules.find(item => item.id === id);
      if (!schedule || schedule.status === 'Selesai') { showToast('Penggunaan sesi pada jadwal ini sudah tercatat.'); return; }
      if (!branchMatches(schedule.branch)) { showToast('Jadwal ini berada di luar cabang aktif atau akses Anda.'); return; }
      const member = db.members.find(item => item.id === schedule.memberId);
      if (!member) { showToast('Data anggota pada jadwal ini tidak ditemukan.'); return; }
      if (Number(member.ptSessionsLeft || 0) < 1) { showToast(`${member.name} tidak memiliki sisa sesi PT.`); return; }
      member.ptSessionsLeft = Number(member.ptSessionsLeft) - 1;
      schedule.status = 'Selesai';
      db.ptLogs.unshift({ id: `PTL-${Date.now()}`, scheduleId: schedule.id, memberId: member.id, member: member.name, trainer: schedule.trainer, branch: schedule.branch, date: todayISO(), time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), sessions: 1 });
      renderWithActionToast(`Sesi PT dicatat. Sisa sesi ${member.name}: ${member.ptSessionsLeft}.`);
      return;
    }
    if (action === 'reset-user-password') {
      const user = db.users.find(item => item.id === id);
      if (!user) return;
      const password = tempPassword();
      const adminReset = isAdminRole(user.role);
      if (adminReset) {
        db.adminSharedPassword = password;
        db.users.filter(item => isAdminRole(item.role)).forEach(item => { item.password = password; });
      } else user.password = password;
      persist();
      modal('Kata sandi sementara', `<p class="form-hint">${adminReset ? 'Kata sandi bersama untuk seluruh akun Admin telah direset.' : `Kata sandi untuk ${esc(user.name)} telah direset.`} Berikan kata sandi ini kepada pemilik akun.</p><div class="form-field"><label for="temporaryPassword">Kata sandi baru</label><input id="temporaryPassword" value="${esc(password)}" readonly autocomplete="off" /></div><div class="modal-actions"><button class="button" data-action="copy-temporary-password">Salin kata sandi</button><button class="button button-primary" data-action="close-modal">Selesai</button></div>`);
      return;
    }
    if (action === 'copy-temporary-password') {
      const input = document.getElementById('temporaryPassword');
      if (!input) return;
      input.select();
      navigator.clipboard?.writeText(input.value).then(() => showToast('Kata sandi disalin.')).catch(() => showToast('Pilih dan salin kata sandi secara manual.'));
      return;
    }
    if (action === 'export') {
      const rows = currentPage === 'transactions' ? db.transactions : currentPage === 'classes' ? db.classes : currentPage === 'checkin' ? db.checkins : currentPage === 'pt' ? db.ptLogs : db.members;
      const visible = rows.filter(row => branchMatches(row.branch));
      const csv = [Object.keys(visible[0] || {}).join(','), ...visible.map(row => Object.values(row).map(value => `"${String(value).replaceAll('"','""')}"`).join(','))].join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
      link.download = `forma-${currentPage}-${todayISO()}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
      showToast('File CSV berhasil diunduh.');
      return;
    }
    if (action === 'add-class') {
      const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      const initialBranch = branchOptions[0] || '';
      const fieldBranches = `<div class="form-field"><label for="f-branch">Cabang</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option value="${esc(branch)}" ${branch === initialBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
      formModal('Jadwalkan kelas', field('Nama kelas','name','Nama kelas') + selectField('Kategori','category',['STRENGTH','YOGA','CARDIO','PILATES']) + fieldBranches + linkedSelect('Instruktur','trainer',db.instructors,initialBranch) + field('Waktu','time','07:00','time') + field('Tanggal','date',todayISO(),'date') + field('Kapasitas','capacity','16','number'), values => {
        const instructor = db.instructors.find(item => item.id === values.trainer && item.branch === values.branch);
        if (!branchMatches(values.branch) || !instructor) { showToast('Pilih instruktur pada cabang yang sama dengan kelas.'); return; }
        db.classes.push({ ...values, trainer: instructor.name, capacity: Number(values.capacity), booked: 0 });
        showToast('Jadwal kelas berhasil dibuat.');
      });
      const form = document.getElementById('dataForm');
      form.querySelector('[name="branch"]')?.addEventListener('change', event => refreshLinkedSelect(form.querySelector('[name="trainer"]'), db.instructors, event.target.value, 'instruktur', item => item.id, item => item.name));
      return;
    }
    if (action === 'add-member') {
      const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      const fieldBranches = `<div class="form-field"><label for="f-branch">Cabang utama</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option ${branch === activeBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
      formModal('Tambah anggota', field('Nama lengkap','name','Nama member') + field('Email','email','nama@email.com','email') + field('Nomor telepon','phone','08xx xxxx xxxx','tel') + fieldBranches + selectField('Paket membership','package',db.packages.map(item => item.name)), values => {
        if (!branchMatches(values.branch)) { showToast('Pilih cabang aktif yang termasuk akses Anda.'); return; }
        db.members.unshift({ id: 'FM-' + (24082 + db.members.length), name: values.name, email: values.email, phone: values.phone, branch: values.branch, package: values.package, start: todayISO(), end: addMonths(todayISO(), 12), status: 'Aktif', ptSessionsLeft: 0 });
        showToast('Anggota berhasil ditambahkan.');
      });
      return;
    }
    return originalDoAction(action, id);
  };

  document.addEventListener('change', event => {
    if (event.target.id === 'dashboardPeriod') {
      chartPeriod = event.target.value === 'month' ? 'month' : '7d';
      render();
      return;
    }
    if (event.target.id === 'branchSelector' || event.target.id === 'dashboardBranch') {
      let branch = event.target.value;
      if (branch.toLowerCase() === 'semua cabang') branch = 'Semua cabang';
      if (branch !== 'Semua cabang' && !permittedBranches().includes(branch)) return;
      activeBranch = branch;
      localStorage.setItem('formaActiveBranch', activeBranch);
      render();
      return;
    }
    const input = event.target;
    if (!input.matches('[data-member-photo]') || !input.files?.[0]) return;
    const member = db.members.find(item => item.id === input.dataset.memberPhoto);
    if (!member) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        member.photoData = canvas.toDataURL('image/jpeg', 0.8);
        persist();
        const preview = document.getElementById('memberPhotoPreview');
        if (preview) preview.innerHTML = `<img src="${member.photoData}" alt="Foto ${esc(member.name)}" />`;
        showToast('Foto anggota berhasil disimpan.');
      };
      image.onerror = () => showToast('Foto tidak dapat dibaca. Pilih file gambar lain.');
      image.src = String(reader.result);
    };
    reader.onerror = () => showToast('Foto gagal diunggah. Coba kembali.');
    reader.readAsDataURL(input.files[0]);
  });

  document.addEventListener('submit', event => {
    if (event.target.id !== 'loginForm') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const values = Object.fromEntries(new FormData(event.target));
    const identifier = String(values.email || '').trim().toLowerCase();
    const user = db.users.find(item => item.status === 'Aktif' && (item.id.toLowerCase() === identifier || item.email.toLowerCase() === identifier));
    const passwordValid = user && (isAdminRole(user.role) ? values.password === (db.adminSharedPassword || ADMIN_SHARED_PASSWORD) : values.password === user.password);
    if (!user || !passwordValid) { showToast('ID pengguna/email atau kata sandi tidak sesuai, atau akun sedang nonaktif.'); return; }
    const storage = values.remember === 'on' ? localStorage : sessionStorage;
    const other = values.remember === 'on' ? sessionStorage : localStorage;
    storage.setItem('formaLoggedIn', 'true');
    storage.setItem('formaUserId', user.id);
    other.removeItem('formaLoggedIn');
    other.removeItem('formaUserId');
    activeBranch = userBranchNames().length === 1 ? userBranchNames()[0] : 'Semua cabang';
    localStorage.setItem('formaActiveBranch', activeBranch);
    location.hash = 'dashboard';
  }, true);

  document.addEventListener('input', event => {
    if (event.target.id === 'globalSearch' && currentPage === 'pt') render();
  });

  render();
})();
