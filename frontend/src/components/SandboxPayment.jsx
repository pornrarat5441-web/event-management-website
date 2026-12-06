import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../api/AuthProvider.jsx';
import { getPaymentStatus, initiatePayment } from '../api/paymentApi.js';

const money = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' });
const date = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Bangkok' });
const statusLabels = {
    PENDING: 'รอดำเนินการ', PAID: 'ได้รับการยืนยันยอดชำระ', EXPIRED: 'QR หมดอายุ', FAILED: 'ชำระไม่สำเร็จ',
    CANCELLED: 'ยกเลิกแล้ว', PROCESSING: 'กำลังดำเนินการ', COMPLETED: 'คืนเงิน Sandbox สำเร็จ',
};

function loadRequest(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}

function saveRequest(key, value) {
    try {
        if (value) sessionStorage.setItem(key, JSON.stringify(value));
        else sessionStorage.removeItem(key);
    } catch { /* The in-memory key still supports retry in this tab. */ }
}

function shouldPoll(payment) {
    return payment.status === 'PENDING' || payment.fulfillment === 'PROCESSING'
        || payment.refunds?.some(refund => ['PROCESSING', 'PENDING'].includes(refund.status));
}

export default function SandboxPayment({ kind, parentId, paymentId, enabled, live, refreshParent, readOnly = false }) {
    const { user, authenticatedFetch } = useAuth();
    const [localPayment, setLocalPayment] = useState(null);
    const [payment, setPayment] = useState(null);
    const [error, setError] = useState('');
    const [creating, setCreating] = useState(false);
    const [reload, setReload] = useState(0);
    const [now, setNow] = useState(() => Date.now());
    const mutation = useRef(null);
    const selected = localPayment && localPayment.replaces === paymentId ? localPayment.id : paymentId;
    const storageKey = `eventhub:payment:${user.id}:${kind}:${parentId}`;
    const pending = useRef(loadRequest(storageKey));
    const lastOutcome = useRef(null);
    const current = payment?.id === selected ? payment : null;

    useEffect(() => () => mutation.current?.abort(), []);
    useEffect(() => {
        if (!selected) return undefined;
        const controller = new AbortController();
        let timer;
        let busy = false;
        async function refresh(initial = false) {
            if (controller.signal.aborted || busy || (!initial && document.visibilityState === 'hidden')) return;
            busy = true;
            try {
                const next = await getPaymentStatus(authenticatedFetch, selected, controller.signal);
                if (controller.signal.aborted) return;
                setPayment(next);
                setError('');
                setNow(Date.now());
                const outcome = `${next.id}:${next.status}:${next.fulfillment}`;
                if (outcome !== lastOutcome.current && (next.fulfillment || next.status !== 'PENDING') && !readOnly) {
                    refreshParent?.(value => value + 1);
                }
                lastOutcome.current = outcome;
                if (enabled && document.visibilityState === 'visible' && shouldPoll(next)) timer = setTimeout(refresh, 3500);
            } catch (failure) {
                if (!controller.signal.aborted) setError(failure.message);
            } finally { busy = false; }
        }
        function onVisibilityChange() {
            clearTimeout(timer);
            if (document.visibilityState === 'visible') void refresh();
        }
        document.addEventListener('visibilitychange', onVisibilityChange);
        void refresh(true);
        return () => {
            controller.abort();
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [authenticatedFetch, selected, enabled, reload, readOnly, refreshParent]);

    const cutoff = current?.qrExpiresAt ? Date.parse(current.qrExpiresAt) : null;
    useEffect(() => {
        if (!cutoff || !current?.qrPayload) return undefined;
        const timer = setTimeout(() => {
            setNow(Date.now());
            setReload(value => value + 1);
        }, Math.max(0, cutoff - Date.now()));
        return () => clearTimeout(timer);
    }, [cutoff, current?.qrPayload]);

    async function create() {
        if (!enabled || !live || readOnly || mutation.current) return;
        const controller = new AbortController();
        mutation.current = controller;
        setError('');
        setCreating(true);
        pending.current ??= { key: crypto.randomUUID(), payload: { [kind]: String(parentId) } };
        saveRequest(storageKey, pending.current);
        try {
            const next = await initiatePayment(authenticatedFetch, pending.current.payload, pending.current.key, controller.signal);
            if (controller.signal.aborted) return;
            saveRequest(storageKey, null);
            pending.current = null;
            setPayment(next);
            setLocalPayment({ id: next.id, replaces: paymentId });
            setNow(Date.now());
            setReload(value => value + 1);
            refreshParent?.(value => value + 1);
        } catch (failure) {
            if (!controller.signal.aborted) {
                if ([401, 403, 404, 422].includes(failure.status) || (failure.status === 409 && failure.code !== 'REQUEST_IN_PROGRESS')) {
                    pending.current = null;
                    saveRequest(storageKey, null);
                }
                setError(failure.message);
            }
        } finally {
            if (!controller.signal.aborted) setCreating(false);
            mutation.current = null;
        }
    }

    if (!enabled && !selected) return null;
    const showQr = enabled && live && current?.qrPayload && cutoff > now;
    const canStart = enabled && live && !readOnly && (!selected || current?.canRetry || Boolean(pending.current));
    return <section aria-label="รายการชำระเงิน" className="space-y-3 rounded-xl border bg-white p-4 text-slate-800">
        {enabled && !readOnly && <p className="text-sm text-indigo-800">ระบบชำระเงินจำลองสำหรับทดสอบ ไม่มีการเรียกเก็บหรือโอนเงินจริง</p>}
        {selected && !current && !error && <p role="status">กำลังโหลดรายการชำระ…</p>}
        {current && <>
            <h3 className="break-all font-semibold">รายการชำระ {current.paymentNo}</h3>
            <p role="status">{money.format(current.amount)} · {statusLabels[current.status] ?? current.status}</p>
            {current.fulfillment === 'PROCESSING' && <p role="status">กำลังตรวจสอบการยืนยันจาก Sandbox</p>}
            {current.fulfillment === 'REVIEW' && <p role="status">รายการนี้ต้องได้รับการตรวจสอบ</p>}
            {current.fulfillment === 'COMPENSATION' && <p role="status">กำลังชดเชยยอดชำระที่ไม่สามารถใช้จองได้</p>}
            {showQr && <figure className="w-fit max-w-full space-y-2 rounded-lg border bg-white p-3">
                <QRCodeSVG value={current.qrPayload} title="Test QR สำหรับ EventHub Sandbox" size={176} className="h-auto max-w-full" />
                <figcaption className="text-sm">Test QR · หมดอายุ {date.format(cutoff)}</figcaption>
            </figure>}
            {current.refunds?.map(refund => <p key={refund.id} className="break-words text-sm">
                {refund.effect === "RELEASE_BOOTH" ? "คืนเงินค่าบูธ" : refund.effect === "REVOKE_TICKET" ? "คืนเงินค่าตั๋ว" : "ชดเชยยอดชำระ"} · {refund.refundNo} · {money.format(refund.amount)} · {statusLabels[refund.status] ?? refund.status}
            </p>)}
        </>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {canStart && <button type="button" className="eh-primary disabled:opacity-50" disabled={creating} onClick={create}>
            {creating ? 'กำลังขอรายการชำระ…' : pending.current ? 'ตรวจสอบคำขอชำระเดิม' : current?.canRetry ? 'ขอ Test QR ใหม่' : 'เริ่มชำระเงิน Sandbox'}
        </button>}
        {selected && <button type="button" className="block text-indigo-800 underline" onClick={() => setReload(value => value + 1)}>
            ตรวจสอบสถานะการชำระ
        </button>}
    </section>;
}
