import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export default function VisitorRegister() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        email: '',
        password: '',
        confirmPassword: '',
        firstName: '',
        lastName: '',
        phone: ''
    });
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const handleChange = (event) => {
        setFormData({
            ...formData,
            [event.target.name]: event.target.value,
        });
    };

    const isPasswordMatch = formData.password === formData.confirmPassword;

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');

        if (!isPasswordMatch) {
            setError('รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน');
            return;
        }

        try {
            const response = await fetch(`${apiUrl}/api/auth/register/visitor`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: formData.email,
                    password: formData.password,
                    firstName: formData.firstName,
                    lastName: formData.lastName,
                    phone: formData.phone.trim() || null,
                }),
            });
            const data = await response.json();

            if (response.ok) {
                navigate('/login', {
                    state: {
                        message: 'สมัครสำเร็จ กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ',
                    },
                });
            } else {
                setMessage(data.message || data.error);
            }
        } catch (error) {
            console.error('Registration request failed:', error);
            setMessage('เชื่อมต่อ Backend ไม่สำเร็จ');
        }
    };

    return (
        <form onSubmit={handleSubmit} className='space-y-4'>
            <div>
                <label>Email</label>
                <input
                    type='email'
                    name='email'
                    value={formData.email}
                    onChange={handleChange}
                    required
                    className='w-full border p-2 rounded'
                />
            </div>

            <div>
                <label>Password</label>
                <input
                    type='password'
                    name='password'
                    value={formData.password}
                    onChange={handleChange}
                    required
                    className='w-full border p-2 rounded'
                />
            </div>

            <div>
                <label className="block text-sm font-medium">ยืนยันรหัสผ่านอีกครั้ง</label>
                <input
                    type="password"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    required
                    className={`w-full border p-2 rounded ${
                        formData.confirmPassword && !isPasswordMatch ? 'border-red-500' : ''
                    }`}
                />
                {formData.confirmPassword && !isPasswordMatch && (
                    <p className="text-xs text-red-500 mt-1">รหัสผ่านยังไม่ตรงกัน</p>
                )}
            </div>

            <div>
                <label>First name</label>
                <input
                    type='text'
                    name='firstName'
                    value={formData.firstName}
                    onChange={handleChange}
                    required
                    className='w-full border p-2 rounded'
                />
            </div>

            <div>
                <label>Last name</label>
                <input
                    type='text'
                    name='lastName'
                    value={formData.lastName}
                    onChange={handleChange}
                    required
                    className='w-full border p-2 rounded'
                />
            </div>

            <div>
                <label>Phone number (optional)</label>
                <input
                    type='tel'
                    name='phone'
                    value={formData.phone}
                    onChange={handleChange}
                    className='w-full border p-2 rounded'
                />
            </div>

            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            {message && <p className="text-sm text-slate-700" role="status">{message}</p>}

            <button type='submit' className='w-full border p-2 rounded cursor-pointer'>
                Register
            </button>
        </form>
    );
}
