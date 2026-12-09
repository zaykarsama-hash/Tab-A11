// client.mjs — غلاف صغير حول fetch يفعل ما يفعله المتصفح تلقائياً، لكن يدوياً هنا:
//   1) يحفظ الكوكيز من Set-Cookie ويعيد إرسالها (المتصفح يفعل ذلك وحده، Node لا)
//   2) مهلة لكل طلب عبر AbortController
//   3) إعادة محاولة عند فشل الشبكة فقط (وليس عند 4xx — الخطأ المنطقي لا يُصلحه التكرار)
//   4) redirect: "manual" ليرى الكود الـ 302 بنفسه بدل أن يتبعه

const BASE = process.env.BASE_URL || "http://localhost:3000";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Api {
  constructor(base = BASE) {
    this.base = base;
    this.cookies = new Map();
  }

  #cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  #storeCookies(res) {
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      const expired = attrs.some((a) => /max-age=0/i.test(a)) || value === "";
      if (expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  async request(method, path, { body, timeoutMs = 10_000, retries = 2 } = {}) {
    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const headers = { "Content-Type": "application/json" };
        if (this.cookies.size) headers.Cookie = this.#cookieHeader();

        const res = await fetch(this.base + path, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          redirect: "manual",
          signal: controller.signal,
        });
        this.#storeCookies(res);

        // نقرأ الجسم مرة واحدة فقط: JSON إن أمكن وإلا نص
        const text = await res.text();
        let data = text;
        try { data = text ? JSON.parse(text) : null; } catch { /* نص عادي */ }

        return { status: res.status, ok: res.ok, headers: res.headers, data };
      } catch (err) {
        if (attempt >= retries) throw err; // استنفدنا المحاولات
        console.log(`   (فشل الاتصال، إعادة المحاولة ${attempt + 1}...)`);
        await sleep(200);
      } finally {
        clearTimeout(timer);
      }
    }
  }

  get = (path, opts) => this.request("GET", path, opts);
  post = (path, body, opts) => this.request("POST", path, { ...opts, body });
  put = (path, body, opts) => this.request("PUT", path, { ...opts, body });
}

// تسجيل دخول جاهز لحساب التجربة
export async function loginDemo(api) {
  const r = await api.post("/oauth2/password-login", { student_id: "demo", password: "demo123" });
  if (r.status !== 302) throw new Error(`فشل الدخول: ${r.status} ${JSON.stringify(r.data)}`);
  return r;
}

// نترجم رموز الأخطاء إلى كلمات مفهومة، كما تفعل الواجهة الأصلية
const REASONS = {
  already_started: "بدأت هذا الدرس سابقاً",
  prev_lecture_not_completed: "أنهِ الدرس السابق أولاً",
  lecture_not_started: "لم تبدأ هذا الدرس بعد",
  last_lecture_not_completed: "أنهِ كل دروس الفصل قبل الاختبار",
  test_not_started: "لم تبدأ الاختبار",
  already_answered: "أجبت هذا السؤال من قبل",
  prev_question_not_answered: "أجب السؤال السابق أولاً",
  invalid_choice: "اختيار غير صالح",
  not_logged_in: "لست مسجلاً للدخول",
};
export function explain(r) {
  if (r.ok) return "نجح";
  const keys = r.data && typeof r.data === "object" ? Object.keys(r.data) : [];
  const reasons = keys.map((k) => REASONS[k] ?? REASONS[r.data[k]]).filter(Boolean);
  return `فشل (${r.status}): ${reasons.join("، ") || JSON.stringify(r.data)}`;
}
