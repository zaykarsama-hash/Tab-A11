// الدرس 3: تدفق الدروس وقراءة رموز الأخطاء (400)
import { Api, loginDemo, explain } from "./client.mjs";

const api = new Api();
await loginDemo(api);
const base = "/api/study/students";

let r = await api.put(`${base}/lectures/102`);
console.log("بدء الدرس 2 قبل الأول →", explain(r));

r = await api.put(`${base}/lectures/101`);
console.log("بدء الدرس 1            →", explain(r));

r = await api.put(`${base}/lectures/101`);
console.log("بدء الدرس 1 مرة ثانية  →", explain(r));

r = await api.put(`${base}/lectures/101/complete`);
console.log("إنهاء الدرس 1          →", explain(r));

r = await api.put(`${base}/lectures/102`);
console.log("بدء الدرس 2 الآن       →", explain(r));

r = await api.put(`${base}/lectures/102/complete`);
console.log("إنهاء الدرس 2          →", explain(r));

r = await api.get(`${base}/chapters/1/lectures`);
console.log("حالة الدروس:");
console.table(r.data);

// تمرين: الخادم هو من يفرض الترتيب، وليس الواجهة. جرّب إنهاء درس لم تبدأه وانظر الرد.
