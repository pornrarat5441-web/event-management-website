import { AppError } from '../utils/app-error.js';

export function createVendorProfilesService({ prisma }) {
    async function getMine(userId) {
        const profile = await prisma.vendor_profiles.findUnique({
            where: { user_id: BigInt(userId) },
            select: {
                id: true,
                shop_name: true,
                shop_description: true,
                business_registration_no: true,
                tax_id: true,
                logo_url: true,
                cover_image_url: true,
                contact_email: true,
                contact_phone: true,
                address_line: true,
                province: true,
                created_at: true,
                updated_at: true,
                vendor_profile_categories_vendor_profile_id_back: {
                    select: {
                        vendor_category_relation: {
                            select: {
                                id: true,
                                name: true,
                                parent_id: true,
                            },
                        },
                    },
                },
            },
        });

        if (!profile) {
            throw new AppError(
                404,
                'VENDOR_PROFILE_NOT_FOUND',
                'Vendor profile was not found',
            );
        }

        return {
            id: profile.id.toString(),
            shopName: profile.shop_name,
            shopDescription: profile.shop_description,
            logoUrl: profile.logo_url,
            coverImageUrl: profile.cover_image_url,
            contactEmail: profile.contact_email,
            contactPhone: profile.contact_phone,
            province: profile.province,
            categories:
                profile.vendor_profile_categories_vendor_profile_id_back.map(
                    ({ vendor_category_relation: category }) => ({
                        id: category.id.toString(),
                        name: category.name,
                        parentId: category.parent_id?.toString() ?? null,
                    }),
                ),
            businessRegistrationNo: profile.business_registration_no,
            taxId: profile.tax_id,
            addressLine: profile.address_line,
            createdAt: profile.created_at.toISOString(),
            updatedAt: profile.updated_at.toISOString(),
        };
    }

    async function updateMine(userId, body) {
        const now = new Date();
        const uid = BigInt(userId);

        await prisma.$transaction(async (tx) => {
            const existing = await tx.vendor_profiles.findUnique({
                where: { user_id: uid },
                select: { id: true },
            });

            if (!existing) {
                throw new AppError(
                    404,
                    'VENDOR_PROFILE_NOT_FOUND',
                    'Vendor profile was not found',
                );
            }

            if (body.categoryIds !== undefined) {
                const uniqueIds = [...new Set(body.categoryIds)];
                if (uniqueIds.length !== body.categoryIds.length) {
                    throw new AppError(
                        422,
                        'VALIDATION_ERROR',
                        'Duplicate categoryIds are not allowed',
                        [{ field: 'categoryIds', code: 'DUPLICATE_IDS', message: 'Duplicate categoryIds' }],
                    );
                }

                const categoryBigInts = uniqueIds.map((id) => BigInt(id));
                const activeCategories = await tx.vendor_categories.findMany({
                    where: {
                        id: { in: categoryBigInts },
                        is_active: true,
                    },
                    select: { id: true },
                });

                if (activeCategories.length !== categoryBigInts.length) {
                    throw new AppError(
                        422,
                        'VALIDATION_ERROR',
                        'One or more categories are invalid or inactive',
                        [{ field: 'categoryIds', code: 'INVALID_CATEGORY', message: 'Invalid categoryIds' }],
                    );
                }

                await tx.vendor_profile_categories.deleteMany({
                    where: { vendor_profile_id: existing.id },
                });

                await tx.vendor_profile_categories.createMany({
                    data: categoryBigInts.map((catId) => ({
                        vendor_profile_id: existing.id,
                        vendor_category_id: catId,
                    })),
                });
            }

            const updateData = { updated_at: now };
            if (body.shopName !== undefined) updateData.shop_name = body.shopName;
            if (body.shopDescription !== undefined) updateData.shop_description = body.shopDescription;
            if (body.logoUrl !== undefined) updateData.logo_url = body.logoUrl;
            if (body.coverImageUrl !== undefined) updateData.cover_image_url = body.coverImageUrl;
            if (body.contactEmail !== undefined) updateData.contact_email = body.contactEmail;
            if (body.contactPhone !== undefined) updateData.contact_phone = body.contactPhone;
            if (body.addressLine !== undefined) updateData.address_line = body.addressLine;
            if (body.province !== undefined) updateData.province = body.province;
            if (body.businessRegistrationNo !== undefined) updateData.business_registration_no = body.businessRegistrationNo;
            if (body.taxId !== undefined) updateData.tax_id = body.taxId;

            await tx.vendor_profiles.update({
                where: { id: existing.id },
                data: updateData,
            });
        });

        return getMine(userId);
    }

    return { getMine, updateMine };
}
