/* Saee Plus - Training courses admin interface.
   The API lives in cloudflare/worker.js. Keep this file browser-side only. */
(() => {
  'use strict';
  const API = String(window.SAI_API_BASE || 'https://saee-plus-api.ligagym.workers.dev').replace(/\/$/, '');
  const el = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[ch]));
  const money = value => `${Number(value || 0).toLocaleString('ar-JO')} د.أ`;
  const date = value => value ? esc(value) : '—';
  let cache = { courses: [], registrations: [], phone: '' };

  async function request(path, options = {}) {
    const headers = window.SiteStore?.authHeaders
      ? SiteStore.authHeaders({ 'Content-Type': 'application/json', ...(options.headers || {}) })
      : new Headers({ 'Content-Type': 'application/json', ...(options.headers || {}) });
    const response = await fetch(API + path, {
      ...options, headers, credentials: 'include', cache: 'no-store'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || `تعذر تنفيذ الطلب (${response.status}).`);
    return data;
  }
  function notice(message, bad = false) {
    const box = el('training-admin-message');
    if (box) {
      box.textContent = message;
      box.className = `admin-notice ${bad ? 'is-error' : 'is-success'}`;
      box.hidden = false;
    } else if (typeof window.toast === 'function') window.toast(message);
  }
  function statusLabel(status) {
    return status === 'approved' ? 'مقبول' : status === 'rejected' ? 'مرفوض' : 'قيد المراجعة';
  }
  function renderCourses() {
    const target = el('training-admin-courses');
    if (!target) return;
    if (!cache.courses.length) {
      target.innerHTML = '<div class="admin-panel"><p>لا توجد دورات مضافة حتى الآن.</p></div>';
      return;
    }
    target.innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>
      <th>اسم الدورة</th><th>السعر</th><th>المكان</th><th>من</th><th>إلى</th><th>طلبات التسجيل</th><th>إجراء</th>
      </tr></thead><tbody>${cache.courses.map(c => `<tr>
      <td><strong>${esc(c.title)}</strong><br><small>${esc(c.description || '')}</small></td>
      <td>${money(c.price)}</td><td>${esc(c.location)}</td><td>${date(c.start_date)}</td><td>${date(c.end_date)}</td>
      <td>${Number(c.registrations || 0)}</td>
      <td><button class="button light" type="button" data-delete-course="${esc(c.id)}">حذف</button></td>
      </tr>`).join('')}</tbody></table></div>`;
    target.querySelectorAll('[data-delete-course]').forEach(button => button.addEventListener('click', async () => {
      if (!confirm('هل أنت متأكد من حذف الدورة؟ سيتم حذف طلبات التسجيل المرتبطة بها وإرجاع النقاط المصروفة إن وجدت.')) return;
      button.disabled = true;
      try { await request('/api/training/course/' + encodeURIComponent(button.dataset.deleteCourse), { method: 'DELETE' }); notice('تم حذف الدورة.'); await load(); }
      catch (e) { notice(e.message, true); button.disabled = false; }
    }));
  }
  function renderRegistrations() {
    const target = el('training-admin-registrations');
    if (!target) return;
    if (!cache.registrations.length) {
      target.innerHTML = '<div class="admin-panel"><p>لا توجد طلبات اشتراك حتى الآن.</p></div>';
      return;
    }
    target.innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>
      <th>الطالب</th><th>الدورة</th><th>البريد الإلكتروني</th><th>طريقة الدفع</th><th>الحالة</th><th>الحضور</th><th>إجراءات</th>
      </tr></thead><tbody>${cache.registrations.map(r => `<tr>
      <td>${esc(r.name || '—')}</td><td>${esc(r.title || '—')}</td><td>${esc(r.email || '—')}</td>
      <td>${({cash:'نقداً',free:'مجاني',discount:'خصم بالنقاط',points:'كامل بالنقاط'})[r.payment_method] || esc(r.payment_method)}</td>
      <td>${statusLabel(r.status)}</td><td>${r.attendance === 'present' ? 'حاضر' : r.attendance === 'absent' ? 'غائب' : 'غير محدد'}</td>
      <td class="admin-actions">
        ${r.status === 'pending' ? `<button class="button" data-review="${esc(r.id)}" data-status="approved">قبول</button><button class="button light" data-review="${esc(r.id)}" data-status="rejected">رفض</button>` : ''}
        ${r.status === 'approved' ? `<button class="button light" data-attendance="${esc(r.id)}" data-value="present">حاضر (+10)</button><button class="button light" data-attendance="${esc(r.id)}" data-value="absent">غائب</button>` : ''}
      </td></tr>`).join('')}</tbody></table></div>`;
    target.querySelectorAll('[data-review]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await request('/api/training/review', { method: 'POST', body: JSON.stringify({ registrationId: button.dataset.review, status: button.dataset.status }) }); notice('تم تحديث حالة طلب الاشتراك.'); await load(); }
      catch (e) { notice(e.message, true); button.disabled = false; }
    }));
    target.querySelectorAll('[data-attendance]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await request('/api/training/attendance', { method: 'POST', body: JSON.stringify({ registrationId: button.dataset.attendance, attendance: button.dataset.value }) }); notice('تم تحديث الحضور والنقاط.'); await load(); }
      catch (e) { notice(e.message, true); button.disabled = false; }
    }));
  }
  async function load() {
    const content = el('admin-content');
    if (!content) return;
    try {
      const [adminData, contactData] = await Promise.all([
        request('/api/training/admin'),
        request('/api/training/contact')
      ]);
      cache.courses = Array.isArray(adminData.courses) ? adminData.courses : [];
      cache.registrations = Array.isArray(adminData.registrations) ? adminData.registrations : [];
      cache.phone = contactData.phone || '';
      renderCourses();
      renderRegistrations();
      const phone = el('training-contact-phone');
      if (phone) phone.value = cache.phone;
      const summary = el('training-admin-summary');
      if (summary) summary.innerHTML = `<div class="admin-stat"><strong>${cache.courses.length}</strong><span>دورة تدريبية</span></div><div class="admin-stat"><strong>${cache.registrations.length}</strong><span>طلب اشتراك</span></div><div class="admin-stat"><strong>${cache.registrations.filter(r => r.status === 'pending').length}</strong><span>طلب بانتظار المراجعة</span></div>`;
    } catch (e) {
      notice(e.message || 'تعذر تحميل الدورات التدريبية. تحقق من اتصال الخادم وصلاحية الإدارة.', true);
    }
  }
  function mount() {
    const content = el('admin-content');
    if (!content) return;
    content.innerHTML = `
      <div id="training-admin-message" class="admin-notice" hidden></div>
      <div id="training-admin-summary" class="admin-stats"></div>
      <section class="admin-panel">
        <h2>إضافة دورة تدريبية</h2>
        <form id="training-course-form" class="admin-form">
          <label>اسم الدورة<input name="title" maxlength="160" required></label>
          <label>وصف الدورة<textarea name="description" rows="3" maxlength="5000"></textarea></label>
          <label>السعر بالدينار الأردني<input name="price" type="number" min="0" step="0.01" required></label>
          <label>المكان<input name="location" maxlength="200" required></label>
          <label>تاريخ البداية<input name="startDate" type="date" required></label>
          <label>تاريخ النهاية<input name="endDate" type="date" required></label>
          <label>نسبة الخصم بالنقاط (%)<input name="discountPercent" type="number" min="1" max="100" value="50"></label>
          <label>النقاط المطلوبة للخصم<input name="discountPoints" type="number" min="0" value="0"></label>
          <label>النقاط المطلوبة للدفع الكامل<input name="fullPoints" type="number" min="0" value="0"></label>
          <div class="admin-actions"><button class="button" type="submit">إضافة الدورة</button></div>
        </form>
      </section>
      <section class="admin-panel"><h2>رقم التواصل للاستفسار والاشتراك</h2>
        <form id="training-contact-form" class="admin-form">
          <label>رقم الهاتف<input id="training-contact-phone" name="phone" type="tel" maxlength="40" placeholder="07xxxxxxxx"></label>
          <div class="admin-actions"><button class="button" type="submit">حفظ رقم التواصل</button></div>
        </form>
      </section>
      <section class="admin-panel"><h2>الدورات المضافة</h2><div id="training-admin-courses"><p>جاري التحميل…</p></div></section>
      <section class="admin-panel"><h2>طلبات الاشتراك والحضور</h2><div id="training-admin-registrations"><p>جاري التحميل…</p></div></section>`;
    el('training-course-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget, button = form.querySelector('[type="submit"]');
      const data = Object.fromEntries(new FormData(form).entries());
      ['price','discountPercent','discountPoints','fullPoints'].forEach(k => data[k] = Number(data[k] || 0));
      button.disabled = true;
      try { const result = await request('/api/training/course', { method: 'POST', body: JSON.stringify(data) }); notice(result.message || 'تمت إضافة الدورة بنجاح.'); form.reset(); form.elements.discountPercent.value = 50; form.elements.discountPoints.value = 0; form.elements.fullPoints.value = 0; await load(); }
      catch (e) { notice(e.message, true); }
      finally { button.disabled = false; }
    });
    el('training-contact-form').addEventListener('submit', async event => {
      event.preventDefault();
      const button = event.currentTarget.querySelector('[type="submit"]');
      const phone = el('training-contact-phone').value.trim();
      try { const result = await request('/api/training/contact', { method: 'POST', body: JSON.stringify({ phone }) }); notice(result.message || 'تم حفظ رقم التواصل.'); }
      catch (e) { notice(e.message, true); }
      finally { if (button) button.disabled = false; }
    });
    load();
  }
  window.renderAdminTraining = mount;
})();
