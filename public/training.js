const enc = new TextEncoder();

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers
    }
  });

const hex = bytes =>
  [...new Uint8Array(bytes)]
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');

const random = () =>
  hex(crypto.getRandomValues(new Uint8Array(32)));

const hash = async s =>
  hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// Cloudflare runtime: use no more than 100000 iterations.
async function derive(password, salt) {
  const k = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  return hex(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(salt),
        iterations: 100000,
        hash: 'SHA-256'
      },
      k,
      256
    )
  );
}

const cookie = (token, age) =>
  `saee_session=${token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${age}`;

const strongPassword = p => typeof p === 'string' && p.length >= 8 && p.length <= 168 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p);

const emailOk = e =>
  typeof e === 'string' &&
  e.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

const error = (message, status = 400) =>
  json({ error: message }, status);

async function readBody(req) {
  const size = Number(req.headers.get('content-length') || 0);

  if (size > 16 * 1024 * 1024) {
    throw Error('حجم الطلب أكبر من 16 ميغابايت. قلّل عدد الصور في عملية واحدة.');
  }

  const text = await req.text();

  if (new TextEncoder().encode(text).byteLength > 16 * 1024 * 1024) {
    throw Error('حجم الطلب أكبر من 16 ميغابايت. قلّل عدد الصور في عملية واحدة.');
  }

  return JSON.parse(text);
}

async function identity(req, env) {
  const bearer = (req.headers.get('authorization') || '')
    .match(/^Bearer\s+([a-f0-9]{64})$/i)?.[1];
  const cookieToken = (req.headers.get('cookie') || '')
    .match(/(?:^|;\s*)saee_session=([a-f0-9]{64})/)?.[1];
  const token = bearer || cookieToken;

  if (!token) return null;

  return await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.is_admin
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(await hash(token), Date.now())
    .first();
}

async function throttle(env, key, limit = 10) {
  const t = Math.floor(Date.now() / 900000);
  const id = await hash(key + ':' + t);

  await env.DB.prepare(
    `INSERT INTO rate_limits(key, count)
     VALUES (?, 1)
     ON CONFLICT(key)
     DO UPDATE SET count = count + 1`
  ).bind(id).run();

  const row = await env.DB.prepare(
    'SELECT count FROM rate_limits WHERE key = ?'
  ).bind(id).first();

  return row.count <= limit;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';

    // Allow the production GitHub Pages origin by default.
    // SITE_ORIGIN may contain one or more comma-separated origins.
    // Always allow the production GitHub Pages origin. SITE_ORIGIN is additive,
    // not an override, so a mistaken dashboard value cannot break site login.
    const allowed = [...new Set([
      'https://saeeplus2027.github.io',
      ...(env.SITE_ORIGIN || '').split(',')
        .map(x => x.trim().replace(/\/$/, ''))
        .filter(Boolean)
    ])];

    const cors = allowed.includes(origin)
      ? {
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
          'access-control-allow-headers': 'Content-Type, If-Match, Authorization',
          'vary': 'Origin'
        }
      : {};

    const reply = (data, status = 200, extra = {}) =>
      json(data, status, { ...cors, ...extra });

    const fail = (msg, status = 400) =>
      reply({ error: msg }, status);

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
          'access-control-allow-headers': 'Content-Type, If-Match, Authorization',
          'access-control-max-age': '600'
        }
      });
    }

    const path = new URL(req.url).pathname;

    if (!path.startsWith('/api/')) {
      return fail('Not found', 404);
    }

    if (origin && !allowed.includes(origin)) {
      return fail('Origin not allowed', 403);
    }

    if (
      req.method !== 'GET' &&
      (!origin || !allowed.includes(origin))
    ) {
      return fail('Origin required', 403);
    }

    try {

      // =========================================
      // COMMUNITY PROJECTS, SITE STATISTICS, RATINGS
      // These routes are used by the existing GitHub Pages frontend.
      // =========================================
      if (path === '/api/community-projects') {
        const user = await identity(req, env);
        const params = new URL(req.url).searchParams;

        if (req.method === 'GET') {
          if (params.get('admin') === '1') {
            if (!user?.is_admin) return fail('هذه الصفحة للإدارة فقط.', 403);
            const rows = await env.DB.prepare(`
              SELECT p.*, u.name AS student_name, u.email
              FROM community_projects p
              LEFT JOIN users u ON u.id = p.user_id
              ORDER BY p.created_at DESC LIMIT 500
            `).all();
            return reply({ projects: rows.results || [] });
          }
          if (params.get('mine') === '1') {
            if (!user) return fail('سجّل الدخول أولاً.', 401);
            const rows = await env.DB.prepare(`
              SELECT * FROM community_projects
              WHERE user_id = ? ORDER BY created_at DESC LIMIT 200
            `).bind(user.id).all();
            return reply({ projects: rows.results || [] });
          }
          const rows = await env.DB.prepare(`
            SELECT id, title, field, project_type, description, image_url,
                   phone, contact, instagram_url, facebook_url, entity_name,
                   placement, created_at
            FROM community_projects
            WHERE status = 'approved'
            ORDER BY reviewed_at DESC, created_at DESC LIMIT 300
          `).all();
          return reply({ projects: rows.results || [] });
        }

        if (req.method === 'POST') {
          if (!user) return fail('سجّل الدخول أولاً.', 401);
          const body = await readBody(req);
          const action = String(body.action || '').toLowerCase();
          const now = Date.now();

          if (user.is_admin && ['approve', 'reject', 'delete'].includes(action)) {
            const id = String(body.id || '');
            if (!id) return fail('معرّف المشروع غير صالح.');
            if (action === 'delete') {
              await env.DB.prepare('DELETE FROM community_projects WHERE id = ?').bind(id).run();
              return reply({ success: true, message: 'تم حذف المشروع.' });
            }
            const status = action === 'approve' ? 'approved' : 'rejected';
            await env.DB.prepare(`
              UPDATE community_projects
              SET status = ?, admin_note = ?, reviewed_at = ?, updated_at = ?
              WHERE id = ?
            `).bind(status, String(body.note || '').slice(0, 1000), now, now, id).run();
            return reply({ success: true, message: action === 'approve' ? 'تم قبول المشروع ونشره.' : 'تم رفض المشروع.' });
          }

          const id = String(body.id || '');
          const title = String(body.title || '').trim().slice(0, 120);
          const field = String(body.field || '').trim().slice(0, 100);
          const projectType = String(body.projectType || body.project_type || '').trim().slice(0, 60);
          const description = String(body.description || '').trim().slice(0, 10000);
          const imageUrl = String(body.imageUrl || body.image_url || '').trim().slice(0, 2000);
          const placementRaw = String(body.placement || 'projects');
          const placement = ['projects_discounts','projects','opportunities','projects_opportunities','opportunities_discounts'].includes(placementRaw) ? placementRaw : 'projects';
          const phone = String(body.phone || '').trim().slice(0, 60);
          const contact = String(body.contact || '').trim().slice(0, 500);
          const instagram = String(body.instagramUrl || body.instagram_url || '').trim().slice(0, 500);
          const facebook = String(body.facebookUrl || body.facebook_url || '').trim().slice(0, 500);
          const entityName = String(body.entityName || body.entity_name || '').trim().slice(0, 160);

          if (!title || !field || !projectType || !description) return fail('يرجى تعبئة اسم المشروع والمجال والنوع والوصف.');
          if (id) {
            const existing = await env.DB.prepare('SELECT id, user_id FROM community_projects WHERE id = ?').bind(id).first();
            if (!existing) return fail('لم يتم العثور على المشروع.', 404);
            if (!user.is_admin && existing.user_id !== user.id) return fail('لا تملك صلاحية تعديل هذا المشروع.', 403);
            await env.DB.prepare(`
              UPDATE community_projects SET title=?, field=?, project_type=?, description=?,
                image_url=?, phone=?, contact=?, instagram_url=?, facebook_url=?,
                entity_name=?, placement=?, updated_at=? WHERE id=?
            `).bind(title,field,projectType,description,imageUrl,phone,contact,instagram,facebook,entityName,placement,now,id).run();
            return reply({ success: true, message: 'تم تحديث المشروع بنجاح.' });
          }

          const newId = 'cp_' + hex(crypto.getRandomValues(new Uint8Array(12)));
          await env.DB.prepare(`
            INSERT INTO community_projects
              (id,user_id,title,field,project_type,description,image_url,phone,contact,
               instagram_url,facebook_url,entity_name,placement,status,created_at,updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?)
          `).bind(newId,user.id,title,field,projectType,description,imageUrl,phone,contact,instagram,facebook,entityName,placement,now,now).run();
          return reply({ success: true, id: newId, message: 'تم إرسال المشروع للمراجعة.' });
        }
      }

      if (path === '/api/statistics' && req.method === 'GET') {
        // Keep the existing project records intact. The site accepts submissions
        // through both community-projects and vocational-projects, so count the
        // distinct account IDs across BOTH tables (including pending/rejected rows).
        // vocational_projects is created lazily by its API route; ensure it exists
        // before querying so the statistics endpoint also works on older databases.
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS vocational_projects (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          email TEXT NOT NULL,
          title TEXT NOT NULL,
          field TEXT NOT NULL,
          project_type TEXT NOT NULL,
          description TEXT NOT NULL,
          image_url TEXT NOT NULL DEFAULT '',
          contact TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          admin_note TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          reviewed_at INTEGER,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`).run();

        const totals = await env.DB.prepare('SELECT COUNT(*) AS total FROM users').first();
        const projectAccounts = await env.DB.prepare(`
          SELECT COUNT(DISTINCT user_id) AS total
          FROM (
            SELECT user_id FROM community_projects WHERE user_id IS NOT NULL AND user_id <> ''
            UNION
            SELECT user_id FROM vocational_projects WHERE user_id IS NOT NULL AND user_id <> ''
          )
        `).first();
        return reply({
          usersTotal: Number(totals?.total || 0),
          accountsWithProjects: Number(projectAccounts?.total || 0)
        });
      }

      if (path === '/api/ratings') {
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS site_ratings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
          comment TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL
        )`).run();
        if (req.method === 'POST') {
          const body = await readBody(req);
          const stars = Number(body.stars);
          const comment = String(body.comment || '').trim().slice(0, 2000);
          if (!Number.isInteger(stars) || stars < 1 || stars > 5) return fail('اختر تقييماً من نجمة إلى خمس نجوم.');
          await env.DB.prepare('INSERT INTO site_ratings (stars,comment,created_at) VALUES (?,?,?)')
            .bind(stars, comment, Date.now()).run();
          return reply({ success: true, message: 'تم استلام تقييمك. شكرًا لك.' });
        }
        if (req.method === 'GET') {
          const user = await identity(req, env);
          if (!user?.is_admin) return fail('هذه البيانات للإدارة فقط.', 403);
          const rows = await env.DB.prepare('SELECT id,stars,comment,created_at FROM site_ratings ORDER BY created_at DESC LIMIT 1000').all();
          const ratings = rows.results || [];
          const average = ratings.length ? (ratings.reduce((sum, row) => sum + Number(row.stars), 0) / ratings.length).toFixed(2) : null;
          return reply({ ratings, average });
        }
      }

      // =========================================
      // TRAINING COURSES AND ACCOUNT POINTS
      // =========================================
      if (path.startsWith('/api/training/')) {
        // Keep the existing D1 database self-consistent when the Worker is upgraded.
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS training_courses (
          id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
          price REAL NOT NULL DEFAULT 0, location TEXT NOT NULL, start_date TEXT NOT NULL,
          end_date TEXT NOT NULL, discount_percent INTEGER NOT NULL DEFAULT 50,
          discount_points INTEGER NOT NULL DEFAULT 0, full_points INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        )`).run();
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS training_registrations (
          id TEXT PRIMARY KEY, course_id TEXT NOT NULL, user_id TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending', attendance TEXT NOT NULL DEFAULT 'unmarked',
          points_awarded INTEGER NOT NULL DEFAULT 0, payment_method TEXT NOT NULL DEFAULT 'cash',
          points_spent INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
          UNIQUE(course_id,user_id),
          FOREIGN KEY(course_id) REFERENCES training_courses(id) ON DELETE CASCADE,
          FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        )`).run();
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS user_training_points (
          user_id TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0),
          FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        )`).run();
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS training_contact_settings (
          id INTEGER PRIMARY KEY CHECK(id = 1), phone TEXT NOT NULL DEFAULT ''
        )`).run();

        const user = await identity(req, env);
        const ensurePoints = async userId => {
          await env.DB.prepare('INSERT INTO user_training_points (user_id,points) VALUES (?,0) ON CONFLICT(user_id) DO NOTHING').bind(userId).run();
          const row = await env.DB.prepare('SELECT points FROM user_training_points WHERE user_id = ?').bind(userId).first();
          return Number(row?.points || 0);
        };

        if (path === '/api/training/courses' && req.method === 'GET') {
          const rows = await env.DB.prepare(`
            SELECT c.*, COUNT(r.id) AS registrations,
              (SELECT r2.status FROM training_registrations r2 WHERE r2.course_id=c.id AND r2.user_id=?) AS my_status
            FROM training_courses c LEFT JOIN training_registrations r ON r.course_id=c.id
            GROUP BY c.id ORDER BY c.created_at DESC
          `).bind(user?.id || '').all();
          const points = user ? await ensurePoints(user.id) : 0;
          return reply({ courses: rows.results || [], points });
        }

        if (path === '/api/training/contact' && req.method === 'GET') {
          const row = await env.DB.prepare('SELECT phone FROM training_contact_settings WHERE id=1').first();
          return reply({ phone: row?.phone || '' });
        }
        if (path === '/api/training/contact' && req.method === 'POST') {
          if (!user?.is_admin) return fail('هذه العملية للإدارة فقط.', 403);
          const body = await readBody(req);
          const phone = String(body.phone || '').trim().slice(0, 40);
          await env.DB.prepare(`INSERT INTO training_contact_settings (id,phone) VALUES (1,?)
            ON CONFLICT(id) DO UPDATE SET phone=excluded.phone`).bind(phone).run();
          return reply({ success: true, message: 'تم حفظ رقم التواصل.' });
        }

        if (path === '/api/training/course' && req.method === 'POST') {
          if (!user?.is_admin) return fail('هذه العملية للإدارة فقط.', 403);
          const body = await readBody(req);
          const title = String(body.title || '').trim().slice(0, 160);
          const location = String(body.location || '').trim().slice(0, 200);
          const startDate = String(body.startDate || '').trim();
          const endDate = String(body.endDate || '').trim();
          const price = Number(body.price);
          const discountPercent = Math.max(1, Math.min(100, Math.trunc(Number(body.discountPercent) || 50)));
          const discountPoints = Math.max(0, Math.trunc(Number(body.discountPoints) || 0));
          const fullPoints = Math.max(0, Math.trunc(Number(body.fullPoints) || 0));
          if (!title || !location || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !Number.isFinite(price) || price < 0) return fail('تحقق من اسم الدورة والمكان والتواريخ والسعر.');
          const id = 'tc_' + hex(crypto.getRandomValues(new Uint8Array(12)));
          await env.DB.prepare(`INSERT INTO training_courses
            (id,title,description,price,location,start_date,end_date,discount_percent,discount_points,full_points,created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(id,title,String(body.description||'').trim().slice(0,5000),price,location,startDate,endDate,discountPercent,discountPoints,fullPoints,Date.now()).run();
          return reply({ success: true, id, message: 'تمت إضافة الدورة بنجاح.' });
        }

        if (path === '/api/training/admin' && req.method === 'GET') {
          if (!user?.is_admin) return fail('هذه الصفحة للإدارة فقط.', 403);
          const courses = await env.DB.prepare('SELECT * FROM training_courses ORDER BY created_at DESC').all();
          const registrations = await env.DB.prepare(`
            SELECT r.*, c.title, u.name, u.email
            FROM training_registrations r
            JOIN training_courses c ON c.id=r.course_id
            JOIN users u ON u.id=r.user_id
            ORDER BY r.created_at DESC LIMIT 1000
          `).all();
          return reply({ courses: courses.results || [], registrations: registrations.results || [] });
        }

        const deleteMatch = path.match(/^\/api\/training\/course\/([a-zA-Z0-9_-]{1,100})$/);
        if (deleteMatch && req.method === 'DELETE') {
          if (!user?.is_admin) return fail('هذه العملية للإدارة فقط.', 403);
          const id = deleteMatch[1];
          const regs = await env.DB.prepare('SELECT user_id,points_spent FROM training_registrations WHERE course_id=?').bind(id).all();
          const statements = [];
          for (const row of (regs.results || [])) {
            if (Number(row.points_spent) > 0) {
              statements.push(env.DB.prepare(`INSERT INTO user_training_points (user_id,points) VALUES (?,?)
                ON CONFLICT(user_id) DO UPDATE SET points=points+excluded.points`).bind(row.user_id, Number(row.points_spent)));
            }
          }
          statements.push(env.DB.prepare('DELETE FROM training_courses WHERE id=?').bind(id));
          await env.DB.batch(statements);
          return reply({ success: true, message: 'تم حذف الدورة وإعادة النقاط المصروفة إن وجدت.' });
        }

        if (path === '/api/training/register' && req.method === 'POST') {
          if (!user) return fail('سجّل الدخول أولاً.', 401);
          const body = await readBody(req);
          const courseId = String(body.courseId || '');
          const method = String(body.paymentMethod || 'cash');
          if (!['cash','free','discount','points'].includes(method)) return fail('طريقة الاشتراك غير صالحة.');
          const course = await env.DB.prepare('SELECT * FROM training_courses WHERE id=?').bind(courseId).first();
          if (!course) return fail('الدورة غير موجودة.', 404);
          const existing = await env.DB.prepare('SELECT id FROM training_registrations WHERE course_id=? AND user_id=?').bind(courseId,user.id).first();
          if (existing) return fail('لديك طلب تسجيل سابق لهذه الدورة.', 409);
          let spent = 0;
          if (method === 'free' && Number(course.price) !== 0) return fail('هذه الدورة ليست مجانية.');
          if (method === 'discount') spent = Number(course.discount_points) || 0;
          if (method === 'points') spent = Number(course.full_points) || 0;
          if ((method === 'discount' || method === 'points') && spent <= 0) return fail('خيار النقاط غير متاح لهذه الدورة.');
          if (spent > 0) {
            const balance = await ensurePoints(user.id);
            if (balance < spent) return fail('رصيد نقاطك غير كافٍ.');
            await env.DB.prepare('UPDATE user_training_points SET points=points-? WHERE user_id=?').bind(spent,user.id).run();
          }
          const id = 'tr_' + hex(crypto.getRandomValues(new Uint8Array(12)));
          try {
            await env.DB.prepare(`INSERT INTO training_registrations
              (id,course_id,user_id,status,attendance,points_awarded,payment_method,points_spent,created_at)
              VALUES (?,?,?,'pending','unmarked',0,?,?,?)`).bind(id,courseId,user.id,method,spent,Date.now()).run();
          } catch (e) {
            if (spent > 0) await env.DB.prepare('UPDATE user_training_points SET points=points+? WHERE user_id=?').bind(spent,user.id).run();
            return fail('تعذر إنشاء طلب التسجيل؛ ربما لديك طلب سابق.', 409);
          }
          return reply({ success: true, message: 'تم إرسال طلب الاشتراك إلى الإدارة.' });
        }

        if (path === '/api/training/review' && req.method === 'POST') {
          if (!user?.is_admin) return fail('هذه العملية للإدارة فقط.', 403);
          const body = await readBody(req);
          const id = String(body.registrationId || '');
          const status = String(body.status || '');
          if (!['approved','rejected'].includes(status)) return fail('حالة الطلب غير صالحة.');
          const row = await env.DB.prepare('SELECT user_id,status,points_spent FROM training_registrations WHERE id=?').bind(id).first();
          if (!row) return fail('طلب التسجيل غير موجود.', 404);
          if (row.status === 'rejected' && status === 'approved') return fail('لا يمكن إعادة قبول طلب مرفوض بعد إرجاع نقاطه.');
          if (status === 'rejected' && row.status !== 'rejected' && Number(row.points_spent)>0) {
            await env.DB.prepare(`INSERT INTO user_training_points (user_id,points) VALUES (?,?)
              ON CONFLICT(user_id) DO UPDATE SET points=points+excluded.points`).bind(row.user_id,Number(row.points_spent)).run();
          }
          await env.DB.prepare('UPDATE training_registrations SET status=? WHERE id=?').bind(status,id).run();
          return reply({ success: true, message: status==='approved'?'تم قبول طلب الاشتراك.':'تم رفض الطلب وإعادة النقاط إن وجدت.' });
        }

        if (path === '/api/training/attendance' && req.method === 'POST') {
          if (!user?.is_admin) return fail('هذه العملية للإدارة فقط.', 403);
          const body = await readBody(req);
          const id = String(body.registrationId || '');
          const attendance = String(body.attendance || '');
          if (!['present','absent'].includes(attendance)) return fail('حالة الحضور غير صالحة.');
          const row = await env.DB.prepare('SELECT user_id,status,attendance,points_awarded FROM training_registrations WHERE id=?').bind(id).first();
          if (!row) return fail('طلب التسجيل غير موجود.', 404);
          if (row.status !== 'approved') return fail('يجب قبول طلب الاشتراك أولاً.');
          const award = attendance === 'present' ? 10 : 0;
          const delta = award - Number(row.points_awarded || 0);
          if (delta !== 0) {
            await env.DB.prepare(`INSERT INTO user_training_points (user_id,points) VALUES (?,?)
              ON CONFLICT(user_id) DO UPDATE SET points=MAX(0,points+excluded.points)`).bind(row.user_id,delta).run();
          }
          await env.DB.prepare('UPDATE training_registrations SET attendance=?,points_awarded=? WHERE id=?').bind(attendance,award,id).run();
          const balance = await ensurePoints(row.user_id);
          return reply({ success: true, points: award, balance, message: attendance==='present'?'تم تسجيل الحضور ومنح 10 نقاط.':'تم تسجيل الغياب.' });
        }
      }

      // =========================================
      // SERVE MEDIA FROM R2
      // =========================================
      const mediaMatch = path.match(/^\/api\/media\/([a-f0-9]{64}\.(?:png|jpeg|webp|gif))$/);
      if (mediaMatch && req.method === 'GET') {
        const bucket = env.IMAGES || env.BUCKET || env.Bucket;
        if (!bucket) return fail('تخزين الصور غير مهيأ على الخادم.', 503);
        const object = await bucket.get('media/' + mediaMatch[1]);
        if (!object) return fail('الصورة غير موجودة.', 404);
        const headers = new Headers({
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff',
          'etag': object.httpEtag
        });
        object.writeHttpMetadata(headers);
        if (req.headers.get('if-none-match') === object.httpEtag) return new Response(null, { status: 304, headers });
        return new Response(object.body, { status: 200, headers });
      }

      // =========================================
      // GET SITE CONTENT
      // =========================================

      if (path === '/api/content' && req.method === 'GET') {
        const row = await env.DB.prepare(
          'SELECT content, revision FROM site_content WHERE id = 1'
        ).first();

        if (!row) {
          return fail('لم يتم استيراد محتوى الموقع بعد', 503);
        }

        const user = await identity(req, env);

        return reply(
          {
            state: JSON.parse(row.content),
            revision: row.revision,
            canEdit: !!user?.is_admin
          },
          200,
          { etag: `"${row.revision}"` }
        );
      }

      // =========================================
      // CURRENT USER
      // =========================================

      if (path === '/api/me' && req.method === 'GET') {
        const user = await identity(req, env);

        return reply({
          user: user
            ? {
                id: user.id,
                email: user.email,
                name: user.name || '',
                admin: !!user.is_admin
              }
            : null
        });
      }

      // =========================================
      // VOCATIONAL PROJECTS: student submissions + admin moderation
      // =========================================
      if (path === '/api/vocational-projects') {
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS vocational_projects (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          email TEXT NOT NULL,
          title TEXT NOT NULL,
          field TEXT NOT NULL,
          project_type TEXT NOT NULL,
          description TEXT NOT NULL,
          image_url TEXT NOT NULL DEFAULT '',
          contact TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          admin_note TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          reviewed_at INTEGER,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`).run();

        if (req.method === 'GET') {
          const user = await identity(req, env);
          if (new URL(req.url).searchParams.get('admin') === '1') {
            if (!user?.is_admin) return fail('هذه الصفحة للإدارة فقط.', 403);
            const rows = await env.DB.prepare(`SELECT id, user_id, student_name, email, title, field, project_type, description, image_url, contact, status, admin_note, created_at, reviewed_at FROM vocational_projects ORDER BY created_at DESC LIMIT 500`).all();
            return reply({ projects: rows.results || [] });
          }
          const rows = await env.DB.prepare(`SELECT id, student_name, title, field, project_type, description, image_url, contact, created_at FROM vocational_projects WHERE status = 'approved' ORDER BY reviewed_at DESC, created_at DESC LIMIT 200`).all();
          return reply({ projects: rows.results || [] });
        }

        if (req.method === 'POST') {
          const user = await identity(req, env);
          if (!user) return fail('سجّل الدخول أولاً حتى تتمكن من إرسال مشروعك.', 401);
          const body = await readBody(req);
          const studentName = String(body.studentName || '').trim().slice(0, 100);
          const title = String(body.title || '').trim().slice(0, 120);
          const field = String(body.field || '').trim().slice(0, 100);
          const projectType = String(body.projectType || '').trim().slice(0, 40);
          const description = String(body.description || '').trim().slice(0, 2000);
          const imageUrl = String(body.imageUrl || '').trim().slice(0, 1000);
          const contact = String(body.contact || '').trim().slice(0, 160);
          if (!studentName || !title || !field || !projectType || description.length < 10) return fail('أكمل الحقول المطلوبة، واجعل وصف المشروع 10 أحرف على الأقل.');
          if (imageUrl && !/^https:\/\//i.test(imageUrl)) return fail('رابط الصورة يجب أن يبدأ بـ https://');
          if (!['منتج','خدمة','فكرة إبداعية'].includes(projectType)) return fail('نوع المشروع غير صالح.');
          if (!await throttle(env, user.id + ':vocational-submit', 8)) return fail('أرسلت طلبات كثيرة. حاول لاحقاً.', 429);
          const id = 'vp_' + random().slice(0, 24);
          const now = Date.now();
          await env.DB.prepare(`INSERT INTO vocational_projects (id,user_id,student_name,email,title,field,project_type,description,image_url,contact,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?, 'pending', ?)`).bind(id,user.id,studentName,user.email,title,field,projectType,description,imageUrl,contact,now).run();
          return reply({ success: true, message: 'تم إرسال مشروعك إلى الإدارة للمراجعة. لن يظهر للزوار إلا بعد الموافقة.' }, 201);
        }
        return fail('الطريقة غير مدعومة.', 405);
      }

      if (path === '/api/vocational-review' && req.method === 'POST') {
        const user = await identity(req, env);
        if (!user?.is_admin) return fail('هذه العملية متاحة للإدارة فقط.', 403);
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS vocational_projects (
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL, student_name TEXT NOT NULL, email TEXT NOT NULL,
          title TEXT NOT NULL, field TEXT NOT NULL, project_type TEXT NOT NULL, description TEXT NOT NULL,
          image_url TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',
          admin_note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, reviewed_at INTEGER,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`).run();
        const body = await readBody(req);
        const id = String(body.id || '').trim();
        const status = String(body.status || '').trim();
        const note = String(body.note || '').trim().slice(0, 500);
        if (!/^vp_[a-f0-9]{1,24}$/.test(id) || !['approved','rejected','pending'].includes(status)) return fail('بيانات المراجعة غير صالحة.');
        const result = await env.DB.prepare(`UPDATE vocational_projects SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?`).bind(status,note,Date.now(),id).run();
        if (!result.meta.changes) return fail('المشروع غير موجود.',404);
        return reply({ success: true, message: status === 'approved' ? 'تمت الموافقة ونشر المشروع.' : status === 'rejected' ? 'تم رفض المشروع.' : 'أعيد المشروع إلى قائمة الانتظار.' });
      }

      // =========================================
      // VOCATIONAL MENTORS: public directory managed by site admins
      // =========================================
      if (path === '/api/vocational-mentors') {
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS vocational_mentors (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          phone TEXT NOT NULL,
          specialty TEXT NOT NULL,
          bio TEXT NOT NULL DEFAULT '',
          active INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )`).run();

        if (req.method === 'GET') {
          const user = await identity(req, env);
          const isAdminView = new URL(req.url).searchParams.get('admin') === '1';
          if (isAdminView && !user?.is_admin) return fail('هذه الصفحة للإدارة فقط.', 403);
          const rows = isAdminView
            ? await env.DB.prepare(`SELECT id, name, phone, specialty, bio, active, created_at, updated_at FROM vocational_mentors ORDER BY updated_at DESC LIMIT 500`).all()
            : await env.DB.prepare(`SELECT id, name, phone, specialty, bio FROM vocational_mentors WHERE active = 1 ORDER BY name COLLATE NOCASE LIMIT 200`).all();
          return reply({ mentors: rows.results || [] });
        }

        if (req.method === 'POST') {
          const user = await identity(req, env);
          if (!user?.is_admin) return fail('إدارة المساعدين متاحة للإدارة فقط.', 403);
          const body = await readBody(req);
          const action = String(body.action || 'save');
          if (action === 'delete') {
            const id = String(body.id || '').trim();
            if (!/^vm_[a-f0-9]{1,24}$/.test(id)) return fail('معرّف المساعد غير صالح.');
            const result = await env.DB.prepare(`DELETE FROM vocational_mentors WHERE id = ?`).bind(id).run();
            if (!result.meta.changes) return fail('المساعد غير موجود.', 404);
            return reply({ success: true, message: 'تم حذف المساعد.' });
          }
          const id = String(body.id || '').trim();
          const name = String(body.name || '').trim().slice(0, 120);
          const phone = String(body.phone || '').trim().slice(0, 40);
          const specialty = String(body.specialty || '').trim().slice(0, 160);
          const bio = String(body.bio || '').trim().slice(0, 1000);
          const active = body.active === false || body.active === 0 || body.active === '0' ? 0 : 1;
          if (!name || !phone || !specialty) return fail('أدخل اسم الأستاذ ورقم الهاتف والتخصص.');
          if (!/^[+0-9٠-٩۰-۹()\-\s]{7,40}$/.test(phone)) return fail('رقم الهاتف غير صالح.');
          const now = Date.now();
          if (id) {
            if (!/^vm_[a-f0-9]{1,24}$/.test(id)) return fail('معرّف المساعد غير صالح.');
            const result = await env.DB.prepare(`UPDATE vocational_mentors SET name=?, phone=?, specialty=?, bio=?, active=?, updated_at=? WHERE id=?`).bind(name,phone,specialty,bio,active,now,id).run();
            if (!result.meta.changes) return fail('المساعد غير موجود.',404);
            return reply({ success: true, message: 'تم تحديث بيانات المساعد.' });
          }
          const newId = 'vm_' + random().slice(0, 24);
          await env.DB.prepare(`INSERT INTO vocational_mentors (id,name,phone,specialty,bio,active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)`).bind(newId,name,phone,specialty,bio,active,now,now).run();
          return reply({ success: true, message: 'تمت إضافة المساعد بنجاح.' }, 201);
        }
        return fail('الطريقة غير مدعومة.', 405);
      }

      // =========================================
      // ADMIN LOGIN
      // =========================================

      if (path === '/api/admin-login' && req.method === 'POST') {
        if (
          !await throttle(
            env,
            (req.headers.get('cf-connecting-ip') || 'unknown') +
              ':admin-login',
            8
          )
        ) {
          return fail('محاولات كثيرة، حاول لاحقاً', 429);
        }

        const b = await readBody(req);

        const supplied =
          typeof b.password === 'string' ? b.password : '';

        if (!supplied || supplied.length > 128) {
          return fail('كلمة المرور غير صحيحة', 401);
        }

        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS admin_credentials (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            updated_at INTEGER NOT NULL
          )
        `).run();

        const credential = await env.DB.prepare(
          `SELECT salt, password_hash
           FROM admin_credentials
           WHERE id = 1`
        ).first();

        if (credential) {
          // Existing permanent admin password.
          const candidate = await derive(
            supplied,
            credential.salt
          );

          if (candidate !== credential.password_hash) {
            return fail('كلمة المرور غير صحيحة', 401);
          }
        } else {
          // First login uses the Cloudflare bootstrap secret.
          // Support both the current secret name and the legacy variable name.
          const bootstrapPassword = env.ADMIN_BOOTSTRAP_KEY || env.ADMIN_PASSWORD;
          if (!bootstrapPassword) {
            return fail(
              'إعداد ADMIN_BOOTSTRAP_KEY غير موجود في Cloudflare',
              503
            );
          }

          if (
            (await hash(supplied)) !==
            (await hash(bootstrapPassword))
          ) {
            return fail('كلمة المرور غير صحيحة', 401);
          }
        }

        const email = String(
          env.ADMIN_USER_EMAIL || 'admin@saee.local'
        ).trim().toLowerCase();

        const existing = await env.DB.prepare(
          'SELECT id FROM users WHERE email = ?'
        ).bind(email).first();

        let userId;

        if (existing) {
          userId = existing.id;

          await env.DB.prepare(
            'UPDATE users SET is_admin = 1 WHERE id = ?'
          ).bind(userId).run();
        } else {
          userId = crypto.randomUUID();

          const salt = random();
          const password_hash = await derive(random(), salt);

          await env.DB.prepare(`
            INSERT INTO users
              (id, email, salt, password_hash, is_admin)
            VALUES (?, ?, ?, ?, 1)
          `).bind(
            userId,
            email,
            salt,
            password_hash
          ).run();
        }

        const token = random();

        await env.DB.prepare(`
          INSERT INTO sessions
            (token_hash, user_id, expires_at)
          VALUES (?, ?, ?)
        `).bind(
          await hash(token),
          userId,
          Date.now() + 7 * 86400000
        ).run();

        // Return the opaque session token to the static frontend as well as
        // setting the legacy cookie. GitHub Pages and workers.dev are different
        // sites, so browsers may block the cookie; the frontend stores this
        // token locally and sends it as an Authorization: Bearer header.
        return reply(
          {
            message: 'تم تسجيل دخول الإدارة',
            needsPasswordSetup: !credential,
            token
          },
          200,
          { 'set-cookie': cookie(token, 604800) }
        );
      }

      // =========================================
      // CHANGE ADMIN PASSWORD
      // =========================================

      if (
        path === '/api/admin-change-password' &&
        req.method === 'POST'
      ) {
        const user = await identity(req, env);

        if (!user?.is_admin) {
          return fail(
            'يجب تسجيل الدخول إلى الإدارة أولاً',
            401
          );
        }

        const ip =
          req.headers.get('cf-connecting-ip') || 'unknown';

        if (
          !await throttle(
            env,
            ip + ':admin-change-password',
            5
          )
        ) {
          return fail('محاولات كثيرة، حاول لاحقاً', 429);
        }

        const b = await readBody(req);

        const currentPassword =
          typeof b.currentPassword === 'string'
            ? b.currentPassword
            : '';

        const newPassword =
          typeof b.newPassword === 'string'
            ? b.newPassword
            : '';

        if (
          newPassword.length < 12 ||
          newPassword.length > 128
        ) {
          return fail(
            'كلمة المرور الجديدة يجب أن تكون بين 12 و128 حرفاً'
          );
        }

        if (currentPassword === newPassword) {
          return fail('اختر كلمة مرور مختلفة عن الحالية');
        }

        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS admin_credentials (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            updated_at INTEGER NOT NULL
          )
        `).run();

        const credential = await env.DB.prepare(
          `SELECT salt, password_hash
           FROM admin_credentials
           WHERE id = 1`
        ).first();

        if (credential) {
          const candidate = await derive(
            currentPassword,
            credential.salt
          );

          if (candidate !== credential.password_hash) {
            return fail(
              'كلمة المرور الحالية غير صحيحة',
              401
            );
          }
        } else {
          // The current session was created after verifying
          // the ADMIN_PASSWORD bootstrap secret.
          const bootstrapPassword = env.ADMIN_BOOTSTRAP_KEY || env.ADMIN_PASSWORD;
          if (
            !bootstrapPassword ||
            (await hash(currentPassword)) !==
              (await hash(bootstrapPassword))
          ) {
            return fail(
              'كلمة المرور الحالية غير صحيحة',
              401
            );
          }
        }

        const salt = random();
        const password_hash = await derive(
          newPassword,
          salt
        );

        await env.DB.prepare(`
          INSERT INTO admin_credentials
            (id, salt, password_hash, updated_at)
          VALUES (1, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            salt = excluded.salt,
            password_hash = excluded.password_hash,
            updated_at = excluded.updated_at
        `).bind(
          salt,
          password_hash,
          Date.now()
        ).run();

        return reply({
          success: true,
          message:
            'تم تغيير كلمة المرور. سجّل الدخول مجدداً.'
        });
      }

      // =========================================
      // SAVE SITE CONTENT
      // =========================================

      const user = await identity(req, env);

      if (path === '/api/content' && req.method === 'PUT') {
        if (!user?.is_admin) {
          return fail(
            'يجب تسجيل الدخول إلى الإدارة أولاً',
            401
          );
        }

        const b = await readBody(req);
        const content = b.state || b.content || b;

        if (
          !content ||
          content.version !== 1 ||
          !Array.isArray(content.items) ||
          !Array.isArray(content.services) ||
          !Array.isArray(content.places)
        ) {
          return fail('محتوى غير صالح');
        }

        // Move embedded image data to R2 before writing the JSON to D1.
        // This keeps the database row small even when the admin uploads many images.
        const bucket = env.IMAGES || env.BUCKET || env.Bucket;
        const uploadedImages = new Map();
        async function externalizeImage(value) {
          if (typeof value !== 'string' || !value.startsWith('data:image/')) return value;
          if (!bucket) throw Error('تخزين الصور غير مهيأ. اربط R2 بالـ Worker باسم BUCKET أو Bucket.');
          if (uploadedImages.has(value)) return uploadedImages.get(value);
          const promise = (async () => {
            const match = /^data:image\/(png|jpeg|webp|gif);base64,([a-zA-Z0-9+/=]+)$/.exec(value);
            if (!match) throw Error('صيغة إحدى الصور غير صالحة.');
            const binary = atob(match[2]);
            if (binary.length > 8 * 1024 * 1024) throw Error('إحدى الصور أكبر من 8 ميغابايت بعد المعالجة.');
            const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
            const digest = await crypto.subtle.digest('SHA-256', bytes);
            const key = hex(digest) + '.' + match[1];
            await bucket.put('media/' + key, bytes, { httpMetadata: { contentType: 'image/' + match[1], cacheControl: 'public, max-age=31536000, immutable' } });
            return new URL('/api/media/' + key, req.url).href;
          })();
          uploadedImages.set(value, promise);
          return promise;
        }
        for (const item of content.items) {
          for (const key of ['image', 'shopImage1', 'shopImage2']) {
            if (item && item[key]) item[key] = await externalizeImage(item[key]);
          }
          if (item && Array.isArray(item.shopImages)) {
            item.shopImages = await Promise.all(item.shopImages.map(externalizeImage));
          }
        }
        if (content.images && typeof content.images === 'object') {
          for (const key of Object.keys(content.images)) content.images[key] = await externalizeImage(content.images[key]);
        }
        const str = JSON.stringify(content);
        if (new TextEncoder().encode(str).byteLength > 1500000) {
          return fail('حجم النصوص والبيانات المتبقية كبير جدًا بعد فصل الصور. اختصر بعض النصوص أو احفظ عددًا أقل من العناصر في المرة الواحدة.', 413);
        }

        const headerRevision = Number(
          (req.headers.get('if-match') || '')
            .replaceAll('"', '')
        );

        const expected = Number(
          b.expected_revision ?? headerRevision
        );

        if (!Number.isFinite(expected)) {
          return fail('رقم مراجعة المحتوى مفقود', 400);
        }

        const result = await env.DB.prepare(`
          UPDATE site_content
          SET content = ?, revision = revision + 1
          WHERE id = 1 AND revision = ?
        `).bind(str, expected).run();

        if (!result.meta.changes) {
          return fail(
            'تم تعديل المحتوى من مكان آخر، حدّث الصفحة ثم أعد المحاولة',
            409
          );
        }

        const row = await env.DB.prepare(
          'SELECT revision FROM site_content WHERE id = 1'
        ).first();

        return reply(
          {
            state: content,
            revision: row.revision,
            canEdit: true
          },
          200,
          { etag: `"${row.revision}"` }
        );
      }


      // =========================================
      // PER-ACCOUNT DISCOUNT USAGE (24 HOURS)
      // Each authenticated account has an independent cooldown per discount.
      // =========================================
      if (
        path === '/api/discount-usage' &&
        (req.method === 'GET' || req.method === 'POST')
      ) {
        const user = await identity(req, env);
        if (!user) return fail('سجّل الدخول أولاً لاستخدام الخصم.', 401);

        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS discount_usage_accounts (
            user_id TEXT NOT NULL,
            discount_id TEXT NOT NULL,
            used_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            PRIMARY KEY (user_id, discount_id)
          )
        `).run();

        if (req.method === 'GET') {
          const now = Date.now();
          const rows = await env.DB.prepare(`
            SELECT discount_id, used_at, expires_at
            FROM discount_usage_accounts
            WHERE user_id = ? AND expires_at > ?
          `).bind(user.id, now).all();
          const usages = {};
          for (const row of (rows.results || [])) {
            usages[row.discount_id] = {
              usedAt: Number(row.used_at),
              expiresAt: Number(row.expires_at)
            };
          }
          return reply({ usages });
        }

        const ip = req.headers.get('cf-connecting-ip') || 'unknown';
        if (!await throttle(env, ip + ':discount-use', 40)) {
          return fail('تم تجاوز عدد المحاولات. حاول لاحقاً.', 429);
        }

        const body = await readBody(req);
        const discountId = String(body.discountId || '').trim();
        if (!/^[a-zA-Z0-9_-]{1,200}$/.test(discountId)) {
          return fail('معرّف الخصم غير صالح.');
        }

        const now = Date.now();
        const expiresAt = now + 24 * 60 * 60 * 1000;
        const result = await env.DB.prepare(`
          INSERT INTO discount_usage_accounts
            (user_id, discount_id, used_at, expires_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id, discount_id) DO UPDATE SET
            used_at = excluded.used_at,
            expires_at = excluded.expires_at
          WHERE discount_usage_accounts.expires_at <= ?
        `).bind(user.id, discountId, now, expiresAt, now).run();

        const row = await env.DB.prepare(`
          SELECT used_at, expires_at
          FROM discount_usage_accounts
          WHERE user_id = ? AND discount_id = ?
        `).bind(user.id, discountId).first();

        if (!result.meta.changes && row && Number(row.expires_at) > now) {
          return reply({
            success: false,
            alreadyUsed: true,
            usedAt: Number(row.used_at),
            expiresAt: Number(row.expires_at),
            remainingMs: Number(row.expires_at) - now
          }, 409);
        }

        return reply({
          success: true,
          usedAt: Number(row.used_at),
          expiresAt: Number(row.expires_at),
          remainingMs: Math.max(0, Number(row.expires_at) - now)
        });
      }

      // =========================================
      // LOGOUT
      // =========================================

      // ACCOUNT PROFILE: rename account
      if (path === '/api/account/name' && req.method === 'POST') {
        const user = await identity(req, env);
        if (!user) return fail('سجّل الدخول أولاً', 401);
        const b = await readBody(req);
        const name = String(b.name || '').trim();
        if (!name || name.length > 100) return fail('الاسم مطلوب ويجب ألا يتجاوز 100 حرف');
        await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.id).run();
        return reply({ success: true, name, message: 'تم تغيير اسم الحساب بنجاح.' });
      }

      // ACCOUNT PROFILE: permanently delete account and its sessions
      if (path === '/api/account/delete' && req.method === 'POST') {
        const user = await identity(req, env);
        if (!user) return fail('سجّل الدخول أولاً', 401);
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS resets (
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`).run();
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS discount_usage_accounts (
          user_id TEXT NOT NULL, discount_id TEXT NOT NULL, used_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL, PRIMARY KEY (user_id, discount_id)
        )`).run();
        await env.DB.batch([
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
          env.DB.prepare('DELETE FROM resets WHERE user_id = ?').bind(user.id),
          env.DB.prepare('DELETE FROM discount_usage_accounts WHERE user_id = ?').bind(user.id),
          env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id)
        ]);
        return reply({ success: true, message: 'تم حذف الحساب نهائياً.' }, 200, { 'set-cookie': cookie('', 0) });
      }

      if (path === '/api/logout' && req.method === 'POST') {
        const bearer = (req.headers.get('authorization') || '')
          .match(/^Bearer\s+([a-f0-9]{64})$/i)?.[1];
        const cookieToken = (req.headers.get('cookie') || '')
          .match(/saee_session=([a-f0-9]{64})/)?.[1];
        const token = bearer || cookieToken;

        if (token) {
          await env.DB.prepare(
            'DELETE FROM sessions WHERE token_hash = ?'
          ).bind(await hash(token)).run();
        }

        return reply(
          { message: 'تم تسجيل الخروج' },
          200,
          { 'set-cookie': cookie('', 0) }
        );
      }

      // CHANGE PASSWORD (authenticated account)
      if (path === '/api/change-password' && req.method === 'POST') {
        const user = await identity(req, env);
        if (!user) return fail('سجّل الدخول أولاً لتغيير كلمة المرور', 401);

        const b = await readBody(req);
        const currentPassword = typeof b.currentPassword === 'string' ? b.currentPassword : '';
        const newPassword = typeof b.newPassword === 'string' ? b.newPassword : '';
        if (!strongPassword(newPassword)) {
          return fail('كلمة المرور يجب أن تكون بين 8 و168 حرفاً، وتتضمن حرفاً كبيراً وصغيراً ورقماً ورمزاً واحداً على الأقل.');
        }
        if (currentPassword === newPassword) {
          return fail('اختر كلمة مرور مختلفة عن الحالية');
        }

        const account = await env.DB.prepare(
          'SELECT salt, password_hash FROM users WHERE id = ?'
        ).bind(user.id).first();
        if (!account || (await derive(currentPassword, account.salt)) !== account.password_hash) {
          return fail('كلمة المرور الحالية غير صحيحة', 401);
        }

        const salt = random();
        const password_hash = await derive(newPassword, salt);
        await env.DB.batch([
          env.DB.prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?').bind(salt, password_hash, user.id),
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id)
        ]);
        return reply({ success: true, message: 'تم تغيير كلمة المرور. سجّل الدخول مجدداً.' }, 200,
          { 'set-cookie': cookie('', 0) });
      }

      // =========================================
      // OTHER ACCOUNT ROUTES
      // =========================================

      if (
        ![
          '/api/signup',
          '/api/login',
          '/api/reset-request',
          '/api/reset-confirm'
        ].includes(path) ||
        req.method !== 'POST'
      ) {
        return fail('Not found', 404);
      }

      const ip =
        req.headers.get('cf-connecting-ip') || 'unknown';

      if (
        !await throttle(
          env,
          ip + ':' + path,
          path === '/api/login' ? 12 : 5
        )
      ) {
        return fail('محاولات كثيرة، حاول لاحقاً', 429);
      }

      const b = await readBody(req);

      const email = String(b.email || '')
        .trim()
        .toLowerCase();

      if (path !== '/api/reset-confirm' && !emailOk(email)) {
        return fail('البريد الإلكتروني غير صالح');
      }

      // SIGNUP
      if (path === '/api/signup') {
        if (
          !strongPassword(b.password)
        ) {
          return fail(
            'كلمة المرور يجب أن تكون بين 8 و168 حرفاً، وتتضمن حرفاً كبيراً وصغيراً ورقماً ورمزاً واحداً على الأقل.'
          );
        }

        const exists = await env.DB.prepare(
          'SELECT id FROM users WHERE email = ?'
        ).bind(email).first();

        if (exists) {
          return reply({
            message:
              'إذا كان البريد غير مستخدم، يمكنك تسجيل الدخول بعد إنشاء الحساب.'
          });
        }

        const salt = random();
        const password_hash = await derive(
          b.password,
          salt
        );

        await env.DB.prepare(`
          INSERT INTO users
            (id, email, name, salt, password_hash, is_admin)
          VALUES (?, ?, ?, ?, ?, 0)
        `).bind(
          crypto.randomUUID(),
          email,
          String(b.name || '').trim().slice(0, 100),
          salt,
          password_hash
        ).run();

        const newUser = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        const token = random();
        await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
          .bind(await hash(token), newUser.id, Date.now() + 7 * 86400000).run();
        return reply({ message: 'تم إنشاء الحساب وتسجيل دخولك بنجاح.', token, expiresIn: 604800 }, 200,
          { 'set-cookie': cookie(token, 604800) });
      }

      // NORMAL LOGIN
      if (path === '/api/login') {
        const row = await env.DB.prepare(
          'SELECT * FROM users WHERE email = ?'
        ).bind(email).first();

        const candidate = await derive(
          String(b.password || ''),
          row?.salt || random()
        );

        if (!row || candidate !== row.password_hash) {
          return fail('بيانات الدخول غير صحيحة', 401);
        }

        const token = random();

        await env.DB.prepare(`
          INSERT INTO sessions
            (token_hash, user_id, expires_at)
          VALUES (?, ?, ?)
        `).bind(
          await hash(token),
          row.id,
          Date.now() + 7 * 86400000
        ).run();

        return reply(
          { message: 'تم تسجيل الدخول', token, expiresIn: 604800 },
          200,
          { 'set-cookie': cookie(token, 604800) }
        );
      }

      // PASSWORD RESET REQUEST
      if (path === '/api/reset-request') {
        // Fail clearly when email delivery is not configured; otherwise the UI
        // could claim a message was sent even though no provider was contacted.
        if (!env.RESEND_API_KEY || !env.FROM_EMAIL || !env.SITE_URL) {
          return fail(
            'خدمة استعادة كلمة المرور غير مفعّلة بعد. يرجى التواصل مع إدارة الموقع.',
            503
          );
        }

        const row = await env.DB.prepare(
          'SELECT id FROM users WHERE email = ?'
        ).bind(email).first();

        // Keep the response generic so the endpoint does not reveal whether an
        // email address has an account.
        if (row) {
          const token = random();
          const tokenHash = await hash(token);
          const expiresAt = Date.now() + 30 * 60 * 1000;

          await env.DB.prepare(`
            INSERT INTO resets (token_hash, user_id, expires_at)
            VALUES (?, ?, ?)
          `).bind(tokenHash, row.id, expiresAt).run();

          const base = String(env.SITE_URL).trim().replace(/\/+$/, '');
          const separator = base.includes('?') ? '&' : '?';
          const link = `${base}${separator}reset_token=${encodeURIComponent(token)}#account`;

          let mailResponse;
          try {
            mailResponse = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${env.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                from: env.FROM_EMAIL,
                to: [email],
                subject: 'استعادة كلمة مرور سعي بلس',
                text: 'وصلنا طلب لاستعادة كلمة مرور حسابك في سعي بلس.\n\n' +
                  'لتعيين كلمة مرور جديدة، افتح الرابط التالي خلال 30 دقيقة فقط:\n' +
                  link + '\n\nإذا لم تطلب الاستعادة، تجاهل هذه الرسالة.'
              })
            });
          } catch (_) {
            mailResponse = null;
          }

          if (!mailResponse || !mailResponse.ok) {
            await env.DB.prepare(
              'DELETE FROM resets WHERE token_hash = ?'
            ).bind(tokenHash).run();
            return fail(
              'تعذّر إرسال رسالة الاستعادة. تأكد إدارة الموقع من إعداد خدمة البريد ثم حاول مجددًا.',
              502
            );
          }
        }

        return reply({
          message: 'إذا كان البريد مسجلاً، فستصلك رسالة استعادة خلال دقائق. افحص مجلد الرسائل غير المرغوب فيها أيضًا.'
        });
      }

      // PASSWORD RESET CONFIRM
      if (path === '/api/reset-confirm') {
        if (
          !/^[a-f0-9]{64}$/.test(String(b.token || '')) ||
          !strongPassword(b.password)
        ) {
          return fail('رابط أو كلمة مرور غير صالحة');
        }

        const tokenHash = await hash(b.token);

        const row = await env.DB.prepare(`
          SELECT user_id FROM resets
          WHERE token_hash = ? AND expires_at > ?
        `).bind(tokenHash, Date.now()).first();

        if (!row) {
          return fail('الرابط منتهي أو مستخدم', 400);
        }

        const salt = random();
        const password_hash = await derive(
          b.password,
          salt
        );

        await env.DB.batch([
          env.DB.prepare(
            'UPDATE users SET salt = ?, password_hash = ? WHERE id = ?'
          ).bind(salt, password_hash, row.user_id),

          env.DB.prepare(
            'DELETE FROM sessions WHERE user_id = ?'
          ).bind(row.user_id),

          env.DB.prepare(
            'DELETE FROM resets WHERE user_id = ?'
          ).bind(row.user_id)
        ]);

        return reply({
          message: 'تم تغيير كلمة المرور'
        });
      }

    } catch (e) {
      console.error('Saee Plus Worker Error:', e);

      return fail(
        'تعذر إكمال العملية. راجع سجلات Worker في Cloudflare.',
        500
      );
    }
  }
};
