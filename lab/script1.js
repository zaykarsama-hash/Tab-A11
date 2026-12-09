import { Api } from "./client.mjs";
const api = new Api("https://me-portal.qureo.education");

const r = await api.post("/oauth2/password-login",
  { student_id: process.env.SID, password: process.env.PW });
console.log(r.status);              // 302 = نجاح
console.log((await api.get("/oauth2/userinfo")).data);