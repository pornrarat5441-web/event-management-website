import bcrypt from 'bcrypt';        //ตัวช่วยจัดการรหัสผ่าน

const SALT_ROUNDS = 12;       //กำหนดต้นทุนการคำนวณของ bcrypt ไม่ใช่จำนวนตัวอักษรหรือความยาว hash

export async function hashPassword(password) {      //ตอนสมัครหรือตั้งรหัสใหม่ แปลงรหัสผ่านเป็น hash เพื่อเก็บใน users.password_hash
    return bcrypt.hash(password, SALT_ROUNDS);      
}

export async function verifyPassword(password, passwordHash) {      //	ตอน Login เปรียบเทียบรหัสที่กรอกกับ hash ในฐานข้อมูล คืน true หรือ false
    return bcrypt.compare(password, passwordHash);
}