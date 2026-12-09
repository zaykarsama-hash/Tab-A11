// mock-server.mjs — خادم تجريبي محلي للتعلم فقط.
// يحاكي "أسلوب" منصة الدروس: جلسة بكوكي، تحويل 302 عند الدخول، رموز أخطاء 400،
// وتصحيح الإجابات داخل الخادم (العميل لا يعرف الإجابة الصحيحة أبداً).
//
// التشغيل:  node mock-server.mjs     (المنفذ 3000 افتراضياً)

import http from "node:http";
import crypto from "node:crypto";

const PORT = process.env.PORT || 3000;

// ---------- بيانات "المنصة" (موجودة في الخادم فقط) ----------
const USERS = { demo: { password: "demo123", name: "Demo Student" } };

const LECTURES = [
  { id: 101, chapterId: 1, seq: 1, title: "push و pop" },
  { id: 102, chapterId: 1, seq: 2, title: "shift و unshift" },
];

const QUESTIONS = [
  { id: 1, text: "ما الذي تعيده arr.push(x)؟",
    choices: ["المصفوفة الجديدة", "الطول الجديد للمصفوفة", "العنصر المضاف"], correct: 2 },
  { id: 2, text: "أي دالة تزيل أول عنصر من المصفوفة؟",
    choices: ["shift", "pop", "unshift"], correct: 1 },
  { id: 3, text: "ما ناتج ['a','b'].includes('c')؟",
    choices: ["true", "false", "undefined"], correct: 2 },
];

// ---------- حالة الجلسات (في الذاكرة) ----------
const sessions = new Map(); // sid -> { studentId, lectures: {}, test: {...} }

// ---------- أدوات صغيرة ----------
function send(res, status, body, headers = {}) {
  const isText = typeof body === "string";
  res.writeHead(status, {
    "Content-Type": isText ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    ...headers,
  });
  res.end(body === undefined ? "" : isText ? body : JSON.stringify(body));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return null; }
}

function getSession(req) {
  const cookie = req.headers.cookie ?? "";
  const m = cookie.match(/(?:^|;\s*)sid=([^;]+)/);
  return m ? sessions.get(m[1]) : undefined;
}

// ---------- الخادم ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const route = `${req.method} ${url.pathname}`;
  console.log(`[server] ${route}`);

  // ----- مسارات عامة (بلا تسجيل دخول) -----
  if (route === "GET /version.txt") return send(res, 200, "1.90.0\n");
  if (route === "GET /public/hello") return send(res, 200, { message: "مرحباً من الخادم", time: new Date().toISOString() });
  if (route === "POST /echo") {
    const body = await readJson(req);
    return send(res, 200, { youSentContentType: req.headers["content-type"], youSentBody: body });
  }

  // ----- الهوية: /oauth2 -----
  if (route === "POST /oauth2/password-login") {
    const body = await readJson(req);
    if (!body?.student_id || !body?.password) return send(res, 400, { error: "missing_fields" });
    const user = USERS[body.student_id];
    if (!user || user.password !== body.password) return send(res, 401, { error: "password_mismatch" });

    const sid = crypto.randomBytes(16).toString("hex");
    sessions.set(sid, { studentId: body.student_id, lectures: {}, test: { started: false, answers: {}, complete: null } });
    // نجاح الدخول = تحويل 302 + كوكي الجلسة (HttpOnly: لا تقرؤه جافاسكربت المتصفح)
    return send(res, 302, "", { Location: "/", "Set-Cookie": `sid=${sid}; HttpOnly; Path=/; SameSite=Lax` });
  }

  if (route === "POST /oauth2/logout") {
    const m = (req.headers.cookie ?? "").match(/sid=([^;]+)/);
    if (m) sessions.delete(m[1]);
    return send(res, 200, { ok: true }, { "Set-Cookie": "sid=; Max-Age=0; Path=/" });
  }

  // أي مسار خارج /api و /oauth2 غير معروف = 404 حقيقي (وليس 401)
  if (!url.pathname.startsWith("/api/") && !url.pathname.startsWith("/oauth2/")) {
    return send(res, 404, { error: "not_found" });
  }

  // ----- كل ما بعد هذا يتطلب جلسة -----
  const s = getSession(req);
  if (!s) return send(res, 401, { error: "not_logged_in" });

  if (route === "GET /oauth2/userinfo") {
    return send(res, 200, {
      id: s.studentId, name: USERS[s.studentId].name, lang_code: "ar",
      available_courses: [{ course_code: "javascript", content_id: "1" }],
    });
  }

  // ----- /api/study -----
  const base = "/api/study/students";
  let m;

  if (route === `GET ${base}/chapters/1/lectures`) {
    return send(res, 200, LECTURES.map((l) => ({
      lecture_id: l.id, title: l.title,
      started_at: s.lectures[l.id]?.startedAt ?? null,
      completed_at: s.lectures[l.id]?.completedAt ?? null,
    })));
  }

  if ((m = url.pathname.match(new RegExp(`^${base}/lectures/(\\d+)(/complete)?$`))) && req.method === "PUT") {
    const lec = LECTURES.find((l) => l.id === Number(m[1]));
    if (!lec) return send(res, 404, { error: "not_found" });
    const state = s.lectures[lec.id];

    if (m[2]) { // /complete
      if (!state) return send(res, 400, { lecture_not_started: true });
      state.completedAt = new Date().toISOString();
      return send(res, 200, {});
    }
    // بدء الدرس
    if (state) return send(res, 400, { already_started: true });
    const prev = LECTURES.find((l) => l.seq === lec.seq - 1);
    if (prev && !s.lectures[prev.id]?.completedAt) return send(res, 400, { prev_lecture_not_completed: true });
    s.lectures[lec.id] = { startedAt: new Date().toISOString(), completedAt: null };
    return send(res, 200, { lecture: { lecture_id: lec.id, started_at: s.lectures[lec.id].startedAt, completed_at: null } });
  }

  if (route === `PUT ${base}/chapters/1/test`) {
    const allDone = LECTURES.every((l) => s.lectures[l.id]?.completedAt);
    if (!allDone) return send(res, 400, { last_lecture_not_completed: true });
    s.test.started = true;
    return send(res, 200, {});
  }

  if (route === `GET ${base}/chapters/1/test`) {
    // لاحظ: الأسئلة تُرسل بلا حقل correct — الإجابة الصحيحة لا تغادر الخادم
    return send(res, 200, {
      work_in_process: s.test.started && !s.test.complete,
      last_answered_question_id: Math.max(0, ...Object.keys(s.test.answers).map(Number)) || null,
      questions: QUESTIONS.map((q) => ({
        id: q.id, text: q.text, choices: q.choices.map((c, i) => ({ id: i + 1, content: c })),
      })),
    });
  }

  if ((m = url.pathname.match(new RegExp(`^${base}/test-questions/(\\d+)/answer/choice$`))) && req.method === "PUT") {
    const q = QUESTIONS.find((x) => x.id === Number(m[1]));
    if (!q) return send(res, 404, { error: "not_found" });
    const body = await readJson(req);
    if (!s.test.started) return send(res, 400, { test_not_started: true });
    if (s.test.answers[q.id]) return send(res, 400, { already_answered: true });
    const prev = QUESTIONS.find((x) => x.id === q.id - 1);
    if (prev && !s.test.answers[prev.id]) return send(res, 400, { prev_question_not_answered: true });
    if (!Number.isInteger(body?.choice_id) || body.choice_id < 1 || body.choice_id > q.choices.length)
      return send(res, 400, { invalid_choice: true });

    s.test.answers[q.id] = { choiceId: body.choice_id, correct: body.choice_id === q.correct }; // التصحيح هنا
    if (Object.keys(s.test.answers).length === QUESTIONS.length) {
      s.test.complete = {
        best_correct_count: Object.values(s.test.answers).filter((a) => a.correct).length,
        completed_at: new Date().toISOString(),
      };
      return send(res, 200, { complete: s.test.complete });
    }
    return send(res, 200, {}); // لا نتيجة فورية للسؤال (نمط "الاختبار")
  }

  if (route === `GET ${base}/chapters/1/test/result`) {
    if (!s.test.complete) return send(res, 404, { error: "no_result" });
    return send(res, 200, {
      correct_count: s.test.complete.best_correct_count, total: QUESTIONS.length,
      results: QUESTIONS.map((q) => ({ question_id: q.id, correct: s.test.answers[q.id].correct })),
    });
  }

  return send(res, 404, { error: "not_found" });
});

server.listen(PORT, () => console.log(`[server] يعمل على http://localhost:${PORT}  (حساب التجربة: demo / demo123)`));
