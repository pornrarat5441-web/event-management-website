export function createVendorCategoriesService({ prisma }) {
    async function listActive() {
        const categories = await prisma.vendor_categories.findMany({
            where: { is_active: true },
            select: {
                id: true,
                parent_id: true,
                name: true,
            },
            orderBy: [
                { name: 'asc' },
                { id: 'asc' },
            ],
        });
//แปลง ID จาก BigInt เป็นข้อความเพื่อให้ส่ง JSON ได้ ส่วนหมวดหมู่ที่ไม่มีหมวดแม่จะได้ parentId: null ตาม contract
        return categories.map((category) => ({
            id: category.id.toString(),
            parentId: category.parent_id?.toString() ?? null,
            name: category.name,
        }));
    }

    return { listActive };
}