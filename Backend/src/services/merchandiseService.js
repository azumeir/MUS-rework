

const { getPool } = require('../db');
const { withTransaction } = require('./activity');

const PRODUCT_COLUMNS = `id, name, sku, description, category, price, stock_qty, is_active, is_featured, image_url, sizes,
  created_at, updated_at, created_by, updated_by`;

const ORDER_TRANSITIONS = {
  pending: ['ready_for_pickup', 'fulfilled', 'cancelled'],
  ready_for_pickup: ['fulfilled', 'cancelled']
};

class MerchandiseError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'MerchandiseError';
    this.status = status;
  }
}

const sanitizeTrimmedString = (value) => {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
};

const ensureNullableString = (value) => {
  const trimmed = sanitizeTrimmedString(value);
  return trimmed.length > 0 ? trimmed : null;
};

const escapeLikePattern = (value) =>
  sanitizeTrimmedString(value)
    .replace(/[%_\\]/g, (match) => `\\${match}`);

const normalizeSizes = (value) => {
  if (value === undefined || value === null) return ['One Size'];
  const sizes = (Array.isArray(value) ? value : String(value).split(',')).map((size) => String(size).trim()).filter(Boolean);
  if (sizes.length > 20 || sizes.some((size) => size.length > 20)) {
    throw new MerchandiseError('Sizes must be a short list, for example S, M, L.');
  }
  return sizes.length > 0 ? [...new Set(sizes)] : ['One Size'];
};

const normalizeImageUrl = (value) => {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed && !/^(https?:\/\/|\/(?!\/))/i.test(trimmed)) {
    throw new MerchandiseError('The image must be an http(s) link.');
  }
  return trimmed || null;
};

const mapProductRow = (row) => ({
  id: Number(row.id) || row.id,
  name: row.name,
  sku: row.sku,
  description: row.description,
  category: row.category,
  price: Number(row.price),
  stock_qty: Number(row.stock_qty),
  stock: Number(row.stock_qty),
  is_active: row.is_active,
  is_featured: row.is_featured,
  image_url: row.image_url || null,
  sizes: row.sizes?.length ? row.sizes : ['One Size'],
  created_at: row.created_at,
  updated_at: row.updated_at,
  created_by: row.created_by,
  updated_by: row.updated_by
});

const mapOrderRow = (row) => ({
  id: Number(row.id) || row.id,
  purchaser_user_id: row.purchaser_user_id ? Number(row.purchaser_user_id) : null,
  purchaser_name: row.purchaser_name,
  purchaser_email: row.purchaser_email,
  purchaser_phone: row.purchaser_phone,
  pickup_option: row.pickup_option,
  status: row.status,
  is_paid: row.is_paid,
  is_cancelled: row.is_cancelled,
  is_fulfilled: row.is_fulfilled,
  pickup_ready_at: row.pickup_ready_at,
  subtotal: Number(row.subtotal),
  tax_total: Number(row.tax_total),
  total: Number(row.total),
  notes: row.notes,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const mapOrderItemRow = (row) => ({
  id: Number(row.id) || row.id,
  order_id: Number(row.order_id) || row.order_id,
  product_id: Number(row.product_id) || row.product_id,
  quantity: Number(row.quantity),
  selected_size: row.selected_size || null,
  unit_price: Number(row.unit_price),
  line_total: Number(row.line_total),
  product_name: row.product_name || null,
  product_image_url: row.product_image_url || null,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const computePickupReadyAt = () => {
  const now = new Date();
  const pickup = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  pickup.setHours(10, 0, 0, 0);
  return pickup;
};

async function listProducts({ search, category, includeInactive = false, sort = 'name_asc' } = {}) {
  const conditions = [];
  const values = [];
  let index = 1;

  if (!includeInactive) {
    conditions.push('is_active = TRUE');
  }

  if (category) {
    conditions.push(`LOWER(category) = LOWER($${index++})`);
    values.push(category);
  }

  if (search) {
    const escaped = escapeLikePattern(search);
    conditions.push(
      `(name ILIKE $${index} ESCAPE '\\' OR description ILIKE $${index} ESCAPE '\\' OR sku ILIKE $${index} ESCAPE '\\')`
    );
    values.push(`%${escaped}%`);
    index += 1;
  }

  const orderBy = (() => {
    switch (sort) {
      case 'price_desc':
        return 'price DESC NULLS LAST';
      case 'price_asc':
        return 'price ASC NULLS LAST';
      case 'name_desc':
        return 'name DESC';
      case 'name_asc':
      default:
        return 'name ASC';
    }
  })();

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await getPool().query(
    `SELECT ${PRODUCT_COLUMNS}
       FROM merch_products
       ${whereClause}
       ORDER BY ${orderBy}`,
    values
  );

  return rows.map(mapProductRow);
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new MerchandiseError('Cart must include at least one item.');
  }

  return items.map((item, index) => {
    const productId = Number(item?.productId ?? item?.product_id);
    const quantity = Number(item?.quantity);

    if (!Number.isInteger(productId) || productId <= 0) {
      throw new MerchandiseError(`Item #${index + 1} is missing a valid productId.`);
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new MerchandiseError(`Quantity for item #${index + 1} must be a positive integer.`);
    }

    const selectedSize = ensureNullableString(item?.selectedSize ?? item?.selected_size);
    return { productId, quantity, selectedSize };
  });
}

function normalizeCurrency(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }

  const numberValue = Number(value);
  if (!Number.isFinite(numberValue) || numberValue < 0) {
    throw new MerchandiseError(`${fieldName} must be a non-negative number.`);
  }

  return Number(numberValue.toFixed(2));
}

async function createOrder({
  userId,
  purchaserName,
  purchaserEmail,
  purchaserPhone,
  pickupOption,
  notes,
  items
}) {
  const normalizedItems = normalizeItems(items);
  const name = ensureNullableString(purchaserName);
  const email = ensureNullableString(purchaserEmail);
  const phone = ensureNullableString(purchaserPhone);
  const pickup = ensureNullableString(pickupOption);
  const normalizedNotes = ensureNullableString(notes);

  if (!name && !email && !phone) {
    throw new MerchandiseError('Please provide at least one contact detail (name, email, or phone).');
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const productIds = [...new Set(normalizedItems.map((item) => item.productId))];
    const { rows: productRows } = await client.query(
      {
        text: `SELECT id, name, price, stock_qty, is_active, sizes
                 FROM merch_products
                WHERE id = ANY($1::INT[])
                ORDER BY id
                FOR UPDATE`,
        values: [productIds]
      }
    );

    if (productRows.length !== productIds.length) {
      const foundIds = new Set(productRows.map((row) => Number(row.id)));
      const missing = productIds.filter((id) => !foundIds.has(id));
      throw new MerchandiseError(`Some products are unavailable: ${missing.join(', ')}.`, 404);
    }

    const productsById = new Map(productRows.map((row) => [Number(row.id), row]));

    const requestedByProduct = new Map();
    let subtotal = 0;
    for (const item of normalizedItems) {
      const product = productsById.get(item.productId);
      if (!product) {
        throw new MerchandiseError(`Product ${item.productId} is unavailable.`, 404);
      }
      if (product.is_active === false) {
        throw new MerchandiseError(`Product "${product.name}" is not currently available.`, 409);
      }
      const stock = Number(product.stock_qty);
      const requested = (requestedByProduct.get(item.productId) || 0) + item.quantity;
      requestedByProduct.set(item.productId, requested);
      if (requested > stock) {
        throw new MerchandiseError(`Only ${stock} units of "${product.name}" remain in stock.`, 409);
      }
      const sizes = product.sizes?.length ? product.sizes : ['One Size'];
      item.selectedSize = item.selectedSize ?? (sizes.length === 1 ? sizes[0] : null);
      if (!sizes.includes(item.selectedSize)) {
        throw new MerchandiseError(`Choose an available size for "${product.name}": ${sizes.join(', ')}.`);
      }
      const price = Number(product.price);
      subtotal += price * item.quantity;
    }

    subtotal = Number(subtotal.toFixed(2));
    const taxTotal = 0;
    const total = Number((subtotal + taxTotal).toFixed(2));
    const pickupReadyAt = computePickupReadyAt();

    const orderInsert = await client.query(
      {
        text: `INSERT INTO merch_orders (
                 purchaser_user_id,
                 purchaser_name,
                 purchaser_email,
                 purchaser_phone,
                 pickup_option,
                 status,
                 is_paid,
                 is_cancelled,
                 is_fulfilled,
                 pickup_ready_at,
                 subtotal,
                 tax_total,
                 total,
                 notes
               )
               VALUES ($1, $2, $3, $4, $5, 'pending', FALSE, FALSE, FALSE, $6, $7, $8, $9, $10)
               RETURNING *`,
        values: [
          Number.isInteger(userId) ? userId : null,
          name,
          email,
          phone,
          pickup,
          pickupReadyAt,
          subtotal,
          taxTotal,
          total,
          normalizedNotes
        ]
      }
    );

    const order = orderInsert.rows[0];
    if (!order) {
      throw new MerchandiseError('Failed to create order. Please try again later.', 500);
    }

    const orderId = Number(order.id);

    for (const item of normalizedItems) {
      const product = productsById.get(item.productId);
      const unitPrice = Number(product.price);

      await client.query(
        {
          text: `INSERT INTO merch_order_items (order_id, product_id, quantity, unit_price, selected_size)
                 VALUES ($1, $2, $3, $4, $5)`,
          values: [orderId, item.productId, item.quantity, unitPrice, item.selectedSize]
        }
      );

      await client.query(
        {
          text: `UPDATE merch_products
                   SET stock_qty = stock_qty - $1,
                       updated_at = NOW(),
                       updated_by = COALESCE($3, updated_by)
                 WHERE id = $2`,
          values: [item.quantity, item.productId, Number.isInteger(userId) ? userId : null]
        }
      );
    }

    await client.query('COMMIT');

    const itemsResult = await client.query(
      `SELECT oi.id, oi.order_id, oi.product_id, oi.quantity, oi.selected_size, oi.unit_price, oi.line_total, oi.created_at, oi.updated_at,
              p.name AS product_name, p.image_url AS product_image_url
         FROM merch_order_items oi
         LEFT JOIN merch_products p ON p.id = oi.product_id
        WHERE oi.order_id = $1
        ORDER BY oi.id ASC`,
      [orderId]
    );

    return {
      ...mapOrderRow(order),
      items: itemsResult.rows.map(mapOrderItemRow)
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function listOrders({ status, userId, orderId } = {}) {
  const conditions = [];
  const values = [];
  let index = 1;

  if (status) {
    conditions.push(`status = $${index++}`);
    values.push(status);
  }

  if (orderId) {
    conditions.push(`id = $${index++}`);
    values.push(orderId);
  }

  if (userId) {
    conditions.push(`purchaser_user_id = $${index++}`);
    values.push(userId);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await getPool().query(
    `SELECT id, purchaser_user_id, purchaser_name, purchaser_email, purchaser_phone, pickup_option, status,
            is_paid, is_cancelled, is_fulfilled, pickup_ready_at, subtotal, tax_total, total, notes,
            created_at, updated_at
       FROM merch_orders
       ${whereClause}
       ORDER BY created_at DESC, id DESC`,
    values
  );

  const orderIds = rows.map((row) => Number(row.id));
  let itemsByOrder = new Map();
  if (orderIds.length > 0) {
    const { rows: itemRows } = await getPool().query(
      `SELECT oi.id, oi.order_id, oi.product_id, oi.quantity, oi.selected_size, oi.unit_price, oi.line_total, oi.created_at, oi.updated_at,
              p.name AS product_name, p.image_url AS product_image_url
         FROM merch_order_items oi
         LEFT JOIN merch_products p ON p.id = oi.product_id
        WHERE oi.order_id = ANY($1::INT[])
        ORDER BY oi.order_id ASC, oi.id ASC`,
      [orderIds]
    );

    itemsByOrder = itemRows.reduce((acc, row) => {
      const key = Number(row.order_id);
      const list = acc.get(key) || [];
      list.push(mapOrderItemRow(row));
      acc.set(key, list);
      return acc;
    }, new Map());
  }

  return rows.map((row) => ({
    ...mapOrderRow(row),
    items: itemsByOrder.get(Number(row.id)) || []
  }));
}

async function createProduct(payload = {}) {
  const {
    name,
    sku,
    description,
    category,
    price,
    stockQty,
    isActive = true,
    isFeatured = false,
    userId
  } = payload;
  const trimmedName = sanitizeTrimmedString(name);
  const trimmedSku = sanitizeTrimmedString(sku);
  const trimmedCategory = sanitizeTrimmedString(category);
  const trimmedDescription = sanitizeTrimmedString(description);
  const providedImageUrl = payload.imageUrl ?? payload.image_url;
  const normalizedImageUrl = providedImageUrl !== undefined ? normalizeImageUrl(providedImageUrl) : null;

  if (!trimmedName) {
    throw new MerchandiseError('Product name is required.');
  }
  if (trimmedName.length > 160 || trimmedSku.length > 60) {
    throw new MerchandiseError('Keep the name under 160 characters and the SKU under 60.');
  }
  if (!trimmedSku) {
    throw new MerchandiseError('SKU is required.');
  }
  if (!trimmedCategory) {
    throw new MerchandiseError('Category is required.');
  }

  const normalizedPrice = normalizeCurrency(price, 'Price');
  if (normalizedPrice === null) {
    throw new MerchandiseError('Price is required.');
  }
  const normalizedStock = Number(stockQty);
  if (!Number.isInteger(normalizedStock) || normalizedStock < 0) {
    throw new MerchandiseError('Stock quantity must be a non-negative integer.');
  }

  const result = await getPool().query(
    {
      text: `INSERT INTO merch_products (
                              name, sku, description, category, price, stock_qty, is_active, is_featured, image_url, sizes, created_by, updated_by, created_at, updated_at
             )
                      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11, NOW(), NOW())
             RETURNING ${PRODUCT_COLUMNS}`,
      values: [
        trimmedName,
        trimmedSku,
        trimmedDescription || null,
        trimmedCategory,
        normalizedPrice,
        normalizedStock,
        Boolean(isActive),
        Boolean(isFeatured),
        normalizedImageUrl,
        normalizeSizes(payload.sizes),
        Number.isInteger(userId) ? userId : null
      ]
    }
  );

  return mapProductRow(result.rows[0]);
}

async function updateProduct(id, fields) {
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new MerchandiseError('Invalid product id.');
  }

  const updates = [];
  const values = [];
  let index = 1;

  if (fields.name !== undefined) {
    const name = sanitizeTrimmedString(fields.name);
    if (!name) {
      throw new MerchandiseError('Product name cannot be empty.');
    }
    updates.push(`name = $${index++}`);
    values.push(name);
  }

  if (fields.sku !== undefined) {
    const sku = sanitizeTrimmedString(fields.sku);
    if (!sku) {
      throw new MerchandiseError('SKU cannot be empty.');
    }
    updates.push(`sku = $${index++}`);
    values.push(sku);
  }

  if (fields.description !== undefined) {
    const description = sanitizeTrimmedString(fields.description);
    updates.push(`description = $${index++}`);
    values.push(description || null);
  }

  if (fields.category !== undefined) {
    const category = sanitizeTrimmedString(fields.category);
    if (!category) {
      throw new MerchandiseError('Category cannot be empty.');
    }
    updates.push(`category = $${index++}`);
    values.push(category);
  }

  if (fields.price !== undefined) {
    const normalizedPrice = normalizeCurrency(fields.price, 'Price');
    if (normalizedPrice === null) {
      throw new MerchandiseError('Price must be provided when updating.');
    }
    updates.push(`price = $${index++}`);
    values.push(normalizedPrice);
  }

  if (fields.imageUrl !== undefined || fields.image_url !== undefined) {
    const normalizedImageUrl = normalizeImageUrl(fields.imageUrl ?? fields.image_url);
    updates.push(`image_url = $${index++}`);
    values.push(normalizedImageUrl);
  }

  if (fields.sizes !== undefined) {
    updates.push(`sizes = $${index++}`);
    values.push(normalizeSizes(fields.sizes));
  }

  if (fields.stockQty !== undefined || fields.stock_qty !== undefined) {
    const stock = Number(fields.stockQty ?? fields.stock_qty);
    if (!Number.isInteger(stock) || stock < 0) {
      throw new MerchandiseError('Stock quantity must be a non-negative integer.');
    }
    updates.push(`stock_qty = $${index++}`);
    values.push(stock);
  }

  if (fields.isActive !== undefined || fields.is_active !== undefined) {
    updates.push(`is_active = $${index++}`);
    values.push(Boolean(fields.isActive ?? fields.is_active));
  }

  if (fields.isFeatured !== undefined || fields.is_featured !== undefined) {
    updates.push(`is_featured = $${index++}`);
    values.push(Boolean(fields.isFeatured ?? fields.is_featured));
  }

  const updatedBy = Number(fields.userId ?? fields.updatedBy);
  updates.push(`updated_at = NOW()`);
  if (Number.isInteger(updatedBy) && updatedBy > 0) {
    updates.push(`updated_by = $${index++}`);
    values.push(updatedBy);
  }

  if (updates.length === 1 && updates[0] === 'updated_at = NOW()') {
    throw new MerchandiseError('No fields provided to update.');
  }

  values.push(productId);

  const result = await getPool().query(
    {
      text: `UPDATE merch_products
               SET ${updates.join(', ')}
             WHERE id = $${index}
              RETURNING ${PRODUCT_COLUMNS}`,
      values
    }
  );

  if (result.rowCount === 0) {
    throw new MerchandiseError('Product not found.', 404);
  }

  return mapProductRow(result.rows[0]);
}

async function updateOrder(orderId, { status, staffId }) {
  const id = Number(orderId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new MerchandiseError('Invalid order id.');
  }

  await withTransaction(getPool(), async (client) => {
    const { rows } = await client.query(
      'SELECT status, is_cancelled, is_fulfilled FROM merch_orders WHERE id = $1 FOR UPDATE',
      [id]
    );
    const order = rows[0];
    if (!order) {
      throw new MerchandiseError('Order not found.', 404);
    }

    const current = order.is_cancelled ? 'cancelled' : order.is_fulfilled ? 'fulfilled' : order.status;
    const allowed = ORDER_TRANSITIONS[current === 'pickup_ready' ? 'ready_for_pickup' : current] || [];
    if (!allowed.includes(status)) {
      throw new MerchandiseError(
        allowed.length > 0
          ? `This order can only move to: ${allowed.join(', ').replace(/_/g, ' ')}.`
          : `This order is already ${current} and cannot be changed.`,
        409
      );
    }

    await client.query(
      `UPDATE merch_orders
          SET status = $1::TEXT,
              is_cancelled = $1::TEXT = 'cancelled',
              is_fulfilled = $1::TEXT = 'fulfilled',
              is_paid = is_paid OR $1::TEXT = 'fulfilled',
              pickup_ready_at = CASE WHEN $1::TEXT = 'ready_for_pickup' THEN NOW() ELSE pickup_ready_at END,
              updated_at = NOW()
        WHERE id = $2`,
      [status, id]
    );

    if (status === 'cancelled') {
      await client.query(
        `UPDATE merch_products p
            SET stock_qty = p.stock_qty + returned.quantity, updated_at = NOW(), updated_by = $2
           FROM (SELECT product_id, SUM(quantity)::INT AS quantity FROM merch_order_items WHERE order_id = $1 GROUP BY product_id) returned
          WHERE p.id = returned.product_id`,
        [id, staffId]
      );
    }
  });

  const [order] = await listOrders({ orderId: id });
  return order;
}

async function adjustStock(id, { delta, stockQty, userId } = {}) {
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new MerchandiseError('Invalid product id.');
  }

  let query;
  let values;
  if (stockQty !== undefined && stockQty !== null) {
    const stock = Number(stockQty);
    if (!Number.isInteger(stock) || stock < 0) {
      throw new MerchandiseError('Stock quantity must be a non-negative integer.');
    }
    query = `UPDATE merch_products
               SET stock_qty = $1, updated_at = NOW(), updated_by = COALESCE($2, updated_by)
             WHERE id = $3
             RETURNING ${PRODUCT_COLUMNS}`;
    values = [stock, Number.isInteger(userId) ? userId : null, productId];
  } else if (delta !== undefined && delta !== null) {
    const deltaNum = Number(delta);
    if (!Number.isInteger(deltaNum)) {
      throw new MerchandiseError('Stock delta must be an integer.');
    }
    query = `UPDATE merch_products
               SET stock_qty = GREATEST(0, stock_qty + $1), updated_at = NOW(), updated_by = COALESCE($2, updated_by)
             WHERE id = $3
             RETURNING ${PRODUCT_COLUMNS}`;
    values = [deltaNum, Number.isInteger(userId) ? userId : null, productId];
  } else {
    throw new MerchandiseError('Either stockQty or delta must be provided.');
  }

  const result = await getPool().query(query, values);
  if (result.rowCount === 0) {
    throw new MerchandiseError('Product not found.', 404);
  }

  return mapProductRow(result.rows[0]);
}

module.exports = {
  MerchandiseError,
  computePickupReadyAt,
  listProducts,
  createOrder,
  listOrders,
  createProduct,
  updateProduct,
  updateOrder,
  adjustStock
};