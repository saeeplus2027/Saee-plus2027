let adminTab='dashboard',adminFilter='all',adminQuery='',textQuery='';
let adminCommunityContentProjects=[];
let adminCommunityContentRequest=0;
const vocationalApiUrl = path => `${String(window.SAI_API_BASE || 'https://saee-plus-api.ligagym.workers.dev').replace(/\/$/, '')}${path}`;
const vocationalFetch = (path, options = {}) => { const headers = SiteStore.authHeaders ? SiteStore.authHeaders(options.headers || {}) : new Headers(options.headers || {}); return fetch(vocationalApiUrl(path), { ...options, headers, credentials: 'include' }); };
const originalRender=render;
const serviceLabel=id=>SiteStore.state.services.find(s=>s[0]===id)?.[2]||id;
function syncContent(){services=SiteStore.state.services;base=SiteStore.state.items;places=SiteStore.state.places;descriptions=SiteStore.state.descriptions;titles=Object.fromEntries(services.map(s=>[s[0],s[2]]));items=[...base,...additions.filter(x=>!base.some(b=>b.id===x.id)),...(communityDisplayItems||[])];document.documentElement.style.setProperty('--green',SiteStore.state.theme.green);document.documentElement.style.setProperty('--cream',SiteStore.state.theme.cream);document.title=SiteStore.state.siteName+' | من جامعتك، إلى مجتمعك';}
render=function(){syncContent();route=location.hash.slice(1)||'home';if(SiteStore.remote&&!SiteStore.loaded){main.innerHTML='<div class="container intro"><h2>جاري تحميل الموقع…</h2><p>نحمّل أحدث محتوى محفوظ.</p></div>';return;}const isAdmin=route==='admin';document.body.classList.toggle('admin',isAdmin);if(isAdmin){stopVisual(false);renderAdmin();return;}originalRender();applyContent();visualBar();};
// Re-render after installing the admin-aware router; app.js renders before this file loads.
render();
window.addEventListener('sai-content-changed',()=>{syncContent();if(route!=='admin')render()});
async function storeChange(update){try{let next=SiteStore.clone(SiteStore.state);update(next);await SiteStore.save(next);toast(SiteStore.remote?'تم الحفظ والنشر على الموقع ✓':'تم حفظ التعديلات ✓');return true;}catch(e){toast(e.message);return false;}}
function goAdmin(tab='dashboard'){adminTab=tab;adminFilter='all';adminQuery='';if(location.hash==='#admin')renderAdmin();else location.hash='admin';}

const ADMIN_PASSWORD_HASH_KEY='saee-plus-admin-password-hash-v1';
const ADMIN_PASSWORD_SESSION_KEY='saee-plus-admin-unlocked-v1';
async function adminPasswordHash(value){
  const bytes=new TextEncoder().encode(value);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
function adminPasswordGate(){
  if(sessionStorage.getItem(ADMIN_PASSWORD_SESSION_KEY)==='yes')return true;
  const hasPassword=Boolean(localStorage.getItem(ADMIN_PASSWORD_HASH_KEY));
  main.innerHTML=`<section class="admin-password-screen"><form id="admin-password-form" class="admin-password-card"><div class="admin-password-icon">🔐</div><span class="kicker">سعي بلس · حماية الإدارة</span><h1>${hasPassword?'تسجيل الدخول إلى لوحة الإدارة':'إنشاء كلمة مرور الإدارة'}</h1><p>${hasPassword?'أدخل كلمة المرور التي أنشأتها لحماية لوحة الإدارة.':'هذه أول مرة تدخل فيها. أنشئ كلمة مرور خاصة بك، وستُطلب منك في المرات القادمة على هذا المتصفح.'}</p><label for="admin-password">${hasPassword?'كلمة المرور':'كلمة المرور الجديدة'}</label><input id="admin-password" name="password" type="password" minlength="8" autocomplete="${hasPassword?'current-password':'new-password'}" required placeholder="8 أحرف على الأقل"><label for="admin-password-confirm" ${hasPassword?'hidden':''}>تأكيد كلمة المرور</label><input id="admin-password-confirm" name="confirm" type="password" minlength="8" autocomplete="new-password" ${hasPassword?'hidden':''} placeholder="أعد كتابة كلمة المرور"><p id="admin-password-error" class="admin-password-error" role="alert"></p><button class="button" type="submit">${hasPassword?'دخول لوحة الإدارة':'حفظ كلمة المرور والمتابعة'}</button><a href="#home" class="admin-password-back">العودة إلى الموقع</a><small>مهم: كلمة المرور محفوظة في هذا المتصفح. لا تمسح بيانات الموقع من المتصفح حتى لا تفقد إعداد الحماية.</small></form></section>`;
  const form=document.getElementById('admin-password-form');
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const password=form.elements.password.value;
    const confirm=form.elements.confirm.value;
    const error=document.getElementById('admin-password-error');
    const button=form.querySelector('button[type="submit"]');
    if(password.length<8){error.textContent='استخدم كلمة مرور من 8 أحرف على الأقل.';return;}
    if(!hasPassword&&password!==confirm){error.textContent='كلمتا المرور غير متطابقتين.';return;}
    button.disabled=true;error.textContent='';
    try{
      const hash=await adminPasswordHash(password);
      if(hasPassword){
        if(hash!==localStorage.getItem(ADMIN_PASSWORD_HASH_KEY)){error.textContent='كلمة المرور غير صحيحة.';button.disabled=false;form.elements.password.value='';form.elements.password.focus();return;}
      }else{
        localStorage.setItem(ADMIN_PASSWORD_HASH_KEY,hash);
      }
      sessionStorage.setItem(ADMIN_PASSWORD_SESSION_KEY,'yes');
      renderAdmin();
    }catch(err){error.textContent='تعذر حفظ كلمة المرور. افتح الموقع عبر HTTPS وحاول مرة أخرى.';button.disabled=false;}
  });
  return false;
}
async function adminPasswordLogout(){try{await SiteStore.logoutAdmin();toast('تم تسجيل الخروج من الإدارة.');}catch(e){toast(e.message||'تعذر تسجيل الخروج.');}renderAdmin();}
function adminChangePassword(){
  const content=document.getElementById('admin-content');
  if(!content)return;
  content.innerHTML=`<div class="admin-panel admin-change-password"><span class="kicker">حماية الحساب</span><h2>تغيير كلمة مرور الإدارة</h2><p>تُحفظ كلمة المرور الجديدة على الخادم وتعمل على جميع الأجهزة. يجب أن تكون بين 12 و128 حرفًا.</p><form id="admin-change-password-form" class="admin-form"><label>كلمة المرور الحالية<input name="current" type="password" autocomplete="current-password" required></label><label>كلمة المرور الجديدة<input name="next" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>تأكيد كلمة المرور الجديدة<input name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><p id="admin-change-password-error" class="admin-password-error" role="alert"></p><div class="admin-actions"><button class="button" type="submit">حفظ كلمة المرور الجديدة</button><button class="button light" type="button" onclick="renderAdmin()">إلغاء</button></div></form></div>`;
  const form=document.getElementById('admin-change-password-form');
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const current=form.elements.current.value,next=form.elements.next.value,confirm=form.elements.confirm.value;
    const error=document.getElementById('admin-change-password-error'),button=form.querySelector('button[type="submit"]');
    error.textContent='';
    if(next.length<12||next.length>128){error.textContent='كلمة المرور الجديدة يجب أن تكون بين 12 و128 حرفًا.';return;}
    if(next!==confirm){error.textContent='تأكيد كلمة المرور غير مطابق.';return;}
    button.disabled=true;
    try{
      const base=String(window.SAI_API_BASE||'https://saee-plus-api.ligagym.workers.dev').replace(/\/$/,'');
      const headers=SiteStore.authHeaders({'Content-Type':'application/json','Accept':'application/json'});
      const response=await fetch(base+'/api/admin-change-password',{method:'POST',credentials:'include',cache:'no-store',headers,body:JSON.stringify({currentPassword:current,newPassword:next})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(data.error||'تعذر تغيير كلمة المرور.');
      await SiteStore.logoutAdmin();
      toast(data.message||'تم تغيير كلمة المرور. سجّل الدخول مجددًا.');
      renderAdmin();
    }catch(err){error.textContent=err.message||'تعذر تغيير كلمة المرور.';button.disabled=false;}
  });
}

function renderAdmin(){if(SiteStore.remote&&!SiteStore.canEdit){main.innerHTML=`<section class="admin-password-screen"><form id="admin-server-login-form" class="admin-password-card"><div class="admin-password-icon">🔐</div><span class="kicker">سعي بلس · صلاحية المالك</span><h1>تسجيل دخول الإدارة</h1><p>أدخل كلمة مرور الإدارة المعتمدة على الخادم لتفعيل صلاحية الحفظ والنشر. كلمة مرور حماية هذه الصفحة وحدها لا تمنح صلاحية التعديل.</p><label for="admin-server-password">كلمة مرور الإدارة</label><input id="admin-server-password" name="password" type="password" autocomplete="current-password" required placeholder="أدخل كلمة مرور الإدارة"><p id="admin-server-login-error" class="admin-password-error" role="alert"></p><button class="button" type="submit">تسجيل الدخول وتفعيل التعديل</button><a href="#home" class="admin-password-back">العودة إلى الموقع</a></form></section>`;const form=document.getElementById('admin-server-login-form');form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button[type="submit"]');const error=document.getElementById('admin-server-login-error');button.disabled=true;error.textContent='';try{await SiteStore.loginAdmin(form.elements.password.value);renderAdmin();}catch(err){error.textContent=err.message||'تعذر تسجيل الدخول إلى الإدارة.';button.disabled=false;form.elements.password.focus();}});return;}const nav=[['dashboard','leaf','نظرة عامة'],['training','grad','الدورات التدريبية'],['items','book','إدارة المحتوى'],['services','store','الأقسام والخدمات'],['places','pin','أماكن الخريطة'],['opportunities','grad','فرص سعي'],['ratings','check','تقييمات الموقع'],['englishLevels','grad','نتائج اللغة الإنجليزية'],['vocational','users','مراجعة مشاريع مهنتي إبداعي'],['texts','grad','نصوص الموقع'],['about','leaf','من نحن'],['team','users','أعضاء سعي'],['chatbot','bulb','المساعد سعي'],['settings','bulb','الهوية والإعدادات'],['backup','check','التصدير والنسخ الاحتياطي']];main.innerHTML=`<div class="admin-shell"><aside class="admin-sidebar"><div class="admin-logo">${escapeHtml(SiteStore.state.siteName)}<small>مساحة إدارة الموقع</small></div><div class="admin-nav">${nav.map(([id,ico,label])=>`<button data-admin-tab="${id}" class="${adminTab===id?'selected':''}" onclick="goAdmin('${id}')">${icon(ico)} ${label}</button>`).join('')}</div><a href="#home">↗ العودة إلى الموقع</a><button class="admin-password-logout" onclick="adminChangePassword()">🔑 تغيير كلمة المرور</button><button class="admin-password-logout" onclick="adminPasswordLogout()">🔒 قفل لوحة الإدارة</button></aside><section class="admin-main"><div class="admin-top"><div><span class="kicker">أهلًا بك في لوحة التحكم</span><h1>${nav.find(n=>n[0]===adminTab)?.[2]||'إدارة الموقع'}</h1><p>محتواك، بطريقتك. أضف وعدّل واحذف من مكان واحد.</p></div><span class="admin-status">${SiteStore.remote?"● حفظ مباشر ومتزامن":"● محرر ملفات محلي"}</span></div><div id="admin-content"></div></section></div>`;const fn={dashboard:adminDashboard,items:adminItems,services:adminServices,places:adminPlaces,opportunities:adminOpportunities,training:()=>{if(window.renderAdminTraining)window.renderAdminTraining();else document.getElementById('admin-content').innerHTML='<p>تعذر تحميل إدارة الدورات. حدّث الصفحة.</p>';},ratings:adminRatings,englishLevels:adminEnglishLevels,communityProjects:adminCommunityProjects,vocational:adminVocational,texts:adminTexts,about:adminAbout,team:adminTeam,chatbot:adminChatbot,settings:adminSettings,backup:adminBackup}[adminTab]||adminDashboard;fn();}
function adminDashboard(){const d=SiteStore.state;document.getElementById('admin-content').innerHTML=`<div class="admin-notice">${SiteStore.remote?"تعديلاتك تُحفظ مركزيًا وتظهر على الموقع تلقائيًا بعد الحفظ، بما في ذلك النصوص والصور والإضافات والحذف. انتظر رسالة تأكيد الحفظ قبل مغادرة الصفحة.":"هذه لوحة تحرير محلية. صدّر نسخة محدثة لنشر التغييرات."}</div><div class="admin-stats"><div class="admin-stat"><strong>${d.items.length}</strong><span>عنصر محتوى</span></div><div class="admin-stat"><strong>${d.services.length}</strong><span>قسم وخدمة</span></div><div class="admin-stat"><strong>${d.places.length}</strong><span>مكان في الخريطة</span></div></div><div class="admin-panel"><h2>ماذا تريد أن تغيّر اليوم؟</h2><p>ابدأ بإضافة محتوى جديد، أو حرّر النصوص والصور في واجهة الموقع نفسها.</p><div class="admin-actions"><button class="button" onclick="editItem()">+ إضافة محتوى</button><button class="button light" onclick="startVisual()">تعديل مباشر على الموقع ↖</button><button class="button light" onclick="exportWebsite(this)">تحميل الموقع بعد التعديل ↓</button></div></div><div class="admin-tips"><div class="admin-panel"><span class="kicker">من فكرة إلى محتوى</span><h3>كل الأقسام تحت إدارتك</h3><p>خصومات، كتب، خبراء، منتجات ومشاريع. عدّل التفاصيل والتصنيفات والأسعار والصور وبيانات التواصل.</p><button class="text-btn" onclick="goAdmin('items')">إدارة المحتوى ←</button></div><div class="admin-panel"><span class="kicker">تصميم يعكس هويتك</span><h3>اسم الموقع، صوره وألوانه</h3><p>حدّث الهوية والنصوص وأظهر أو أخفِ مساحات الصفحة الرئيسية، واحتفظ بنسخة احتياطية من عملك.</p><button class="text-btn" onclick="goAdmin('settings')">إعدادات الموقع ←</button></div></div>`;}
function adminItems(){
  document.getElementById('admin-content').innerHTML=`
    <div class="admin-panel">
      <div class="admin-toolbar">
        <div class="admin-actions">
          <select aria-label="تصفية حسب القسم" onchange="adminFilter=this.value;adminItemsRows()"><option value="all">كل الأقسام</option>${SiteStore.state.services.filter(s=>s[0]!=='map').map(s=>`<option value="${s[0]}" ${adminFilter===s[0]||adminFilter===s[2]?'selected':''}>${escapeHtml(s[2])}</option>`).join('')}</select>
          <input aria-label="بحث المحتوى" placeholder="ابحث بعنوان أو تصنيف..." value="${escapeHtml(adminQuery)}" oninput="adminQuery=this.value;adminItemsRows()">
        </div>
        <button class="button small" onclick="editItem()">+ إضافة محتوى</button>
      </div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>العنصر</th><th>القسم</th><th>التصنيف</th><th>الإجراءات</th></tr></thead><tbody id="admin-rows"></tbody></table></div>
    </div>
    <div class="admin-notice">المشاريع التي يضيفها المستخدمون تظهر هنا في نهاية إدارة المحتوى، بعد المحتوى الذي أضافته الإدارة. المشروع الجديد يبقى بانتظار المراجعة حتى تقبله أو ترفضه.</div>
    <div class="admin-panel" id="admin-community-content-panel">
      <div class="admin-toolbar">
        <div><h2>مشاريع المستخدمين — آخر المحتوى</h2><p class="admin-help">تُضاف المشاريع الجديدة في نهاية القائمة. يمكنك تعديلها أو قبولها ونشرها أو رفضها.</p></div>
        <button type="button" class="button small" onclick="loadCommunityProjectsIntoItems()">تحديث المشاريع</button>
      </div>
      <div id="admin-community-content-status" class="admin-help">جاري تحميل مشاريع المستخدمين...</div>
      <div class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th>المشروع والتفاصيل</th><th>صاحب المشروع</th><th>التصنيف والنشر</th><th>الحالة</th><th>الإجراءات</th></tr></thead>
        <tbody id="admin-community-content-rows"><tr><td colspan="5">جاري التحميل...</td></tr></tbody>
      </table></div>
    </div>`;
  adminItemsRows();
  loadCommunityProjectsIntoItems();
}
async function loadCommunityProjectsIntoItems(){
  const requestId=++adminCommunityContentRequest;
  const host=document.getElementById('admin-community-content-rows');
  const status=document.getElementById('admin-community-content-status');
  if(!host||!status)return;
  status.textContent='جاري تحميل مشاريع المستخدمين...';
  try{
    const response=await vocationalFetch('/api/community-projects?admin=1',{method:'GET',cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||'تعذر تحميل مشاريع المستخدمين.');
    if(requestId!==adminCommunityContentRequest||!document.getElementById('admin-community-content-rows'))return;
    adminCommunityContentProjects=(Array.isArray(data.projects)?data.projects:[]).slice().sort((a,b)=>Number(a.created_at||0)-Number(b.created_at||0)||String(a.id||'').localeCompare(String(b.id||'')));
    const pending=adminCommunityContentProjects.filter(p=>p.status==='pending').length;
    status.textContent=`${adminCommunityContentProjects.length} مشروع · ${pending} بانتظار المراجعة`;
    const statusLabel=s=>s==='approved'?'مقبول ومنشور':s==='rejected'?'مرفوض':'بانتظار المراجعة';
    const placementLabel=p=>p==='projects_discounts'?'المشاريع الشبابية + خصم سعي':'المشاريع الشبابية فقط';
    host.innerHTML=adminCommunityContentProjects.map(p=>{
      const safeId=String(p.id||'');
      if(!/^cp_[a-f0-9]{1,24}$/.test(safeId))return '';
      return `<tr>
        <td><div class="admin-item-title">${p.image_url?`<img src="${escapeHtml(p.image_url)}" alt="صورة ${escapeHtml(p.title)}">`:'<span class="admin-community-no-image">✦</span>'}<strong>${escapeHtml(p.title)}</strong></div>
          <p>${escapeHtml(splitCommunityExtras(p.description).text)}</p>${p.phone?`<p>الهاتف: ${escapeHtml(p.phone)}</p>`:''}${p.contact?`<p>التواصل: ${escapeHtml(p.contact)}</p>`:''}
          ${p.image_url?`<a href="${escapeHtml(p.image_url)}" target="_blank" rel="noopener noreferrer">عرض الصورة</a>`:''}
          <small>تاريخ الإرسال: ${new Date(Number(p.created_at)||Date.now()).toLocaleString('ar-JO')}</small>${p.admin_note?`<p>ملاحظة الإدارة: ${escapeHtml(p.admin_note)}</p>`:''}
        </td>
        <td>${escapeHtml(p.owner_name||'—')}<br><small>${escapeHtml(p.owner_email||'')}</small></td>
        <td>${escapeHtml(p.field||'مشاريع شبابية')}<br><small>${escapeHtml(p.project_type||'')} · ${placementLabel(p.placement)}</small></td>
        <td><strong>${statusLabel(p.status)}</strong></td>
        <td><div class="admin-actions">
          <button type="button" onclick="editAdminCommunityProject('${safeId}')">تعديل</button>
          ${p.status!=='approved'?`<button type="button" onclick="moderateCommunityProject('${safeId}','approve')">قبول ونشر</button>`:''}
          ${p.status!=='rejected'?`<button type="button" class="danger" onclick="moderateCommunityProject('${safeId}','reject')">رفض</button>`:''}
          <button type="button" class="danger" onclick="moderateCommunityProject('${safeId}','delete')">حذف</button>
        </div></td>
      </tr>`;
    }).join('')||'<tr><td colspan="5">لا توجد مشاريع مرسلة من المستخدمين حتى الآن.</td></tr>';
  }catch(error){
    if(requestId!==adminCommunityContentRequest)return;
    status.textContent='تعذر تحميل مشاريع المستخدمين.';
    host.innerHTML=`<tr><td colspan="5"><strong>${escapeHtml(error.message||'حدث خطأ غير متوقع.')}</strong><br><button type="button" class="button small" onclick="loadCommunityProjectsIntoItems()">إعادة المحاولة</button></td></tr>`;
  }
}

async function editAdminCommunityProject(id){
  let p=adminCommunityContentProjects.find(x=>x.id===id);
  if(!p){
    try{
      const response=await vocationalFetch('/api/community-projects?admin=1',{method:'GET',cache:'no-store'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(data.error||'تعذر تحميل المشروع.');
      adminCommunityContentProjects=(Array.isArray(data.projects)?data.projects:[]).slice().sort((a,b)=>Number(a.created_at||0)-Number(b.created_at||0)||String(a.id||'').localeCompare(String(b.id||'')));
      p=adminCommunityContentProjects.find(x=>x.id===id);
    }catch(error){toast(error.message||'تعذر تحميل المشروع.');return;}
  }
  if(!p){toast('لم يتم العثور على المشروع. حدّث القائمة وحاول مرة أخرى.');return;}
  const selectedPlacement=(p.placement==='projects_discounts'||p.placement==='opportunities_discounts')?'projects_discounts':'projects';
  const adminX=splitCommunityExtras(p.description).extra||{};const adminSecs=(Array.isArray(adminX.sections)&&adminX.sections.length)?adminX.sections:(selectedPlacement==='projects_discounts'?['projects','discounts']:['projects']);
  modal(`<span class="kicker">إدارة مشاريع المستخدمين</span><h2>تعديل مشروع: ${escapeHtml(p.title)}</h2>
    <p class="admin-help">تعديل البيانات لا يغيّر حالة المشروع. استخدم أزرار القبول أو الرفض بشكل مستقل.</p>
    <form class="admin-form" onsubmit="saveAdminCommunityProject(event,'${escapeHtml(p.id)}')">
      <label>اسم المشروع<input name="title" required maxlength="120" value="${escapeHtml(p.title||'')}"></label>
      <label>التصنيف / المجال<input name="field" required maxlength="100" value="${escapeHtml(p.field||'')}"></label>
      <label>نوع المشروع<select name="projectType" required>${['منتج','خدمة','فكرة إبداعية','مبادرة'].map(v=>`<option value="${v}" ${p.project_type===v?'selected':''}>${v}</option>`).join('')}</select></label>
      <label>وصف المشروع<textarea name="description" required rows="4" maxlength="2000">${escapeHtml(splitCommunityExtras(p.description).text)}</textarea></label>
      <label>صورة المشروع (رابط)<input name="imageUrl" type="url" maxlength="1000" value="${escapeHtml(p.image_url||'')}" placeholder="https://..." oninput="previewCommunityProjectImage(this)"><img id="community-project-image-preview" class="admin-image-preview" src="${escapeHtml(p.image_url||'')}" alt="معاينة صورة المشروع" ${p.image_url?'':'hidden'}></label>
      <label>أو رفع صورة من الجهاز<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange="uploadCommunityProjectImage(this)"><small>الصيغ المدعومة PNG وJPG وWebP وGIF، حتى 15 ميغابايت.</small></label>
      <fieldset style="border:1px solid #e4ebe1;border-radius:12px;padding:10px 14px"><legend>الأقسام التي يظهر فيها المشروع</legend>
        ${[['opportunities','فرص سعي'],['projects','المشاريع الشبابية'],['discounts','خصومات سعي']].map(([v,l])=>`<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="sections" value="${v}" ${adminSecs.includes(v)?'checked':''}> ${l}</label>`).join('')}
      </fieldset>
      <label>اسم الجهة (اختياري)<input name="entityName" maxlength="120" value="${escapeHtml(p.entity_name||'')}"></label>
      <label>رقم الهاتف<input name="phone" type="tel" maxlength="40" value="${escapeHtml(p.phone||'')}"></label>
      <label>بيانات التواصل<input name="contact" maxlength="160" value="${escapeHtml(p.contact||'')}"></label>
      <label>رابط إنستغرام<input name="instagramUrl" type="url" maxlength="1000" value="${escapeHtml(p.instagram_url||'')}"></label>
      <label>رابط فيسبوك<input name="facebookUrl" type="url" maxlength="1000" value="${escapeHtml(p.facebook_url||'')}"></label>
      <button class="button" type="submit">حفظ التعديلات ✓</button>
    </form>`);
}


function previewCommunityProjectImage(input){
  const preview=document.getElementById('community-project-image-preview');
  const value=String(input?.value||'').trim();
  if(!preview)return;
  preview.hidden=!value;
  if(value)preview.src=value;
}
async function uploadCommunityProjectImage(input){
  const file=input?.files?.[0];
  if(!file)return;
  const form=input.closest('form');
  const field=form?.elements?.imageUrl;
  const preview=document.getElementById('community-project-image-preview');
  if(!field){toast('تعذر العثور على حقل صورة المشروع.');return;}
  try{
    if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type))throw Error('اختر صورة PNG أو JPG أو WebP أو GIF.');
    if(file.size>15*1024*1024)throw Error('حجم الصورة يتجاوز 15 ميغابايت.');
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('تعذر قراءة الصورة.'));img.src=url;});
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,1400/img.width,1400/img.height);
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('تعذر معالجة الصورة في المتصفح.');
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      let data=canvas.toDataURL('image/webp',0.78);
      if(data.length>10*1024*1024)data=canvas.toDataURL('image/jpeg',0.68);
      if(data.length>12*1024*1024)throw Error('الصورة كبيرة بعد الضغط؛ اختر صورة أصغر.');
      field.value=data;
      field.type='text';
      field.removeAttribute('maxlength');
      if(preview){preview.src=data;preview.hidden=false;}
      toast('تم اختيار الصورة وتجهيزها فقط؛ لم تُحفظ على الموقع بعد. اضغط حفظ التعديلات لنشرها.');
    }finally{URL.revokeObjectURL(url);}
  }catch(error){toast(error.message||'تعذر رفع الصورة.');}
  finally{input.value='';}
}

async function saveAdminCommunityProject(event,id){
  event.preventDefault();
  const form=event.currentTarget;
  const button=form.querySelector('[type="submit"]');
  button.disabled=true;
  const f=new FormData(form);
  const sections=f.getAll('sections').map(String).filter(v=>['opportunities','projects','discounts'].includes(v));
  if(!sections.length){toast('اختر قسمًا واحدًا على الأقل.');button.disabled=false;return;}
  const orig=(adminCommunityContentProjects||[]).find(x=>x.id===id)||{};
  const fullDescription=joinCommunityExtras(String(f.get('description')||'').trim(),{...(splitCommunityExtras(orig.description).extra||{}),sections});
  if(fullDescription.length>2000){toast('الوصف مع البيانات الإضافية أطول من المسموح (2000 حرف).');button.disabled=false;return;}
  const payload={action:'admin_update',id,
    title:String(f.get('title')||'').trim(),field:String(f.get('field')||'').trim(),
    projectType:String(f.get('projectType')||''),description:fullDescription,
    imageUrl:String(f.get('imageUrl')||'').trim(),placement:sections.includes('discounts')?'projects_discounts':'projects',
    entityName:String(f.get('entityName')||'').trim(),phone:String(f.get('phone')||'').trim(),
    contact:String(f.get('contact')||'').trim(),instagramUrl:String(f.get('instagramUrl')||'').trim(),
    facebookUrl:String(f.get('facebookUrl')||'').trim()};
  try{
    const response=await vocationalFetch('/api/community-projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||'تعذر حفظ التعديلات.');
    document.getElementById('dialog').close();
    toast(data.message||'تم تحديث المشروع.');
    if(adminTab==='items')loadCommunityProjectsIntoItems();
    else adminCommunityProjects();
  }catch(error){toast(error.message||'تعذر حفظ التعديلات.');button.disabled=false;}
}

function adminItemsRows(){const selectedService=SiteStore.state.services.find(s=>s[0]===adminFilter||s[2]===adminFilter);const normalizedFilter=adminFilter==='all'?'all':(selectedService?.[0]||adminFilter);const normalizedQuery=String(adminQuery||'').trim().toLocaleLowerCase('ar');let list=SiteStore.state.items.map((x,i)=>({...x,index:i})).filter(x=>(normalizedFilter==='all'||String(x.type||'').trim()===normalizedFilter)&&`${x.title||''} ${x.cat||''} ${x.desc||''}`.toLocaleLowerCase('ar').includes(normalizedQuery));document.getElementById('admin-rows').innerHTML=list.map(x=>`<tr><td><div class="admin-item-title">${x.image?`<img src="${escapeHtml(SiteStore.imageSrc(x.image))}" alt="">`:icon('book')}<strong>${escapeHtml(x.title)}</strong></div>${x.type==='projects'?`<p>${escapeHtml(x.desc||'')}</p>${x.phone?`<p>الهاتف: ${escapeHtml(x.phone)}</p>`:''}${x.instagramUrl?`<p><a href="${escapeHtml(x.instagramUrl)}" target="_blank" rel="noopener">إنستغرام</a></p>`:''}${x.facebookUrl?`<p><a href="${escapeHtml(x.facebookUrl)}" target="_blank" rel="noopener">فيسبوك</a></p>`:''}<p><strong>الحالة:</strong> ${x.status==='approved'?'مقبول':x.status==='rejected'?'مرفوض':x.status==='pending'?'بانتظار الموافقة':'منشور سابقًا'}</p>`:''}</td><td>${escapeHtml(serviceLabel(x.type))}</td><td>${escapeHtml(x.cat)}</td><td><div class="admin-actions"><button onclick="editItem(${x.index})">تعديل</button>${x.type==='projects'&&x.status!=='approved'?`<button onclick="reviewCommunityProject(${x.index},'approved')">قبول ونشر</button>`:''}${x.type==='projects'&&x.status!=='rejected'?`<button type="button" class="danger" title="رفض المشروع" aria-label="رفض المشروع" style="background:#c62828;color:#fff;border-color:#c62828" onclick="reviewCommunityProject(${x.index},'rejected')">✕ رفض</button>`:''}<button class="danger" onclick="deleteItem(${x.index})">حذف</button></div></td></tr>`).join('')||'<tr><td colspan="4">لا يوجد محتوى مطابق. يمكنك إضافة عنصر جديد.</td></tr>';}

function inputField(label,name,value='',opts=''){return `<label>${label}<input name="${name}" value="${escapeHtml(value)}" ${opts}></label>`;}
function imageField(name,value='',label='الصورة'){return `<label>${label}<input name="${name}" value="${escapeHtml(value)}" placeholder="رابط https أو اختر صورة من جهازك" oninput="previewImage(this)"><img class="admin-image-preview" ${value?`src="${escapeHtml(SiteStore.imageSrc(value))}"`:''} alt="معاينة الصورة" ${value?'':'hidden'}><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange="uploadImage(this,'${name}')"><small>تُصغّر الصور الكبيرة تلقائيًا لتسهيل الحفظ. امسح الحقل لإزالة الصورة.</small></label>`;}
function previewImage(input){let img=input.parentElement.querySelector('img');const src=SiteStore.imageSrc(input.value);img.hidden=!src;if(src)img.src=src;}
function shopImagesField(values=[]){values=Array.isArray(values)?values.filter(Boolean):[];return `<label>صور إضافية للتفاصيل (اختياري — اختر صورة أو أكثر)<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple onchange="uploadShopImages(this)"><div class="admin-shop-images-preview">${values.map((v,i)=>`<div class="admin-shop-image"><img src="${escapeHtml(SiteStore.imageSrc(v))}" alt="صورة ${i+1}"><button type="button" class="danger" onclick="removeShopImage(this,${i})">حذف</button><input type="hidden" name="shopImages" value="${escapeHtml(v)}"></div>`).join('')}</div><small>الصور اختيارية؛ يمكنك إضافة صورة واحدة أو عدة صور، ولا يلزم إكمال عدد محدد.</small></label>`;}
async function uploadShopImages(input){const files=[...(input.files||[])];if(!files.length)return;const form=input.closest('form');const box=form.querySelector('.admin-shop-images-preview');for(const file of files){try{if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>15*1024*1024)throw Error('اختر صور PNG أو JPG أو WebP أو GIF بحجم أقل من 15 ميغابايت للصورة.');const image=new Image();const url=URL.createObjectURL(file);let value;try{await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});const canvas=document.createElement('canvas');const scale=Math.min(1,1400/image.width,1400/image.height);canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);value=canvas.toDataURL('image/webp',.82);}finally{URL.revokeObjectURL(url)}const i=box.querySelectorAll('.admin-shop-image').length;box.insertAdjacentHTML('beforeend',`<div class="admin-shop-image"><img src="${value}" alt="صورة إضافية"><button type="button" class="danger" onclick="removeShopImage(this)">حذف</button><input type="hidden" name="shopImages" value="${value}"></div>`);}catch(e){toast(e.message||'تعذر قراءة الصورة.');}}input.value='';}
function removeShopImage(button,index){const card=button.closest('.admin-shop-image');if(card)card.remove();}
async function uploadImage(input,name){const file=input.files?.[0];if(!file)return;const form=input.closest('form');const field=form.elements[name];try{if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>15*1024*1024)throw Error('اختر صورة PNG أو JPG أو WebP أو GIF بحجم أقل من 15 ميغابايت.');const image=new Image();const url=URL.createObjectURL(file);try{await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});const canvas=document.createElement('canvas');const scale=Math.min(1,1400/image.width,1400/image.height);canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);field.value=canvas.toDataURL('image/webp',.82);previewImage(field);}finally{URL.revokeObjectURL(url)}}catch(e){toast(e.message||'تعذر قراءة الصورة.');}}
function editItem(index){const isNew=index===undefined;const x=isNew?{type:adminFilter==='all'?'discounts':adminFilter,title:'',cat:'عام',desc:'',image:'',badge:'',meta:'',price:'',extra:'',contact:'',socialLink:'',shopLocation:'',shopImage1:'',shopImage2:''}:SiteStore.state.items[index];if(!x)return;const isDiscount=x.type==='discounts';modal(`<span class="kicker">إدارة محتوى سعي بلس</span><h2>${isNew?'إضافة عنصر جديد':'تعديل المحتوى'}</h2><form class="admin-form" onsubmit="submitItem(event,${isNew?'null':index})"><label>القسم<select name="type" required onchange="const box=this.form.querySelector('[data-discount-fields]');if(box)box.hidden=this.value!=='discounts'">${SiteStore.state.services.filter(s=>s[0]!=='map').map(s=>`<option value="${s[0]}" ${x.type===s[0]?'selected':''}>${escapeHtml(s[2])}</option>`).join('')}</select></label>${inputField('العنوان','title',x.title,'required maxlength="120"')}${inputField('التصنيف','cat',x.cat,'required maxlength="60"')}<label>الوصف المختصر<textarea name="desc" required rows="3" maxlength="800">${escapeHtml(x.desc)}</textarea></label>${imageField('image',x.image||'',isDiscount?'الصورة الرئيسية للمحل (تظهر على البطاقة)':'الصورة الرئيسية للمحتوى (تظهر على البطاقة)')}<div data-discount-fields ${isDiscount?'':'hidden'}><div class="admin-panel" style="padding:14px;margin:8px 0"><strong>صور المحل</strong><p class="admin-help">الصورة الرئيسية اختيارية، ويمكنك إضافة أي عدد من صور التفاصيل. ليس مطلوبًا رفع 3 صور.</p>${shopImagesField(x.shopImages||[x.shopImage1,x.shopImage2].filter(Boolean))}</div>${inputField('رابط موقع المحل (Google Maps أو رابط موقع)','shopLocation',x.shopLocation||'','type="url" placeholder="https://maps.google.com/..." maxlength="1000"')}</div>${inputField('شارة العرض أو الحالة','badge',x.badge,'maxlength="80"')}${inputField('السعر أو النص أسفل البطاقة','price',x.price,'placeholder="مثال: 15 د.أ — اتركه فارغًا عند عدم الحاجة" maxlength="60"')}${inputField('التصنيف أسفل البطاقة','meta',x.meta,'maxlength="80"')}<label>التفاصيل الكاملة<textarea name="extra" rows="4" maxlength="4000">${escapeHtml(x.extra)}</textarea></label>${inputField('رابط صفحة المتجر أو صاحب المحتوى (Facebook / Instagram / الموقع)','socialLink',x.socialLink||'','type="url" placeholder="https://instagram.com/... أو https://facebook.com/..." maxlength="1000"')}<small class="admin-help">اختياري: ضع رابط صفحة المحل أو حساب إنستغرام أو فيسبوك. سيظهر زر لفتح الرابط في تفاصيل المحتوى.</small>${inputField('بيانات التواصل (رقم هاتف أو بريد أو وصف)','contact',x.contact,'maxlength="300"')}${x.type==='projects'?`${inputField('رابط صورة المشروع','image',x.image||'','type="url" maxlength="1000"')}${inputField('رابط إنستغرام','instagramUrl',x.instagramUrl||'','type="url" maxlength="1000"')}${inputField('رابط فيسبوك','facebookUrl',x.facebookUrl||'','type="url" maxlength="1000"')}${inputField('رقم التواصل','phone',x.phone||'','type="tel" maxlength="40"')}`:''}<button class="button" type="submit">${isNew?'إضافة المحتوى ✓':'حفظ التعديل ✓'}</button></form>`);}
async function submitItem(e,index){e.preventDefault();let f=new FormData(e.target);let x=Object.fromEntries(f);x.shopImages=f.getAll('shopImages').filter(Boolean);x.title=x.title.trim();x.cat=x.cat.trim();x.desc=x.desc.trim();if(!x.title||!x.cat||!x.desc){toast('أكمل العنوان والتصنيف والوصف.');return;}const prior=index===null?null:SiteStore.state.items[index];if(x.type==='discounts'){for(const key of ['image','shopLocation'])if(!x[key]&&prior)x[key]=prior[key]||'';if(!x.shopImages.length&&prior)x.shopImages=prior.shopImages||[prior.shopImage1,prior.shopImage2].filter(Boolean);}x.id=index===null?'entry_'+Date.now()+'_'+Math.random().toString(36).slice(2,7):prior.id;if(x.type==='projects'&&prior){x.status=prior.status||'approved';x.submittedAt=prior.submittedAt||0;x.reviewedAt=prior.reviewedAt||0;}if(await storeChange(d=>{if(index===null)d.items.push(x);else d.items[index]=x;})){document.getElementById('dialog').close();if(route==='admin'){adminTab='items';renderAdmin();}}}
async function reviewCommunityProject(index,status){const item=SiteStore.state.items[index];if(!item||item.type!=='projects')return;if(status==='rejected'&&!confirm('تأكيد رفض هذا المشروع؟'))return;if(await storeChange(d=>{d.items[index].status=status;d.items[index].reviewedAt=Date.now();})){toast(status==='approved'?'تم قبول المشروع ونشره.':'تم رفض المشروع.');adminItems();}}
function deleteItem(index){const x=SiteStore.state.items[index];modal(`<h2>حذف المحتوى؟</h2><p>سيُحذف «${escapeHtml(x.title)}» من محتوى الموقع بعد تأكيد الحفظ. يمكنك الرجوع عبر آخر نسخة احتياطية.</p><div class="admin-actions"><button class="button danger" onclick="confirmDeleteItem(${index})">حذف العنصر</button><button class="button light" onclick="document.getElementById('dialog').close()">إلغاء</button></div>`);}
async function confirmDeleteItem(i){if(await storeChange(d=>d.items.splice(i,1))){document.getElementById('dialog').close();adminItems();}}
function adminServices(){document.getElementById('admin-content').innerHTML=`<div class="admin-toolbar"><p class="admin-help">تحكم في عنوان ووصف وترتيب وظهور كل قسم.</p><button class="button small" onclick="editService()">+ إضافة قسم</button></div><div class="admin-grid">${SiteStore.state.services.map((s,i)=>`<div class="admin-service"><div class="admin-actions"><h3>${icon(s[1])} ${escapeHtml(s[2])}</h3>${SiteStore.state.hidden.includes(s[0])?'<span class="admin-hidden-badge">مخفي</span>':''}</div><p class="admin-help">${escapeHtml(s[3])}</p><div class="admin-actions"><button class="admin-compact" onclick="editService(${i})">تعديل القسم</button><button class="admin-compact" onclick="moveService(${i},-1)" ${i===0?'disabled':''}>↑</button><button class="admin-compact" onclick="moveService(${i},1)" ${i===SiteStore.state.services.length-1?'disabled':''}>↓</button><button class="admin-compact" onclick="toggleService(${i})">${SiteStore.state.hidden.includes(s[0])?'إظهار':'إخفاء'}</button><button class="admin-compact" onclick="removeService(${i})">حذف</button></div></div>`).join('')}</div>`;}
function editService(i){const s=i===undefined?['','leaf','','']:SiteStore.state.services[i];modal(`<h2>${i===undefined?'إضافة قسم جديد':'تعديل القسم'}</h2><form class="admin-form" onsubmit="submitService(event,${i===undefined?'null':i})">${inputField('اسم القسم','title',s[2],'required maxlength="80"')}<label>وصف البطاقة<textarea name="desc" required rows="3">${escapeHtml(s[3])}</textarea></label><label>تعريف صفحة القسم<textarea name="intro" rows="3">${escapeHtml(SiteStore.state.descriptions[s[0]]||'')}</textarea></label><label>الأيقونة<select name="icon">${['pin','book','percent','users','store','bulb','leaf','coffee','grad'].map(k=>`<option ${s[1]===k?'selected':''}>${k}</option>`).join('')}</select></label><button class="button">حفظ القسم</button></form>`);}
async function submitService(e,i){e.preventDefault();const f=new FormData(e.target);const id=i===null?'section_'+Date.now():SiteStore.state.services[i][0];if(await storeChange(d=>{const s=[id,String(f.get('icon')),String(f.get('title')).trim(),String(f.get('desc')).trim()];if(i===null)d.services.push(s);else d.services[i]=s;d.descriptions[id]=String(f.get('intro'));})){document.getElementById('dialog').close();adminServices();}}
async function toggleService(i){const id=SiteStore.state.services[i][0];if(await storeChange(d=>{d.hidden=d.hidden.includes(id)?d.hidden.filter(x=>x!==id):[...d.hidden,id]}))adminServices();}
async function moveService(i,dir){if(i+dir<0||i+dir>=SiteStore.state.services.length)return;if(await storeChange(d=>{[d.services[i],d.services[i+dir]]=[d.services[i+dir],d.services[i]]}))adminServices();}
function removeService(i){const s=SiteStore.state.services[i];modal(`<h2>حذف القسم؟</h2><p>سيُحذف قسم «${escapeHtml(s[2])}» وجميع العناصر الموجودة فيه. يُفضّل تصدير نسخة احتياطية أولًا. يمكنك اختيار الإخفاء بدل الحذف.</p><div class="admin-actions"><button class="button danger" onclick="confirmRemoveService(${i})">حذف القسم ومحتواه</button><button class="button light" onclick="document.getElementById('dialog').close()">إلغاء</button></div>`);}
async function confirmRemoveService(i){if(await storeChange(d=>{const id=d.services[i][0];d.services.splice(i,1);d.items=d.items.filter(x=>x.type!==id);d.hidden=d.hidden.filter(x=>x!==id);delete d.descriptions[id];})){document.getElementById('dialog').close();adminServices();}}
function adminPlaces(){document.getElementById('admin-content').innerHTML=`<div class="admin-notice">المواقع على مخطط توضيحي. إحداثيات X وY هي نسب مئوية داخل الصورة، وليست إحداثيات جغرافية.</div><div class="admin-panel"><div class="admin-toolbar"><h2>أماكن الجامعة</h2><button class="button small" onclick="editPlace()">+ إضافة مكان</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>اسم المكان</th><th>التصنيف</th><th>الإحداثيات</th><th>الإجراءات</th></tr></thead><tbody>${SiteStore.state.places.map((p,i)=>`<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.cat)}</td><td>${p.x}% / ${p.y}%</td><td><div class="admin-actions"><button onclick="editPlace(${i})">تعديل</button><button class="danger" onclick="deletePlace(${i})">حذف</button></div></td></tr>`).join('')||'<tr><td colspan="4">لا توجد أماكن بعد. أضف أول مكان.</td></tr>'}</tbody></table></div></div>`;}
function editPlace(i){const p=i===undefined?{name:'',cat:'خدمات',desc:'',x:45,y:45,icon:'pin'}:SiteStore.state.places[i];modal(`<h2>${i===undefined?'إضافة مكان':'تعديل المكان'}</h2><form class="admin-form" onsubmit="submitPlace(event,${i===undefined?'null':i})">${inputField('اسم المكان','name',p.name,'required maxlength="100"')}${inputField('التصنيف','cat',p.cat,'required maxlength="60"')}<label>التفاصيل وساعات العمل<textarea name="desc" rows="3" required>${escapeHtml(p.desc)}</textarea></label><div class="admin-grid">${inputField('الموقع الأفقي X (%)','x',p.x,'type="number" min="0" max="95" required')}${inputField('الموقع العمودي Y (%)','y',p.y,'type="number" min="0" max="95" required')}</div><label>الأيقونة<select name="icon">${['pin','book','coffee','grad','users','store'].map(k=>`<option ${p.icon===k?'selected':''}>${k}</option>`).join('')}</select></label><button class="button">حفظ المكان</button></form>`);}
async function submitPlace(e,i){e.preventDefault();const p=Object.fromEntries(new FormData(e.target));p.x=Number(p.x);p.y=Number(p.y);if(await storeChange(d=>{if(i===null)d.places.push(p);else d.places[i]=p;})){document.getElementById('dialog').close();adminPlaces();}}
function deletePlace(i){modal(`<h2>حذف المكان؟</h2><p>${escapeHtml(SiteStore.state.places[i].name)}</p><button class="button danger" onclick="confirmDeletePlace(${i})">تأكيد الحذف</button>`);}
async function confirmDeletePlace(i){if(await storeChange(d=>d.places.splice(i,1))){document.getElementById('dialog').close();adminPlaces();}}


function adminOpportunities(){const d=SiteStore.state;const list=d.opportunities||[];document.getElementById('admin-content').innerHTML=`<div class="admin-panel"><h2>إعدادات فرص سعي</h2><p class="admin-help">العنوان الكبير ثابت للزوار. أضف رابط منصة نحن هنا، وتفاصيل الفرص من النموذج أدناه. الحد الأقصى 10 فرص منشورة في الوقت نفسه.</p><form class="admin-form" onsubmit="saveNahnoLink(event)"><label>رابط منصة نحن<input name="nahnoUrl" type="url" maxlength="1000" value="${escapeHtml(d.nahnoUrl||'')}" placeholder="https://..." required></label><button class="button">حفظ رابط منصة نحن</button></form></div><div class="admin-panel"><div class="admin-toolbar"><h2>الفرص (${list.length}/10)</h2><button class="button small" onclick="editOpportunity()" ${list.length>=10?'disabled':''}>+ إضافة فرصة</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>الفرصة</th><th>المدينة / المكان</th><th>التاريخ</th><th>الوقت</th><th>الإجراءات</th></tr></thead><tbody>${list.map((o,i)=>`<tr><td>${escapeHtml(o.title)}</td><td>${escapeHtml(o.city)} / ${escapeHtml(o.place)}</td><td>${escapeHtml(o.date)}</td><td>${escapeHtml(o.start)} – ${escapeHtml(o.end)}</td><td><div class="admin-actions"><button type="button" onclick="editOpportunity(${i})">تعديل</button><button type="button" class="button danger small" title="حذف هذه الفرصة فقط" onclick="deleteOpportunity(${i})">🗑 حذف الفرصة</button></div></td></tr>`).join('')||'<tr><td colspan="5">لا توجد فرص مضافة.</td></tr>'}</tbody></table></div></div>`;}
async function saveNahnoLink(e){e.preventDefault();const url=new FormData(e.currentTarget).get('nahnoUrl').trim();if(!/^https?:\/\//i.test(url)){toast('أدخل رابطًا صحيحًا يبدأ بـ https://');return;}if(await storeChange(d=>{d.nahnoUrl=url;}))adminOpportunities();}
function editOpportunity(i){const o=i===undefined?{title:'',city:'',place:'',date:'',start:'',end:''}:SiteStore.state.opportunities[i];modal(`<h2>${i===undefined?'إضافة فرصة':'تعديل الفرصة'}</h2><form class="admin-form" onsubmit="submitOpportunity(event,${i===undefined?'null':i})">${inputField('اسم الفرصة','title',o.title,'required maxlength="160"')}${inputField('المدينة','city',o.city,'required maxlength="80"')}${inputField('المكان / الموقع','place',o.place,'required maxlength="160"')}${inputField('التاريخ','date',o.date,'type="date" required')}<div class="admin-grid">${inputField('من الساعة','start',o.start,'type="time" required')}${inputField('إلى الساعة','end',o.end,'type="time" required')}</div><button class="button">حفظ الفرصة</button></form>`);}
async function submitOpportunity(e,i){e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));if(f.end<=f.start){toast('وقت النهاية يجب أن يكون بعد وقت البداية.');return;}if(await storeChange(d=>{d.opportunities=d.opportunities||[];if(i===null){if(d.opportunities.length>=10)throw Error('الحد الأقصى 10 فرص.');d.opportunities.push(f);}else d.opportunities[i]=f;})){document.getElementById('dialog').close();adminOpportunities();}}
function deleteOpportunity(i){const opportunity=SiteStore.state.opportunities[i];if(!opportunity)return;modal(`<h2>حذف الفرصة؟</h2><p>سيتم حذف فرصة «${escapeHtml(opportunity.title)}» فقط من قائمة فرص سعي. لن يتم حذف الموقع أو أي بيانات أخرى.</p><div class="admin-actions"><button type="button" class="button danger" onclick="confirmDeleteOpportunity(${i})">نعم، احذف الفرصة</button><button type="button" class="button light" onclick="document.getElementById('dialog').close()">إلغاء</button></div>`);}
async function confirmDeleteOpportunity(i){if(await storeChange(d=>d.opportunities.splice(i,1))){document.getElementById('dialog').close();adminOpportunities();}}
async function adminEnglishLevels(){
  const box=document.getElementById('admin-content');
  box.innerHTML='<div class="admin-panel">جارٍ تحميل نتائج اختبار اللغة الإنجليزية…</div>';
  try{
    const response=await vocationalFetch('/api/english-level',{method:'GET'});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'تعذر تحميل النتائج');
    const c=data.counts||{};
    box.innerHTML=`<div class="admin-panel"><span class="kicker">اختبار اللغة الإنجليزية</span><h2>ملخص إجابات الطلبة</h2><div class="admin-stats"><div class="admin-stat"><strong>${Number(data.total||0)}</strong><span>إجمالي الإجابات</span></div><div class="admin-stat"><strong>${Number(c.beginner||0)}</strong><span>مبتدئ</span></div><div class="admin-stat"><strong>${Number(c.intermediate||0)}</strong><span>متوسط</span></div><div class="admin-stat"><strong>${Number(c.expert||0)}</strong><span>خبير</span></div></div><p class="admin-help">يُحتسب أول إرسال لكل حساب فقط.</p><button class="admin-compact" onclick="adminEnglishLevels()">تحديث النتائج ↻</button></div>`;
  }catch(err){box.innerHTML=`<div class="admin-panel"><h2>تعذر تحميل النتائج</h2><p>${escapeHtml(err.message)}</p><button class="button" onclick="adminEnglishLevels()">إعادة المحاولة</button><p class="admin-help">تأكد من نشر Worker المحدث وتشغيل ترحيل قاعدة البيانات 0009.</p></div>`;}
}

async function adminRatings(){const host=document.getElementById('admin-content');host.innerHTML='<div class="admin-panel">جاري تحميل تقييمات الزوار...</div>';try{const base=String(window.SAI_API_BASE||'https://saee-plus-api.ligagym.workers.dev').replace(/\/$/,'');const r=await fetch(base+'/api/ratings',{headers:SiteStore.authHeaders?SiteStore.authHeaders():{}});const data=await r.json();if(!r.ok)throw Error(data.error||'تعذر تحميل التقييمات');host.innerHTML=`<div class="admin-panel"><h2>تقييمات الموقع (${data.ratings.length})</h2><p>متوسط التقييم: ${data.average||'—'} / 5</p><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>التقييم</th><th>الملاحظات</th><th>التاريخ</th></tr></thead><tbody>${data.ratings.map(x=>`<tr><td style="color:#b8860b">${'★'.repeat(x.stars)}${'☆'.repeat(5-x.stars)} (${x.stars}/5)</td><td>${escapeHtml(x.comment||'—')}</td><td>${new Date(x.created_at).toLocaleString('ar-JO')}</td></tr>`).join('')||'<tr><td colspan="3">لا توجد تقييمات حتى الآن.</td></tr>'}</tbody></table></div></div>`;}catch(e){host.innerHTML=`<div class="admin-panel"><h2>تعذر تحميل التقييمات</h2><p>${escapeHtml(e.message)}</p><p class="admin-help">تأكد من نشر تحديث Worker وإضافة جدول ratings إلى قاعدة D1.</p></div>`;}}

function adminAbout(){const a=SiteStore.state.aboutPage||{heading:'من هي مبادرة سعي',body:'',links:[]};const links=Array.isArray(a.links)?a.links:[];document.getElementById('admin-content').innerHTML=`<div class="admin-panel"><h2>محتوى صفحة «من نحن»</h2><p class="admin-help">عدّل عنوان الصفحة والتعريف بالمبادرة، وأضف حتى ثلاثة روابط مستقلة، لكل رابط عنوانه ورابطه الخاص.</p><form id="about-admin-form" class="admin-form" onsubmit="saveAboutPage(event)"><label>عنوان الصفحة<input name="heading" required maxlength="100" value="${escapeHtml(a.heading||'من هي مبادرة سعي')}"></label><label>النص التعريفي<textarea name="body" rows="7" maxlength="10000" required>${escapeHtml(a.body||'')}</textarea></label><div class="about-admin-links-head"><h3>الروابط (حتى 3)</h3><button class="button light small" type="button" onclick="addAboutLinkRow()" ${links.length>=3?'disabled':''}>+ إضافة رابط</button></div><div id="about-admin-links">${links.map((x,i)=>aboutAdminLinkRow(x,i)).join('')}</div><div class="admin-actions"><button class="button" type="submit">حفظ ونشر التعديلات ✓</button></div></form></div>`;}
function aboutAdminLinkRow(link={},i=0){return `<div class="about-admin-link"><div class="about-admin-link-title"><strong>الرابط ${i+1}</strong><button class="admin-compact danger" type="button" onclick="removeAboutLinkRow(this)">حذف الرابط</button></div><label>عنوان الرابط<input name="linkTitle" maxlength="100" required value="${escapeHtml(link.title||'')}" placeholder="مثال: حساباتنا الرسمية"></label><label>الرابط الإلكتروني<input name="linkUrl" type="url" maxlength="1000" required value="${escapeHtml(link.url||'')}" placeholder="https://example.com"></label></div>`;}
function addAboutLinkRow(){const host=document.getElementById('about-admin-links');if(!host||host.children.length>=3)return;host.insertAdjacentHTML('beforeend',aboutAdminLinkRow({},host.children.length));const button=document.querySelector('.about-admin-links-head button');if(host.children.length>=3)button.disabled=true;}
function removeAboutLinkRow(button){const row=button.closest('.about-admin-link');if(row)row.remove();const host=document.getElementById('about-admin-links');[...host.children].forEach((el,i)=>{const label=el.querySelector('.about-admin-link-title strong');if(label)label.textContent='الرابط '+(i+1)});const add=document.querySelector('.about-admin-links-head button');if(add)add.disabled=host.children.length>=3;}
async function saveAboutPage(e){e.preventDefault();const f=e.currentTarget;const links=[...document.querySelectorAll('#about-admin-links .about-admin-link')].map(row=>({title:row.querySelector('[name="linkTitle"]').value.trim(),url:row.querySelector('[name="linkUrl"]').value.trim()}));for(const link of links){if(!/^https?:\/\//i.test(link.url)){toast('يجب أن يبدأ الرابط بـ https:// أو http://');return;}}if(await storeChange(d=>{d.aboutPage={...(d.aboutPage||{}),heading:f.elements.heading.value.trim(),body:f.elements.body.value.trim(),links,members:Array.isArray(d.aboutPage?.members)?d.aboutPage.members:[]};}))adminAbout();}
function adminTeam(){const members=Array.isArray(SiteStore.state.aboutPage?.members)?SiteStore.state.aboutPage.members:[];document.getElementById('admin-content').innerHTML=`<div class="admin-panel"><div class="admin-toolbar"><div><h2>إدارة أعضاء سعي</h2><p class="admin-help">أضف صورة كل عضو واسمه والوصف الذي تكتبه أنت، وحدد صفته كما تريد (عضو، مشرف، أو أي مسمى آخر). لا يوجد حد عملي لعدد الأعضاء.</p></div><button class="button" type="button" onclick="addTeamMember()">+ إضافة عضو</button></div><form id="team-admin-form" class="admin-form" onsubmit="saveTeamMembers(event)"><div id="team-members-list">${members.map((m,i)=>teamMemberRow(m,i)).join('')}</div><div class="admin-actions"><button class="button" type="submit">حفظ ونشر أعضاء سعي ✓</button></div></form></div>`;}
function teamMemberRow(m={},i=0){return `<div class="about-admin-link team-admin-member"><div class="about-admin-link-title"><strong>العضو ${i+1}</strong><button class="admin-compact danger" type="button" onclick="this.closest('.team-admin-member').remove();renumberTeamMembers()">حذف العضو</button></div><div class="admin-grid">${imageField('teamImage'+i,m.image||'','صورة العضو')}<label>اسم العضو<input name="teamName${i}" required maxlength="120" value="${escapeHtml(m.name||'')}" placeholder="اكتب اسم العضو"></label><label>الصفة / المسمى<input name="teamRole${i}" maxlength="100" value="${escapeHtml(m.role||'')}" placeholder="مثال: عضو أو مشرف"></label></div><label>وصف العضو<textarea name="teamDesc${i}" rows="4" maxlength="3000" placeholder="اكتب نبذة العضو هنا...">${escapeHtml(m.description||'')}</textarea></label></div>`;}
function addTeamMember(){const host=document.getElementById('team-members-list');const i=host.children.length;host.insertAdjacentHTML('beforeend',teamMemberRow({},i));}
function renumberTeamMembers(){document.querySelectorAll('#team-members-list .team-admin-member').forEach((row,i)=>{const label=row.querySelector('.about-admin-link-title strong');if(label)label.textContent='العضو '+(i+1);});}
async function saveTeamMembers(e){e.preventDefault();const rows=[...document.querySelectorAll('#team-members-list .team-admin-member')];const members=rows.map(row=>{const f=row;const name=f.querySelector('[name^="teamName"]').value.trim();const image=f.querySelector('input[name^="teamImage"]').value.trim();const role=f.querySelector('input[name^="teamRole"]').value.trim();const description=f.querySelector('textarea').value.trim();return {id:'member_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8),name,image,role,description};});if(members.some(m=>!m.name)){toast('يرجى كتابة اسم كل عضو.');return;}if(await storeChange(d=>{d.aboutPage=d.aboutPage||{};d.aboutPage.members=members;}))adminTeam();}


function adminTexts(){document.getElementById('admin-content').innerHTML=`<div class="admin-panel"><div class="admin-toolbar"><div><h2>نصوص الصفحات والقوائم</h2><p class="admin-help">عدّل النص أو امسحه لإزالته، ثم احفظ. لا يتغير التصميم.</p></div><button class="button small" onclick="startVisual()">تعديل مباشر ↖</button></div><input class="admin-search" aria-label="البحث في نصوص الموقع" placeholder="ابحث في النص الأصلي أو المعدل..." oninput="textQuery=this.value;renderTextRows()"><form id="texts-form" onsubmit="saveTexts(event)"><div id="text-rows"></div><button class="button" style="margin-top:20px">حفظ جميع النصوص</button></form></div>`;renderTextRows();}
function textKeys(){return [...new Set([...window.SAI_TEXT_CATALOG,...Object.keys(SiteStore.state.texts)])];}
function renderTextRows(){const old=document.getElementById('text-rows');if(old){old.querySelectorAll('textarea').forEach(t=>{textDraft[t.dataset.key]=t.value;});}document.getElementById('text-rows').innerHTML=textKeys().map((k,i)=>({k,i})).filter(({k})=>(k+' '+(textDraft[k]??SiteStore.state.texts[k]??'')).includes(textQuery)).map(({k,i})=>`<div class="admin-text-card"><p>${escapeHtml(k)}</p><textarea data-key="${escapeHtml(k)}" aria-label="تعديل النص ${i+1}" rows="2">${escapeHtml(textDraft[k]??SiteStore.state.texts[k]??k)}</textarea></div>`).join('')||'<p class="admin-help">لا توجد نصوص مطابقة.</p>';}
let textDraft={};
async function saveTexts(e){e.preventDefault();document.querySelectorAll('#text-rows textarea').forEach(t=>textDraft[t.dataset.key]=t.value);if(await storeChange(d=>{for(const [k,v]of Object.entries(textDraft)){if(v===k)delete d.texts[k];else d.texts[k]=v;}})){textDraft={};}}

/* ===== المساعد سعي: إدارة الأسئلة والأجوبة وعبارة "ليس لدي جواب" والرقم ===== */
function adminChatbot(){
  const c=SiteStore.state.chatbot||{name:'المساعد سعي',greeting:'',fallback:'',phone:'',qa:[]};
  document.getElementById('admin-content').innerHTML=`<div class="admin-notice">المساعد سعي يظهر للزوار داخل زر «استفسارات» ← «ابدأ المحادثة». كل ما يقوله المساعد يُدار من هنا فقط، وأي تعديل يظهر مباشرة للجميع بعد الحفظ.</div>
  <form class="admin-form" onsubmit="saveChatbotSettings(event)"><div class="admin-panel"><h2>إعدادات المساعد</h2><div class="admin-grid" style="margin-top:20px">
    ${inputField('اسم المساعد','botName',c.name,'required maxlength="40"')}
    ${inputField('رقم التواصل (يظهر عندما لا يعرف المساعد الجواب)','botPhone',c.phone,'dir="ltr" maxlength="40" placeholder="07XXXXXXXX"')}
    <label>رسالة الترحيب<textarea name="botGreeting" rows="3" maxlength="300" required>${escapeHtml(c.greeting)}</textarea></label>
    <label>العبارة عند عدم وجود جواب<textarea name="botFallback" rows="3" maxlength="300" required>${escapeHtml(c.fallback)}</textarea><small>يُضاف الرقم تلقائيًا بعد هذه العبارة كرابط اتصال.</small></label>
  </div><div class="admin-actions" style="margin-top:16px"><button class="button" type="submit">حفظ إعدادات المساعد ✓</button></div></div></form>
  <div class="admin-panel"><div class="admin-toolbar"><h2>الأسئلة والأجوبة (${c.qa.length})</h2><button class="button small" onclick="editChatQA()">+ إضافة سؤال وجواب</button></div>
  <input class="admin-search" aria-label="بحث في الأسئلة" placeholder="ابحث في الأسئلة أو الأجوبة..." value="${escapeHtml(chatQuery)}" oninput="chatQuery=this.value;adminChatRows()">
  <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>السؤال</th><th>الجواب</th><th>الإجراءات</th></tr></thead><tbody id="admin-chat-rows"></tbody></table></div></div>`;
  adminChatRows();
}
let chatQuery='';
function adminChatRows(){
  const qa=(SiteStore.state.chatbot?.qa||[]).map((x,i)=>({...x,index:i})).filter(x=>`${x.q} ${x.a} ${x.keywords||''}`.includes(chatQuery));
  const clip=t=>t.length>110?t.slice(0,110)+'…':t;
  document.getElementById('admin-chat-rows').innerHTML=qa.map(x=>`<tr><td><strong>${escapeHtml(x.q)}</strong>${x.keywords?`<p class="admin-help">كلمات مساعدة: ${escapeHtml(x.keywords)}</p>`:''}</td><td>${escapeHtml(clip(x.a))}</td><td><div class="admin-actions"><button onclick="editChatQA(${x.index})">تعديل</button><button class="danger" onclick="deleteChatQA(${x.index})">حذف</button></div></td></tr>`).join('')||'<tr><td colspan="3">لا توجد أسئلة مطابقة. أضف أول سؤال وجواب.</td></tr>';
}
async function saveChatbotSettings(e){
  e.preventDefault();const f=new FormData(e.target);
  const name=String(f.get('botName')).trim(),greeting=String(f.get('botGreeting')).trim(),fallback=String(f.get('botFallback')).trim(),phone=String(f.get('botPhone')).trim();
  if(!name||!greeting||!fallback){toast('أكمل اسم المساعد ورسالة الترحيب وعبارة عدم وجود الجواب.');return;}
  if(phone&&!/^[0-9+\-\s()]{5,40}$/.test(phone)){toast('رقم التواصل يجب أن يحتوي أرقامًا فقط (يمكن استخدام + و - ومسافات).');return;}
  if(await storeChange(d=>{d.chatbot={...(d.chatbot||{}),name,greeting,fallback,phone,qa:(d.chatbot&&d.chatbot.qa)||[]};}))adminChatbot();
}
function editChatQA(i){
  const isNew=i===undefined;const x=isNew?{q:'',a:'',keywords:''}:SiteStore.state.chatbot.qa[i];if(!x)return;
  modal(`<span class="kicker">المساعد سعي</span><h2>${isNew?'إضافة سؤال وجواب':'تعديل السؤال والجواب'}</h2>
  <form class="admin-form" onsubmit="submitChatQA(event,${isNew?'null':i})">
    <label>السؤال<textarea name="q" rows="2" required maxlength="300" placeholder="مثال: كيف أحصل على خصم؟">${escapeHtml(x.q)}</textarea></label>
    <label>الجواب<textarea name="a" rows="5" required maxlength="2000">${escapeHtml(x.a)}</textarea></label>
    <label>صيغ أو كلمات أخرى للسؤال (اختياري)<textarea name="keywords" rows="2" maxlength="500" placeholder="افصل بينها بفاصلة: خصم، تخفيض، عرض">${escapeHtml(x.keywords||'')}</textarea><small>تساعد المساعد على فهم الأسئلة المكتوبة بطرق مختلفة.</small></label>
    <button class="button" type="submit">${isNew?'إضافة ✓':'حفظ التعديل ✓'}</button></form>`);
}
async function submitChatQA(e,i){
  e.preventDefault();const f=new FormData(e.target);
  const q=String(f.get('q')).trim(),a=String(f.get('a')).trim(),keywords=String(f.get('keywords')||'').trim();
  if(!q||!a){toast('أكمل السؤال والجواب.');return;}
  if(await storeChange(d=>{d.chatbot=d.chatbot||{};d.chatbot.qa=d.chatbot.qa||[];
    if(i===null)d.chatbot.qa.push({id:'qa_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),q,a,keywords});
    else d.chatbot.qa[i]={...d.chatbot.qa[i],q,a,keywords};})){document.getElementById('dialog').close();adminChatbot();}
}
function deleteChatQA(i){const x=SiteStore.state.chatbot.qa[i];modal(`<h2>حذف السؤال؟</h2><p>«${escapeHtml(x.q)}»</p><div class="admin-actions"><button class="button danger" onclick="confirmDeleteChatQA(${i})">تأكيد الحذف</button><button class="button light" onclick="document.getElementById('dialog').close()">إلغاء</button></div>`);}
async function confirmDeleteChatQA(i){if(await storeChange(d=>{d.chatbot.qa.splice(i,1);})){document.getElementById('dialog').close();adminChatbot();}}

function adminSettings(){const d=SiteStore.state;document.getElementById('admin-content').innerHTML=`<form class="admin-form" onsubmit="saveSettings(event)"><div class="admin-panel"><h2>هوية الموقع</h2><div class="admin-grid" style="margin-top:20px">${inputField('اسم الموقع','siteName',d.siteName,'required maxlength="70"')}${inputField('اللون الرئيسي','green',d.theme.green,'type="color"')}${inputField('لون الخلفية','cream',d.theme.cream,'type="color"')}${imageField('logo',d.images['assets/brand.jpg']??'brand','شعار الموقع')}${imageField('heroImage',d.images['assets/campus.jpg']??'campus','صورة الواجهة الرئيسية')}${imageField('mapImage',d.images['map-background']||'','صورة خريطة الجامعة (اختياري)')}</div></div><div class="admin-panel"><h2>رابط مجموعة واتساب مكتبة الكتب</h2><p class="admin-help">أضف رابط دعوة مجموعة الواتساب. سيظهر للزوار أسفل نموذج «أضف كتابك» مع أيقونة واتساب قابلة للضغط. اتركه فارغًا لإخفاء الأيقونة.</p>${inputField('رابط مجموعة واتساب','libraryWhatsappUrl',d.libraryWhatsappUrl||'','type="url" placeholder="https://chat.whatsapp.com/..." maxlength="1000"')}</div><div class="admin-panel"><h2>النصوص التوضيحية</h2><div class="admin-grid" style="margin-top:20px"><label>تنبيه صفحات المحتوى<textarea name="notice" rows="3">${escapeHtml(d.notice)}</textarea><small>يمكنك تركه فارغًا بعد إضافة محتوى حقيقي.</small></label><label>تنبيه الخريطة<textarea name="mapNotice" rows="3">${escapeHtml(d.mapNotice)}</textarea></label></div></div><div class="admin-panel"><h2>ظهور مساحات الصفحة الرئيسية</h2>${[['hero','المقدمة والصورة الرئيسية'],['community-strip','شريط مزايا المجتمع'],['services','خانات الخدمات في الرئيسية'],['offers-section','عروض الرئيسية'],['about','التعريف بالموقع'],['join-banner','دعوة المشاركة'],['footer','تذييل الموقع']].map(([id,label])=>`<label class="admin-block-row"><span>${label}</span><input type="checkbox" name="block_${id}" ${!d.hidden.includes('block:'+id)?'checked':''}></label>`).join('')}</div><div class="admin-actions"><button class="button">حفظ الإعدادات ✓</button><button type="button" class="button light" onclick="startVisual()">تعديل النصوص مباشرة</button></div></form>`;}
async function saveSettings(e){e.preventDefault();const f=new FormData(e.target);const wa=String(f.get('libraryWhatsappUrl')||'').trim();if(wa&&!/^https?:\/\//i.test(wa)){toast('رابط مجموعة واتساب يجب أن يبدأ بـ https:// أو http://');return;}if(await storeChange(d=>{d.siteName=String(f.get('siteName')).trim();d.theme={green:f.get('green'),cream:f.get('cream')};d.images['assets/brand.jpg']=f.get('logo');d.images['assets/campus.jpg']=f.get('heroImage');d.images['map-background']=f.get('mapImage');d.notice=f.get('notice');d.mapNotice=f.get('mapNotice');d.libraryWhatsappUrl=String(f.get('libraryWhatsappUrl')||'').trim();for(const id of ['hero','community-strip','services','offers-section','about','join-banner','footer']){d.hidden=d.hidden.filter(x=>x!=='block:'+id);if(!f.has('block_'+id))d.hidden.push('block:'+id);}}))adminSettings();}
function adminBackup(){if(SiteStore.remote){document.getElementById('admin-content').innerHTML=`<div class="admin-panel"><h2>الحفظ المباشر مفعّل</h2><p>كل تعديل تحفظه يُنشر على الموقع تلقائيًا. لا تحتاج تنزيل ملفات أو إعادة رفعها. تظهر التغييرات في الصفحات المفتوحة خلال ثوانٍ قليلة.</p><button class="button" onclick="exportBackup()">تنزيل نسخة احتياطية للمحتوى ↓</button></div><div class="admin-panel"><h2>استيراد نسخة احتياطية</h2><p>الاستيراد يستبدل المحتوى الحالي على الموقع لجميع الزوار بعد التأكيد.</p><div class="admin-file"><label>اختيار ملف JSON<input type="file" accept=".json,application/json" onchange="prepareImport(this)"></label></div></div><div class="admin-panel"><h2>نسخة محلية منفصلة</h2><p>اختياري: تحميل نسخة ثابتة للعرض دون اتصال. هذه النسخة منفصلة عن الموقع المباشر ولا تنشر تغييراتك عليه.</p><button class="button light" onclick="exportWebsite(this)">تحميل نسخة محلية ZIP ↓</button></div>`;return;}document.getElementById('admin-content').innerHTML=`<div class="admin-panel"><h2>تحميل الموقع كاملًا بعد التعديل</h2><p>ملف ZIP يحتوي الموقع والصور وصفحة الأدمن ومحتواك الحالي. فك الضغط وافتح index.html، أو ارفع محتوياته على استضافة الموقع ليشاهد الزوار آخر تعديلاتك.</p><button class="button" onclick="exportWebsite(this)">تحميل النسخة المحدثة ZIP ↓</button></div><div class="admin-grid"><div class="admin-panel"><h2>نسخة احتياطية للمحتوى</h2><p>ملف JSON للنصوص والمحتوى والصور والإعدادات. احتفظ به لاستعادة تعديلاتك في أي وقت أو على جهاز آخر.</p><button class="button light" onclick="exportBackup()">تنزيل نسخة احتياطية ↓</button></div><div class="admin-panel"><h2>استيراد نسخة احتياطية</h2><p>اختر ملف JSON صادرًا من هذه اللوحة. ستراجع طلب الاستبدال قبل تطبيق البيانات.</p><div class="admin-file"><label>اختيار ملف المحتوى<input type="file" accept=".json,application/json" onchange="prepareImport(this)"></label></div></div></div><div class="admin-panel"><h2>طريقة الاستخدام</h2><ol class="admin-help"><li>نفّذ تعديلاتك من اللوحة واضغط «حفظ».</li><li>افتح الموقع من المتصفح نفسه لمراجعة النتيجة؛ تظهر التعديلات أيضًا في التبويبات المفتوحة على نفس العنوان.</li><li>حمّل نسخة ZIP المحدثة، ثم استبدل ملفات الاستضافة بمحتوياتها.</li><li>احتفظ بنسخة JSON احتياطية. هذه النسخة محرر محلي، ولا تتضمن تسجيل دخول أو قاعدة بيانات مشتركة.</li></ol></div>`;}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function currentExportState(){let d=SiteStore.clone(SiteStore.state);const ids=new Set(d.items.map(x=>x.id));d.items.push(...additions.filter(x=>!ids.has(x.id)&&d.services.some(s=>s[0]===x.type)));d.revision=Date.now();const media=new Map();async function embed(value){if(!value||!value.startsWith('/api/media/'))return value;if(!media.has(value))media.set(value,(async()=>{const res=await fetch(value);if(!res.ok)throw Error('تعذر تصدير إحدى الصور. حاول مجددًا.');const bytes=new Uint8Array(await res.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);return 'data:'+res.headers.get('content-type')+';base64,'+btoa(binary);})());return media.get(value);}for(const x of d.items)if(x.image)x.image=await embed(x.image);for(const k of Object.keys(d.images))d.images[k]=await embed(d.images[k]);return SiteStore.validate(d);}
async function exportBackup(){try{downloadBlob(new Blob([JSON.stringify(await currentExportState(),null,2)],{type:'application/json'}),'Sai-Plus-Content.json');toast('تم تجهيز النسخة الاحتياطية');}catch(e){toast(e.message);}}
let pendingImport=null;
async function prepareImport(input){try{let file=input.files?.[0];if(!file)return;if(file.size>30*1024*1024)throw Error('الملف كبير جدًا. الحد الأقصى 30 ميغابايت.');pendingImport=SiteStore.validate(JSON.parse(await file.text()));modal(`<h2>استيراد المحتوى؟</h2><p>تحتوي النسخة على ${pendingImport.items.length} عنصرًا و${pendingImport.services.length} قسمًا. ستستبدل هذه العملية المحتوى والإعدادات الحالية. في النسخة المباشرة يتغير المحتوى لجميع الزوار.</p><div class="admin-actions"><button class="button" onclick="confirmImport()">استبدال المحتوى</button><button class="button light" onclick="exportBackup()">احفظ نسخة حالية أولًا</button></div>`);}catch(e){toast(e.message||'تعذر قراءة الملف.');input.value='';}}
async function confirmImport(){try{await SiteStore.save(pendingImport);pendingImport=null;additions=[];localStorage.removeItem('sai-additions');items=[...SiteStore.state.items];textDraft={};document.getElementById('dialog').close();renderAdmin();toast('تم استيراد المحتوى بنجاح');}catch(e){toast(e.message);}}
let exportLoader;
async function loadExportKit(){if(window.SAI_EXPORT_FILES)return;if(!exportLoader)exportLoader=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='export-kit.js';script.onload=resolve;script.onerror=()=>{exportLoader=null;script.remove();reject(Error('تعذر تحميل حزمة التصدير. تأكد من وجود export-kit.js بجانب ملفات الموقع.'))};document.head.append(script)});await exportLoader;}
function crc32(data){let crc=-1;for(const b of data){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
function zipFiles(files){const enc=new TextEncoder(),parts=[],centers=[];let offset=0;for(const [name,bytes] of Object.entries(files)){const n=enc.encode('Sai-Plus/'+name),crc=crc32(bytes);const header=new Uint8Array(30+n.length),v=new DataView(header.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,n.length,true);header.set(n,30);const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(14,0x21,true);cv.setUint32(16,crc,true);cv.setUint32(20,bytes.length,true);cv.setUint32(24,bytes.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);parts.push(header,bytes);centers.push(c);offset+=header.length+bytes.length;}const centralSize=centers.reduce((s,c)=>s+c.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,centers.length,true);ev.setUint16(10,centers.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);return new Blob([...parts,...centers,end],{type:'application/zip'});}
async function exportWebsite(button){const original=button.textContent;button.disabled=true;button.textContent='جاري تجهيز الملفات...';try{await loadExportKit();let files={};for(const [name,b64]of Object.entries(window.SAI_EXPORT_FILES)){const raw=atob(b64);files[name]=Uint8Array.from(raw,c=>c.charCodeAt(0));}const enc=new TextEncoder();files['content-data.js']=enc.encode('window.SAI_DEFAULTS='+JSON.stringify(await currentExportState())+';\nwindow.SAI_TEXT_CATALOG='+JSON.stringify(window.SAI_TEXT_CATALOG)+';\n');files['remote-config.js']=enc.encode('window.SAI_REMOTE=false;');files['export-kit.js']=enc.encode('window.SAI_EXPORT_FILES='+JSON.stringify(window.SAI_EXPORT_FILES)+';\n');downloadBlob(zipFiles(files),'Sai-Plus-Updated.zip');toast('تم تجهيز الموقع بتعديلاتك الحالية ✓');}catch(e){toast(e.message);}finally{button.disabled=false;button.textContent=original;}}
const originalTextNodes=new WeakMap(),originalImages=new WeakMap();
let contentObserver;
function applyContent(){
 if(document.body.classList.contains('admin'))return;
 if(contentObserver)contentObserver.disconnect();
 const d=SiteStore.state;
 for(const root of document.querySelectorAll('header,main,footer')){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
  while(node=walker.nextNode()){
   if(node.parentElement?.closest('script,style,.editor-bar'))continue;
   if(!originalTextNodes.has(node))originalTextNodes.set(node,node.nodeValue);
   const orig=originalTextNodes.get(node),trim=orig.trim();
   const value=Object.hasOwn(d.texts,trim)?d.texts[trim]:(trim==='سعي بلس'?d.siteName:trim);
   const next=trim?orig.replace(trim,value):orig;if(node.nodeValue!==next)node.nodeValue=next;
  }
 }
 for(const img of document.querySelectorAll('header img,main img,footer img')){if(!originalImages.has(img))originalImages.set(img,img.getAttribute('src'));let orig=originalImages.get(img);if(Object.hasOwn(d.images,orig)){const src=SiteStore.imageSrc(d.images[orig]);img.hidden=!src;if(src&&img.getAttribute('src')!==src)img.setAttribute('src',src);}img.dataset.editableImage='true';}
 const selectors={hero:'.hero','community-strip':'.community-strip',services:'main .services','offers-section':'.offers-section',about:'#about','join-banner':'.join-banner',footer:'footer'};
 for(const [id,selector]of Object.entries(selectors))document.querySelectorAll(selector).forEach(el=>{el.style.display=d.hidden.includes('block:'+id)?'none':''});
 document.querySelectorAll('header nav a').forEach(a=>{const id=a.hash.slice(1);if(!['home','services','about'].includes(id)){const service=d.services.find(s=>s[0]===id);a.style.display=(!service||d.hidden.includes(id))?'none':'';if(service&&a.textContent!==service[2])a.textContent=service[2];}});
 if(!d.services.some(s=>s[0]==='discounts')||d.hidden.includes('discounts'))document.querySelectorAll('.offers-section').forEach(e=>e.style.display='none');
 const map=document.querySelector('.map');if(map){const src=SiteStore.imageSrc(d.images['map-background']||'');map.style.backgroundImage=src?`url("${src}")`:'';map.style.backgroundSize='100% 100%';const svg=map.querySelector('svg.layout');if(svg)svg.style.display=src?'none':'';}
 if(contentObserver)contentObserver.observe(main,{childList:true,subtree:true});
}
contentObserver=new MutationObserver(()=>applyContent());
function startVisual(){try{sessionStorage.setItem('sai-visual','1');}catch(e){}document.getElementById('dialog').close();location.hash='home';render();window.scrollTo(0,0);}
function stopVisual(clear=true){document.body.classList.remove('visual-edit');document.querySelector('.editor-bar')?.remove();if(clear)sessionStorage.removeItem('sai-visual');}
function visualBar(){document.querySelector('.editor-bar')?.remove();const enabled=sessionStorage.getItem('sai-visual')==='1';document.body.classList.toggle('visual-edit',enabled);if(!enabled)return;const bar=document.createElement('div');bar.className='editor-bar';bar.innerHTML=`<span>اضغط على أي نص أو صورة لتعديلها</span><select aria-label="صفحة المعاينة" onchange="location.hash=this.value"><option value="home">الرئيسية</option><option value="services">الخدمات</option>${services.map(s=>`<option value="${s[0]}" ${route===s[0]?'selected':''}>${escapeHtml(s[2])}</option>`).join('')}</select><a href="#admin" onclick="stopVisual()">إنهاء والعودة للأدمن</a>`;document.body.prepend(bar);}
let visualTextKey='',visualImageKey='';
document.addEventListener('click',e=>{
 if(!document.body.classList.contains('visual-edit')||e.target.closest('.editor-bar,dialog')||e.ctrlKey||e.metaKey)return;
 if(!e.target.closest('header,main,footer'))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(e.target.tagName==='IMG'){visualImageKey=originalImages.get(e.target)||e.target.getAttribute('src');const current=SiteStore.state.images[visualImageKey]??visualImageKey;modal(`<h2>تعديل الصورة</h2><form class="admin-form" onsubmit="saveVisualImage(event)">${imageField('image',current)}<button class="button">حفظ الصورة</button></form>`);return;}
 const direct=[...e.target.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.nodeValue.trim());const node=direct||[...e.target.childNodes].flatMap(n=>[...n.childNodes]).find(n=>n.nodeType===Node.TEXT_NODE&&n.nodeValue.trim());
 if(!node){toast('اضغط على النص نفسه أو الصورة.');return;}
 visualTextKey=(originalTextNodes.get(node)||node.nodeValue).trim();
 modal(`<span class="kicker">تعديل مباشر</span><h2>تعديل النص</h2><p>النص الأصلي: ${escapeHtml(visualTextKey)}</p><form class="admin-form" onsubmit="saveVisualText(event)"><label>النص الجديد<textarea name="text" rows="4">${escapeHtml(SiteStore.state.texts[visualTextKey]??node.nodeValue.trim())}</textarea><small>اترك الحقل فارغًا لحذف هذا النص.</small></label><button class="button">حفظ التعديل ✓</button></form>`);
},true);
async function saveVisualText(e){e.preventDefault();const value=new FormData(e.target).get('text');if(await storeChange(d=>{d.texts[visualTextKey]=value;}))document.getElementById('dialog').close();}
async function saveVisualImage(e){e.preventDefault();if(await storeChange(d=>{d.images[visualImageKey]=new FormData(e.target).get('image');}))document.getElementById('dialog').close();}
window.addEventListener('focus',()=>{if(route!=='admin'&&!SiteStore.remote){SiteStore.reload();}});
// Apply updates from another tab immediately; form editing stays local until saved.
render();
SiteStore.ready.then(()=>{syncContent();render();}).catch(error=>{main.innerHTML='<div class="container intro"><h2>تعذر تحميل المحتوى</h2><p>'+escapeHtml(error.message)+'</p><button class="button" onclick="location.reload()">إعادة المحاولة</button></div>';});


async function adminVocational(){
 const host=document.getElementById('admin-content');
 host.innerHTML='<div class="admin-panel"><p>جاري تحميل مشاريع مهنتي إبداعي...</p></div>';
 try{
  const r=await vocationalFetch('/api/vocational-projects?admin=1');const d=await r.json();
  if(!r.ok)throw Error(d.error||'تعذر تحميل الطلبات');
  const projects=d.projects||[];
  const badge=s=>s==='approved'?'مقبول':s==='rejected'?'مرفوض':'بانتظار المراجعة';
  host.innerHTML=`<div class="admin-notice">راجع طلبات المهن والمهارات والمشاريع. تبقى المشاركات مخفية حتى اختيار «موافقة ونشر».</div><div class="admin-panel"><div class="admin-toolbar"><h2>طلبات الطلبة (${projects.filter(p=>p.status==='pending').length} بانتظار المراجعة)</h2><button class="button small" onclick="adminVocational()">تحديث</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>المشروع</th><th>الطالب</th><th>المجال والنوع</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>${projects.map(p=>`<tr><td><strong>${escapeHtml(p.title)}</strong><p>${escapeHtml(splitCommunityExtras(p.description).text)}</p>${p.image_url?`<a href="${escapeHtml(p.image_url)}" target="_blank" rel="noopener">عرض الصورة</a>`:''}${(()=>{let imgs=[];try{imgs=JSON.parse(p.images_json||'[]')}catch(_){}return imgs.map((u,i)=>`<p><a href="${escapeHtml(u)}" target="_blank" rel="noopener">عرض الصورة الإضافية ${i+1}</a></p>`).join('')})()}${p.phone?`<p>الهاتف: ${escapeHtml(p.phone)}</p>`:''}${p.instagram_url?`<p><a href="${escapeHtml(p.instagram_url)}" target="_blank" rel="noopener">إنستغرام</a></p>`:''}${p.facebook_url?`<p><a href="${escapeHtml(p.facebook_url)}" target="_blank" rel="noopener">فيسبوك</a></p>`:''}${p.contact?`<p>تواصل: ${escapeHtml(p.contact)}</p>`:''}<small>${new Date(Number(p.created_at)).toLocaleString('ar-JO')}</small>${p.admin_note?`<p>ملاحظة الإدارة: ${escapeHtml(p.admin_note)}</p>`:''}</td><td>${escapeHtml(p.student_name)}<br><small>${escapeHtml(p.email)}</small></td><td>${escapeHtml(p.field)}<br>${escapeHtml(p.project_type)}</td><td>${badge(p.status)}</td><td><div class="admin-actions"><button onclick="editVocationalProject('${p.id}')">تعديل</button><button class="danger" onclick="deleteVocationalProject('${p.id}')">حذف</button>${p.status!=='approved'?`<button onclick="reviewVocationalProject('${p.id}','approved')">موافقة ونشر</button>`:''}${p.status!=='rejected'?`<button type="button" class="danger" title="رفض المشروع" aria-label="رفض المشروع" style="background:#c62828;color:#fff;border-color:#c62828" onclick="reviewVocationalProject('${p.id}','rejected')">✕ رفض</button>`:''}${p.status!=='pending'?`<button onclick="reviewVocationalProject('${p.id}','pending')">إعادة للانتظار</button>`:''}</div></td></tr>`).join('')||'<tr><td colspan="5">لا توجد مشاريع مرسلة حتى الآن.</td></tr>'}</tbody></table></div></div>`
 }catch(e){host.innerHTML=`<div class="admin-panel"><h2>تعذر تحميل مشاريع المبادرة</h2><p>${escapeHtml(e.message)}</p><p>تأكد من نشر تحديث الخادم وتسجيل الدخول بحساب الإدارة.</p><button class="button" onclick="adminVocational()">إعادة المحاولة</button></div>`;}
}
async function editVocationalProject(id){
 try{
  const r=await vocationalFetch('/api/vocational-projects?admin=1');const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر تحميل البيانات');
  const p=(d.projects||[]).find(x=>x.id===id);if(!p)throw Error('المشروع غير موجود');
  const ask=(label,value)=>{const v=prompt(label,value||'');return v===null?null:v.trim();};
  const studentName=ask('اسم صاحب المشروع',p.student_name);if(studentName===null)return;
  const title=ask('اسم المشروع',p.title);if(title===null)return;
  const field=ask('المجال',p.field);if(field===null)return;
  const projectType=ask('نوع المشروع (منتج / خدمة / فكرة إبداعية)',p.project_type);if(projectType===null)return;
  const description=ask('وصف المشروع',p.description);if(description===null)return;
  const imageUrl=ask('رابط صورة المشروع (اختياري)',p.image_url);if(imageUrl===null)return;
  const contact=ask('وسيلة تواصل إضافية (اختياري)',p.contact);if(contact===null)return;
  const phone=ask('رقم التواصل (اختياري)',p.phone);if(phone===null)return;
  const instagramUrl=ask('رابط إنستغرام (اختياري)',p.instagram_url);if(instagramUrl===null)return;
  const facebookUrl=ask('رابط فيسبوك (اختياري)',p.facebook_url);if(facebookUrl===null)return;
  let extraImages=[];try{extraImages=JSON.parse(p.images_json||'[]')}catch(_){};const imagesText=ask('روابط الصور الإضافية (رابط في كل سطر)',extraImages.join('\n'));if(imagesText===null)return;const images=imagesText.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const save=await vocationalFetch('/api/vocational-projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update',id,studentName,title,field,projectType,description,imageUrl,contact,phone,instagramUrl,facebookUrl,images})});
  const result=await save.json();if(!save.ok)throw Error(result.error||'تعذر تعديل المشروع');toast(result.message||'تم التعديل');adminVocational();
 }catch(e){toast(e.message||'تعذر تعديل المشروع');}
}
async function deleteVocationalProject(id){
 if(!confirm('هل أنت متأكد من حذف المشروع نهائيًا؟'))return;
 try{const r=await vocationalFetch('/api/vocational-projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',id})});const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر الحذف');toast(d.message||'تم الحذف');adminVocational();}catch(e){toast(e.message||'تعذر حذف المشروع');}
}

async function reviewVocationalProject(id,status){
 let note='';if(status==='rejected'){note=prompt('سبب الرفض (اختياري):')||'';}
 try{const r=await vocationalFetch('/api/vocational-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,status,note})});const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر حفظ القرار');toast(d.message||'تم حفظ القرار');adminVocational();}catch(e){toast(e.message||'تعذر حفظ القرار');}
}


async function loadVocationalMentorsAdmin(){
 const host=document.getElementById('vocational-mentors-admin-list');if(!host)return;
 host.innerHTML='<p>جاري تحميل المساعدين...</p>';
 try{const r=await vocationalFetch('/api/vocational-mentors?admin=1');const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر تحميل المساعدين');const mentors=d.mentors||[];
 host.innerHTML=`<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>الأستاذ</th><th>رقم الهاتف</th><th>التخصص</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${mentors.map(m=>`<tr><td><strong>${escapeHtml(m.name)}</strong>${m.bio?`<p>${escapeHtml(m.bio)}</p>`:''}</td><td dir="ltr">${escapeHtml(m.phone)}</td><td>${escapeHtml(m.specialty)}</td><td>${Number(m.active)===1?'نشط':'مخفي'}</td><td><div class="admin-actions"><button onclick="editVocationalMentor('${m.id}')">تعديل</button><button class="danger" onclick="deleteVocationalMentor('${m.id}')">حذف</button></div></td></tr>`).join('')||'<tr><td colspan="5">لم تضف أي مساعد بعد.</td></tr>'}</tbody></table></div>`;
 }catch(e){host.innerHTML=`<p class="admin-help">${escapeHtml(e.message||'تعذر تحميل القائمة')}</p>`;}
}
async function editVocationalMentor(id){
 try{const r=await vocationalFetch('/api/vocational-mentors?admin=1');const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر تحميل البيانات');const m=(d.mentors||[]).find(x=>x.id===id);if(!m)throw Error('المساعد غير موجود');const f=document.getElementById('vocational-mentor-form');if(!f)return;for(const k of ['id','name','phone','specialty','bio'])f.elements[k].value=m[k]||'';f.elements.active.value=String(m.active?1:0);f.scrollIntoView({behavior:'smooth',block:'center'});
 }catch(e){toast(e.message||'تعذر تحميل بيانات المساعد');}
}
function resetVocationalMentorForm(){const f=document.getElementById('vocational-mentor-form');if(f)f.reset();if(f)f.elements.id.value='';}
async function saveVocationalMentor(e){
 e.preventDefault();const f=e.currentTarget;const data=Object.fromEntries(new FormData(f));data.action='save';data.active=data.active==='1';
 try{const r=await vocationalFetch('/api/vocational-mentors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر حفظ المساعد');toast(d.message||'تم الحفظ');resetVocationalMentorForm();await loadVocationalMentorsAdmin();}catch(err){toast(err.message||'تعذر حفظ المساعد');}
}
async function deleteVocationalMentor(id){if(!confirm('هل أنت متأكد من حذف هذا المساعد؟'))return;try{const r=await vocationalFetch('/api/vocational-mentors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',id})});const d=await r.json();if(!r.ok)throw Error(d.error||'تعذر الحذف');toast(d.message||'تم الحذف');await loadVocationalMentorsAdmin();}catch(e){toast(e.message||'تعذر حذف المساعد');}}

// Owner-account community project moderation.
async function adminCommunityProjects(){
  const host=document.getElementById('admin-content');
  host.innerHTML='<div class="admin-panel"><p>جاري تحميل مشاريع المستخدمين...</p></div>';
  try{
    const response=await vocationalFetch('/api/community-projects?admin=1');
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'تعذر تحميل مشاريع المستخدمين.');
    const projects=data.projects||[];
    const statusLabel=s=>s==='approved'?'مقبول ومنشور':s==='rejected'?'مرفوض':'بانتظار المراجعة';
    const placementLabel=p=>({projects:'المشاريع الشبابية فقط',projects_discounts:'المشاريع الشبابية + خصم سعي',projects_opportunities:'المشاريع الشبابية فقط',opportunities:'المشاريع الشبابية فقط',opportunities_discounts:'المشاريع الشبابية + خصم سعي'}[p]||'المشاريع الشبابية فقط');
    host.innerHTML=`<div class="admin-notice">كل مشروع جديد يصل إلى هنا بحالة «بانتظار المراجعة». عند الموافقة سيظهر المشروع تلقائيًا في الأقسام التي اختارها المستخدم. ويمكن لصاحب المشروع تعديل بيانات مشروعه المنشور من حسابه.</div>
      <div class="admin-panel"><div class="admin-toolbar"><h2>مشاريع المستخدمين (${projects.length})</h2><button class="button small" onclick="adminCommunityProjects()">تحديث</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>المشروع والتفاصيل</th><th>صاحب المشروع</th><th>النشر</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>
      ${projects.map(p=>`<tr><td><strong>${escapeHtml(p.title)}</strong><p>${escapeHtml(splitCommunityExtras(p.description).text)}</p>${p.image_url?`<a href="${escapeHtml(p.image_url)}" target="_blank" rel="noopener noreferrer">عرض الصورة</a>`:''}${p.entity_name?`<p>الجهة: ${escapeHtml(p.entity_name)}</p>`:''}${p.phone?`<p>الهاتف: ${escapeHtml(p.phone)}</p>`:''}${p.contact?`<p>التواصل: ${escapeHtml(p.contact)}</p>`:''}${p.instagram_url?`<p><a href="${escapeHtml(p.instagram_url)}" target="_blank" rel="noopener noreferrer">إنستغرام</a></p>`:''}${p.facebook_url?`<p><a href="${escapeHtml(p.facebook_url)}" target="_blank" rel="noopener noreferrer">فيسبوك</a></p>`:''}<small>تاريخ الإرسال: ${new Date(Number(p.created_at)).toLocaleString('ar-JO')}</small>${p.admin_note?`<p>ملاحظة الإدارة: ${escapeHtml(p.admin_note)}</p>`:''}</td>
      <td>${escapeHtml(p.owner_name||'')}<br><small>${escapeHtml(p.owner_email||'')}</small></td>
      <td>${escapeHtml(placementLabel(p.placement))}<br><small>${escapeHtml(p.field)} · ${escapeHtml(p.project_type)}</small></td>
      <td>${statusLabel(p.status)}</td>
      <td><div class="admin-actions"><button type="button" onclick="editAdminCommunityProject('${p.id}')">تعديل</button>${p.status!=='approved'?`<button type="button" onclick="moderateCommunityProject('${p.id}','approve')">موافقة ونشر</button>`:''}${p.status!=='rejected'?`<button type="button" class="danger" title="رفض المشروع" aria-label="رفض المشروع" style="background:#c62828;color:#fff;border-color:#c62828" onclick="moderateCommunityProject('${p.id}','reject')">✕ رفض</button>`:''}<button type="button" class="danger" onclick="moderateCommunityProject('${p.id}','delete')">حذف المشروع</button></div></td></tr>`).join('')||'<tr><td colspan="5">لا توجد مشاريع مرسلة من المستخدمين.</td></tr>'}
      </tbody></table></div></div>`;
  }catch(error){
    host.innerHTML=`<div class="admin-panel"><h2>تعذر تحميل المشاريع</h2><p>${escapeHtml(error.message)}</p><p class="admin-help">تأكد من نشر نسخة Worker المحدثة، ثم أعد المحاولة.</p><button class="button" onclick="adminCommunityProjects()">إعادة المحاولة</button></div>`;
  }
}
async function moderateCommunityProject(id,action){
  const labels={approve:'الموافقة على المشروع ونشره؟',reject:'رفض المشروع؟',delete:'حذف المشروع نهائيًا؟'};
  if(!confirm(labels[action]||'تأكيد الإجراء؟'))return;
  let note='';
  if(action==='reject')note=prompt('سبب الرفض (اختياري):')||'';
  try{
    const response=await vocationalFetch('/api/community-projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,note})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'تعذر تنفيذ الإجراء.');
    toast(data.message||'تم حفظ الإجراء.');
    await refreshCommunityProjects();
    if(adminTab==='items')loadCommunityProjectsIntoItems();
    else adminCommunityProjects();
  }catch(error){toast(error.message||'تعذر تنفيذ الإجراء.');}
}
