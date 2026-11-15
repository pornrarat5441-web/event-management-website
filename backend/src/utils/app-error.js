export class AppError extends Error {
    constructor(status, code, message, details = []) {
        super(message);

        this.name = 'AppError';
        this.status = status;
        this.code = code;
        this.details = details;
    }
}
//ไฟล์นี้ใช้สร้าง error ที่เราตั้งใจให้ API ตอบ เช่น 422 VALIDATION_ERROR 
// หรือ 409 EMAIL_ALREADY_EXISTS โดยเก็บ HTTP status, รหัส error และรายละเอียดไว้ด้วยกัน