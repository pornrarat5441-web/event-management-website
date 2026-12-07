
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { categoryLabel } from '../components/categoryLabel.js';
import { apiUrl } from '../api/apiUrl.js';
import {
    AuthFormLayout,
    AuthFormField,
} from '../components/AuthFormLayout.jsx';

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
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [categories, setCategories] = useState([]);
    const [isLoadingCategories, setIsLoadingCategories] =
        useState(true);
    const [categoryLoadError, setCategoryLoadError] =
        useState('');

    useEffect(() => {
        const controller = new AbortController();

        async function loadCategories() {
            try {
                const response = await fetch(
                    `${apiUrl}/api/vendor-categories`,
                    {
                        signal: controller.signal,
                    },
                );

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }

                const { data } = await response.json();

                setCategories(data);
            } catch {
                if (!controller.signal.aborted) {
                    setCategoryLoadError(
                        'โหลดหมวดหมู่ไม่สำเร็จ กรุณารีเฟรชหน้าเพื่อลองอีกครั้ง',
                    );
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
                    ? selected.filter(
                        (selectedId) => selectedId !== id,
                    )
                    : [...selected, id],
            };
        });
    }

    function handleChange(event) {
        const { name, value } = event.target;

        setFormData((current) => ({
            ...current,
            [name]: value,
        }));
    }

    const isPasswordMatch =
        formData.password === formData.confirmPassword;

    async function handleSubmit(event) {
        event.preventDefault();

        if (isSubmitting) return;

        setError('');

        if (!isPasswordMatch) {
            setError('รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน');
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
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        email: formData.email.trim().toLowerCase(),
                        password: formData.password,
                        firstName: formData.firstName.trim(),
                        lastName: formData.lastName.trim(),
                        phone: formData.phone.trim() || null,
                        shopName: formData.shopName.trim(),
                        categoryIds,
                    }),
                },
            );

            const data = await response.json().catch(() => null);

            if (response.ok) {
                navigate('/verify-email', {
                    replace: true,
                    state: {
                        email: formData.email.trim().toLowerCase(),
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

            setError('เชื่อมต่อ Backend ไม่สำเร็จ');
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <AuthFormLayout
            title="สมัครบัญชีร้านค้า"
            description="ค้นหาอีเวนต์ที่เหมาะกับร้านของคุณและจองพื้นที่ขายสินค้า"
            icon="store"
            wide
            backTo="/register"
            onSubmit={handleSubmit}
            busy={isSubmitting}
        >
            {/* ข้อมูลส่วนตัว */}
            <section
                className="eh-auth-section"
                aria-labelledby="personal-title"
            >
                <h2
                    id="personal-title"
                    className="eh-auth-section-title"
                >
                    ข้อมูลส่วนตัว
                </h2>

                <div className="eh-auth-field-grid">
                    <AuthFormField
                        label="ชื่อ"
                        name="firstName"
                        autoComplete="given-name"
                        placeholder="กรอกชื่อ"
                        value={formData.firstName}
                        onChange={handleChange}
                        required
                    />

                    <AuthFormField
                        label="นามสกุล"
                        name="lastName"
                        autoComplete="family-name"
                        placeholder="กรอกนามสกุล"
                        value={formData.lastName}
                        onChange={handleChange}
                        required
                    />
                </div>

                <AuthFormField
                    label="เบอร์โทรศัพท์ (ไม่บังคับ)"
                    name="phone"
                    type="tel"
                    icon="phone"
                    autoComplete="tel"
                    placeholder="08X XXX XXXX"
                    value={formData.phone}
                    onChange={handleChange}
                />
            </section>

            {/* ข้อมูลบัญชี */}
            <section
                className="eh-auth-section"
                aria-labelledby="account-title"
            >
                <h2
                    id="account-title"
                    className="eh-auth-section-title"
                >
                    ข้อมูลบัญชี
                </h2>

                <AuthFormField
                    label="อีเมล"
                    name="email"
                    type="email"
                    icon="mail"
                    autoComplete="email"
                    placeholder="example@email.com"
                    value={formData.email}
                    onChange={handleChange}
                    required
                />

                <AuthFormField
                    label="รหัสผ่าน"
                    name="password"
                    type="password"
                    icon="lock"
                    autoComplete="new-password"
                    placeholder="กรอกรหัสผ่าน"
                    value={formData.password}
                    onChange={handleChange}
                    required
                />

                <AuthFormField
                    label="ยืนยันรหัสผ่าน"
                    name="confirmPassword"
                    type="password"
                    icon="lock"
                    autoComplete="new-password"
                    placeholder="กรอกรหัสผ่านอีกครั้ง"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    required
                    invalid={Boolean(
                        formData.confirmPassword && !isPasswordMatch
                    )}
                    describedBy={
                        formData.confirmPassword && !isPasswordMatch
                            ? 'password-match-hint'
                            : undefined
                    }
                />

                {formData.confirmPassword && !isPasswordMatch && (
                    <p
                        id="password-match-hint"
                        className="eh-auth-field-hint"
                    >
                        รหัสผ่านยังไม่ตรงกัน
                    </p>
                )}
            </section>

            {/* ข้อมูลร้านค้า */}
            <section
                className="eh-auth-section"
                aria-labelledby="store-title"
            >
                <h2
                    id="store-title"
                    className="eh-auth-section-title"
                >
                    ข้อมูลร้านค้า
                </h2>

                <AuthFormField
                    label="ชื่อร้านค้า"
                    name="shopName"
                    icon="store"
                    placeholder="กรอกชื่อร้านค้า"
                    value={formData.shopName}
                    onChange={handleChange}
                    maxLength={200}
                    required
                />

                <fieldset className="eh-auth-category-fieldset">
                    <legend className="eh-auth-label">
                        หมวดหมู่ร้านค้า (เลือกอย่างน้อย 1 หมวด)
                    </legend>

                    <p className="eh-auth-category-help">
                        เลือกได้ 1–20 หมวด ·
                        เลือกแล้ว {formData.categoryIds.length} หมวด
                    </p>

                    {isLoadingCategories && (
                        <p role="status">
                            กำลังโหลดหมวดหมู่…
                        </p>
                    )}

                    {categoryLoadError && (
                        <p
                            className="eh-auth-error"
                            role="alert"
                        >
                            {categoryLoadError}
                        </p>
                    )}

                    {!isLoadingCategories &&
                        !categoryLoadError &&
                        categories.length === 0 && (
                            <p role="status">
                                ยังไม่มีหมวดหมู่ร้านค้าที่เปิดให้เลือก
                            </p>
                        )}

                    <div className="eh-auth-category-grid">
                        {categories.map(({ id, name }) => {
                            const checked =
                                formData.categoryIds.includes(id);

                            return (
                                <label
                                    key={id}
                                    className={`eh-auth-category-option ${
                                        checked ? 'is-selected' : ''
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleCategory(id)}
                                        disabled={
                                            isSubmitting ||
                                            (
                                                !checked &&
                                                formData.categoryIds.length >= 20
                                            )
                                        }
                                    />

                                    <span>
                                        {categoryLabel(name)}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>
            </section>

            {/* Error */}
            {error && (
                <p className="eh-auth-error" role="alert">
                    {error}
                </p>
            )}

            <button
                type="submit"
                disabled={isSubmitting}
                className="eh-auth-submit"
            >
                {isSubmitting
                    ? 'กำลังสมัครบัญชีร้านค้า…'
                    : 'สมัครบัญชีร้านค้า'}
            </button>

            <div
                className="eh-auth-divider"
                aria-hidden="true"
            />

            <p className="eh-auth-switch">
                มีบัญชีอยู่แล้ว?{' '}
                <Link to="/login" className="eh-auth-link">
                    เข้าสู่ระบบ
                </Link>
            </p>

            <div className="eh-auth-role-switch">
                <p>ต้องการสมัครบัญชีทั่วไป?</p>

                <Link
                    to="/register"
                    className="eh-auth-link"
                >
                    สมัครบัญชี Visitor →
                </Link>
            </div>
        </AuthFormLayout>
    );
}
