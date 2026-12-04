/* Saee Plus in-app notifications: delivered to signed-in accounts. */
(() => {
  const API = String(window.SAI_API_BASE || 'https://saee-plus-api.ligagym.workers.dev').replace(/\/$/, '');
  const header = document.querySelector('header .header-actions');
  if (!header) return;
  const wrap = document.createElement('div');
  wrap.className = 'saee-notification-wrap';
  wrap.innerHTML = `<button type="button" class="saee-notification-bell" aria-label="الإشعارات" aria-expanded="false">🔔<span class="saee-notification-count" hidden>0</span></button><section class="saee-notification-panel" hidden aria-label="الإشعارات"><div class="saee-notification-heading"><strong>إشعارات سعي بلس</strong><button type="button" class="saee-notification-close" aria-label="إغلاق">×</button></div><div class="saee-notification-list"><p class="saee-notification-empty">سجّل الدخول لمتابعة إشعاراتك.</p></div></section>`;
  header.insertBefore(wrap, header.firstChild);
  const bell = wrap.querySelector('button.saee-notification-bell');
  const panel = wrap.querySelector('.saee-notification-panel');
  const list = wrap.querySelector('.saee-notification-list');
  const count = wrap.querySelector('.saee-notification-count');
  const authHeaders = () => window.SiteStore?.authHeaders ? window.SiteStore.authHeaders({'Accept':'application/json'}) : {'Accept':'application/json'};
  const signedIn = () => !!window.SAI_CURRENT_USER;
  async function load() {
    if (!signedIn()) { list.innerHTML='<p class="saee-notification-empty">سجّل الدخول لمتابعة إشعاراتك.</p>'; count.hidden=true; return; }
    try {
      const response = await fetch(API+'/api/notifications',{credentials:'include',cache:'no-store',headers:authHeaders()});
      if (!response.ok) throw new Error('notifications unavailable');
      const data = await response.json(); const rows = Array.isArray(data.notifications)?data.notifications:[];
      const unread = rows.filter(x=>!x.is_read).length; count.textContent=unread>99?'99+':String(unread); count.hidden=!unread;
      list.innerHTML = rows.length ? rows.map(n=>`<a class="saee-notification-item ${n.is_read?'read':'unread'}" href="${safe(n.target_url||'#home')}" data-notification-id="${safe(n.id)}"><strong>${safe(n.title)}</strong><span>${safe(n.body)}</span><small>${new Date(Number(n.created_at)).toLocaleString('ar-JO')}</small></a>`).join('') : '<p class="saee-notification-empty">لا توجد إشعارات جديدة حالياً.</p>';
    } catch (_) { list.innerHTML='<p class="saee-notification-empty">تعذر تحميل الإشعارات. حاول مرة أخرى.</p>'; }
  }
  function safe(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  bell.addEventListener('click',()=>{const open=panel.hidden;panel.hidden=!open;bell.setAttribute('aria-expanded',String(open));if(open)load();});
  wrap.querySelector('.saee-notification-close').addEventListener('click',()=>{panel.hidden=true;bell.setAttribute('aria-expanded','false');});
  list.addEventListener('click',async e=>{const item=e.target.closest('[data-notification-id]');if(!item)return;try{await fetch(API+'/api/notifications',{method:'POST',credentials:'include',headers:{...Object.fromEntries(new Headers(authHeaders()).entries()),'Content-Type':'application/json'},body:JSON.stringify({id:item.dataset.notificationId})});}catch(_){} });
  window.addEventListener('sai-account-changed',load);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)load();});
  setInterval(()=>{if(!document.hidden&&signedIn())load();},60000);
  load();
})();
