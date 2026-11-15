//ตัวช่วยสร้างและตรวจ OTP สำหรับยืนยันอีเมล
//ตรวจแค่ว่ารหัสตรงกับ hash หรือไม่ ส่วนวันหมดอายุ จำนวนครั้งที่ผิด การยกเลิก และการใช้ได้ครั้งเดียว เราจะตรวจและอัปเดตใน service ร่วมกับฐานข้อมูลค่ะ
import { randomInt } from 'node:crypto';
import bcrypt from 'bcrypt';

export const EMAIL_OTP_TTL_MS = 5 * 60 * 1000;          //กำหนดอายุ 5 นาที
export const EMAIL_OTP_MAX_ATTEMPTS = 5;                //	กำหนดให้กรอกผิดได้สูงสุด 5 ครั้ง
export const EMAIL_OTP_PURPOSE = 'VERIFY_EMAIL';        //ใช้ VERIFY_EMAIL เหมือนกันทั้งสมัครและขอ OTP ใหม่

export async function createEmailOtp() {
    const otp = randomInt(0, 1000000)        //สุ่มตัวเลขตั้งแต่ 0 ถึง 999999 ด้วยตัวสุ่มสำหรับงานด้านความปลอดภัย
        .toString()
        .padStart(6, '0');                  //เติมศูนย์ด้านหน้าให้ครบ 6 หลัก เช่น 123 → "000123"

    const otpHash = await bcrypt.hash(otp, 12);

    return {
        otp,                                    //รหัสจริงที่จะส่งทางอีเมล ไม่ส่งกลับใน API response
        otpHash,                                //ค่าที่เก็บใน email_otps.otp_hash
    };
}

export async function verifyEmailOtp(otp, otpHash) {
    return bcrypt.compare(otp, otpHash);
}
