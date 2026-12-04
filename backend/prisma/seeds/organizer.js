import { prisma } from '../../src/prisma.js';
import { hashPassword } from '../../src/auth/password.js';

async function main() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Development seed cannot run in production');
    }

    const email = 'organizer@eventhub.example.com';
    const password = process.env.SEED_ORGANIZER_PASSWORD;

    if (!password || password.length < 12) {
        throw new Error(
            'กรุณากำหนด SEED_ORGANIZER_PASSWORD อย่างน้อย 12 ตัวอักษร'
        );
    }

    // ตรวจสอบว่ามีบัญชีนี้อยู่แล้วหรือไม่
    const existingUser = await prisma.users.findUnique({
        where: { email },
        select: {
            id: true,
            role: true,
            organizer_profiles_user_id_back: {
                select: {
                    id: true,
                    organization_name: true,
                },
            },
        },
    });

    if (existingUser) {
        if (
            existingUser.role !== 'ORGANIZER' ||
            !existingUser.organizer_profiles_user_id_back
        ) {
            throw new Error(
                'พบอีเมลนี้แล้ว แต่ Role หรือ Organizer Profile ไม่ถูกต้อง'
            );
        }

        console.log('มีบัญชี Organizer นี้อยู่แล้ว');
        console.log('User ID:', String(existingUser.id));
        console.log(
            'Organizer Profile ID:',
            String(existingUser.organizer_profiles_user_id_back.id),
        );

        return;
    }

    const passwordHash = await hashPassword(password);

    // สร้างบัญชีและโปรไฟล์พร้อมกันสำหรับทดสอบ
    const organizer = await prisma.users.create({
        data: {
            email,
            password_hash: passwordHash,
            first_name: 'ณัฐพล',
            last_name: 'ใจดี',
            role: 'ORGANIZER',
            account_status: 'ACTIVE',
            email_verified_at: new Date(),

            organizer_profiles_user_id_back: {
                create: {
                    organization_name: 'Bangkok Creative Space',

                    organization_description:
                        'ผู้จัดงานอีเวนต์ เทศกาล และตลาดสร้างสรรค์ทั่วประเทศไทย',

                    contact_name: 'ณัฐพล ใจดี',

                    contact_email:
                        'contact@bkkcreativespace.example.com',

                    website_url:
                        'https://bkkcreativespace.example.com',
                },
            },
        },

        select: {
            id: true,
            email: true,
            role: true,
            account_status: true,

            organizer_profiles_user_id_back: {
                select: {
                    id: true,
                    organization_name: true,
                },
            },
        },
    });

    console.log('สร้าง Organizer สำเร็จ');
    console.log('User ID:', String(organizer.id));
    console.log('Email:', organizer.email);
    console.log('Role:', organizer.role);

    console.log(
        'Organizer Profile ID:',
        String(organizer.organizer_profiles_user_id_back.id),
    );

    console.log(
        'Organization:',
        organizer.organizer_profiles_user_id_back.organization_name,
    );
}

main()
    .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });