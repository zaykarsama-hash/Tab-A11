// الدرس 1: أساسيات fetch  —  شغّل الخادم أولاً:  node mock-server.mjs
const BASE = process.env.BASE_URL || "http://localhost:3000";

// 1) GET يعيد نصاً
const r1 = await fetch(`${BASE}/version.txt`);
console.log("1) الحالة:", r1.status, "| ok:", r1.ok, "| النص:", JSON.stringify(await r1.text()));

// 2) GET يعيد JSON — الترويسات تخبرك بنوع المحتوى
const r2 = await fetch(`${BASE}/public/hello`);
console.log("2) Content-Type:", r2.headers.get("content-type"));
console.log("   البيانات:", await r2.json());

// 3) POST بجسم JSON — بدون Content-Type الصحيح قد يرفض الخادم الجسم
const r3 = await fetch(`${BASE}/echo`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ student_id: "demo" }),
});
console.log("3) الخادم استلم:", await r3.json());

// 4) fetch لا يرمي خطأ عند 404 أو 500! عليك فحص status/ok بنفسك
const r4 = await fetch(`${BASE}/no-such-page`);
console.log("4) 404 لم يرمِ استثناء:", r4.status, "| ok:", r4.ok);

// 5) fetch يرمي خطأ فقط عندما لا يصل الطلب أصلاً (الخادم متوقف، DNS، ...)
try {
  await fetch("http://localhost:1/");
} catch (e) {
  console.log("5) خطأ شبكة:", e.message, "| نوع الخطأ:", e.name); // التفاصيل داخل e.cause
}

// تمرين: غيّر الرابط في (2) إلى /public/hello?x=1 وراقب سجل الخادم. هل تغيّر شيء؟
