import { useState, useEffect } from 'react';
import {Link,useNavigate,} from 'react-router-dom';

const apiUrl =
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000';

export default function VendorRegister() {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        confirmPassword: '',
        firstName: '',
        lastName: '',
        phone: '',
        shopName: '',
        categoryIds: [],
    });

    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] =
        useState(false);

    const [categories, setCategories] = useState([]);
    const [isLoadingCategories, setIsLoadingCategories] = useState(true);
    const [categoryLoadError, setCategoryLoadError] = useState('');

    useEffect(() => {
        const controller = new AbortController();

        async function loadCategories() {
            const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

            try {
                const response = await fetch(`${apiUrl}/api/vendor-categories`, {
                    signal: controller.signal,
                });

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }

                const { data } = await response.json();
                setCategories(data);
            } catch {
                if (!controller.signal.aborted) {
                    setCategoryLoadError('โหลดหมวดหมู่ไม่สำเร็จ กรุณารีเฟรชหน้าเพื่อลองอีกครั้ง');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoadingCategories(false);
                }
            }
        }

        loadCategories();
        return () => controller.abort();
    }, []);

    function toggleCategory(id) {
        setFormData((current) => {
            const selected = current.categoryIds;

            return {
                ...current,
                categoryIds: selected.includes(id)
                    ? selected.filter((selectedId) => selectedId !== id)
                    : [...selected, id],
            };
        });
    }

    function handleChange(event) {
        const { name, value } = event.target;

        setFormData((currentFormData) => ({
            ...currentFormData,
            [name]: value,
        }));
    }

    const isPasswordMatch =
        formData.password ===
        formData.confirmPassword;

    async function handleSubmit(event) {
        event.preventDefault();

        if (isSubmitting) return;

        setError('');

        if (!isPasswordMatch) {
            setError(
                'รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน',
            );
            return;
        }

        const categoryIds = formData.categoryIds;

        if (categoryIds.length < 1 || categoryIds.length > 20) {
            setError('กรุณาเลือกหมวดหมู่ร้านค้า 1–20 หมวด');
            return;
        }

        setIsSubmitting(true);

        try {
            const response = await fetch(
                `${apiUrl}/api/auth/register/vendor`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json',
                    },
                    body: JSON.stringify({
                        email: formData.email
                            .trim()
                            .toLowerCase(),

                        password:
                            formData.password,

                        firstName:
                            formData.firstName.trim(),

                        lastName:
                            formData.lastName.trim(),

                        phone:
                            formData.phone.trim() ||
                            null,

                        shopName:
                            formData.shopName.trim(),

                        categoryIds,
                    }),
                },
            );

            const data = await response
                .json()
                .catch(() => null);

            if (response.ok) {
                navigate('/verify-email', {
                    replace: true,
                    state: {
                        email: formData.email
                            .trim()
                            .toLowerCase(),
                    },
                });

                return;
            }

            if (response.status === 429) {
                setError(
                    'ส่งคำขอสมัครร้านค้าบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
                );
                return;
            }

            if (response.status === 422) {
                setError(
                    data?.message ||
                    'ข้อมูลหมวดหมู่ร้านค้าไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง',
                );
                return;
            }

            setError(
                data?.message ||
                data?.error ||
                'สมัครบัญชีร้านค้าไม่สำเร็จ กรุณาลองอีกครั้ง',
            );
        } catch (requestError) {
            console.error(
                'Vendor registration request failed:',
                requestError,
            );

            setError(
                'เชื่อมต่อ Backend ไม่สำเร็จ',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-xl space-y-5 rounded-2xl bg-white p-8 shadow-lg"
            >
                <header>
                    <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        EventHub
                    </p>

                    <h1 className="mt-2 text-3xl font-bold text-slate-900">
                        สมัครบัญชีร้านค้า
                    </h1>

                    <p className="mt-2 text-sm text-slate-600">
                        สมัครเป็น Vendor เพื่อเข้าร่วมอีเวนต์และจองบูธ
                    </p>
                </header>

                <label className="block text-sm font-medium text-slate-700">
                    ชื่อร้านค้า

                    <input
                        type="text"
                        name="shopName"
                        value={formData.shopName}
                        onChange={handleChange}
                        required
                        maxLength={200}
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Email

                    <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Password

                    <input
                        type="password"
                        name="password"
                        autoComplete="new-password"
                        value={formData.password}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    ยืนยันรหัสผ่านอีกครั้ง

                    <input
                        type="password"
                        name="confirmPassword"
                        autoComplete="new-password"
                        value={
                            formData.confirmPassword
                        }
                        onChange={handleChange}
                        required
                        className={`mt-1 w-full rounded-lg border p-2 ${
                            formData.confirmPassword &&
                            !isPasswordMatch
                                ? 'border-red-500'
                                : 'border-slate-300'
                        }`}
                    />
                </label>

                {formData.confirmPassword &&
                    !isPasswordMatch && (
                        <p className="text-xs text-red-500">
                            รหัสผ่านยังไม่ตรงกัน
                        </p>
                    )}

                <label className="block text-sm font-medium text-slate-700">
                    First name

                    <input
                        type="text"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Last name

                    <input
                        type="text"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Phone number (optional)

                    <input
                        type="tel"
                        name="phone"
                        autoComplete="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <fieldset>
                    <legend className="text-sm font-medium text-slate-700">
                        หมวดหมู่ร้านค้า (เลือกอย่างน้อย 1 หมวด)
                    </legend>

                    {isLoadingCategories && <p role="status">กำลังโหลดหมวดหมู่…</p>}

                    {categoryLoadError && (
                        <p className="text-sm text-red-600" role="alert">
                            {categoryLoadError}
                        </p>
                    )}

                    {!isLoadingCategories && !categoryLoadError && categories.length === 0 && (
                        <p role="status">ยังไม่มีหมวดหมู่ร้านค้าที่เปิดให้เลือก</p>
                    )}

                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {categories.map(({ id, name }) => {
                            const checked = formData.categoryIds.includes(id);

                            return (
                                <label
                                    key={id}
                                    className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2"
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleCategory(id)}
                                        disabled={isSubmitting || (!checked && formData.categoryIds.length >= 20)}
                                        className="accent-indigo-600"
                                    />
                                    {name}
                                </label>
                            );
                        })}
                    </div>
                </fieldset>

                {error && (
                    <p
                        className="text-sm text-red-600"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {isSubmitting
                        ? 'กำลังสมัครบัญชีร้านค้า…'
                        : 'สมัครบัญชีร้านค้า'}
                </button>

                <p className="text-center text-sm text-slate-600">
                    ต้องการสมัครบัญชีทั่วไป?{' '}
                    <Link
                        to="/register"
                        className="font-medium text-indigo-700 underline"
                    >
                        สมัคร Visitor
                    </Link>
                </p>

                <p className="text-center text-sm text-slate-600">
                    มีบัญชีอยู่แล้ว?{' '}
                    <Link
                        to="/login"
                        className="font-medium text-indigo-700 underline"
                    >
                        เข้าสู่ระบบ
                    </Link>
                </p>
            </form>
        </main>
    );
}