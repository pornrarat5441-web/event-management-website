import { AppError } from '../utils/app-error.js';

function formatProductDto(product) {
    return {
        id: String(product.id),
        vendorProfileId: String(product.vendor_profile_id),
        name: product.name,
        description: product.description ?? null,
        price: product.price != null ? Number(product.price) : null,
        imageUrl: product.image_url ?? null,
        isActive: product.is_active,
        createdAt: product.created_at.toISOString(),
        updatedAt: product.updated_at.toISOString(),
    };
}

export function createVendorProductsService({ prisma }) {
    async function getVendorProfileId(userId) {
        const profile = await prisma.vendor_profiles.findUnique({
            where: { user_id: BigInt(userId) },
            select: { id: true },
        });
        if (!profile) {
            throw new AppError(404, 'VENDOR_PROFILE_NOT_FOUND', 'Vendor profile not found');
        }
        return profile.id;
    }

    async function listMine({ userId, query }) {
        const vendorProfileId = await getVendorProfileId(userId);
        const where = { vendor_profile_id: vendorProfileId };
        if (query.isActive !== undefined) {
            where.is_active = query.isActive === 'true';
        }

        const totalItems = await prisma.vendor_products.count({ where });
        const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.pageSize);
        const skip = (query.page - 1) * query.pageSize;

        const rows = skip >= totalItems
            ? []
            : await prisma.vendor_products.findMany({
                where,
                orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
                skip,
                take: query.pageSize,
            });

        return {
            data: rows.map(formatProductDto),
            meta: {
                page: query.page,
                pageSize: query.pageSize,
                totalItems,
                totalPages,
            },
        };
    }

    async function getMineById({ userId, productId }) {
        const vendorProfileId = await getVendorProfileId(userId);
        const product = await prisma.vendor_products.findFirst({
            where: {
                id: BigInt(productId),
                vendor_profile_id: vendorProfileId,
            },
        });
        if (!product) {
            throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }
        return { data: formatProductDto(product) };
    }

    async function createMine({ userId, body }) {
        const vendorProfileId = await getVendorProfileId(userId);
        const created = await prisma.vendor_products.create({
            data: {
                vendor_profile_id: vendorProfileId,
                name: body.name,
                description: body.description ?? null,
                price: body.price ?? null,
                image_url: body.imageUrl ?? null,
                is_active: body.isActive ?? true,
            },
        });
        return {
            location: `/api/me/vendor-products/${created.id}`,
            data: formatProductDto(created),
        };
    }

    async function updateMine({ userId, productId, body }) {
        const vendorProfileId = await getVendorProfileId(userId);
        const existing = await prisma.vendor_products.findFirst({
            where: {
                id: BigInt(productId),
                vendor_profile_id: vendorProfileId,
            },
            select: { id: true },
        });
        if (!existing) {
            throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        const data = { updated_at: new Date() };
        if (body.name !== undefined) data.name = body.name;
        if (body.description !== undefined) data.description = body.description;
        if (body.price !== undefined) data.price = body.price;
        if (body.imageUrl !== undefined) data.image_url = body.imageUrl;
        if (body.isActive !== undefined) data.is_active = body.isActive;

        const updated = await prisma.vendor_products.update({
            where: { id: existing.id },
            data,
        });
        return { data: formatProductDto(updated) };
    }

    async function deleteMine({ userId, productId }) {
        const vendorProfileId = await getVendorProfileId(userId);
        const existing = await prisma.vendor_products.findFirst({
            where: {
                id: BigInt(productId),
                vendor_profile_id: vendorProfileId,
            },
            select: { id: true },
        });
        if (!existing) {
            throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        await prisma.vendor_products.delete({
            where: { id: existing.id },
        });
    }

    return {
        listMine,
        getMineById,
        createMine,
        updateMine,
        deleteMine,
    };
}
