import { useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/auth.css';
import '../styles/auth-register.css';

function AuthFormIcon({ name, className }) {
    return (
        <svg className={className} width="24" height="24" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {name === 'mail' && <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m3 7 9 6 9-6" /></>}
            {name === 'lock' && <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>}
            {name === 'user' && <><circle cx="10" cy="8" r="4" /><path d="M3 21v-2a7 7 0 0 1 14 0v2M19 8v6m-3-3h6" /></>}
            {name === 'phone' && <path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a12 12 0 0 1-7-7l2-2-2-5Z" />}
            {name === 'store' && <><path d="M3 10h18l-2-6H5l-2 6Zm1 0v10h16V10M9 20v-6h6v6" /><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /></>}
            {name === 'eye' && <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>}
            {name === 'eye-off' && <><path d="m3 3 18 18M10 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3 4M6 6.5C3.5 8.5 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5-1.4" /></>}
            {name === 'shield' && <><path d="m12 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></>}
        </svg>
    );
}

export function AuthFormLayout({ children, title, description, icon, wide = false, backTo = '/', backLabel = 'ย้อนกลับ', onSubmit, busy }) {
    return (
        <div className="eh-auth-page">
            <header className="eh-auth-navbar">
                <div className="eh-auth-nav-inner">
                    <Link to="/" className="eh-auth-brand">EventHub</Link>
                    <nav className="eh-auth-nav-links" aria-label="เมนูหลัก">
                        <Link to="/">หน้าหลัก</Link>
                        <Link to="/events">ค้นหางาน</Link>
                        <Link to="/about">เกี่ยวกับ</Link>
                    </nav>
                    <Link to="/login" className="eh-auth-nav-register">เข้าสู่ระบบ</Link>
                </div>
            </header>
            <main className="eh-auth-main">
                <form className={`eh-auth-card${wide ? ' eh-auth-card-wide' : ''}`}
                    onSubmit={onSubmit} aria-labelledby="auth-form-title" aria-busy={busy}>
                    <Link to={backTo} className="eh-auth-back"><span aria-hidden="true">←</span> {backLabel}</Link>
                    <header className="eh-auth-heading">
                        <div className="eh-auth-symbol"><AuthFormIcon name={icon} /></div>
                        <h1 id="auth-form-title" className="eh-auth-title">{title}</h1>
                        <p className="eh-auth-description">{description}</p>
                    </header>
                    {children}
                </form>
            </main>
            <footer className="eh-auth-footer">
                <Link to="/" className="eh-auth-brand">EventHub</Link>
            </footer>
        </div>
    );
}

export function AuthFormField({ label, name, type = 'text', icon, placeholder, value, onChange, autoComplete, required = false, maxLength, invalid = false, describedBy }) {
    const [visible, setVisible] = useState(false);
    const password = type === 'password';
    const id = `auth-${name}`;
    return (
        <div className="eh-auth-field">
            <label className="eh-auth-label" htmlFor={id}>{label}</label>
            <div className="eh-auth-input-wrap">
                {icon && <AuthFormIcon name={icon} className="eh-auth-input-icon" />}
                <input id={id} name={name} type={password && visible ? 'text' : type}
                    className={`eh-auth-input${!icon ? ' eh-auth-input-plain' : ''}${password ? ' eh-auth-password' : ''}`}
                    placeholder={placeholder} value={value} onChange={onChange}
                    autoComplete={autoComplete} required={required} maxLength={maxLength}
                    aria-invalid={invalid || undefined} aria-describedby={describedBy} />
                {password && (
                    <button type="button" className="eh-auth-password-toggle"
                        onClick={() => setVisible(previous => !previous)}
                        aria-label={`${visible ? 'ซ่อน' : 'แสดง'}${label}`} aria-controls={id}>
                        <AuthFormIcon name={visible ? 'eye-off' : 'eye'} />
                    </button>
                )}
            </div>
        </div>
    );
}
