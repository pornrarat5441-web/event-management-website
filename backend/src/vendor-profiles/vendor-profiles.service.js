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

    return { getMine };
}
