// الدرس 4: اختبار تفاعلي، قراءة النتيجة، وتسجيل الخروج
import readline from "node:readline";
import { Api, loginDemo, explain } from "./client.mjs";

const api = new Api();
await loginDemo(api);
const base = "/api/study/students";

// متطلب: إنهاء الدروس (سنفعلها تلقائياً)
for (const id of [101, 102]) {
  await api.put(`${base}/lectures/${id}`);
  await api.put(`${base}/lectures/${id}/complete`);
}

// محاولة بدء اختبار ثم قراءة الأسئلة
let r = await api.put(`${base}/chapters/1/test`);
console.log("بدء الاختبار →", explain(r));
r = await api.get(`${base}/chapters/1/test`);
const questions = r.data.questions;
console.log("هل الإجابة الصحيحة موجودة في الرد؟", JSON.stringify(questions[0]).includes("correct") ? "نعم" : "لا ← الخادم يخفيها");

// أنت تحل الأسئلة بنفسك
const rl = readline.createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
const ask = async (prompt) => {
  process.stdout.write(prompt);
  const { value } = await lines.next();
  return value ?? "";
};
for (const q of questions) {
  console.log(`\nسؤال ${q.id}: ${q.text}`);
  q.choices.forEach((c) => console.log(`  ${c.id}) ${c.content}`));
  const choice = Number(await ask("اختيارك: "));
  r = await api.put(`${base}/test-questions/${q.id}/answer/choice`, { choice_id: choice });
  console.log("  ←", explain(r));
  if (r.data?.complete) console.log("  انتهى الاختبار:", r.data.complete);
}
rl.close();

// النتيجة تأتي من الخادم
r = await api.get(`${base}/chapters/1/test/result`);
console.log("\nالنتيجة:", r.data);

// خطأ مقصود: إجابة سؤال مجاب سابقاً
r = await api.put(`${base}/test-questions/1/answer/choice`, { choice_id: 1 });
console.log("إعادة الإجابة على سؤال 1 →", explain(r));

// تسجيل الخروج ثم التأكد أن الجلسة انتهت
r = await api.post("/oauth2/logout");
console.log("خروج →", r.status, "| الكوكيز المتبقية:", [...api.cookies.keys()]);
r = await api.get("/oauth2/userinfo");
console.log("userinfo بعد الخروج →", explain(r));
