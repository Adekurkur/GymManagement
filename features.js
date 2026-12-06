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
  const packageNamesForMember = member => {
    const pkg = db.packages.find(item => item.name === member.package);
    return [member.package, pkg?.legacyPackageName].filter(Boolean);
  };

  function bindLegacyPackagesToBranches() {
    let changed = false;
    const legacyPackages = db.packages.filter(pkg => membershipMonths(pkg.duration) > 0 && packageBranchAccess(pkg).includes('__HOME__') && !packageBranchAccess(pkg).includes('*'));
    legacyPackages.forEach(pkg => {
      const legacyName = pkg.name;
      const legacyMembers = db.members.filter(member => member.package === legacyName);
      const pendingTransactions = db.transactions.filter(transaction => transaction.status === 'Menunggu' && (transaction.packageName || transaction.description) === legacyName);
      if (pkg.status === 'Nonaktif' && !legacyMembers.length && !pendingTransactions.length) return;
      db.branches.forEach(branch => {
        const variantName = `${legacyName} - ${branch.name}`;
        let variant = db.packages.find(item => item.name === variantName);
        if (!variant) {
          variant = { ...pkg, name: variantName, access: branch.name, branchAccess: [branch.name], legacyPackageName: legacyName, status: pkg.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif' };
          db.packages.push(variant);
          changed = true;
        } else if (!variant.legacyPackageName) {
          variant.legacyPackageName = legacyName;
          changed = true;
        }
        legacyMembers.filter(member => member.branch === branch.name).forEach(member => {
          if (member.package !== variantName || !Array.isArray(member.branchAccess) || member.branchAccess.length !== 1 || member.branchAccess[0] !== branch.name) changed = true;
          member.package = variantName;
          member.branchAccess = [branch.name];
        });
        pendingTransactions.filter(transaction => transaction.branch === branch.name).forEach(transaction => {
          if (transaction.packageName !== variantName || transaction.description !== variantName) changed = true;
          transaction.packageName = variantName;
          transaction.description = variantName;
        });
      });
      if (pkg.status !== 'Nonaktif') { pkg.status = 'Nonaktif'; changed = true; }
    });
    return changed;
  }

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
        const packageName = serial % 3 === 0 ? 'Elite Annual' : serial % 2 === 0 ? 'Premium Monthly' : `Basic Monthly - ${branch.name}`;
        const pkg = db.packages.find(item => item.name === packageName) || db.packages[0] || { duration: '1 bulan' };
        const months = membershipMonths(pkg.duration) || 1;
        const name = `${firstNames[(serial + branchIndex * 3) % firstNames.length]} ${lastNames[(serial * 7 + branchIndex) % lastNames.length]}`;
        const start = status === 'Aktif' ? shiftDate(todayISO(), -(serial % 20)) : addMonths(shiftDate(todayISO(), -(30 + serial % 170)), -months);
        const end = status === 'Aktif' ? addMonths(start, months) : shiftDate(todayISO(), -(30 + serial % 170));
        db.members.push({ id, name, email: `${id.toLowerCase()}@demo.forma.fit`, phone: `081290${String(branchIndex + 1)}${String(1000 + serial).slice(-4)}`, branch: branch.name, package: pkg.name, branchAccess: packageBranchAccess(pkg), start, end, status, ptSessionsLeft: status === 'Aktif' && serial % 4 === 0 ? 2 + serial % 7 : 0 });
      }
    });
  }

  function seedDummyTransactionsAndCheckins() {
    const methods = ['QRIS','Transfer Bank','Kartu Kredit','Tunai'];
    db.members.forEach(member => {
      const hasPaidMembership = db.transactions.some(transaction => transaction.status === 'Lunas'
        && (transaction.memberId === member.id || (transaction.member === member.name && transaction.branch === member.branch))
        && packageNamesForMember(member).includes(transaction.packageName || transaction.description)
        && !/sesi PT|personal training/i.test(String(transaction.entitlementKind || transaction.membershipKind || '')));
      if (!hasPaidMembership) {
        const code = branchCode(member.branch);
        const serial = Number(String(member.id).match(/(\d+)$/)?.[1] || 1);
        const pkg = db.packages.find(item => item.name === member.package);
        const status = 'Lunas';
        const date = member.status === 'Aktif' ? member.start : shiftDate(member.end, -1);
        const id = `TRX-DM-${code}-${String(serial).padStart(4, '0')}`;
        const record = { id, member: member.name, memberId: member.id, description: member.package, date, amount: Number(pkg?.price || 750000), method: methods[serial % methods.length], status, branch: member.branch, membershipKind: 'Pembelian membership', entitlementKind: 'Pembelian membership', packageName: member.package, membershipApplied: status === 'Lunas', membershipStart: member.start, membershipEnd: member.end };
        const seeded = db.transactions.find(transaction => transaction.id === id);
        if (seeded) Object.assign(seeded, record);
        else db.transactions.push(record);
      }
      const serial = Number(String(member.id).match(/(\d+)$/)?.[1] || 1);
      if (member.id.startsWith('DM-') && member.status === 'Aktif' && serial % 2 === 0 && !db.checkins.some(checkin => checkin.id === member.id)) {
        const hour = 6 + serial % 14;
        db.checkins.push({ member: member.name, id: member.id, time: `${String(hour).padStart(2, '0')}:${String(serial % 60).padStart(2, '0')}`, date: todayISO(), branch: member.branch, method: serial % 3 === 0 ? 'Manual' : 'QR Code', status: 'Valid' });
      }
    });
    db.transactions.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
  }

  db.contacts ||= [];
  db.leads ||= [];
  function restoreConvertedContacts() {
    db.contacts ||= [];
    db.leads ||= [];
    let changed = false;
    db.leads.forEach(lead => {
      if (!lead.contactId) return;
      let contact = db.contacts.find(item => item.id === lead.contactId);
      if (!contact) {
        contact = {
          id: lead.contactId,
          name: lead.name,
          email: lead.email || '',
          phone: lead.phone || '',
          salesUserId: lead.salesUserId || '',
          salesName: salesNameFor(lead) || '',
          branch: lead.branch,
          source: lead.source || '',
          createdAt: lead.contactCreatedAt || lead.createdAt || todayISO()
        };
        db.contacts.push(contact);
        changed = true;
      }
      if (contact.convertedLeadId !== lead.id) changed = true;
      contact.convertedLeadId = lead.id;
      if (!contact.convertedAt) changed = true;
      contact.convertedAt ||= lead.convertedAt || lead.createdAt || todayISO();
    });
    return changed;
  }
  function ensureMemberContactLeadPairs() {
    db.contacts ||= [];
    db.leads ||= [];
    db.members ||= [];
    const digits = value => {
      const phone = String(value || '').replace(/\D/g, '');
      return phone.startsWith('0') ? `62${phone.slice(1)}` : phone;
    };
    let changed = false;
    db.members.forEach(member => {
      let lead = db.leads.find(item => item.memberId === member.id || item.id === member.convertedFromLeadId);
      let contact = db.contacts.find(item => item.id === member.contactId || item.convertedMemberId === member.id || (lead && item.id === lead.contactId));
      if (!contact) contact = db.contacts.find(item => item.branch === member.branch && item.name === member.name && digits(item.phone) === digits(member.phone) && (!item.convertedMemberId || item.convertedMemberId === member.id));
      if (!contact) {
        let contactId = `CON-${member.id}`;
        while (db.contacts.some(item => item.id === contactId)) contactId += '-1';
        contact = { id: contactId, name: member.name, email: member.email || '', phone: member.phone || '', branch: member.branch, source: 'Data anggota', createdAt: member.start || todayISO() };
        db.contacts.push(contact);
        changed = true;
      }
      const contactValues = { name: member.name, email: member.email || contact.email || '', phone: member.phone || contact.phone || '', branch: member.branch };
      if (Object.entries(contactValues).some(([key, value]) => contact[key] !== value)) changed = true;
      Object.assign(contact, contactValues);
      if (!lead) {
        let leadId = `LED-${member.id}`;
        while (db.leads.some(item => item.id === leadId)) leadId += '-1';
        lead = { id: leadId, contactId: contact.id, contactCreatedAt: contact.createdAt || member.start || todayISO(), name: member.name, email: member.email || '', phone: member.phone || '', branch: member.branch, source: contact.source || 'Data anggota', createdAt: member.start || todayISO(), status: 'Dikonversi', memberId: member.id, convertedAt: member.start || todayISO(), paymentTransactionId: null };
        db.leads.unshift(lead);
        changed = true;
      }
      const leadValues = { contactId: contact.id, memberId: member.id, status: 'Dikonversi', name: member.name, email: member.email || lead.email || '', phone: member.phone || lead.phone || '', branch: member.branch, convertedAt: lead.convertedAt || member.start || todayISO() };
      if (Object.entries(leadValues).some(([key, value]) => lead[key] !== value)) changed = true;
      Object.assign(lead, leadValues);
      if (contact.convertedLeadId !== lead.id || contact.convertedMemberId !== member.id) changed = true;
      contact.convertedLeadId = lead.id;
      contact.convertedMemberId = member.id;
      const contactConvertedAt = lead.convertedAt || member.start || todayISO();
      if (contact.convertedAt !== contactConvertedAt) changed = true;
      contact.convertedAt = contactConvertedAt;
      if (member.contactId !== contact.id || member.convertedFromLeadId !== lead.id) changed = true;
      member.contactId = contact.id;
      member.convertedFromLeadId = lead.id;
      const paidMembership = db.transactions.find(transaction => transaction.status === 'Lunas'
        && (transaction.memberId === member.id || (transaction.member === member.name && transaction.branch === member.branch))
        && packageNamesForMember(member).includes(transaction.packageName || transaction.description)
        && !/sesi PT|personal training/i.test(String(transaction.entitlementKind || transaction.membershipKind || '')));
      if (paidMembership) {
        if (lead.paymentTransactionId !== paidMembership.id || paidMembership.leadId !== lead.id || paidMembership.memberId !== member.id || !paidMembership.membershipKind || !paidMembership.entitlementKind || !paidMembership.membershipApplied) changed = true;
        lead.paymentTransactionId = paidMembership.id;
        paidMembership.leadId = lead.id;
        paidMembership.memberId = member.id;
        paidMembership.membershipKind ||= 'Pembelian membership';
        paidMembership.entitlementKind ||= 'Pembelian membership';
        paidMembership.membershipApplied = true;
      }
    });
    return changed;
  }
  function ensureSalesLineage() {
    let changed = false;
    const propagate = records => {
      const linked = records.filter(Boolean);
      const salesUserId = linked.map(record => record.salesUserId).find(Boolean) || '';
      const salesName = salesNameFor({ salesUserId }) || linked.map(record => record.salesName).find(Boolean) || '';
      if (!salesUserId && !salesName) return;
      linked.forEach(record => {
        if (record.salesUserId !== salesUserId || record.salesName !== salesName) changed = true;
        record.salesUserId = salesUserId;
        record.salesName = salesName;
      });
    };
    db.contacts.forEach(contact => {
      const lead = db.leads.find(item => item.contactId === contact.id || item.id === contact.convertedLeadId);
      const member = db.members.find(item => item.contactId === contact.id || item.id === contact.convertedMemberId || (lead && item.convertedFromLeadId === lead.id));
      propagate([contact, lead, member]);
    });
    db.leads.forEach(lead => {
      const contact = db.contacts.find(item => item.id === lead.contactId || item.convertedLeadId === lead.id);
      const member = db.members.find(item => item.convertedFromLeadId === lead.id || item.id === lead.memberId);
      propagate([lead, contact, member]);
    });
    return changed;
  }
  function ensureSalesFlags() {
    let changed = false;
    (db.users || []).forEach(user => {
      if (typeof user.isSales !== 'boolean' && user.role === 'Sales') {
        user.isSales = true;
        changed = true;
      }
    });
    return changed;
  }
  function ensureClassIds() {
    db.classes ||= [];
    let changed = false;
    db.classes.forEach(item => {
      if (item.id) return;
      item.id = nextRecordId('CLS', db.classes);
      changed = true;
    });
    return changed;
  }
  function reconcileDemoClassSeeds() {
    const demoSeeds = new Set([
      'Strength & Conditioning|Senopati|Andi Wijaya|07:00',
      'Morning Flow Yoga|Kemang|Maya Sari|08:30',
      'Indoor Cycling|PIK|Dion Prakoso|10:00',
      'Full Body Burn|Senopati|Andi Wijaya|17:30',
      'Pilates Reformer|Kemang|Maya Sari|18:00',
      'Boxing Fundamentals|PIK|Dion Prakoso|19:00'
    ]);
    let changed = false;
    db.classes.forEach(item => {
      const key = `${item.name}|${item.branch}|${item.trainer}|${item.time}`;
      if (!demoSeeds.has(key) || item.date !== '2026-12-04') return;
      const history = db.classBookings.filter(booking => booking.classId === item.id);
      const activeBookings = history.filter(booking => booking.status !== 'Dibatalkan');
      if (Number(item.booked || 0) !== activeBookings.length) {
        item.booked = activeBookings.length;
        changed = true;
      }
      if (!history.length && item.date < todayISO()) {
        item.date = nextDay();
        changed = true;
      }
    });
    return changed;
  }
  bindLegacyPackagesToBranches();
  restoreConvertedContacts();
  db.checkins ||= [];
  db.transactions ||= [];
  db.classes ||= [];
  db.classBookings ||= [];
  ensureClassIds();
  db.ptSchedules ||= [];
  db.ptLogs ||= [];
  db.personalTrainers ||= [];
  db.instructors ||= [];
  if (!window.FORMA_API_MODE) {
    reconcileDemoClassSeeds();
    seedDummyMembers();
    seedDummyTransactionsAndCheckins();
    const salesFlagsRestored = ensureSalesFlags();
    const memberPairsRestored = ensureMemberContactLeadPairs();
    const salesLineageRestored = ensureSalesLineage();
    if (salesFlagsRestored || memberPairsRestored || salesLineageRestored) persist();
    if (!db.ptSchedules.length) db.ptSchedules = [
      { id: 'PTJ-001', memberId: 'FM-24081', trainer: 'Andi Wijaya', branch: 'Senopati', date: nextDay(), time: '08:00', duration: 60, status: 'Terjadwal' },
      { id: 'PTJ-002', memberId: 'FM-24077', trainer: 'Maya Sari', branch: 'Kemang', date: nextDay(), time: '10:00', duration: 60, status: 'Terjadwal' }
    ];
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
  }

  let activeBranch = localStorage.getItem('formaActiveBranch') || 'Semua cabang';
  let chartPeriod = '7d';
  let calendarCursor = new Date();
  calendarCursor.setDate(1);
  let checkinStream = null;
  let checkinScanFrame = 0;
  let checkinDetector = null;
  let checkinScanBusy = false;

  const permittedBranches = () => userBranchNames();
  const visibleBranches = () => activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
  const branchMatches = branch => permittedBranches().includes(branch) && (activeBranch === 'Semua cabang' || activeBranch === branch);
  const scopedMembers = () => db.members.filter(member => branchMatches(member.branch));
  const classKey = item => String(item.id || [item.date, item.time, item.branch, item.name].join('::'));
  const activeClassBookingCount = item => (db.classBookings || []).filter(booking => booking.classId === item.id && booking.status !== 'Dibatalkan').length;
  const classBookedCount = item => Math.max(Number(item.booked || 0), activeClassBookingCount(item));
  const hasCurrentMembership = member => member?.status === 'Aktif' && member.start <= todayISO() && member.end >= todayISO() && membershipMonths(db.packages.find(pkg => pkg.name === member.package)?.duration) > 0;
  const memberClassAccess = member => {
    const pkg = db.packages.find(item => item.name === member?.package);
    return pkg ? classAccessForPackage(pkg) : member?.classAccess || 'Member Only';
  };
  const memberHasAllInAccess = member => hasCurrentMembership(member) && memberClassAccess(member) === 'All In';
  const memberCanBookClass = (member, branch) => memberHasAllInAccess(member) && memberBranchNames(member).includes(branch);
  const phoneDigits = phone => {
    const digits = String(phone || '').replace(/\D/g, '');
    return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  };
  function stopQrScanner() {
    if (checkinScanFrame) cancelAnimationFrame(checkinScanFrame);
    checkinScanFrame = 0;
    checkinScanBusy = false;
    if (checkinStream) checkinStream.getTracks().forEach(track => track.stop());
    checkinStream = null;
    const video = document.getElementById('checkinVideo');
    if (video) { video.pause(); video.srcObject = null; video.hidden = true; }
    const status = document.getElementById('checkinScannerStatus');
    if (status) { status.hidden = false; status.textContent = 'Kamera dihentikan. Anda dapat menyalakannya kembali atau memasukkan ID secara manual.'; }
    document.querySelector('[data-action="start-checkin-scan"]')?.removeAttribute('disabled');
    const stopButton = document.querySelector('[data-action="stop-checkin-scan"]');
    if (stopButton) stopButton.disabled = true;
  }
  function recordMemberCheckin(memberId, branch, method = 'QR Code') {
    const member = db.members.find(item => item.id === String(memberId || '').trim());
    if (!member) { showToast('ID QR tidak terdaftar sebagai anggota.'); return false; }
    if (!permittedBranches().includes(branch)) { showToast('Cabang check-in tidak termasuk akses pengguna.'); return false; }
    if (!hasCurrentMembership(member)) { showToast('Membership anggota tidak aktif atau sudah kedaluwarsa.'); return false; }
    if (!memberCanAccessClub(member, branch)) { showToast(`${member.name} tidak memiliki akses ke ${branch}.`); return false; }
    if (db.checkins.some(item => item.id === member.id && item.branch === branch && (item.date || todayISO()) === todayISO())) { showToast(`${member.name} sudah check-in hari ini di ${branch}.`); return false; }
    db.checkins.unshift({ member: member.name, id: member.id, time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }), date: todayISO(), branch, method, status: 'Valid' });
    stopQrScanner();
    renderWithActionToast(`Check-in ${member.name} berhasil dicatat di ${branch}.`);
    return true;
  }
  async function startQrScanner() {
    if (!navigator.mediaDevices?.getUserMedia) { showToast('Kamera membutuhkan HTTPS atau browser yang mendukung akses kamera.'); return; }
    if (!('BarcodeDetector' in window)) { showToast('Pemindaian QR belum didukung browser ini. Masukkan ID dari kartu secara manual.'); return; }
    const branch = document.getElementById('checkinBranch')?.value;
    if (!branch || !permittedBranches().includes(branch)) { showToast('Pilih cabang check-in yang dapat Anda akses.'); return; }
    try {
      checkinDetector = new BarcodeDetector({ formats: ['qr_code'] });
      checkinStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const video = document.getElementById('checkinVideo');
      if (!video) { stopQrScanner(); return; }
      video.srcObject = checkinStream;
      video.hidden = false;
      await video.play();
      const status = document.getElementById('checkinScannerStatus');
      if (status) { status.hidden = false; status.textContent = 'Arahkan kamera ke QR pada kartu member.'; }
      document.querySelector('[data-action="start-checkin-scan"]')?.setAttribute('disabled', 'disabled');
      const stopButton = document.querySelector('[data-action="stop-checkin-scan"]');
      if (stopButton) stopButton.disabled = false;
      const scan = async () => {
        if (!checkinStream || !video.isConnected || checkinScanBusy) return;
        checkinScanBusy = true;
        try {
          const codes = await checkinDetector.detect(video);
          const raw = String(codes[0]?.rawValue || '').trim();
          if (raw) {
            let memberId = raw;
            try { const parsed = JSON.parse(raw); memberId = parsed.memberId || parsed.member_id || parsed.id || raw; } catch {}
            if (/^https?:\/\//i.test(memberId)) { try { const url = new URL(memberId); memberId = url.searchParams.get('memberId') || url.searchParams.get('member_id') || url.pathname.split('/').filter(Boolean).pop() || raw; } catch {} }
            const accepted = recordMemberCheckin(memberId, branch, 'QR Code');
            if (accepted) return;
            stopQrScanner();
            const scanStatus = document.getElementById('checkinScannerStatus');
            if (scanStatus) scanStatus.textContent = 'QR tidak dapat digunakan. Pastikan kartu anggota valid dan coba lagi.';
            return;
          }
        } catch (error) { if (document.getElementById('checkinScannerStatus')) document.getElementById('checkinScannerStatus').textContent = 'QR belum terbaca. Dekatkan kartu dan pastikan gambar QR fokus.'; }
        finally { checkinScanBusy = false; }
        if (checkinStream && video.isConnected) checkinScanFrame = requestAnimationFrame(scan);
      };
      checkinScanFrame = requestAnimationFrame(scan);
    } catch (error) {
      stopQrScanner();
      showToast(error?.name === 'NotAllowedError' ? 'Akses kamera ditolak. Izinkan kamera pada pengaturan browser.' : 'Kamera tidak dapat dibuka. Gunakan masukan ID manual.');
    }
  }
  window.addEventListener('hashchange', stopQrScanner);
  const isPtScheduleBeforeStart = schedule => {
    if (!schedule?.date) return false;
    const start = new Date(`${schedule.date}T${schedule.time || '00:00'}:00+07:00`).getTime();
    return Number.isFinite(start) && start > Date.now();
  };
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
    const keys = ['contacts', 'leads', 'members', 'classes', 'classBookings', 'transactions', 'checkins', 'branches', 'ptSchedules', 'ptLogs', 'personalTrainers', 'instructors'];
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

  chart = function (targetMonthly = 0) {
    const today = new Date(`${todayISO()}T00:00:00Z`);
    const items = [];
    const monthlyTarget = Number(targetMonthly || 0);
    const daysInMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate();
    if (chartPeriod === 'month') {
      const year = today.getUTCFullYear();
      const month = today.getUTCMonth();
      const dayCount = today.getUTCDate();
      for (let first = 1; first <= dayCount; first += 7) {
        const last = Math.min(dayCount, first + 6);
        const from = `${year}-${String(month + 1).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
        const to = `${year}-${String(month + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
        const value = db.transactions.filter(transaction => transaction.status === 'Lunas' && transaction.date >= from && transaction.date <= to).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        items.push({ label: `${first}–${last}`, value, target: monthlyTarget * (last - first + 1) / daysInMonth });
      }
    } else {
      today.setUTCDate(today.getUTCDate() - 6);
      for (let index = 0; index < 7; index++) {
        const date = new Date(today);
        date.setUTCDate(date.getUTCDate() + index);
        const key = date.toISOString().slice(0, 10);
        const value = db.transactions.filter(transaction => transaction.status === 'Lunas' && transaction.date === key).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        items.push({ label: date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }), value, target: monthlyTarget / daysInMonth });
      }
    }
    const maximum = Math.max(1, ...items.flatMap(item => [item.value, item.target]));
    const x = index => items.length === 1 ? 335 : 45 + index * (590 / (items.length - 1));
    const y = value => 150 - (value / maximum) * 110;
    const points = items.map((item, index) => `${x(index).toFixed(1)} ${y(item.value).toFixed(1)}`);
    const line = `M${points.join(' L')}`;
    const area = `${line} L${x(items.length - 1).toFixed(1)} 165 L${x(0).toFixed(1)} 165Z`;
    const targetLine = monthlyTarget > 0 ? `M${items.map((item, index) => `${x(index).toFixed(1)} ${y(item.target).toFixed(1)}`).join(' L')}` : '';
    const amountLabel = value => value >= 1000000 ? `${(value / 1000000).toFixed(value >= 10000000 ? 0 : 1)} jt` : value >= 1000 ? `${Math.round(value / 1000)} rb` : String(Math.round(value));
    const grid = [1, .75, .5, .25].map((fraction, index) => {
      const row = 25 + index * 40;
      return `<line class="chart-grid" x1="42" y1="${row}" x2="640" y2="${row}"/><text x="2" y="${row + 3}">${amountLabel(maximum * fraction)}</text>`;
    }).join('');
    const labels = items.map((item, index) => `<text x="${x(index).toFixed(1)}" y="184" text-anchor="middle">${esc(item.label)}</text>`).join('');
    return `<div class="chart-wrap"><svg class="chart-svg" viewBox="0 0 650 200" preserveAspectRatio="none" role="img" aria-label="Grafik pendapatan ${chartPeriod === 'month' ? 'bulan berjalan' : '7 hari terakhir'} dari transaksi demo"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#9bb484" stop-opacity=".23"/><stop offset="1" stop-color="#9bb484" stop-opacity="0"/></linearGradient></defs>${grid}<path class="chart-area" d="${area}"/><path class="chart-line" d="${line}"/><path class="chart-line2" d="${targetLine}"/>${labels}</svg></div>`;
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
  function classBookingHistorySection() {
    db.classBookings ||= [];
    const rows = db.classBookings.filter(booking => branchMatches(booking.branch)).slice().sort((a, b) => {
      const classA = db.classes.find(item => item.id === a.classId);
      const classB = db.classes.find(item => item.id === b.classId);
      return `${classB?.date || ''} ${classB?.time || ''}`.localeCompare(`${classA?.date || ''} ${classA?.time || ''}`);
    });
    const bookingRows = rows.map(booking => {
      const item = db.classes.find(candidate => candidate.id === booking.classId);
      const member = db.members.find(candidate => candidate.id === booking.memberId);
      const cancelled = booking.status === 'Dibatalkan';
      const waiting = booking.status === 'Menunggu Pembayaran';
      const transaction = db.transactions.find(candidate => candidate.id === booking.paymentTransactionId);
      const paidVisit = booking.bookingType === 'Visit Kelas' && transaction?.status === 'Lunas';
      const canCancel = !cancelled && !paidVisit && item && isPtScheduleBeforeStart(item);
      const memberName = member?.name || booking.memberName || 'Anggota tidak ditemukan';
      const memberId = member?.id || booking.memberPhone || booking.memberId || 'Non-member';
      const className = item?.name || booking.className || 'Jadwal kelas dihapus';
      const when = item ? `${dateFmt(item.date)} · ${item.time}` : '—';
      const action = canCancel ? `<button class="link-button" data-action="cancel-class-booking" data-id="${esc(booking.id)}">Batalkan</button>` : cancelled ? '<span class="badge badge-cancelled">Dibatalkan</span>' : paidVisit ? '<span class="badge badge-paid">Visit lunas</span>' : '<span class="badge badge-neutral">Sudah dimulai</span>';
      const status = cancelled ? '<span class="badge badge-cancelled">Dibatalkan</span>' : waiting ? '<span class="badge badge-pending">Menunggu pembayaran</span>' : '<span class="badge badge-active">Booking berhasil</span>';
      return `<tr><td><strong>${esc(className)}</strong><small style="display:block;color:#92978e;margin-top:3px">${esc(when)} · ${esc(booking.bookingType === 'Visit Kelas' ? 'Visit berbayar' : 'All In')}</small></td><td><div class="member-cell"><span class="mini-avatar green">${esc(idInitials(memberName))}</span><span><strong>${esc(memberName)}</strong><small>${esc(memberId)}</small></span></div></td><td>${esc(booking.branch || item?.branch || member?.branch || '—')}</td><td>${dateFmt(booking.createdAt || todayISO())}</td><td>${status}</td><td>${action}</td></tr>`;
    }).join('') || '<tr><td colspan="6"><div class="empty-state">Booking kelas akan tampil di sini setelah berhasil dibuat.</div></td></tr>';
    const activeCount = rows.filter(booking => booking.status !== 'Dibatalkan').length;
    return `<section class="panel table-panel pt-table" style="margin-top:18px"><div class="panel-head"><div><h2 class="panel-title">Daftar Booking Kelas <span class="badge badge-neutral">${activeCount} aktif</span></h2><p class="panel-subtitle">Booking berhasil, menunggu pembayaran, dan riwayat pembatalan pada cabang yang dipilih.</p></div></div><div class="table-wrap"><table><thead><tr><th>KELAS</th><th>ANGGOTA</th><th>CABANG</th><th>TANGGAL DAFTAR</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${bookingRows}</tbody></table></div></section>`;
  }
  pages.classes = () => withBranchScope(() => `${calendarPage()}${classBookingHistorySection()}`);

  function contactsWithLeadStatePage() {
    const rows = filtered(db.contacts, ['name','email','phone','branch','source','salesName']);
    const leadForContact = contact => db.leads.find(lead => lead.contactId === contact.id || lead.id === contact.convertedLeadId);
    const tableRows = rows.map(contact => {
      const lead = leadForContact(contact);
      const action = `${lead
        ? '<button class="button button-sm button-primary" type="button" disabled aria-disabled="true">Sudah menjadi Leads</button>'
        : `<button class="button button-sm button-primary" data-action="contact-to-lead" data-id="${esc(contact.id)}">Jadikan Leads</button>`}<button class="button button-sm" data-action="assign-contact-sales" data-id="${esc(contact.id)}">Ubah Sales</button><button class="button button-sm" data-action="contact-buy-class" data-id="${esc(contact.id)}">Beli kelas</button><button class="button button-sm" data-action="contact-set-password" data-id="${esc(contact.id)}">Atur sandi Android</button>`;
      return `<tr><td><strong>${esc(contact.name)}</strong></td><td>${esc(contact.phone)}</td><td>${esc(contact.email || '—')}</td><td>${esc(contact.source || '—')}</td><td>${esc(contact.branch)}</td><td>${esc(salesNameFor(contact) || '—')}</td><td>${lead ? badge('Dikonversi') : '<span class="badge badge-neutral">Kontak</span>'}</td><td>${action}</td></tr>`;
    }).join('');
    return `${heading('Kontak','Catat calon pelanggan, lalu pindahkan ke Leads saat siap ditindaklanjuti.',btn('Tambah kontak','add-contact',true,'＋'))}<section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Semua Kontak <span class="badge badge-neutral">${rows.length}</span></h2><p class="panel-subtitle">Kontak tetap tersimpan setelah masuk ke Leads</p></div><div class="toolbar-row"><input class="toolbar-input page-search" placeholder="Cari nama, email, atau telepon..." value="${esc(query)}"/></div></div>${rows.length?`<div class="table-wrap"><table><thead><tr><th>NAMA</th><th>TELEPON</th><th>EMAIL</th><th>SUMBER</th><th>CABANG</th><th>SALES</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${tableRows}</tbody></table></div>`:'<div class="empty-state">Belum ada kontak. Tambahkan kontak untuk memulai.</div>'}<div class="table-foot"><span>Menampilkan ${rows.length} kontak</span><span>Kontak yang sudah menjadi Leads tidak dapat dikonversi ulang</span></div></section>`;
  }
  pages.contacts = () => withBranchScope(contactsWithLeadStatePage);

  function openClassForm(existing = null) {
    const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
    const initialBranch = existing?.branch && branchOptions.includes(existing.branch) ? existing.branch : branchOptions[0] || '';
    if (!initialBranch) { showToast('Tidak ada cabang yang dapat dipilih.'); return; }
    const categories = ['STRENGTH','YOGA','CARDIO','PILATES'];
    const branchField = `<div class="form-field"><label for="f-branch">Cabang</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option value="${esc(branch)}" ${branch === initialBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
    const categoryField = `<div class="form-field"><label for="f-category">Kategori</label><select id="f-category" name="category" required>${categories.map(category => `<option value="${category}" ${existing?.category === category ? 'selected' : ''}>${category}</option>`).join('')}</select></div>`;
    const instructorOptions = branch => {
      const people = db.instructors.filter(person => person.branch === branch && person.status !== 'Nonaktif');
      if (existing && branch === existing.branch && existing.trainer && !people.some(person => person.name === existing.trainer)) {
        people.unshift({ id: '__current_class_instructor__', name: existing.trainer, branch });
      }
      return people;
    };
    const initialInstructors = instructorOptions(initialBranch);
    const initialTrainer = initialInstructors.find(person => person.name === existing?.trainer)?.id || '';
    const capacityValue = Number(existing?.capacity || 16);
    const bookedValue = existing ? classBookedCount(existing) : 0;
    const capacityField = `<div class="form-field"><label for="f-capacity">Kapasitas</label><input id="f-capacity" name="capacity" type="number" min="${Math.max(1, bookedValue)}" step="1" value="${capacityValue}" required /></div>`;
    const visitPriceField = `<div class="form-field"><label for="f-visitPrice">Harga visit per kelas (Rp)</label><input id="f-visitPrice" name="visitPrice" type="number" min="0" step="1" value="${Number(existing?.visitPrice || 0)}" required /><small class="field-hint">Harga berlaku untuk Member Only, non-member, dan anggota All In yang booking di luar cabang akses paketnya.</small></div>`;
    modal(existing ? 'Ubah jadwal kelas' : 'Jadwalkan kelas', `<form id="classForm"><div class="form-grid">${field('Nama kelas','name','Nama kelas','text',existing?.name || '')}${categoryField}${branchField}<div class="form-field"><label for="f-trainer">Instruktur</label><select id="f-trainer" name="trainer" required><option value="">Pilih instruktur</option>${initialInstructors.map(person => `<option value="${esc(person.id)}" ${person.id === initialTrainer ? 'selected' : ''}>${esc(person.name)}</option>`).join('')}</select></div>${field('Waktu','time','07:00','time',existing?.time || '07:00')}${field('Tanggal','date',todayISO(),'date',existing?.date || todayISO())}${capacityField}${visitPriceField}</div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">${existing ? 'Simpan perubahan' : 'Jadwalkan kelas'}</button></div></form>`);
    const form = document.getElementById('classForm');
    form.querySelector('[name="branch"]').addEventListener('change', event => {
      const select = form.querySelector('[name="trainer"]');
      const people = instructorOptions(event.target.value);
      const selected = event.target.value === existing?.branch ? initialTrainer : '';
      select.innerHTML = `<option value="">Pilih instruktur</option>${people.map(person => `<option value="${esc(person.id)}" ${person.id === selected ? 'selected' : ''}>${esc(person.name)}</option>`).join('')}`;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const name = String(values.name || '').trim();
      const capacity = Number(values.capacity);
      const visitPrice = Number(values.visitPrice);
      const instructor = db.instructors.find(person => person.id === values.trainer && person.branch === values.branch && person.status !== 'Nonaktif');
      const legacyInstructor = existing && values.trainer === '__current_class_instructor__' && values.branch === existing.branch ? existing.trainer : '';
      const trainerName = instructor?.name || legacyInstructor;
      if (!name || !categories.includes(values.category) || !branchMatches(values.branch) || !trainerName) { showToast('Lengkapi kelas dan pilih instruktur aktif pada cabang yang sama.'); return; }
      const hasActiveBookings = existing && (db.classBookings || []).some(booking => booking.classId === existing.id && booking.status !== 'Dibatalkan');
      if (hasActiveBookings && values.branch !== existing.branch) { showToast('Cabang kelas tidak dapat diubah selama masih ada booking peserta.'); return; }
      if (hasActiveBookings && !isPtScheduleBeforeStart({ date: values.date, time: values.time })) { showToast('Jadwal tidak dapat dipindahkan ke waktu yang sudah dimulai selama masih ada booking peserta.'); return; }
      const minimumCapacity = Math.max(1, existing ? classBookedCount(existing) : 0);
      if (!Number.isInteger(capacity) || capacity < minimumCapacity) { showToast(`Kapasitas harus bilangan bulat dan minimal ${minimumCapacity}.`); return; }
      if (!Number.isInteger(visitPrice) || visitPrice < 0) { showToast('Harga visit harus angka nol atau lebih.'); return; }
      const record = { name, category: values.category, trainer: trainerName, branch: values.branch, time: values.time, date: values.date, capacity, visitPrice };
      if (existing) Object.assign(existing, record);
      else db.classes.push({ ...record, id: nextRecordId('CLS', db.classes), booked: 0 });
      closeModal();
      renderWithActionToast(existing ? `Jadwal ${name} berhasil diperbarui.` : `Jadwal ${name} berhasil dibuat.`);
    });
  }

  function openClassBookingForm(classId) {
    db.classBookings ||= [];
    const item = db.classes.find(candidate => classKey(candidate) === classId || candidate.name === classId);
    if (!item || !branchMatches(item.branch)) { showToast('Jadwal kelas tidak ditemukan pada cabang aktif atau akses Anda.'); return; }
    if (!isPtScheduleBeforeStart(item)) { showToast('Booking hanya dapat ditambahkan sebelum kelas dimulai.'); return; }
    const activeForClass = () => db.classBookings.filter(booking => booking.classId === item.id && booking.status !== 'Dibatalkan');
    const booked = classBookedCount(item);
    if (booked >= Number(item.capacity || 0)) { showToast('Kelas sudah penuh.'); return; }
    const members = db.members.filter(member => memberCanBookClass(member, item.branch) && branchMatches(item.branch) && !activeForClass().some(booking => booking.memberId === member.id));
    if (!members.length) { showToast('Tidak ada anggota All In aktif yang bisa didaftarkan pada kelas ini.'); return; }
    const options = members.map(member => `<option value="${esc(member.id)}">${esc(member.name)} · ${esc(member.id)}</option>`).join('');
    modal('Daftarkan anggota ke kelas', `<div class="class-detail-hero"><span>${esc(item.category)}</span><h3>${esc(item.name)}</h3><p>${dateFmt(item.date)} · ${esc(item.time)} · ${esc(item.branch)}</p></div><p class="form-hint">Kuota saat ini ${booked} dari ${Number(item.capacity || 0)} peserta.</p><form id="classBookingForm"><div class="form-field"><label for="classBookingMember">Pilih anggota dengan Akses Kelas All In aktif</label><select id="classBookingMember" name="memberId" required><option value="">Pilih anggota All In</option>${options}</select><small class="field-hint">Member Only dan membership yang sudah kedaluwarsa tidak dapat didaftarkan.</small></div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">Simpan booking</button></div></form>`);
    document.getElementById('classBookingForm').addEventListener('submit', event => {
      event.preventDefault();
      const member = db.members.find(candidate => candidate.id === document.getElementById('classBookingMember').value && branchMatches(item.branch) && memberCanBookClass(candidate, item.branch));
      if (!member) { showToast('Pilih anggota All In yang masih aktif pada cabang kelas.'); return; }
      if (activeForClass().some(booking => booking.memberId === member.id)) { showToast('Anggota ini sudah terdaftar pada kelas tersebut.'); return; }
      const currentBooked = classBookedCount(item);
      if (currentBooked >= Number(item.capacity || 0)) { showToast('Kelas sudah penuh.'); return; }
      db.classBookings.unshift({ id: nextRecordId('CBK', db.classBookings), classId: item.id, className: item.name, memberId: member.id, memberName: member.name, memberPhone: member.phone || '', memberEmail: member.email || '', branch: item.branch, bookingType: 'Membership All In', status: 'Terdaftar', createdAt: todayISO() });
      item.booked = currentBooked + 1;
      closeModal();
      renderWithActionToast(`${member.name} berhasil didaftarkan ke kelas ${item.name}.`);
    });
  }

  function openClassVisitForm(classId, preselectedContactId = '') {
    db.classBookings ||= [];
    const item = db.classes.find(candidate => classKey(candidate) === classId);
    if (!item || !permittedBranches().includes(item.branch)) { showToast('Jadwal kelas tidak ditemukan atau berada di luar akses cabang Anda.'); return; }
    if (!isPtScheduleBeforeStart(item)) { showToast('Visit kelas hanya dapat dibeli sebelum kelas dimulai.'); return; }
    const visitPrice = Number(item.visitPrice || 0);
    const selectedContact = db.contacts.find(contact => contact.id === preselectedContactId);
    const selectedLead = selectedContact && db.leads.find(candidate => candidate.contactId === selectedContact.id || candidate.id === selectedContact.convertedLeadId);
    const selectedMember = selectedContact && db.members.find(candidate => candidate.contactId === selectedContact.id || candidate.id === selectedContact.convertedMemberId || (selectedLead && candidate.convertedFromLeadId === selectedLead.id));
    const selectedClassIncluded = Boolean(selectedMember && memberCanBookClass(selectedMember, item.branch));
    if (!selectedClassIncluded && (!Number.isFinite(visitPrice) || visitPrice <= 0)) { showToast('Atur harga visit pada jadwal kelas terlebih dahulu.'); return; }
    if (classBookedCount(item) >= Number(item.capacity || 0)) { showToast('Kelas sudah penuh.'); return; }
    const participantRows = db.contacts.filter(contact => {
      const lead = db.leads.find(candidate => candidate.contactId === contact.id || candidate.id === contact.convertedLeadId);
      const member = db.members.find(candidate => candidate.contactId === contact.id || candidate.id === contact.convertedMemberId || (lead && candidate.convertedFromLeadId === lead.id));
      const linkedEligibleMember = member && memberCanBookClass(member, item.branch);
      const selectedContactOnly = !preselectedContactId || contact.id === preselectedContactId;
      return selectedContactOnly && (!linkedEligibleMember || contact.id === preselectedContactId) && (permittedBranches().includes(contact.branch) || memberHasAllInAccess(member));
    }).map(contact => {
      const lead = db.leads.find(candidate => candidate.contactId === contact.id || candidate.id === contact.convertedLeadId);
      const member = db.members.find(candidate => candidate.contactId === contact.id || candidate.id === contact.convertedMemberId || (lead && candidate.convertedFromLeadId === lead.id));
      return { contact, member };
    });
    if (preselectedContactId && !participantRows.some(({ contact }) => contact.id === preselectedContactId)) {
      showToast('Kontak terpilih tidak dapat didaftarkan pada kelas di cabang ini.');
      return;
    }
    if (!participantRows.length) { showToast('Buat kontak terlebih dahulu untuk mencatat pembelian kelas.'); return; }
    const participantOptions = participantRows.map(({contact,member}) => `<option value="${esc(contact.id)}" ${contact.id === preselectedContactId ? 'selected' : ''}>${esc(contact.name)} · ${member ? `Member ${esc(memberClassAccess(member))}` : 'Kontak non-member'} · ${esc(contact.phone)}</option>`).join('');
    const contactField = preselectedContactId
      ? `<input type="hidden" name="contactId" value="${esc(preselectedContactId)}" /><input value="${esc(selectedContact?.name || '')} · ${esc(selectedContact?.phone || '')}" disabled />`
      : `<select id="visitContactId" name="contactId" required>${participantOptions}</select>`;
    const paymentFields = selectedClassIncluded
      ? `<div class="form-field"><label>Nilai kelas</label><input value="Rp0 · termasuk paket All In" disabled /></div>`
      : `<div class="form-field"><label for="visitMethod">Metode pembayaran</label><select id="visitMethod" name="method" required><option value="">Pilih metode</option><option>Tunai</option><option>Transfer Bank</option><option>QRIS</option><option>Kartu Kredit</option></select></div><div class="form-field"><label for="visitPaymentStatus">Status pembayaran</label><select id="visitPaymentStatus" name="paymentStatus" required><option>Lunas</option><option>Menunggu</option></select><small class="field-hint">Pembayaran menunggu menahan satu tempat sampai dibatalkan atau dilunasi.</small></div>`;
    const modalTitle = selectedClassIncluded ? 'Daftarkan kelas' : 'Jual visit kelas';
    const priceHint = selectedClassIncluded
      ? 'Kelas ini termasuk dalam paket All In aktif. Nilai booking <strong>Rp0</strong> dan tidak memerlukan pembayaran.'
      : `Harga visit: <strong>${money(visitPrice)}</strong>. All In gratis hanya di cabang akses paket. Anggota All In di cabang lain, Member Only, dan kontak non-member membayar per kelas.`;
    const submitLabel = selectedClassIncluded ? 'Daftarkan kelas Rp0' : 'Catat pembelian visit';
    modal(modalTitle, `<div class="class-detail-hero"><span>${selectedClassIncluded ? 'ALL IN' : 'VISIT KELAS'}</span><h3>${esc(item.name)}</h3><p>${dateFmt(item.date)} · ${esc(item.time)} · ${esc(item.branch)}</p></div><p class="form-hint">${priceHint}</p><form id="classVisitForm"><div class="form-grid"><div class="form-field full"><label>${preselectedContactId ? 'Kontak' : 'Pilih kontak pembeli'}</label>${contactField}${preselectedContactId ? '' : '<small class="field-hint">Kontak ini juga menjadi identitas booking Android. Jika belum ada, buat di menu Kontak terlebih dahulu.</small>'}</div>${paymentFields}</div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">${submitLabel}</button></div></form>`);
    document.getElementById('classVisitForm').addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const contact = db.contacts.find(candidate => candidate.id === values.contactId);
      const lead = contact && db.leads.find(candidate => candidate.contactId === contact.id || candidate.id === contact.convertedLeadId);
      const member = contact && db.members.find(candidate => candidate.contactId === contact.id || candidate.id === contact.convertedMemberId || (lead && candidate.convertedFromLeadId === lead.id));
      if (!contact || (!permittedBranches().includes(contact.branch) && !memberHasAllInAccess(member))) { showToast('Kontak pembeli tidak ditemukan atau di luar akses cabang Anda.'); return; }
      const usesMembership = Boolean(member && memberCanBookClass(member, item.branch));
      if (!usesMembership && (!Number.isFinite(visitPrice) || visitPrice <= 0)) { showToast('Atur harga visit pada jadwal kelas terlebih dahulu.'); return; }
      const alreadyBooked = db.classBookings.some(booking => booking.classId === item.id && booking.status !== 'Dibatalkan' && (booking.memberContactId === contact.id || (member && booking.memberId === member.id)));
      if (alreadyBooked) { showToast('Kontak ini sudah memiliki booking aktif untuk kelas tersebut.'); return; }
      const currentBooked = classBookedCount(item);
      if (currentBooked >= Number(item.capacity || 0)) { showToast('Kelas sudah penuh.'); return; }
      const bookingId = nextRecordId('CBK', db.classBookings);
      let transaction = null;
      if (!usesMembership) {
        transaction = {
          id: nextRecordId('TRX', db.transactions),
          member: contact.name,
          memberId: member?.id || null,
          contactId: contact.id,
          description: `Visit kelas: ${item.name}`,
          date: todayISO(),
          purchaseType: 'Lainnya',
          subtotal: visitPrice,
          discount: 0,
          amount: visitPrice,
          method: values.method,
          status: values.paymentStatus,
          branch: item.branch,
          membershipKind: 'Pembelian visit kelas',
          entitlementKind: 'Visit kelas',
          classBookingId: bookingId,
          classId: item.id
        };
        db.transactions.unshift(transaction);
      }
      const booking = { id: bookingId, classId: item.id, className: item.name, memberId: member?.id || null, memberContactId: contact.id, contactId: contact.id, memberName: contact.name, memberPhone: contact.phone || member?.phone || '', memberEmail: contact.email || member?.email || '', branch: item.branch, bookingType: usesMembership ? 'Membership All In' : 'Visit Kelas', paymentTransactionId: transaction?.id || null, amount: usesMembership ? 0 : visitPrice, status: usesMembership || transaction.status === 'Lunas' ? 'Terdaftar' : 'Menunggu Pembayaran', createdAt: todayISO() };
      db.classBookings.unshift(booking);
      item.booked = currentBooked + 1;
      closeModal();
      renderWithActionToast(usesMembership ? `${contact.name} berhasil didaftarkan ke kelas ${item.name} dengan nilai Rp0.` : transaction.status === 'Lunas' ? `${contact.name} membeli visit dan terdaftar di kelas.` : `Visit ${contact.name} dicatat; pembayaran menunggu dan satu tempat ditahan.`);
    });
  }

  function openMemberPackageAccessForm(member) {
    const packages = db.packages.filter(pkg => membershipMonths(pkg.duration) > 0 && (pkg.status === 'Aktif' || pkg.name === member.package));
    if (!packages.length) { showToast('Tidak ada paket membership yang dapat dipilih.'); return; }
    const packageOptions = packages.map(pkg => `<option value="${esc(pkg.name)}" ${pkg.name === member.package ? 'selected' : ''}>${esc(pkg.name)} · ${classAccessForPackage(pkg)}</option>`).join('');
    const initialPackage = packages.find(pkg => pkg.name === member.package) || packages[0];
    const branchSummary = pkg => packageBranchAccess(pkg).map(name => name === '*' ? 'Semua club' : name === '__HOME__' ? `Cabang asal (${member.branch})` : name).join(', ');
    modal('Ubah paket anggota', `<p class="form-hint">Akses kelas dan cabang mengikuti paket yang dipilih. Masa aktif dan riwayat transaksi tidak berubah.</p><form id="memberPackageAccessForm"><div class="form-grid"><div class="form-field full"><label for="memberPackageSelect">Paket membership</label><select id="memberPackageSelect" name="package" required>${packageOptions}</select><small id="memberPackageBranchSummary" class="field-hint">Akses cabang: ${esc(branchSummary(initialPackage))}</small></div></div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">Simpan perubahan</button></div></form>`);
    const form = document.getElementById('memberPackageAccessForm');
    form.querySelector('[name="package"]').addEventListener('change', event => {
      const pkg = packages.find(item => item.name === event.target.value);
      form.querySelector('#memberPackageBranchSummary').textContent = `Akses cabang: ${branchSummary(pkg)}`;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = new FormData(form);
      const pkg = packages.find(item => item.name === values.get('package'));
      const access = pkg ? packageBranchAccess(pkg) : [];
      if (!pkg || !membershipMonths(pkg.duration)) { showToast('Pilih paket membership yang valid.'); return; }
      member.package = pkg.name;
      member.classAccess = classAccessForPackage(pkg);
      member.branchAccess = access;
      member.classBranch = access.length === 1 && access[0] !== '*' ? access[0] : member.branch;
      closeModal();
      renderWithActionToast(`Paket dan akses cabang ${member.name} berhasil diperbarui.`);
    });
  }

  function openContactSalesForm(contact) {
    const salesUsers = db.users.filter(user => (user.isSales === true && user.status === 'Aktif') || user.id === contact.salesUserId);
    if (!salesUsers.length) { showToast('Tambahkan pengguna ber-role Sales di Pengguna & Akses terlebih dahulu.'); return; }
    const options = salesUsers.map(user => `<option value="${esc(user.id)}" ${user.id === contact.salesUserId ? 'selected' : ''}>${esc(user.name)}${user.status !== 'Aktif' ? ' · Nonaktif' : user.isSales !== true ? ' · Tidak ditandai Sales' : ''}</option>`).join('');
    modal('Ubah Sales kontak', `<p class="form-hint">Penugasan ini akan diperbarui juga pada Leads dan Anggota yang terhubung.</p><form id="contactSalesForm"><div class="form-field"><label for="contactSalesUserId">Nama Sales</label><select id="contactSalesUserId" name="salesUserId" required><option value="">Pilih Sales</option>${options}</select></div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">Simpan</button></div></form>`);
    document.getElementById('contactSalesForm').addEventListener('submit', event => {
      event.preventDefault();
      const user = salesUsers.find(item => item.id === new FormData(event.currentTarget).get('salesUserId'));
      if (!user) { showToast('Pilih akun Sales yang valid.'); return; }
      const lead = db.leads.find(item => item.contactId === contact.id || item.id === contact.convertedLeadId);
      const member = db.members.find(item => item.contactId === contact.id || item.id === contact.convertedMemberId || (lead && item.convertedFromLeadId === lead.id));
      [contact, lead, member].filter(Boolean).forEach(record => Object.assign(record, { salesUserId: user.id, salesName: user.name }));
      closeModal();
      renderWithActionToast(`Sales ${user.name} ditetapkan untuk ${contact.name} dan data turunannya.`);
    });
  }

  function personalTrainerPage() {
    const schedules = db.ptSchedules.slice().sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const logs = db.ptLogs.slice().sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`));
    const members = scopedMembers();
    const sessionsLeft = members.reduce((sum, member) => sum + Number(member.ptSessionsLeft || 0), 0);
    const upcoming = schedules.filter(schedule => !['Selesai','Dibatalkan'].includes(schedule.status)).length;
    const logged = logs.reduce((sum, log) => sum + Number(log.sessions || 1), 0);
    const scheduleRows = schedules.map(schedule => {
      const member = db.members.find(item => item.id === schedule.memberId);
      const complete = schedule.status === 'Selesai';
      const cancelled = schedule.status === 'Dibatalkan';
      const canCancel = !complete && !cancelled && isPtScheduleBeforeStart(schedule);
      const status = complete ? 'Selesai' : cancelled ? 'Dibatalkan' : 'Terjadwal';
      const actions = complete ? '<span class="badge badge-neutral">Tercatat</span>' : cancelled ? '<span class="badge badge-cancelled">Dibatalkan</span>' : `<div class="pt-schedule-actions"><button class="button button-sm" data-action="log-pt-session" data-id="${esc(schedule.id)}">Catat penggunaan</button>${canCancel ? `<button class="link-button" data-action="cancel-pt-schedule" data-id="${esc(schedule.id)}">Batalkan</button>` : ''}</div>`;
      return `<tr><td>${dateFmt(schedule.date)}<small style="display:block;color:#92978e;margin-top:3px">${esc(schedule.time)} · ${ptScheduleSessions(schedule)} sesi</small></td><td><div class="member-cell"><span class="mini-avatar green">${member ? esc(idInitials(member.name)) : 'PT'}</span><span><strong>${member ? esc(member.name) : 'Anggota tidak ditemukan'}</strong><small>${member ? esc(member.id) : esc(schedule.memberId)}</small></span></div></td><td>${esc(schedule.trainer)}</td><td>${esc(schedule.branch)}</td><td><span class="pt-status ${complete ? 'done' : ''} ${cancelled ? 'cancelled' : ''}">${status}</span></td><td>${actions}</td></tr>`;
    }).join('') || '<tr><td colspan="6"><div class="empty-state">Belum ada jadwal PT untuk cabang ini.</div></td></tr>';
    const logRows = logs.map(log => `<tr><td>${esc(log.id)}</td><td>${dateFmt(log.date)}${log.time ? `<small style="display:block;color:#92978e;margin-top:3px">${esc(log.time)}</small>` : ''}</td><td><strong>${esc(log.member)}</strong><small style="display:block;color:#92978e;margin-top:3px">${esc(log.memberId)}</small></td><td>${esc(log.trainer)}</td><td>${esc(log.branch)}</td><td><span class="badge badge-neutral">-${Number(log.sessions || 1)} sesi</span></td></tr>`).join('') || '<tr><td colspan="6"><div class="empty-state">Log penggunaan sesi PT akan tampil di sini.</div></td></tr>';
    return `${heading('Personal Trainer','Atur jadwal latihan dan catat pemakaian sesi PT anggota.',btn('＋ Jadwalkan PT','add-pt-schedule',true))}<div class="pt-summary">${stat('Sesi PT tersisa',sessionsLeft,'♧','Anggota','di cabang ini')}${stat('Jadwal belum selesai',upcoming,'◷','Sesi','terjadwal')}${stat('Sesi telah digunakan',logged,'✓','Total','log penggunaan')}</div><section class="panel table-panel pt-table"><div class="panel-head"><div><h2 class="panel-title">Jadwal Personal Trainer</h2><p class="panel-subtitle">Tandai penggunaan setelah sesi latihan selesai; sisa sesi anggota akan berkurang sesuai jumlah sesi yang dijadwalkan.</p></div></div><div class="table-wrap"><table><thead><tr><th>TANGGAL & WAKTU</th><th>ANGGOTA</th><th>TRAINER</th><th>CABANG</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${scheduleRows}</tbody></table></div></section><section class="panel table-panel pt-table" style="margin-top:15px"><div class="panel-head"><div><h2 class="panel-title">Log Penggunaan Sesi PT</h2><p class="panel-subtitle">${logs.length} catatan penggunaan pada cabang yang dipilih</p></div></div><div class="table-wrap"><table><thead><tr><th>ID LOG</th><th>TANGGAL</th><th>ANGGOTA</th><th>TRAINER</th><th>CABANG</th><th>PENGGUNAAN</th></tr></thead><tbody>${logRows}</tbody></table></div></section>`;
  }
  pages.pt = () => withBranchScope(personalTrainerPage);

  function classBookingPage() {
    db.classBookings ||= [];
    const schedules = db.classes.slice().sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const activeBookings = db.classBookings.filter(booking => booking.status !== 'Dibatalkan');
    const upcomingClasses = schedules.filter(isPtScheduleBeforeStart);
    const availableSeats = upcomingClasses.reduce((sum, item) => sum + Math.max(0, Number(item.capacity || 0) - classBookedCount(item)), 0);
    const scheduleRows = schedules.map(item => {
      const booked = classBookedCount(item);
      const capacity = Number(item.capacity || 0);
      const future = isPtScheduleBeforeStart(item);
      const full = booked >= capacity;
      const status = !future ? '<span class="badge badge-neutral">Selesai / dimulai</span>' : full ? '<span class="badge badge-cancelled">Penuh</span>' : '<span class="badge badge-active">Booking dibuka</span>';
      const visitPrice = Number(item.visitPrice || 0);
      const actions = `<div class="pt-schedule-actions"><button class="button button-sm" data-action="view-class-bookings" data-id="${esc(classKey(item))}">Peserta</button><button class="button button-sm button-primary" data-action="add-class-booking" data-id="${esc(classKey(item))}" ${!future || full ? 'disabled' : ''}>Booking All In</button><button class="button button-sm" data-action="sell-class-visit" data-id="${esc(classKey(item))}" ${!future || full || visitPrice <= 0 ? 'disabled' : ''}>Beli visit</button></div>`;
      return `<tr><td><strong>${esc(item.name)}</strong><small style="display:block;color:#92978e;margin-top:3px">${esc(item.category)}</small></td><td>${dateFmt(item.date)}<small style="display:block;color:#92978e;margin-top:3px">${esc(item.time)}</small></td><td>${esc(item.trainer)}</td><td>${esc(item.branch)}</td><td><strong>${booked} / ${capacity}</strong><small style="display:block;color:#92978e;margin-top:3px">${Math.max(0, capacity - booked)} tempat tersisa</small><small style="display:block;color:#92978e;margin-top:3px">Visit: ${visitPrice > 0 ? money(visitPrice) : 'belum diatur'}</small></td><td>${status}</td><td>${actions}</td></tr>`;
    }).join('') || '<tr><td colspan="7"><div class="empty-state">Belum ada jadwal kelas pada cabang ini.</div></td></tr>';
    const bookingRows = db.classBookings.slice().sort((a, b) => {
      const classA = db.classes.find(item => item.id === a.classId);
      const classB = db.classes.find(item => item.id === b.classId);
      return `${classB?.date || ''} ${classB?.time || ''}`.localeCompare(`${classA?.date || ''} ${classA?.time || ''}`);
    }).map(booking => {
      const item = db.classes.find(candidate => candidate.id === booking.classId);
      const member = db.members.find(candidate => candidate.id === booking.memberId);
      const cancelled = booking.status === 'Dibatalkan';
      const waiting = booking.status === 'Menunggu Pembayaran';
      const transaction = db.transactions.find(candidate => candidate.id === booking.paymentTransactionId);
      const paidVisit = booking.bookingType === 'Visit Kelas' && transaction?.status === 'Lunas';
      const canCancel = !cancelled && !paidVisit && item && isPtScheduleBeforeStart(item);
      const memberName = member?.name || booking.memberName || 'Anggota tidak ditemukan';
      const memberId = member?.id || booking.memberPhone || booking.memberId || 'Non-member';
      const className = item?.name || booking.className || 'Jadwal kelas dihapus';
      const when = item ? `${dateFmt(item.date)} · ${item.time}` : '—';
      const action = canCancel ? `<button class="link-button" data-action="cancel-class-booking" data-id="${esc(booking.id)}">Batalkan</button>` : cancelled ? '<span class="badge badge-cancelled">Dibatalkan</span>' : paidVisit ? '<span class="badge badge-paid">Visit lunas</span>' : '<span class="badge badge-neutral">Sudah dimulai</span>';
      const bookingStatus = cancelled ? '<span class="badge badge-cancelled">Dibatalkan</span>' : waiting ? '<span class="badge badge-pending">Menunggu pembayaran</span>' : '<span class="badge badge-active">Terdaftar</span>';
      return `<tr><td><strong>${esc(className)}</strong><small style="display:block;color:#92978e;margin-top:3px">${esc(when)} · ${esc(booking.bookingType === 'Visit Kelas' ? 'Visit berbayar' : 'All In')}</small></td><td><div class="member-cell"><span class="mini-avatar green">${esc(idInitials(memberName))}</span><span><strong>${esc(memberName)}</strong><small>${esc(memberId)}</small></span></div></td><td>${esc(booking.branch || item?.branch || member?.branch || '—')}</td><td>${dateFmt(booking.createdAt || todayISO())}</td><td>${bookingStatus}</td><td>${action}</td></tr>`;
    }).join('') || '<tr><td colspan="6"><div class="empty-state">Belum ada anggota yang didaftarkan ke kelas.</div></td></tr>';
    return `${heading('Booking Kelas','All In gratis di cabang akses paket; anggota di cabang lain, Member Only, dan kontak non-member membayar visit per kelas.')}
      <div class="pt-summary">${stat('Jadwal akan datang',upcomingClasses.length,'▤','Kelas','booking dibuka')}${stat('Tempat dipesan',activeBookings.length,'♙','Booking','aktif / menunggu bayar')}${stat('Tempat tersisa',availableSeats,'◷','Kapasitas','jadwal mendatang')}</div>
      <section class="panel table-panel pt-table"><div class="panel-head"><div><h2 class="panel-title">Jadwal Kelas</h2><p class="panel-subtitle">All In dapat ikut tanpa biaya selama aktif. Member Only dan kontak non-member membayar visit per kelas; pembayaran menunggu tetap menahan tempat.</p></div></div><div class="table-wrap"><table><thead><tr><th>KELAS</th><th>TANGGAL & WAKTU</th><th>INSTRUKTUR</th><th>CABANG</th><th>PESERTA / RESERVASI</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${scheduleRows}</tbody></table></div></section>
      <section class="panel table-panel pt-table" style="margin-top:15px"><div class="panel-head"><div><h2 class="panel-title">Daftar Booking Anggota</h2><p class="panel-subtitle">Nama anggota yang terdaftar dan riwayat pembatalannya</p></div></div><div class="table-wrap"><table><thead><tr><th>KELAS</th><th>ANGGOTA</th><th>CABANG</th><th>TANGGAL DAFTAR</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${bookingRows}</tbody></table></div></section>`;
  }
  pages['class-bookings'] = () => withBranchScope(classBookingPage);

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
  const originalSettingsPage = pages.settings;
  pages.settings = () => {
    const markup = originalSettingsPage();
    if (!window.FORMA_API_MODE) return markup;
    return markup.replace('Data demo tersimpan di penyimpanan lokal browser ini.', 'Data operasional disimpan pada database PostgreSQL server.')
      .replace('<button class="button button-danger button-sm" data-action="reset-data">Pulihkan data contoh</button>', '<small class="field-hint">Data demo dikelola oleh administrator server.</small>');
  };

  const originalRender = render;
  render = function (...args) {
    db.classes ||= [];
    db.classBookings ||= [];
    const ptBalancesChanged = db.members.reduce((changed, member) => syncPtBalance(member) || changed, false);
    if (ptBalancesChanged && !window.FORMA_API_MODE) persist();
    const classIdsChanged = ensureClassIds();
    if (classIdsChanged && !window.FORMA_API_MODE) persist();
    const branches = permittedBranches();
    if (branches.length === 1) activeBranch = branches[0];
    else if (!branches.includes(activeBranch) && activeBranch !== 'Semua cabang') activeBranch = 'Semua cabang';
    if (!branches.length) activeBranch = 'Tanpa akses';
    dashboardBranchFilter = activeBranch === 'Semua cabang' ? 'Semua Cabang' : activeBranch;
    localStorage.setItem('formaActiveBranch', activeBranch);
    const result = originalRender(...args);
    if (currentPage === 'class-bookings') document.getElementById('crumbPage').textContent = 'Booking Kelas';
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

  function nextRecordId(prefix, rows) {
    let id;
    do { id = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`; }
    while (rows.some(row => row.id === id));
    return id;
  }

  function nextMemberId() {
    const last = db.members.reduce((max, member) => {
      const match = String(member.id || '').match(/^FM-(\d+)$/);
      return Math.max(max, match ? Number(match[1]) : 0);
    }, 24080);
    return `FM-${last + 1}`;
  }

  function convertPaidLeadToMember(lead, transaction) {
    if (!lead || !transaction || transaction.status !== 'Lunas') return null;
    if (lead.memberId) return db.members.find(member => member.id === lead.memberId) || null;
    const pkg = db.packages.find(item => item.name === (transaction.packageName || transaction.description));
    const months = membershipMonths(pkg?.duration);
    if (!pkg || months < 1) return null;
    const start = transaction.date || todayISO();
    const packageAccess = packageBranchAccess(pkg);
    const classBranch = packageAccess.length === 1 && packageAccess[0] !== '*'
      ? packageAccess[0] === '__HOME__' ? lead.branch : packageAccess[0]
      : transaction.branch || lead.branch;
    const member = {
      id: nextMemberId(),
      contactId: lead.contactId || null,
      name: lead.name,
      email: lead.email || '',
      phone: lead.phone || '',
      salesUserId: lead.salesUserId || '',
      salesName: salesNameFor(lead) || '',
      branch: lead.branch,
      package: pkg.name,
      classAccess: classAccessForPackage(pkg),
      branchAccess: packageAccess,
      classBranch,
      start,
      end: addMonths(start, months),
      status: 'Aktif',
      ptSessionsLeft: 0,
      convertedFromLeadId: lead.id
    };
    db.members.unshift(member);
    lead.status = 'Dikonversi';
    lead.memberId = member.id;
    lead.convertedAt = todayISO();
    const contact = db.contacts.find(item => item.id === lead.contactId);
    if (contact) contact.convertedMemberId = member.id;
    transaction.memberId = member.id;
    transaction.membershipApplied = true;
    transaction.membershipStart = member.start;
    transaction.membershipEnd = member.end;
    return member;
  }

  doAction = function (action, id) {
    if (action === 'reset-data' && window.FORMA_API_MODE) { showToast('Pemulihan dataset demo tidak tersedia pada database live.'); return; }
    if (action === 'add-member') { showToast('Anggota hanya dapat dibuat setelah pembayaran membership lunas dari Leads.'); return; }
    if (action === 'add-contact') {
      const branches = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      if (!branches.length) { showToast('Tidak ada cabang yang dapat dipilih.'); return; }
      const salesUsers = db.users.filter(user => user.isSales === true && user.status === 'Aktif');
      const salesField = `<div class="form-field"><label for="f-salesUserId">Nama Sales</label><select id="f-salesUserId" name="salesUserId" ${salesUsers.length ? 'required' : ''}><option value="">${salesUsers.length ? 'Pilih Sales' : 'Belum ada pengguna Sales'}</option>${salesUsers.map(user => `<option value="${esc(user.id)}">${esc(user.name)}</option>`).join('')}</select><small class="field-hint">${salesUsers.length ? 'Pilih pengguna yang ditandai Sales dan menangani kontak ini.' : 'Tandai pengguna sebagai Sales di halaman Pengguna & Akses.'}</small></div>`;
      const optionalEmail = '<div class="form-field"><label for="f-email">Email (opsional)</label><input id="f-email" name="email" type="email" placeholder="nama@email.com" /></div>';
      formModal('Tambah kontak', field('Nama lengkap','name','Nama kontak') + field('Nomor telepon','phone','08xxxxxxxxxx','tel') + optionalEmail + salesField + selectField('Cabang','branch',branches) + selectField('Sumber kontak','source',['Walk-in','WhatsApp','Instagram','Referral','Website','Lainnya']), values => {
        const branch = String(values.branch || '');
        if (!branchMatches(branch)) { showToast('Pilih cabang yang termasuk akses Anda.'); return; }
        const salesUser = salesUsers.find(user => user.id === values.salesUserId);
        if (salesUsers.length && !salesUser) { showToast('Pilih pengguna Sales untuk kontak ini.'); return; }
        db.contacts.unshift({ id: nextRecordId('CON', db.contacts), name: String(values.name).trim(), email: String(values.email || '').trim(), phone: window.normalizePhoneSpaces(values.phone), salesUserId: salesUser?.id || '', salesName: salesUser?.name || '', branch, source: values.source, createdAt: todayISO() });
        showToast('Kontak berhasil ditambahkan.');
      });
      return;
    }
    if (action === 'assign-contact-sales') {
      const contact = db.contacts.find(item => item.id === id && branchMatches(item.branch));
      if (!contact) { showToast('Kontak tidak ditemukan pada cabang aktif atau akses Anda.'); return; }
      openContactSalesForm(contact);
      return;
    }
    if (action === 'contact-buy-class') {
      const contact = db.contacts.find(item => item.id === id && branchMatches(item.branch));
      if (!contact) { showToast('Kontak tidak ditemukan pada cabang aktif.'); return; }
      const lead = db.leads.find(item => item.contactId === contact.id || item.id === contact.convertedLeadId);
      const member = db.members.find(item => item.contactId === contact.id || item.id === contact.convertedMemberId || (lead && item.convertedFromLeadId === lead.id));
      const classes = db.classes.filter(item => isPtScheduleBeforeStart(item) && permittedBranches().includes(item.branch) && (memberCanBookClass(member, item.branch) || Number(item.visitPrice || 0) > 0));
      if (!classes.length) {
        showToast('Tidak ada jadwal kelas mendatang dengan harga visit pada cabang yang dapat Anda akses.');
        return;
      }
      const classOptions = classes.map(item => {
        const included = memberCanBookClass(member, item.branch);
        const amountLabel = included ? 'Rp0 · All In' : money(item.visitPrice);
        return `<option value="${esc(classKey(item))}">${esc(item.name)} · ${dateFmt(item.date)} ${esc(item.time)} · ${esc(item.branch)} · ${amountLabel}</option>`;
      }).join('');
      modal(`Pilih kelas untuk ${contact.name}`, `<p class="form-hint">Kelas yang tercakup dalam All In bernilai Rp0 dan langsung dibooking. Kelas lainnya menggunakan harga visit yang tertera.</p><form id="contactClassPurchaseForm"><div class="form-field"><label for="contactClassId">Jadwal kelas</label><select id="contactClassId" name="classId" required>${classOptions}</select></div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">Lanjut</button></div></form>`);
      document.getElementById('contactClassPurchaseForm').addEventListener('submit', event => {
        event.preventDefault();
        const classId = new FormData(event.currentTarget).get('classId');
        closeModal();
        openClassVisitForm(classId, contact.id);
      });
      return;
    }
    if (action === 'contact-set-password') {
      const contact = db.contacts.find(item => item.id === id && branchMatches(item.branch));
      if (!contact) { showToast('Kontak tidak ditemukan pada cabang aktif.'); return; }
      if (!window.FORMA_API_MODE) { showToast('Atur sandi anggota tersedia saat aplikasi tersambung ke backend API.'); return; }
      modal('Atur sandi aplikasi anggota', `<p class="form-hint">Anggota masuk menggunakan nomor HP <strong>${esc(contact.phone)}</strong>. Sandi disimpan sebagai hash di server dan tidak ditampilkan kembali.</p><form id="memberAccountPasswordForm"><div class="form-grid"><div class="form-field"><label for="memberAppPassword">Kata sandi baru</label><input id="memberAppPassword" name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required /></div><div class="form-field"><label for="memberAppPasswordConfirm">Ulangi kata sandi</label><input id="memberAppPasswordConfirm" name="confirmPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" required /></div></div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Batal</button><button type="submit" class="button button-primary">Simpan sandi</button></div></form>`);
      document.getElementById('memberAccountPasswordForm').addEventListener('submit', async event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        if (values.password !== values.confirmPassword) { showToast('Kata sandi belum sama.'); return; }
        try {
          const response = await fetch('/api/member-accounts', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId: contact.id, password: values.password }) });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || 'Sandi anggota gagal disimpan.');
          closeModal();
          showToast(`Sandi login Android disimpan untuk ${contact.phone}.`);
        } catch (error) { showToast(error.message || 'Sandi anggota gagal disimpan.'); }
      });
      return;
    }
    if (action === 'contact-to-lead') {
      const contact = db.contacts.find(item => item.id === id && branchMatches(item.branch));
      if (!contact) { showToast('Kontak tidak ditemukan pada cabang aktif.'); return; }
      const existingLead = db.leads.find(lead => lead.contactId === contact.id || lead.id === contact.convertedLeadId);
      if (existingLead) { showToast('Kontak ini sudah menjadi Leads.'); return; }
      const lead = { ...contact, id: nextRecordId('LED', db.leads), contactId: contact.id, contactCreatedAt: contact.createdAt || todayISO(), createdAt: todayISO(), status: 'Baru', paymentTransactionId: null };
      contact.convertedLeadId = lead.id;
      contact.convertedAt = todayISO();
      db.leads.unshift(lead);
      renderWithActionToast(`${lead.name} tetap tersimpan di Kontak dan ditambahkan ke Leads.`);
      return;
    }
    if (action === 'cancel-lead') {
      const lead = db.leads.find(item => item.id === id && branchMatches(item.branch));
      if (!lead) { showToast('Lead tidak ditemukan pada cabang aktif.'); return; }
      if (lead.status === 'Dikonversi') { showToast('Lead yang sudah menjadi anggota tidak dapat dibatalkan.'); return; }
      if (lead.status === 'Batal') return;
      const payment = db.transactions.find(item => item.id === lead.paymentTransactionId && item.status === 'Menunggu');
      const question = payment ? `Batalkan lead ${lead.name} dan transaksi pembayaran yang masih menunggu?` : `Batalkan tindak lanjut untuk ${lead.name}?`;
      if (!confirm(question)) return;
      if (payment) { payment.status = 'Dibatalkan'; payment.cancelledAt = todayISO(); }
      lead.status = 'Batal';
      lead.cancelledAt = todayISO();
      renderWithActionToast(`${lead.name} ditandai batal.`);
      return;
    }
    if (action === 'restore-lead') {
      const lead = db.leads.find(item => item.id === id && branchMatches(item.branch));
      if (!lead) { showToast('Lead tidak ditemukan pada cabang aktif.'); return; }
      if (lead.status !== 'Batal') { showToast('Hanya Lead berstatus Batal yang dapat diaktifkan kembali.'); return; }
      if (lead.memberId) { showToast('Lead ini sudah memiliki anggota.'); return; }
      const payment = db.transactions.find(item => item.id === lead.paymentTransactionId);
      if (payment?.status === 'Lunas') { showToast('Transaksi Lead ini sudah lunas. Periksa status anggotanya.'); return; }
      lead.status = payment?.status === 'Menunggu' ? 'Menunggu Pembayaran' : 'Baru';
      if (payment?.status !== 'Menunggu') lead.paymentTransactionId = null;
      lead.reopenedAt = todayISO();
      renderWithActionToast(payment?.status === 'Menunggu'
        ? `${lead.name} diaktifkan kembali; pembayaran yang menunggu dapat dikonfirmasi.`
        : `${lead.name} diaktifkan kembali dan siap dicatat pembayarannya.`);
      return;
    }
    if (action === 'lead-record-payment') {
      const lead = db.leads.find(item => item.id === id && branchMatches(item.branch));
      if (!lead) { showToast('Lead tidak ditemukan pada cabang aktif.'); return; }
      if (lead.status === 'Dikonversi') { showToast('Lead ini sudah menjadi anggota.'); return; }
      if (lead.status === 'Batal') { showToast('Lead ini sudah dibatalkan.'); return; }
      if (lead.status === 'Menunggu Pembayaran') { showToast('Pembayaran lead ini masih menunggu verifikasi.'); return; }
      const fields = paymentFormFields() + selectField('Metode pembayaran','method',['Tunai','Transfer Bank','QRIS','Kartu Kredit']) + selectField('Status pembayaran','status',['Lunas','Menunggu']);
      formModal('Catat pembayaran lead', fields, values => {
        const payment = paymentDetailsFromValues(values);
        if (!payment || !branchMatches(lead.branch)) { if (payment) showToast('Cabang lead tidak valid.'); return; }
        const transaction = {
          id: nextRecordId('TRX', db.transactions),
          leadId: lead.id,
          member: lead.name,
          ...payment,
          date: todayISO(),
          method: values.method,
          status: values.status,
          branch: lead.branch,
        };
        db.transactions.unshift(transaction);
        lead.paymentTransactionId = transaction.id;
        if (transaction.status === 'Lunas' && transaction.purchaseType === 'Membership') {
          const member = convertPaidLeadToMember(lead, transaction);
          if (!member) { db.transactions.shift(); lead.paymentTransactionId = null; showToast('Pembayaran belum dapat dikonversi. Periksa paket membership.'); return; }
          showToast(`Transaksi ${transaction.id} dicatat. Pembayaran lunas; ${lead.name} menjadi anggota ${member.id}.`);
        } else if (transaction.status === 'Lunas') {
          lead.status = 'Baru';
          showToast(`Transaksi ${transaction.id} berhasil dicatat. Lead tetap belum menjadi anggota karena pembelian bukan membership.`);
        } else {
          lead.status = 'Menunggu Pembayaran';
          showToast(`Transaksi ${transaction.id} dicatat. Lead menunggu sampai pembayaran dikonfirmasi.`);
        }
      });
      setupPaymentForm(document.getElementById('dataForm'));
      return;
    }
    if (action === 'mark-paid') {
      const transaction = db.transactions.find(item => item.id === id);
      if (transaction?.classBookingId) {
        const booking = db.classBookings.find(item => item.id === transaction.classBookingId);
        if (transaction.status !== 'Menunggu' || !booking || booking.status === 'Dibatalkan' || !branchMatches(transaction.branch)) { showToast('Visit kelas tidak ditemukan, sudah dibatalkan, atau berada di luar cabang aktif.'); return; }
        if (transaction.source === 'Android' && transaction.method === 'Menunggu pembayaran Android') {
          formModal('Konfirmasi pembayaran visit', `<div class="form-field full"><label>Kontak pembeli</label><input value="${esc(booking.memberName || transaction.member)} · ${esc(booking.memberPhone || '')}" disabled /></div><div class="form-field full"><label>Kelas</label><input value="${esc(booking.className || transaction.description)} · ${money(transaction.amount)}" disabled /></div>${selectField('Metode pembayaran yang diterima','method',['Tunai','Transfer Bank','QRIS','Kartu Kredit'])}`, values => {
            transaction.status = 'Lunas';
            transaction.method = values.method;
            transaction.date = todayISO();
            booking.status = 'Terdaftar';
            showToast(`Pembayaran ${transaction.id} diterima melalui ${values.method}; booking ${booking.memberName} terdaftar.`);
          });
          return;
        }
        transaction.status = 'Lunas';
        transaction.date = todayISO();
        booking.status = 'Terdaftar';
        renderWithActionToast(`Pembayaran diterima; ${booking.memberName} terdaftar di kelas.`);
        return;
      }
      if (transaction?.leadId) {
        const lead = db.leads.find(item => item.id === transaction.leadId);
        if (transaction.status !== 'Menunggu' || !lead) { showToast('Transaksi lead tidak ditemukan atau sudah diproses.'); return; }
        transaction.status = 'Lunas';
        transaction.date = todayISO();
        if (transaction.purchaseType === 'Membership' || (!transaction.purchaseType && transaction.membershipKind)) {
          const member = convertPaidLeadToMember(lead, transaction);
          if (!member) { transaction.status = 'Menunggu'; showToast('Paket membership tidak valid; anggota belum dibuat.'); return; }
          renderWithActionToast(`Pembayaran diterima; transaksi ${transaction.id} dicatat dan ${lead.name} menjadi anggota ${member.id}.`);
        } else {
          lead.status = 'Baru';
          renderWithActionToast(`Pembayaran diterima; transaksi ${transaction.id} dicatat. Lead belum menjadi anggota karena pembelian bukan membership.`);
        }
        return;
      }
    }
    if (action === 'class-detail') {
      const item = db.classes.find(candidate => classKey(candidate) === id);
      if (!item) { showToast('Detail kelas tidak ditemukan.'); return; }
      if (!branchMatches(item.branch)) { showToast('Kelas ini berada di luar cabang aktif atau akses Anda.'); return; }
      item.booked = classBookedCount(item);
      const remaining = Math.max(0, Number(item.capacity || 0) - Number(item.booked || 0));
      const categoryClass = item.category === 'YOGA' ? 'yoga' : item.category === 'CARDIO' ? 'cardio' : item.category === 'PILATES' ? 'pilates' : '';
      const visitPrice = Number(item.visitPrice || 0);
      modal('Detail kelas', `<div class="class-detail-hero ${categoryClass}"><span>${esc(item.category)}</span><h3>${esc(item.name)}</h3><p>${esc(item.branch)}</p></div><div class="class-detail-grid"><div><small>TANGGAL</small><strong>${dateFmt(item.date)}</strong></div><div><small>WAKTU</small><strong>${esc(item.time)}</strong></div><div><small>INSTRUKTUR</small><strong>${esc(item.trainer)}</strong></div><div><small>KAPASITAS</small><strong>${Number(item.booked || 0)} / ${Number(item.capacity || 0)} peserta</strong></div><div><small>SISA TEMPAT</small><strong>${remaining} peserta</strong></div><div><small>VISIT NON-MEMBER</small><strong>${visitPrice > 0 ? money(visitPrice) : 'Belum dijual'}</strong></div></div><div class="modal-actions"><button class="button" data-action="view-class-bookings" data-id="${esc(classKey(item))}">Lihat peserta</button><button class="button button-primary" data-action="add-class-booking" data-id="${esc(classKey(item))}" ${!isPtScheduleBeforeStart(item) || remaining <= 0 ? 'disabled' : ''}>Booking All In</button><button class="button" data-action="sell-class-visit" data-id="${esc(classKey(item))}" ${!isPtScheduleBeforeStart(item) || remaining <= 0 || visitPrice <= 0 ? 'disabled' : ''}>Beli visit</button><button class="button button-danger" data-action="delete-class" data-id="${esc(classKey(item))}">Hapus</button><button class="button" data-action="edit-class" data-id="${esc(classKey(item))}">Ubah</button><button class="button" data-action="close-modal">Tutup</button></div>`);
      return;
    }
    if (action === 'view-class-bookings') {
      const item = db.classes.find(candidate => classKey(candidate) === id);
      if (!item || !branchMatches(item.branch)) { showToast('Jadwal kelas tidak ditemukan pada cabang aktif atau akses Anda.'); return; }
      db.classBookings ||= [];
      const booked = classBookedCount(item);
      const registrations = db.classBookings.filter(booking => booking.classId === item.id).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      const rows = registrations.map(booking => {
        const member = db.members.find(candidate => candidate.id === booking.memberId);
        const bookingStatus = booking.status === 'Dibatalkan' ? '<span class="badge badge-cancelled">Dibatalkan</span>' : booking.status === 'Menunggu Pembayaran' ? '<span class="badge badge-pending">Menunggu pembayaran</span>' : '<span class="badge badge-active">Terdaftar</span>';
        return `<tr><td><strong>${esc(member?.name || booking.memberName || 'Anggota tidak ditemukan')}</strong><small style="display:block;color:#92978e;margin-top:3px">${esc(member?.id || booking.memberPhone || booking.memberId || 'Non-member')}</small></td><td>${dateFmt(booking.createdAt || todayISO())}</td><td>${bookingStatus}</td></tr>`;
      }).join('') || '<tr><td colspan="3"><div class="empty-state">Belum ada peserta yang didaftarkan melalui aplikasi.</div></td></tr>';
      const registeredCount = registrations.filter(booking => booking.status === 'Terdaftar').length;
      const waitingCount = registrations.filter(booking => booking.status === 'Menunggu Pembayaran').length;
      modal('Peserta kelas', `<div class="class-detail-hero"><span>${esc(item.category)}</span><h3>${esc(item.name)}</h3><p>${dateFmt(item.date)} · ${esc(item.time)} · ${esc(item.branch)}</p></div><p class="form-hint">Total peserta / reservasi: ${booked} / ${Number(item.capacity || 0)}. Booking terdaftar: ${registeredCount}; menunggu pembayaran: ${waitingCount}.</p><div class="table-wrap"><table><thead><tr><th>ANGGOTA</th><th>TANGGAL DAFTAR</th><th>STATUS</th></tr></thead><tbody>${rows}</tbody></table></div><div class="modal-actions"><button class="button" data-action="close-modal">Tutup</button></div>`);
      return;
    }
    if (action === 'edit-class') {
      const item = db.classes.find(candidate => classKey(candidate) === id);
      if (!item || !branchMatches(item.branch)) { showToast('Kelas tidak ditemukan pada cabang aktif atau akses Anda.'); return; }
      openClassForm(item);
      return;
    }
    if (action === 'delete-class') {
      const item = db.classes.find(candidate => classKey(candidate) === id);
      if (!item || !branchMatches(item.branch)) { showToast('Kelas tidak ditemukan pada cabang aktif atau akses Anda.'); return; }
      if ((db.classBookings || []).some(booking => booking.classId === item.id && booking.status !== 'Dibatalkan')) { showToast('Batalkan booking peserta terlebih dahulu sebelum menghapus jadwal kelas.'); return; }
      if (!confirm(`Hapus jadwal ${item.name} pada ${dateFmt(item.date)} pukul ${item.time}?`)) return;
      db.classes = db.classes.filter(candidate => candidate !== item);
      closeModal();
      renderWithActionToast(`Jadwal ${item.name} berhasil dihapus.`);
      return;
    }
    if (action === 'member-detail') {
      originalDoAction(action, id);
      const member = db.members.find(item => item.id === id);
      if (member) showPhotoEditor(member);
      return;
    }
    if (action === 'edit-member-package-access') {
      const member = db.members.find(item => item.id === id && branchMatches(item.branch));
      if (!member) { showToast('Anggota tidak ditemukan pada cabang aktif atau akses Anda.'); return; }
      openMemberPackageAccessForm(member);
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
    if (action === 'start-checkin-scan') { startQrScanner(); return; }
    if (action === 'stop-checkin-scan') { stopQrScanner(); return; }
    if (action === 'checkin-by-id') {
      const memberId = document.getElementById('checkinMemberId')?.value;
      const branch = document.getElementById('checkinBranch')?.value;
      if (recordMemberCheckin(memberId, branch, 'ID Manual')) document.getElementById('checkinMemberId')?.setAttribute('value', '');
      return;
    }
    if (action === 'manual-checkin') {
      stopQrScanner();
      const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      const initialBranch = branchOptions[0] || '';
      const members = db.members.filter(member => hasCurrentMembership(member) && branchOptions.some(branch => memberCanAccessClub(member, branch)));
      if (!members.length) { showToast('Tidak ada anggota aktif dengan akses ke club yang dipilih.'); return; }
      const branchField = `<div class="form-field"><label for="f-branch">Cabang</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option value="${esc(branch)}" ${branch === initialBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
      const memberField = `<div class="form-field"><label for="f-member">Pilih anggota</label><select id="f-member" name="member" required></select></div>`;
      formModal('Check-in manual', branchField + memberField + '<div class="checkin-preview" id="checkinPreview" aria-live="polite"></div>', values => {
        const member = members.find(item => item.id === values.member && hasCurrentMembership(item) && memberCanAccessClub(item, values.branch) && permittedBranches().includes(values.branch));
        if (!member) { showToast('Anggota tidak memiliki akses ke club yang dipilih.'); return; }
        if (db.checkins.some(item => item.id === member.id && item.branch === values.branch && (item.date || todayISO()) === todayISO())) { showToast(`${member.name} sudah check-in hari ini di ${values.branch}.`); return; }
        db.checkins.unshift({ member: member.name, id: member.id, time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }), date: todayISO(), branch: values.branch, method: 'Manual', status: 'Valid' });
        showToast(`Check-in ${member.name} berhasil dicatat di ${values.branch}.`);
      });
      const form = document.getElementById('dataForm');
      const select = form.querySelector('[name="member"]');
      const branchSelect = form.querySelector('[name="branch"]');
      const preview = document.getElementById('checkinPreview');
      const updateMembers = () => {
        const matches = members.filter(member => memberCanAccessClub(member, branchSelect.value));
        const previous = select.value;
        select.innerHTML = `<option value="">${matches.length ? 'Pilih anggota' : 'Tidak ada anggota yang punya akses ke club ini'}</option>${matches.map(member => `<option value="${esc(member.id)}">${esc(member.name)} · ${esc(member.id)}</option>`).join('')}`;
        if (matches.some(member => member.id === previous)) select.value = previous;
      };
      const updatePreview = () => {
        const member = members.find(item => item.id === select.value);
        if (!member) { preview.innerHTML = '<span class="checkin-preview-empty">Pilih anggota untuk menampilkan foto profil.</span>'; return; }
        preview.innerHTML = `<span class="checkin-photo">${member.photoData ? `<img src="${member.photoData}" alt="Foto ${esc(member.name)}" />` : esc(idInitials(member.name))}</span><span><strong>${esc(member.name)}</strong><small>${esc(member.id)} · Akses club: ${esc(memberBranchAccessLabel(member))}</small></span>`;
      };
      branchSelect.addEventListener('change', () => { updateMembers(); updatePreview(); });
      select.addEventListener('change', updatePreview);
      updateMembers();
      updatePreview();
      return;
    }
    if (action === 'add-pt-schedule') {
      const members = scopedMembers();
      if (!members.length) { showToast('Tidak ada anggota di cabang aktif untuk dijadwalkan.'); return; }
      const branchOptions = activeBranch === 'Semua cabang' ? permittedBranches() : [activeBranch];
      const initialBranch = branchOptions[0] || '';
      const branchField = `<div class="form-field"><label for="f-branch">Cabang</label><select id="f-branch" name="branch" required>${branchOptions.map(branch => `<option value="${esc(branch)}" ${branch === initialBranch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></div>`;
      formModal('Jadwalkan sesi Personal Trainer', branchField + linkedSelect('Anggota','member',members,initialBranch,'Tidak ada anggota aktif pada cabang ini', member => `${member.name} · ${member.id}`) + linkedSelect('Personal Trainer','trainer',db.personalTrainers,initialBranch) + field('Tanggal','date',todayISO(),'date') + field('Waktu','time','08:00','time') + `<div class="form-field"><label for="f-sessions">Jumlah sesi</label><input id="f-sessions" name="sessions" type="number" min="1" max="99" step="1" value="1" required /><small>Contoh: 2 sesi dalam satu pertemuan.</small></div>`, values => {
        const memberId = String(values.member).split(' · ').pop();
        const member = db.members.find(item => item.id === memberId);
        const trainer = db.personalTrainers.find(item => item.id === values.trainer && item.branch === values.branch);
        if (!member || member.branch !== values.branch || !branchMatches(member.branch) || !trainer) { showToast('Pilih anggota dan Personal Trainer pada cabang yang sama.'); return; }
        const sessions = Number(values.sessions);
        if (!Number.isInteger(sessions) || sessions < 1 || sessions > 99) { showToast('Jumlah sesi harus berupa bilangan bulat antara 1 dan 99.'); return; }
        const allocations = reservePtBalances(member, values.date, sessions);
        if (!allocations) { showToast(`Saldo sesi PT ${member.name} tidak cukup untuk menjadwalkan ${sessions} sesi pada tanggal tersebut.`); return; }
        db.ptSchedules.unshift({ id: `PTJ-${Date.now()}`, memberId, ptBalanceId: allocations[0]?.id || '', ptBalanceAllocations: allocations, trainer: trainer.name, branch: member.branch, date: values.date, time: values.time, sessions, duration: 60, status: 'Terjadwal' });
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
      if (schedule.status === 'Dibatalkan') { showToast('Sesi PT ini sudah dibatalkan.'); return; }
      if (!branchMatches(schedule.branch)) { showToast('Jadwal ini berada di luar cabang aktif atau akses Anda.'); return; }
      const member = db.members.find(item => item.id === schedule.memberId);
      if (!member) { showToast('Data anggota pada jadwal ini tidak ditemukan.'); return; }
      const usedBatches = consumePtBalanceAllocations(member, schedule);
      if (!usedBatches) { showToast(`${member.name} tidak memiliki saldo PT yang cukup untuk mencatat ${ptScheduleSessions(schedule)} sesi.`); return; }
      schedule.status = 'Selesai';
      const sessions = ptScheduleSessions(schedule);
      const packageNames = [...new Set(usedBatches.map(batch => batch.packageName).filter(Boolean))];
      db.ptLogs.unshift({ id: `PTL-${Date.now()}`, scheduleId: schedule.id, memberId: member.id, member: member.name, trainer: schedule.trainer, branch: schedule.branch, date: todayISO(), time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), sessions, ptBalanceId: usedBatches[0]?.id || '', ptBalanceAllocations: usedBatches, ptPackageName: packageNames.join(', '), ptExpiresAt: usedBatches[0]?.expiresAt || null });
      renderWithActionToast(`${sessions} sesi PT dicatat${packageNames.length ? ` dari paket ${packageNames.join(', ')}` : ''}. Sisa sesi ${member.name}: ${member.ptSessionsLeft}.`);
      return;
    }
    if (action === 'cancel-pt-schedule') {
      const schedule = db.ptSchedules.find(item => item.id === id);
      if (!schedule || schedule.status === 'Selesai' || schedule.status === 'Dibatalkan') { showToast('Sesi PT ini sudah selesai atau dibatalkan.'); return; }
      if (!branchMatches(schedule.branch)) { showToast('Jadwal ini berada di luar cabang aktif atau akses Anda.'); return; }
      if (!isPtScheduleBeforeStart(schedule)) { showToast('Sesi PT hanya dapat dibatalkan sebelum waktu mulai.'); return; }
      if (!confirm(`Batalkan jadwal PT ${schedule.date} pukul ${schedule.time} untuk ${ptScheduleSessions(schedule)} sesi? Sesi yang ditahan akan tersedia kembali.`)) return;
      schedule.status = 'Dibatalkan';
      schedule.cancelledAt = todayISO();
      renderWithActionToast(`${ptScheduleSessions(schedule)} sesi PT dijadwalkan ulang dan saldo sesi tersedia kembali.`);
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
    if (action === 'add-class-booking' || action === 'book-class') {
      const item = db.classes.find(candidate => classKey(candidate) === id || candidate.name === id);
      if (!item) { showToast('Pilih jadwal kelas untuk membuat booking.'); return; }
      openClassBookingForm(classKey(item));
      return;
    }
    if (action === 'sell-class-visit') {
      openClassVisitForm(id);
      return;
    }
    if (action === 'cancel-class-booking') {
      db.classBookings ||= [];
      const booking = db.classBookings.find(candidate => candidate.id === id && branchMatches(candidate.branch));
      if (!booking || booking.status === 'Dibatalkan') { showToast('Booking tidak ditemukan atau sudah dibatalkan.'); return; }
      const item = db.classes.find(candidate => candidate.id === booking.classId);
      if (item && !branchMatches(item.branch)) { showToast('Jadwal ini berada di luar cabang aktif atau akses Anda.'); return; }
      if (item && !isPtScheduleBeforeStart(item)) { showToast('Booking hanya dapat dibatalkan sebelum kelas dimulai.'); return; }
      const transaction = db.transactions.find(candidate => candidate.id === booking.paymentTransactionId);
      if (booking.bookingType === 'Visit Kelas' && transaction?.status === 'Lunas') { showToast('Visit sudah lunas. Hubungi Finance untuk menangani perubahan pembayaran.'); return; }
      if (!confirm(`Batalkan booking ${booking.memberName || 'anggota'} untuk kelas ${item?.name || booking.className || ''}?`)) return;
      booking.status = 'Dibatalkan';
      booking.cancelledAt = todayISO();
      if (transaction?.status === 'Menunggu') { transaction.status = 'Dibatalkan'; transaction.cancelledAt = todayISO(); }
      if (item) item.booked = Math.max(0, Number(item.booked || 0) - 1);
      renderWithActionToast('Booking kelas dibatalkan; kapasitas peserta diperbarui.');
      return;
    }
    if (action === 'export') {
      const rows = currentPage === 'transactions' ? db.transactions : currentPage === 'classes' ? db.classes : currentPage === 'class-bookings' ? db.classBookings : currentPage === 'checkin' ? db.checkins : currentPage === 'pt' ? db.ptLogs : db.members;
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
      openClassForm();
      return;
    }
    return originalDoAction(action, id);
  };

  document.addEventListener('change', event => {
    if (event.target.id === 'checkinBranch') {
      const badge = document.getElementById('checkinBranchBadge');
      if (badge) badge.textContent = `${event.target.value} aktif`;
      const rows = [...document.querySelectorAll('#pageContent tr[data-checkin-branch]')];
      rows.forEach(row => { row.hidden = row.dataset.checkinBranch !== event.target.value; });
      const count = document.getElementById('todayCheckinCount');
      if (count) count.textContent = rows.filter(row => !row.hidden).length;
      if (checkinStream) stopQrScanner();
      return;
    }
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
        const photoData = canvas.toDataURL('image/jpeg', 0.8);
        const savePhoto = async () => {
          if (window.FORMA_API_MODE) {
            const response = await fetch('/api/member-photo', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ memberId: member.id, photoData }) });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || 'Foto gagal disimpan ke server.');
            member.photoData = result.url;
          } else member.photoData = photoData;
          persist();
          const preview = document.getElementById('memberPhotoPreview');
          if (preview) preview.innerHTML = `<img src="${member.photoData}" alt="Foto ${esc(member.name)}" />`;
          showToast('Foto anggota berhasil disimpan.');
        };
        savePhoto().catch(error => showToast(error.message || 'Foto gagal disimpan.'));
      };
      image.onerror = () => showToast('Foto tidak dapat dibaca. Pilih file gambar lain.');
      image.src = String(reader.result);
    };
    reader.onerror = () => showToast('Foto gagal diunggah. Coba kembali.');
    reader.readAsDataURL(input.files[0]);
  });

  document.addEventListener('submit', event => {
    if (event.target.id !== 'checkinIdForm') return;
    event.preventDefault();
    recordMemberCheckin(document.getElementById('checkinMemberId')?.value, document.getElementById('checkinBranch')?.value, 'ID Manual');
  });

  let serverRevision = 0;
  let serverSaveQueue = Promise.resolve();
  let serverSessionReady = false;
  async function loadServerState() {
    const response = await fetch('/api/state', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new Error('Data dari server tidak dapat dimuat.');
    const payload = await response.json();
    db = payload.state;
    db.users ||= [];
    db.classes ||= [];
    db.classBookings ||= [];
    const phoneFieldsRestored = window.normalizePhoneFields(db);
    const salesFlagsRestored = ensureSalesFlags();
    const contactsRestored = restoreConvertedContacts();
    const memberLineageRestored = ensureMemberContactLeadPairs();
    const classIdsRestored = ensureClassIds();
    serverRevision = Number(payload.revision || 0);
    serverSessionReady = true;
    const salesLineageRestored = ensureSalesLineage();
    if (phoneFieldsRestored || salesFlagsRestored || contactsRestored || memberLineageRestored || salesLineageRestored || classIdsRestored) await persist();
  }
  window.formaPersistState = state => {
    if (!window.FORMA_API_MODE || !serverSessionReady) return Promise.resolve();
    const snapshot = JSON.parse(JSON.stringify(state));
    serverSaveQueue = serverSaveQueue.catch(() => {}).then(async () => {
      try {
        const response = await fetch('/api/state', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: serverRevision, state: snapshot }) });
        if (response.status === 409) { serverSessionReady = false; showToast('Data berubah dari sesi lain. Muat ulang halaman sebelum menyimpan lagi.'); return; }
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          if (response.status === 401) { serverSessionReady = false; ['formaLoggedIn', 'formaUserId'].forEach(key => { localStorage.removeItem(key); sessionStorage.removeItem(key); }); location.hash = 'login'; }
          showToast(error.error || 'Data gagal disimpan ke database.');
          return;
        }
        const saved = await response.json();
        serverRevision = Number(saved.revision || serverRevision);
      } catch (error) { showToast('Server tidak dapat dijangkau. Perubahan terakhir belum tersimpan.'); }
    });
    return serverSaveQueue;
  };

  document.addEventListener('submit', async event => {
    if (event.target.id !== 'loginForm') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const values = Object.fromEntries(new FormData(event.target));
    const identifier = String(values.email || '').trim().toLowerCase();
    if (window.FORMA_API_MODE) {
      try {
        const response = await fetch('/api/auth/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password: String(values.password || ''), remember: values.remember === 'on' }) });
        if (!response.ok) throw new Error('ID pengguna/email atau kata sandi tidak sesuai, atau akun sedang nonaktif.');
        const auth = await response.json();
        await loadServerState();
        const storage = values.remember === 'on' ? localStorage : sessionStorage;
        const other = values.remember === 'on' ? sessionStorage : localStorage;
        storage.setItem('formaLoggedIn', 'true');
        storage.setItem('formaUserId', auth.user.id);
        other.removeItem('formaLoggedIn');
        other.removeItem('formaUserId');
        activeBranch = userBranchNames().length === 1 ? userBranchNames()[0] : 'Semua cabang';
        localStorage.setItem('formaActiveBranch', activeBranch);
        location.hash = 'dashboard';
        render();
      } catch (error) { showToast(error.message || 'Login ke server gagal.'); }
      return;
    }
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

  async function initializeServerSession() {
    try {
      const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('Sesi tidak aktif.');
      const auth = await response.json();
      await loadServerState();
      const storage = localStorage.getItem('formaLoggedIn') === 'true' ? localStorage : sessionStorage;
      storage.setItem('formaLoggedIn', 'true');
      storage.setItem('formaUserId', auth.user.id);
      activeBranch = userBranchNames().length === 1 ? userBranchNames()[0] : (localStorage.getItem('formaActiveBranch') || 'Semua cabang');
      if (activeBranch !== 'Semua cabang' && !userBranchNames().includes(activeBranch)) activeBranch = 'Semua cabang';
      localStorage.setItem('formaActiveBranch', activeBranch);
      render();
    } catch (error) {
      serverSessionReady = false;
      ['formaLoggedIn', 'formaUserId'].forEach(key => { localStorage.removeItem(key); sessionStorage.removeItem(key); });
      if (location.hash !== '#login') location.hash = 'login';
      render();
    }
  }

  if (window.FORMA_API_MODE) initializeServerSession();
  else render();
})();
