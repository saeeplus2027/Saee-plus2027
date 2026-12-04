(() => {
  'use strict';
  const API = String(window.SAI_API_BASE || 'https://saee-plus-api.ligagym.workers.dev').replace(/\/$/, '');
  const TOKEN_KEY = 'saee-auth-token-v1';
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  let button;

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  }
  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', 'Bearer ' + token());
    if (options.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(API + path, { ...options, headers, credentials: 'include', cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'تعذر تفعيل الإشعارات.');
    return data;
  }
  function setLabel(text, disabled = false) {
    if (!button) return;
    button.textContent = text;
    button.disabled = disabled;
  }
  function createButton() {
    if (button || !document.body) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'saee-push-enable';
    button.textContent = 'تفعيل إشعارات الهاتف';
    button.setAttribute('aria-label', 'تفعيل إشعارات الهاتف');
    button.style.cssText = 'position:static;z-index:99999;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;margin-inline-start:8px;border:0;border-radius:999px;padding:9px 12px;background:#075550;color:#fff;font:600 13px sans-serif;box-shadow:0 3px 12px #0002;cursor:pointer;vertical-align:middle;';
    button.addEventListener('click', enablePush);
    const notificationWrap = document.querySelector('.saee-notification-wrap');
    const bell = notificationWrap && notificationWrap.querySelector('.saee-notification-bell');
    if (notificationWrap && bell) {
      notificationWrap.style.display = 'inline-flex';
      notificationWrap.style.alignItems = 'center';
      notificationWrap.style.gap = '6px';
      bell.insertAdjacentElement('afterend', button);
    } else {
      const headerActions = document.querySelector('header .header-actions');
      if (headerActions) headerActions.appendChild(button);
      else document.body.appendChild(button);
    }
  }
  async function enablePush() {
    if (!token()) { setLabel('سجّل الدخول أولاً'); return; }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setLabel('الإشعارات غير مدعومة بهذا المتصفح'); return;
    }
    if (isIOS && !isStandalone) {
      setLabel('أضف الموقع للشاشة الرئيسية أولاً');
      alert('على iPhone: افتح الموقع من Safari، ثم مشاركة ← إضافة إلى الشاشة الرئيسية، وافتحه من الأيقونة وفعّل الإشعارات.');
      return;
    }
    try {
      setLabel('جارٍ التفعيل…', true);
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('لم تسمح بإرسال الإشعارات. يمكنك تفعيلها من إعدادات المتصفح.');
      const registration = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
      const keyData = await api('/api/push/public-key');
      const applicationServerKey = Uint8Array.from(atob(keyData.publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - keyData.publicKey.length % 4) % 4)), c => c.charCodeAt(0));
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      await api('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: subscription.toJSON() }) });
      setLabel('✓ إشعارات الهاتف مفعّلة');
    } catch (error) {
      setLabel('🔔 إعادة تفعيل الإشعارات');
      alert(error.message || 'تعذر تفعيل الإشعارات.');
    } finally {
      if (button) button.disabled = false;
    }
  }
  async function init() {
    if (!token()) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    createButton();
    try {
      const registration = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await api('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: subscription.toJSON() }) });
        setLabel('✓ إشعارات الهاتف مفعّلة');
      }
    } catch (_) { /* Keep the button available for a manual retry. */ }
  }
  window.addEventListener('load', () => {
    init();
    // The login module may restore its token just after the page load event.
    let attempts = 0;
    const timer = setInterval(() => {
      if (token()) { clearInterval(timer); init(); }
      if (++attempts >= 20) clearInterval(timer);
    }, 1000);
  });
  window.addEventListener('storage', event => { if (event.key === TOKEN_KEY && event.newValue) init(); });
  window.addEventListener('sai-account-changed', init);
})();
