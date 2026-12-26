const express = require('express');

const {
  MerchandiseError,
  listProducts,
  createOrder,
  listOrders,
  createProduct,
  updateProduct,
  updateOrder,
  adjustStock
} = require('../services/merchandiseService');
const { isInvalidValue } = require('../services/activity');
const { optionalAuth, requireAuth, requireStaff } = require('../utils/auth');

const router = express.Router();

const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  }
  return fallback;
};

const parseSort = (value) => {
  if (typeof value !== 'string') {
    return 'name_asc';
  }
  const normalized = value.trim().toLowerCase();
  switch (normalized) {
    case 'price-desc':
    case 'price_desc':
      return 'price_desc';
    case 'price-asc':
    case 'price_asc':
      return 'price_asc';
    case 'name-desc':
    case 'name_desc':
      return 'name_desc';
    case 'name-asc':
    case 'name_asc':
    default:
      return 'name_asc';
  }
};

const normalizeString = (value) => (typeof value === 'string' ? value.trim() : '');

const normalizeItemsPayload = (value) => {
  if (Array.isArray(value)) {
    return value;
  }

  if (value && typeof value === 'object') {
    return Object.entries(value).map(([productId, quantity]) => ({
      productId,
      quantity
    }));
  }

  return [];
};

const handleServiceError = (res, error) => {
  if (error instanceof MerchandiseError) {
    const status = error.status || 400;
    return res.status(status).json({ message: error.message });
  }

  if (error?.code === '23505') {
    const constraint = error.constraint || '';
    if (typeof constraint === 'string' && constraint.includes('merch_products') && constraint.includes('sku')) {
      return res.status(409).json({ message: 'SKU must be unique.' });
    }
    return res.status(409).json({ message: 'A record with those details already exists.' });
  }

  if (isInvalidValue(error)) {
    return res.status(400).json({ message: 'One of the details is not valid. Check the price and the stock.' });
  }

  console.error('Merchandise service error:', error);
  return res.status(500).json({ message: 'An unexpected error occurred.' });
};

router.get(['/', '/products'], optionalAuth, async (req, res) => {
  try {
    const search = normalizeString(req.query?.search);
    const category = normalizeString(req.query?.category);
    const sort = parseSort(req.query?.sort);

    const includeInactive =
      Boolean(req.user?.isStaff) && parseBoolean(req.query?.includeInactive ?? req.query?.include_inactive, false);

    const products = await listProducts({
      search: search || undefined,
      category: category || undefined,
      sort,
      includeInactive
    });

    res.set('Cache-Control', 'no-store');
    res.json({ products });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.post('/orders', requireAuth, async (req, res) => {
  try {
    const payload = {
      userId: req.user.id,
      purchaserName: normalizeString(req.body?.deliveryDetails?.fullName) || req.user.name,
      purchaserEmail: normalizeString(req.body?.deliveryDetails?.email) || req.user.email,
      purchaserPhone: normalizeString(req.body?.purchaserPhone ?? req.body?.phone ?? req.body?.contactPhone ?? req.body?.deliveryDetails?.phone),
      pickupOption: normalizeString(req.body?.pickupOption ?? req.body?.pickup_option ?? req.body?.pickupPreference ?? req.body?.deliveryDetails?.address1),
      notes: normalizeString(req.body?.notes ?? req.body?.comments ?? req.body?.deliveryDetails?.address2),
      items: normalizeItemsPayload(
        req.body?.items ?? req.body?.cart ?? req.body?.orderItems ?? req.body?.order_items
      )
    };

    const order = await createOrder(payload);
    res.status(201).json({ order });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.post('/products', requireStaff, async (req, res) => {
  try {
    const product = await createProduct({
      name: req.body?.name,
      sku: req.body?.sku,
      description: req.body?.description,
      category: req.body?.category,
      price: req.body?.price,
      stockQty: req.body?.stockQty ?? req.body?.stock_qty,
      imageUrl: req.body?.imageUrl ?? req.body?.image_url,
      sizes: req.body?.sizes,
      isActive: req.body?.isActive ?? req.body?.is_active,
      isFeatured: req.body?.isFeatured ?? req.body?.is_featured,
      userId: req.user?.id
    });

    res.status(201).json({ product });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.put('/products/:id', requireStaff, async (req, res) => {
  try {
    const product = await updateProduct(req.params.id, {
      name: req.body?.name,
      sku: req.body?.sku,
      description: req.body?.description,
      category: req.body?.category,
      price: req.body?.price,
      stockQty: req.body?.stockQty ?? req.body?.stock_qty,
      imageUrl: req.body?.imageUrl ?? req.body?.image_url,
      sizes: req.body?.sizes,
      isActive: req.body?.isActive ?? req.body?.is_active,
      isFeatured: req.body?.isFeatured ?? req.body?.is_featured,
      userId: req.user?.id
    });

    res.json({ product });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.patch('/products/:id/stock', requireStaff, async (req, res) => {
  try {
    const product = await adjustStock(req.params.id, {
      delta: req.body?.delta,
      stockQty: req.body?.stockQty ?? req.body?.stock_qty,
      userId: req.user?.id
    });

    res.json({ product });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.get('/orders/mine', requireAuth, async (req, res) => {
  try {
    const orders = await listOrders({ userId: req.user.id });

    res.json({ orders });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.get('/orders', requireStaff, async (req, res) => {
  try {
    const status = normalizeString(req.query?.status);
    const orders = await listOrders({ status: status || undefined });
    res.json({ orders });
  } catch (error) {
    handleServiceError(res, error);
  }
});

router.patch('/orders/:id', requireStaff, async (req, res) => {
  try {
    const order = await updateOrder(req.params.id, {
      status: req.body?.status,
      staffId: req.user.id
    });

    res.json({ order });
  } catch (error) {
    handleServiceError(res, error);
  }
});

module.exports = router;