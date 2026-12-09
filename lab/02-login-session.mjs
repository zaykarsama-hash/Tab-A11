// الدرس 2: تسجيل الدخول والجلسة (كوكي)
import { Api, explain } from "./client.mjs";

const api = new Api();

let r = await api.get("/oauth2/userinfo");
console.log("1) قبل الدخول  →", r.status, "|", explain(r));

r = await api.post("/oauth2/password-login", { student_id: "demo", password: "خطأ" });
console.log("2) كلمة مرور خاطئة →", r.status, r.data);

r = await api.post("/oauth2/password-login", { student_id: "demo", password: "demo123" });
console.log("3) دخول صحيح →", r.status, "| Location:", r.headers.get("location"));
console.log("   الكوكيز المحفوظة عندنا:", [...api.cookies.keys()]);
// لاحظ: النجاح هنا هو 302 وليس 200، وهذا ما كان يفحصه كود المنصة بـ redirect:"manual"

r = await api.get("/oauth2/userinfo");
console.log("4) بعد الدخول →", r.status, r.data);

// تمرين: اطبع api.cookies ثم احذف الكوكي يدوياً (api.cookies.clear()) وأعد الطلب 4. ماذا يحدث؟ ولماذا؟
