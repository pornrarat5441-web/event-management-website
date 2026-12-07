import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../../api/AuthProvider.jsx";
import { organizerEventPath, organizerRequest } from "../../../api/organizerApi.js";
import { displayDate } from "../OrganizerWorkspace.jsx";

const outcomes = {
  TICKET_ALREADY_USED: "ตั๋วนี้เช็กอินแล้ว",
  TICKET_NOT_FOUND: "ไม่พบตั๋วในอีเวนต์นี้",
  TICKET_NOT_ACTIVE: "ตั๋วนี้ไม่สามารถใช้เข้างานได้",
  CHECK_IN_NOT_OPEN: "อีเวนต์ยังไม่เปิดเช็กอินหรือปิดเช็กอินแล้ว",
  VALIDATION_ERROR: "รูปแบบรหัสตั๋วไม่ถูกต้อง",
};

async function makeDecoder() {
  if (typeof globalThis.BarcodeDetector === "function") {
    try {
      const formats = await globalThis.BarcodeDetector.getSupportedFormats();
      if (formats.includes("qr_code")) {
        const detector = new globalThis.BarcodeDetector({ formats: ["qr_code"] });
        return async video => (await detector.detect(video))[0]?.rawValue;
      }
    } catch {
      // The local image decoder also works when a device denies native support.
    }
  }
  const { default: decodeQr } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas unavailable");
  return video => {
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    return decodeQr(frame.data, frame.width, frame.height)?.data;
  };
}

export default function CheckInPanel({ eventId, onResult }) {
  const { authenticatedFetch } = useAuth();
  const video = useRef(null);
  const active = useRef(null);
  const camera = useRef({ generation: 0, stream: null, timer: null, read: null, paused: false });
  const [cameraState, setCameraState] = useState("off");
  const [cameraError, setCameraError] = useState("");
  const [token, setToken] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  function releaseCamera() {
    const current = camera.current;
    current.generation += 1;
    window.clearTimeout(current.timer);
    current.stream?.getTracks().forEach(track => track.stop());
    current.stream = null;
    current.read = null;
    if (video.current) video.current.srcObject = null;
  }

  useEffect(() => () => {
    releaseCamera();
    active.current?.abort();
  }, []);

  async function submit(raw) {
    if (active.current) return;
    const value = raw.trim();
    if (!/^[0-9a-f]{64}$/.test(value)) {
      setResult({ error: outcomes.VALIDATION_ERROR });
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setResult(null);
    setBusy(true);
    try {
      const response = await organizerRequest(authenticatedFetch, organizerEventPath(eventId, "check-ins"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrToken: value }), signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setResult({ data: response.data });
        onResult();
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setResult({ error: outcomes[error.code] ?? "ยังยืนยันผลเช็กอินไม่ได้ กรุณาสแกนตั๋วเดิมอีกครั้งหรือดูรายชื่อผู้เข้างาน",
          data: error.code === "TICKET_ALREADY_USED" ? error.details?.[0] : null });
        onResult();
      }
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function schedule(generation) {
    const current = camera.current;
    current.timer = window.setTimeout(async () => {
      if (current.generation !== generation || current.paused) return;
      try {
        const element = video.current;
        const value = element?.readyState >= 2 && !document.hidden && await current.read(element);
        if (current.generation !== generation || current.paused) return;
        if (value && !active.current) {
          current.paused = true;
          setCameraState("paused");
          await submit(value);
          return;
        }
        schedule(generation);
      } catch {
        if (current.generation !== generation) return;
        releaseCamera();
        setCameraState("off");
        setCameraError("อ่านภาพจากกล้องไม่ได้ กรุณาเปิดกล้องอีกครั้งหรือกรอกรหัสตั๋ว");
      }
    }, 220);
  }

  async function startCamera() {
    releaseCamera();
    const current = camera.current;
    const generation = current.generation;
    setCameraState("starting");
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera unavailable");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (current.generation !== generation || !video.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      current.stream = stream;
      const read = await makeDecoder();
      if (current.generation !== generation || !video.current) return;
      current.read = read;
      current.paused = false;
      video.current.srcObject = stream;
      await video.current.play();
      if (current.generation !== generation) return;
      setCameraState("running");
      schedule(generation);
    } catch (error) {
      if (current.generation !== generation) return;
      releaseCamera();
      setCameraState("off");
      setCameraError(error.name === "NotAllowedError"
        ? "เบราว์เซอร์ยังไม่ได้อนุญาตกล้อง สามารถกรอกรหัสตั๋วแทนได้"
        : "เปิดกล้องไม่ได้ กรุณาลองอีกครั้งหรือกรอกรหัสตั๋ว");
    }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow" aria-label="เช็กอินผู้เข้างาน">
      <h2 className="text-xl font-bold">เช็กอินผู้เข้างาน</h2>
      <video ref={video} muted playsInline aria-label="ภาพจากกล้อง"
        className={["running", "paused"].includes(cameraState) ? "aspect-video max-h-80 w-full rounded bg-black object-contain" : "hidden"} />
      <div className="flex flex-wrap gap-3">
        {cameraState === "off" ? (
          <button className="eh-primary" type="button" onClick={startCamera}>เปิดกล้อง</button>
        ) : (
          <button className="rounded border px-3 py-2" type="button"
            onClick={() => { releaseCamera(); setCameraState("off"); }}>หยุดกล้อง</button>
        )}
        {cameraState === "paused" && <button className="eh-primary" type="button" disabled={busy} onClick={() => {
          camera.current.paused = false; setCameraState("running"); schedule(camera.current.generation);
        }}>สแกนอีกครั้ง</button>}
      </div>
      {cameraState === "starting" && <p role="status">กำลังเปิดกล้อง…</p>}
      {cameraError && <p role="alert" className="text-red-700">{cameraError}</p>}
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const value = token;
        setToken("");
        void submit(value);
      }}>
        <label className="grid min-w-0 flex-1 gap-1">รหัส QR เข้างาน
          <input className="w-full rounded-lg border p-2" value={token} onChange={event => setToken(event.target.value)}
            autoComplete="off" spellCheck={false} maxLength={80} required />
        </label>
        <button className="eh-primary" type="submit" disabled={busy || !token.trim()}>เช็กอินด้วยรหัส</button>
      </form>
      {busy && <p role="status">กำลังตรวจสอบตั๋ว…</p>}
      {result && (
        <div role={result.error ? "alert" : "status"} className={`rounded-lg p-3 ${result.error ? "bg-amber-50" : "bg-green-50"}`}>
          <p>{result.error ?? "เช็กอินสำเร็จ"}</p>
          {result.data?.ticketCode && <p>ตั๋ว {result.data.ticketCode}{result.data.attendeeName ? ` · ${result.data.attendeeName}` : ""}</p>}
          {result.data?.checkedInAt && <p>เวลาเช็กอิน {displayDate(result.data.checkedInAt)}</p>}
        </div>
      )}
    </section>
  );
}
