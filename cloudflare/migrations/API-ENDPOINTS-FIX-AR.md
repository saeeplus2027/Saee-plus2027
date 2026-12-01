# إصلاح المشاريع والإحصائيات – سعي بلس

تمت إضافة المسارات التي يستدعيها الموقع فعلياً:

- `GET /api/community-projects` لعرض المشاريع الموافق عليها.
- `GET /api/community-projects?mine=1` لعرض مشاريع المستخدم الحالي.
- `POST /api/community-projects` لإرسال مشروع أو تعديله.
- `GET /api/community-projects?admin=1` لقائمة الإدارة.
- `POST /api/community-projects` لقبول المشروع أو رفضه أو حذفه أو تعديله من الإدارة.
- `GET /api/statistics` لإرجاع إجمالي الحسابات وعدد الحسابات التي أضافت مشاريع.

## النشر

1. افتح مجلد `cloudflare`.
2. انسخ `wrangler.toml.example` إلى `wrangler.toml` إذا لم يكن لديك ملف إعداد حالي.
3. تأكد أن `name` يساوي `saee-plus-api` لأن الواجهة تتصل بهذا العنوان: `https://saee-plus-api.ligagym.workers.dev`.
4. استبدل `database_id` بمعرّف قاعدة D1 الحالية من لوحة Cloudflare، ولا تستخدم معرّفاً تجريبياً أو تنشئ قاعدة جديدة.
5. تأكد أن `database_name` واسم R2 يطابقان الموارد الموجودة في حسابك.
6. انشر من داخل مجلد `cloudflare` بالأمر: `npx wrangler deploy --config wrangler.toml`.

جدول `community_projects` موجود في ترحيل `0004_unified_accounts_community_projects.sql`. إذا لم يكن مطبقاً على قاعدة D1 الحالية، طبّق ملفات migrations غير المطبقة بالترتيب قبل النشر. لا تعِد تطبيق ترحيلات سبق تنفيذها.

تم فحص صياغة JavaScript باستخدام `node --check`. لم يتم الاتصال بحساب Cloudflare أو نشر Worker من هنا.
