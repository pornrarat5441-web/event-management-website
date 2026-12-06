import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { logout, requestPasswordRecovery } from "../api/authApi.js";
import { useAuth } from "../api/AuthProvider.jsx";

function captureFragment() {
  if (window.location.pathname !== "/reset-password" || !window.location.hash) return null;
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return /^[0-9a-f]{64}$/.test(token ?? "") ? token : null;
}

// The app imports this module before BrowserRouter mounts, including under Strict Mode.
let initialResetToken = captureFragment();

function RecoveryLayout({ title, children }) {
  return <main className="mx-auto max-w-xl space-y-5 px-5 py-12">
    <Link className="text-indigo-800 underline" to="/login">กลับไปเข้าสู่ระบบ</Link>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </section>
  </main>;
}

function useRecoveryRequest() {
  const active = useRef(null);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  async function run(action, payload, onSuccess, onFailure) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setWaiting(true);
    setMessage("");
    try {
      await requestPasswordRecovery(action, payload, controller.signal);
      if (!controller.signal.aborted) await onSuccess();
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error.message || "เชื่อมต่อไม่สำเร็จ กรุณาลองอีกครั้ง");
        onFailure?.(error);
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setWaiting(false);
    }
  }

  return { waiting, message, setMessage, run };
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { waiting, message, run } = useRecoveryRequest();
  return <RecoveryLayout title="ลืมรหัสผ่าน">
    {sent ? <p role="status">หากบัญชีสามารถตั้งรหัสผ่านใหม่ได้ ระบบจะส่งลิงก์ไปยังอีเมลที่ระบุ</p>
      : <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        void run("forgot-password", { email: email.trim().toLowerCase() }, () => setSent(true));
      }}>
        <label className="grid gap-1">อีเมล
          <input name="email" type="email" autoComplete="email" required maxLength={255} value={email}
            onChange={event => setEmail(event.target.value)} className="rounded border p-2" />
        </label>
        {message && <p role="alert" className="text-red-700">{message}</p>}
        <button type="submit" className="eh-primary" disabled={waiting}>{waiting ? "กำลังส่ง…" : "ขอลิงก์ตั้งรหัสผ่านใหม่"}</button>
      </form>}
  </RecoveryLayout>;
}

function validPassword(password) {
  return Array.from(password).length >= 12 && new TextEncoder().encode(password).length <= 72
    && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password);
}

export function ResetPassword() {
  const navigate = useNavigate();
  const { completeLogout } = useAuth();
  const [token, setToken] = useState(() => initialResetToken);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const { waiting, message, setMessage, run } = useRecoveryRequest();

  useEffect(() => {
    initialResetToken = null;
    function readIncomingLink() {
      if (window.location.hash) {
        setToken(captureFragment());
        setMessage("");
      }
    }
    readIncomingLink();
    window.addEventListener("hashchange", readIncomingLink);
    return () => window.removeEventListener("hashchange", readIncomingLink);
  }, [setMessage]);

  function submit(event) {
    event.preventDefault();
    if (!validPassword(password)) {
      setMessage("ใช้รหัสผ่านอย่างน้อย 12 ตัวอักษรและไม่เกิน 72 ไบต์ พร้อมตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก และตัวเลข");
      return;
    }
    if (password !== confirm) {
      setMessage("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
      return;
    }
    void run("reset-password", { token, newPassword: password }, async () => {
      setToken(null);
      setPassword("");
      setConfirm("");
      await logout().catch(() => {});
      completeLogout();
      navigate("/login", { replace: true, state: { message: "ตั้งรหัสผ่านใหม่แล้ว กรุณาเข้าสู่ระบบอีกครั้ง" } });
    }, error => {
      if (error.code === "RESET_TOKEN_INVALID") {
        setToken(null);
        setPassword("");
        setConfirm("");
      }
    });
  }

  return <RecoveryLayout title="ตั้งรหัสผ่านใหม่">
    {!token ? <>
      <p role="status">{message || "ลิงก์ตั้งรหัสผ่านนี้ไม่พร้อมใช้งาน กรุณาขอลิงก์ใหม่"}</p>
      <Link className="eh-primary inline-block" to="/forgot-password">ขอลิงก์ใหม่</Link>
    </> : <form className="space-y-4" onSubmit={submit}>
      <p className="text-sm text-slate-700">อย่างน้อย 12 ตัวอักษร มีตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก และตัวเลข</p>
      <label className="grid gap-1">รหัสผ่านใหม่
        <input name="newPassword" autoComplete="new-password" type={visible ? "text" : "password"} required
          value={password} onChange={event => setPassword(event.target.value)} className="rounded border p-2" />
      </label>
      <label className="grid gap-1">ยืนยันรหัสผ่านใหม่
        <input name="confirmPassword" autoComplete="new-password" type={visible ? "text" : "password"} required
          value={confirm} onChange={event => setConfirm(event.target.value)} className="rounded border p-2" />
      </label>
      <button type="button" aria-pressed={visible} className="text-indigo-800 underline"
        onClick={() => setVisible(value => !value)}>{visible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}</button>
      {message && <p role="alert" className="text-red-700">{message}</p>}
      <button className="eh-primary" type="submit" disabled={waiting}>{waiting ? "กำลังบันทึก…" : "ตั้งรหัสผ่านใหม่"}</button>
    </form>}
  </RecoveryLayout>;
}
