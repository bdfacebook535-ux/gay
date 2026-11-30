import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(path.join(DATA_DIR, 'shokh.db'));

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      module TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      PRIMARY KEY (role_id, permission_id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      email_verified INTEGER NOT NULL DEFAULT 0,
      verification_code TEXT,
      reset_token TEXT,
      reset_expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Home',
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'Bangladesh',
      division TEXT NOT NULL,
      district TEXT NOT NULL,
      area TEXT NOT NULL,
      full_address TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_bn TEXT NOT NULL DEFAULT '',
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_bn TEXT NOT NULL DEFAULT '',
      slug TEXT NOT NULL UNIQUE,
      sku TEXT NOT NULL UNIQUE,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      brand_id INTEGER REFERENCES brands(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      description_bn TEXT NOT NULL DEFAULT '',
      regular_price REAL NOT NULL,
      sale_price REAL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_trending INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      tags_json TEXT NOT NULL DEFAULT '[]',
      specifications_json TEXT NOT NULL DEFAULT '[]',
      shipping_info TEXT NOT NULL DEFAULT 'Ships within 24 hours across Bangladesh.',
      return_policy TEXT NOT NULL DEFAULT '7-day easy return & exchange on unworn items.',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      alt TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      sku TEXT NOT NULL,
      color TEXT NOT NULL,
      color_hex TEXT NOT NULL DEFAULT '#111111',
      size TEXT NOT NULL,
      price_override REAL,
      stock_quantity INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE,
      available_qty INTEGER NOT NULL DEFAULT 0,
      reserved_qty INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 5,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
      change_qty INTEGER NOT NULL,
      previous_qty INTEGER NOT NULL,
      new_qty INTEGER NOT NULL,
      reason TEXT NOT NULL,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      UNIQUE(cart_id, product_id, variant_id)
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wishlist_id INTEGER NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(wishlist_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percentage', 'fixed')),
      discount_value REAL NOT NULL,
      min_order_amount REAL NOT NULL DEFAULT 0,
      max_discount REAL,
      start_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      usage_limit INTEGER NOT NULL DEFAULT 100,
      per_customer_limit INTEGER NOT NULL DEFAULT 1,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupon_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coupon_id INTEGER NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_email TEXT NOT NULL,
      order_id INTEGER,
      used_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shipping_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_bn TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      base_charge REAL NOT NULL DEFAULT 60,
      express_extra REAL NOT NULL DEFAULT 0,
      estimated_days TEXT NOT NULL DEFAULT '2-4 business days',
      courier_name TEXT NOT NULL DEFAULT 'Steadfast / Pathao Courier',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS shipping_zones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      division TEXT NOT NULL,
      district TEXT NOT NULL,
      delivery_charge REAL NOT NULL,
      free_shipping_threshold REAL NOT NULL DEFAULT 5000,
      estimated_days TEXT NOT NULL DEFAULT '2-4 days',
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(division, district)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'Bangladesh',
      division TEXT NOT NULL,
      district TEXT NOT NULL,
      area TEXT NOT NULL,
      full_address TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      shipping_method_id INTEGER REFERENCES shipping_methods(id) ON DELETE SET NULL,
      shipping_method_name TEXT NOT NULL,
      shipping_charge REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      coupon_code TEXT,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Pending',
      order_status TEXT NOT NULL DEFAULT 'Pending',
      tracking_number TEXT,
      courier_name TEXT,
      internal_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      variant_label TEXT NOT NULL DEFAULT '',
      sku TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      total_price REAL NOT NULL,
      image_url TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      transaction_id TEXT NOT NULL UNIQUE,
      gateway TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      status TEXT NOT NULL DEFAULT 'Initiated',
      gateway_payload_json TEXT NOT NULL DEFAULT '{}',
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS refunds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      payment_id INTEGER REFERENCES payments(id) ON DELETE SET NULL,
      amount REAL NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Processed',
      processed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      title TEXT NOT NULL,
      comment TEXT NOT NULL,
      images_json TEXT NOT NULL DEFAULT '[]',
      is_verified_purchase INTEGER NOT NULL DEFAULT 0,
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_bn TEXT NOT NULL DEFAULT '',
      subtitle TEXT NOT NULL DEFAULT '',
      subtitle_bn TEXT NOT NULL DEFAULT '',
      cta_text TEXT NOT NULL DEFAULT 'Shop Now',
      cta_link TEXT NOT NULL DEFAULT '/shop',
      image_url TEXT NOT NULL,
      placement TEXT NOT NULL DEFAULT 'hero',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cms_pages (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'order',
      is_read INTEGER NOT NULL DEFAULT 0,
      link TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      store_name TEXT NOT NULL DEFAULT 'SHOKH',
      store_email TEXT NOT NULL DEFAULT 'support@shokh.com.bd',
      store_phone TEXT NOT NULL DEFAULT '+880 1601-378598',
      store_address TEXT NOT NULL DEFAULT 'House 42, Road 11, Banani, Dhaka 1213, Bangladesh',
      currency TEXT NOT NULL DEFAULT 'BDT',
      currency_symbol TEXT NOT NULL DEFAULT '৳',
      tax_rate REAL NOT NULL DEFAULT 0,
      free_shipping_threshold REAL NOT NULL DEFAULT 5000,
      announcement_text TEXT NOT NULL DEFAULT 'Complimentary Express Delivery across Bangladesh on orders over ৳5,000',
      announcement_text_bn TEXT NOT NULL DEFAULT '৳৫,০০০+ অর্ডারে সারা বাংলাদেশে ফ্রি এক্সপ্রেস ডেলিভারি',
      seo_title TEXT NOT NULL DEFAULT 'SHOKH – Discover Your Style. Shop Your Passion.',
      seo_description TEXT NOT NULL DEFAULT 'Explore curated fashion, watches, electronics, footwear, and beauty essentials on SHOKH.',
      social_links_json TEXT NOT NULL DEFAULT '{"instagram":"https://instagram.com/shokh.bd","facebook":"https://facebook.com/shokh.bd","youtube":"https://youtube.com/@shokhbd"}',
      payment_gateways_json TEXT NOT NULL DEFAULT '{"codEnabled":true,"whatsappEnabled":true,"bkashEnabled":true,"nagadEnabled":true,"sslcommerzEnabled":true,"cardEnabled":true}',
      notifications_enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_email TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
    CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  if (!userCols.some((c) => c.name === 'username')) {
    db.exec('ALTER TABLE users ADD COLUMN username TEXT;');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);');

  // Ensure order_items.product_id allows NULL with ON DELETE SET NULL so products can be deleted cleanly
  const orderItemCols = db.prepare('PRAGMA table_info(order_items)').all() as { name: string; notnull: number }[];
  const prodCol = orderItemCols.find((c) => c.name === 'product_id');
  if (prodCol && prodCol.notnull === 1) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      BEGIN TRANSACTION;
      CREATE TABLE order_items_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
        variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
        product_name TEXT NOT NULL,
        variant_label TEXT NOT NULL DEFAULT '',
        sku TEXT NOT NULL,
        unit_price REAL NOT NULL,
        quantity INTEGER NOT NULL,
        total_price REAL NOT NULL,
        image_url TEXT NOT NULL DEFAULT ''
      );
      INSERT INTO order_items_new (id, order_id, product_id, variant_id, product_name, variant_label, sku, unit_price, quantity, total_price, image_url)
      SELECT id, order_id, product_id, variant_id, product_name, variant_label, sku, unit_price, quantity, total_price, image_url FROM order_items;
      DROP TABLE order_items;
      ALTER TABLE order_items_new RENAME TO order_items;
      COMMIT;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  seedInitialData();

  // Upgrade placeholder phone number to live SHOKH WhatsApp Support (01601378598)
  db.prepare("UPDATE store_settings SET store_phone = '+880 1601-378598' WHERE id = 1 AND store_phone = '+880 1700-000000'").run();
  db.prepare("UPDATE cms_pages SET content = REPLACE(content, '+880 1700-000000', '+880 1601-378598 (WhatsApp)') WHERE slug = 'contact'").run();
  db.prepare("UPDATE banners SET image_url = '/assets/aistudio/image_7ba76d07.png' WHERE placement = 'hero' AND image_url = '/src/assets/images/hero_shokh_campaign_1796057529879.jpg'").run();
}

function seedInitialData() {
  const roleCount = db.prepare('SELECT COUNT(*) as cnt FROM roles').get() as { cnt: number };
  if (roleCount.cnt === 0) {
    const rolesData = [
      ['Super Admin', 'super_admin', 'Full system ownership including roles, settings, and critical configuration'],
      ['Admin', 'admin', 'Complete operational control over catalog, orders, customers, and analytics'],
      ['Manager', 'manager', 'Store operations manager with order, inventory, and report access'],
      ['Product Manager', 'product_manager', 'Manages products, categories, banners, and inventory levels'],
      ['Order Manager', 'order_manager', 'Processes orders, shipments, returns, and refunds'],
      ['Support Staff', 'support_staff', 'Handles customer inquiries, reviews, and order tracking updates'],
      ['Customer', 'customer', 'Standard storefront shopper account'],
    ];
    const insertRole = db.prepare('INSERT INTO roles (name, slug, description) VALUES (?, ?, ?)');
    for (const r of rolesData) insertRole.run(...r);

    const permsData = [
      ['admin.access', 'Access Admin Console', 'Core'],
      ['products.manage', 'Create & Edit Products', 'Catalog'],
      ['categories.manage', 'Manage Categories & Brands', 'Catalog'],
      ['orders.manage', 'Manage Orders & Fulfilment', 'Sales'],
      ['inventory.manage', 'Adjust Stock & Inventory', 'Inventory'],
      ['customers.manage', 'Manage Customers', 'Customers'],
      ['coupons.manage', 'Manage Coupons & Discounts', 'Marketing'],
      ['content.manage', 'Manage Banners & CMS Pages', 'Content'],
      ['payments.manage', 'Verify Payments & Refunds', 'Finance'],
      ['shipping.manage', 'Configure Shipping & Zones', 'Logistics'],
      ['reports.view', 'View & Export Analytics', 'Analytics'],
      ['settings.manage', 'Manage Store Settings', 'System'],
      ['roles.manage', 'Manage Admin Roles & Permissions', 'System'],
    ];
    const insertPerm = db.prepare('INSERT INTO permissions (code, label, module) VALUES (?, ?, ?)');
    for (const p of permsData) insertPerm.run(...p);

    const allRoles = db.prepare('SELECT id, slug FROM roles').all() as { id: number; slug: string }[];
    const allPerms = db.prepare('SELECT id, code FROM permissions').all() as { id: number; code: string }[];
    const insertRP = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');

    const rolePermMap: Record<string, string[]> = {
      super_admin: allPerms.map((p) => p.code),
      admin: allPerms.filter((p) => p.code !== 'roles.manage').map((p) => p.code),
      manager: ['admin.access', 'products.manage', 'orders.manage', 'inventory.manage', 'customers.manage', 'reports.view'],
      product_manager: ['admin.access', 'products.manage', 'categories.manage', 'inventory.manage', 'content.manage'],
      order_manager: ['admin.access', 'orders.manage', 'shipping.manage', 'payments.manage'],
      support_staff: ['admin.access', 'orders.manage', 'customers.manage'],
      customer: [],
    };

    for (const role of allRoles) {
      const allowed = rolePermMap[role.slug] || [];
      for (const perm of allPerms) {
        if (allowed.includes(perm.code)) {
          insertRP.run(role.id, perm.id);
        }
      }
    }
  }

  db.prepare('INSERT OR IGNORE INTO store_settings (id) VALUES (1)').run();

  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (catCount.cnt === 0) {
    const cats = [
      ['Fashion', 'ফ্যাশন', 'fashion', 'Tailored contemporary silhouettes and seasonal essentials.', '/src/assets/images/product_jacket_overshirt_1796057530517.jpg', 1],
      ["Men's Collection", 'পুরুষদের কালেকশন', 'mens-collection', 'Architectural menswear crafted from fine cotton and wool.', '/src/assets/images/product_jacket_overshirt_1796057530517.jpg', 2],
      ["Women's Collection", 'নারীদের কালেকশন', 'womens-collection', 'Minimalist womenswear designed for effortless movement.', '/src/assets/images/hero_shokh_campaign_1796057529879.jpg', 3],
      ['Electronics', 'ইলেকট্রনিক্স', 'electronics', 'Precision acoustic audio and connected everyday hardware.', '/src/assets/images/product_headphones_studio_1796057530916.jpg', 4],
      ['Watches', 'ঘড়ি', 'watches', 'Minimalist sapphire-glass timepieces and chronographs.', '/src/assets/images/product_watch_chronograph_1796057531013.jpg', 5],
      ['Footwear', 'জুতা ও ফুটওয়্যার', 'footwear', 'Hand-stitched full-grain leather sneakers and boots.', '/src/assets/images/product_sneakers_minimal_1796057532717.jpg', 6],
      ['Beauty & Lifestyle', 'বিউটি ও লাইফস্টাইল', 'beauty-lifestyle', 'Botanical skincare formulations and apothecary essentials.', '/src/assets/images/product_serum_botanical_1796057532702.jpg', 7],
      ['Accessories', 'এক্সেসরিজ', 'accessories', 'Full-grain leather carry goods and refined daily accessories.', '/src/assets/images/hero_shokh_campaign_1796057529879.jpg', 8],
      ['Home & Living', 'হোম ও লিভিং', 'home-living', 'Tactile ceramics, linen textiles, and architectural lighting.', '/src/assets/images/product_serum_botanical_1796057532702.jpg', 9],
    ];
    const insCat = db.prepare(
      'INSERT INTO categories (name, name_bn, slug, description, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const c of cats) insCat.run(...c);

    const brands = [
      ['SHOKH Atelier', 'shokh-atelier', 'In-house luxury tailoring and leathercraft label from Dhaka.'],
      ['Aethel Botanics', 'aethel-botanics', 'Small-batch botanical skincare formulated for humid climates.'],
      ['Aurora Acoustics', 'aurora-acoustics', 'Precision aluminum wireless audio engineering.'],
      ['Kuro Timepieces', 'kuro-timepieces', 'Minimalist Japanese-movement chronographs.'],
      ['Veloce Leather', 'veloce-leather', 'Architectural full-grain footwear and travel bags.'],
    ];
    const insBrand = db.prepare('INSERT INTO brands (name, slug, description) VALUES (?, ?, ?)');
    for (const b of brands) insBrand.run(...b);

    const getCatId = (slug: string) =>
      (db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug) as { id: number }).id;
    const getBrandId = (slug: string) =>
      (db.prepare('SELECT id FROM brands WHERE slug = ?').get(slug) as { id: number }).id;

    const products = [
      {
        name: 'Kuro Noir Chronograph Watch',
        nameBn: 'কুরো নয়ার ক্রোনোগ্রাফ ঘড়ি',
        slug: 'kuro-noir-chronograph-watch',
        sku: 'SHK-WTC-001',
        categoryId: getCatId('watches'),
        brandId: getBrandId('kuro-timepieces'),
        description:
          'Engineered with a brushed 316L matte black stainless steel case, anti-reflective sapphire crystal, and a signature warm-orange sweep second hand. Paired with vegetable-tanned espresso leather.',
        descriptionBn:
          'ম্যাট ব্ল্যাক স্টেইনলেস স্টিল কেস, স্যাফায়ার ক্রিস্টাল গ্লাস এবং ভেজিটেবল-ট্যান্ড চামড়ার স্ট্র্যাপসহ প্রিমিয়াম ক্রোনোগ্রাফ ঘড়ি।',
        regularPrice: 14500,
        salePrice: 11800,
        isFeatured: 1,
        isBestSeller: 1,
        isTrending: 1,
        isNewArrival: 0,
        tags: ['chronograph', 'minimal', 'leather', 'waterproof'],
        specs: [
          { label: 'Case Diameter', value: '41 mm' },
          { label: 'Crystal', value: 'Sapphire Anti-Reflective' },
          { label: 'Water Resistance', value: '10 ATM / 100m' },
          { label: 'Movement', value: 'Japanese Miyota OS20 Quartz' },
        ],
        images: [
          '/src/assets/images/product_watch_chronograph_1796057531013.jpg',
          '/src/assets/images/hero_shokh_campaign_1796057529879.jpg',
        ],
        variants: [
          { sku: 'SHK-WTC-001-ESP', color: 'Espresso / Matte Black', colorHex: '#3B2820', size: '41mm', stock: 18 },
          { sku: 'SHK-WTC-001-BLK', color: 'Obsidian Black', colorHex: '#111111', size: '41mm', stock: 11 },
        ],
      },
      {
        name: 'Architectural Twill Overshirt',
        nameBn: 'আর্কিটেকচারাল টুইল ওভারশার্ট',
        slug: 'architectural-twill-overshirt',
        sku: 'SHK-FSH-002',
        categoryId: getCatId('mens-collection'),
        brandId: getBrandId('shokh-atelier'),
        description:
          'Cut in a structured relaxed silhouette from 340gsm organic cotton twill. Features concealed horn buttons, twin bellows chest pockets, and clean french-seamed interiors.',
        descriptionBn:
          '৩৪০ জিএসএম অর্গানিক কটন টুইল দিয়ে তৈরি মডার্ন রিল্যাক্সড ফিট ওভারশার্ট জ্যাকেট।',
        regularPrice: 4800,
        salePrice: 3950,
        isFeatured: 1,
        isBestSeller: 1,
        isTrending: 1,
        isNewArrival: 1,
        tags: ['menswear', 'jacket', 'cotton', 'outerwear'],
        specs: [
          { label: 'Fabric', value: '100% Organic Combed Cotton Twill' },
          { label: 'Weight', value: '340 GSM' },
          { label: 'Fit', value: 'Tailored Boxy' },
          { label: 'Care', value: 'Cold Gentle Wash / Steam' },
        ],
        images: [
          '/src/assets/images/product_jacket_overshirt_1796057530517.jpg',
          '/src/assets/images/hero_shokh_campaign_1796057529879.jpg',
        ],
        variants: [
          { sku: 'SHK-FSH-002-CHR-M', color: 'Charcoal', colorHex: '#262626', size: 'M', stock: 14 },
          { sku: 'SHK-FSH-002-CHR-L', color: 'Charcoal', colorHex: '#262626', size: 'L', stock: 22 },
          { sku: 'SHK-FSH-002-CHR-XL', color: 'Charcoal', colorHex: '#262626', size: 'XL', stock: 9 },
          { sku: 'SHK-FSH-002-SND-M', color: 'Warm Stone', colorHex: '#D6D1C7', size: 'M', stock: 7 },
        ],
      },
      {
        name: 'Aurora Reference ANC Headphones',
        nameBn: 'অরোরা রেফারেন্স এএনসি হেডফোন',
        slug: 'aurora-reference-anc-headphones',
        sku: 'SHK-ELC-003',
        categoryId: getCatId('electronics'),
        brandId: getBrandId('aurora-acoustics'),
        description:
          'CNC-milled anodized aluminum earcups with tactile copper control dial, 45-hour hybrid active noise cancellation, and studio-calibrated 40mm beryllium drivers.',
        descriptionBn:
          'অ্যানোডাইজড অ্যালুমিনিয়াম বডি ও ৪৫ ঘণ্টার ব্যাটারি ব্যাকআপসহ প্রিমিয়াম অ্যাক্টিভ নয়েজ ক্যান্সেলিং হেডফোন।',
        regularPrice: 18900,
        salePrice: 15900,
        isFeatured: 1,
        isBestSeller: 1,
        isTrending: 1,
        isNewArrival: 0,
        tags: ['audio', 'anc', 'wireless', 'bluetooth'],
        specs: [
          { label: 'Drivers', value: '40mm Beryllium Dynamic' },
          { label: 'Battery Life', value: '45 Hours (ANC On)' },
          { label: 'Connectivity', value: 'Bluetooth 5.4 / USB-C Lossless' },
          { label: 'Weight', value: '275g' },
        ],
        images: ['/src/assets/images/product_headphones_studio_1796057530916.jpg'],
        variants: [
          { sku: 'SHK-ELC-003-OBS', color: 'Obsidian Copper', colorHex: '#1F1F1F', size: 'One Size', stock: 16 },
          { sku: 'SHK-ELC-003-SLV', color: 'Brushed Titanium', colorHex: '#8E9299', size: 'One Size', stock: 4 },
        ],
      },
      {
        name: 'Veloce Court Low Leather Sneakers',
        nameBn: 'ভেলোসে কোর্ট লো লেদার স্নিকার্স',
        slug: 'veloce-court-low-leather-sneakers',
        sku: 'SHK-FTW-004',
        categoryId: getCatId('footwear'),
        brandId: getBrandId('veloce-leather'),
        description:
          'Hand-lasted full-grain calfskin low-top sneakers featuring breathable calf-leather lining, tonal Margom-style stitched cupsole, and ortholite cushioned footbeds.',
        descriptionBn:
          'খাঁটি ফুল-গ্রেইন চামড়া দিয়ে তৈরি মিনিমালিস্ট কোর্ট স্নিকার্স, আরামদায়ক ইনসোলসহ।',
        regularPrice: 6900,
        salePrice: 5600,
        isFeatured: 1,
        isBestSeller: 0,
        isTrending: 1,
        isNewArrival: 1,
        tags: ['sneakers', 'leather', 'footwear', 'minimal'],
        specs: [
          { label: 'Upper Material', value: 'Full-Grain Calfskin Leather' },
          { label: 'Sole', value: 'Stitched Natural Rubber Cupsole' },
          { label: 'Lining', value: 'Breathable Vegetable-Tanned Leather' },
        ],
        images: ['/src/assets/images/product_sneakers_minimal_1796057532717.jpg'],
        variants: [
          { sku: 'SHK-FTW-004-IVR-41', color: 'Chalk Ivory', colorHex: '#EFECE6', size: '41', stock: 12 },
          { sku: 'SHK-FTW-004-IVR-42', color: 'Chalk Ivory', colorHex: '#EFECE6', size: '42', stock: 15 },
          { sku: 'SHK-FTW-004-BLK-42', color: 'Obsidian Black', colorHex: '#18181B', size: '42', stock: 10 },
          { sku: 'SHK-FTW-004-BLK-43', color: 'Obsidian Black', colorHex: '#18181B', size: '43', stock: 8 },
        ],
      },
      {
        name: 'Aethel Botanical Repair Duo',
        nameBn: 'এথেল বোটানিক্যাল রিপেয়ার সিরাম সেট',
        slug: 'aethel-botanical-repair-duo',
        sku: 'SHK-BTY-005',
        categoryId: getCatId('beauty-lifestyle'),
        brandId: getBrandId('aethel-botanics'),
        description:
          'Cold-pressed rosehip & plant squalane facial repair serum (30ml) paired with our ceramide moisturizing hydration cream (50ml). Dermatologically tested for tropical humidity.',
        descriptionBn:
          'রোজহিপ ও স্কোয়ালাইন যুক্ত বোটানিক্যাল রিপেয়ার সিরাম এবং হাইড্রেশন ক্রিম ডুও।',
        regularPrice: 3600,
        salePrice: 2990,
        isFeatured: 1,
        isBestSeller: 1,
        isTrending: 0,
        isNewArrival: 1,
        tags: ['skincare', 'serum', 'botanical', 'gift'],
        specs: [
          { label: 'Serum Volume', value: '30 ml Amber Dropper' },
          { label: 'Cream Volume', value: '50 ml Ceramic Jar' },
          { label: 'Key Actives', value: 'Rosehip Oil, Squalane, Vitamin E' },
        ],
        images: ['/src/assets/images/product_serum_botanical_1796057532702.jpg'],
        variants: [
          { sku: 'SHK-BTY-005-DUO', color: 'Complete Duo Set', colorHex: '#B47B44', size: '30ml + 50ml', stock: 28 },
          { sku: 'SHK-BTY-005-SRM', color: 'Repair Serum Only', colorHex: '#7C4A21', size: '30ml', stock: 19 },
        ],
      },
      {
        name: 'Atelier Double-Breasted Wool Coat',
        nameBn: 'আতেলিয়ের ডাবল-ব্রেস্টেড উল কোট',
        slug: 'atelier-double-breasted-wool-coat',
        sku: 'SHK-WMN-006',
        categoryId: getCatId('womens-collection'),
        brandId: getBrandId('shokh-atelier'),
        description:
          'Tailored architectural overcoat in melange charcoal virgin wool blend with peak lapels, horn buttons, and satin cupro lining for structured drape.',
        descriptionBn:
          'প্রিমিয়াম ভার্জিন উল ব্লেন্ড দিয়ে তৈরি স্ট্রাকচার্ড ডাবল-ব্রেস্টেড কোট।',
        regularPrice: 12800,
        salePrice: 10900,
        isFeatured: 1,
        isBestSeller: 0,
        isTrending: 1,
        isNewArrival: 1,
        tags: ['womenswear', 'coat', 'wool', 'luxury'],
        specs: [
          { label: 'Material', value: '80% Virgin Wool, 20% Cashmere Blend' },
          { label: 'Lining', value: '100% Breathable Cupro' },
          { label: 'Length', value: 'Below Knee (114cm)' },
        ],
        images: ['/src/assets/images/hero_shokh_campaign_1796057529879.jpg'],
        variants: [
          { sku: 'SHK-WMN-006-CHR-S', color: 'Melange Charcoal', colorHex: '#3A3A3D', size: 'S', stock: 7 },
          { sku: 'SHK-WMN-006-CHR-M', color: 'Melange Charcoal', colorHex: '#3A3A3D', size: 'M', stock: 11 },
          { sku: 'SHK-WMN-006-CHR-L', color: 'Melange Charcoal', colorHex: '#3A3A3D', size: 'L', stock: 3 },
        ],
      },
      {
        name: 'Veloce Full-Grain Weekender Bag',
        nameBn: 'ভেলোসে ফুল-গ্রেইন উইকেন্ডার ব্যাগ',
        slug: 'veloce-full-grain-weekender-bag',
        sku: 'SHK-ACC-007',
        categoryId: getCatId('accessories'),
        brandId: getBrandId('veloce-leather'),
        description:
          'Cabin-sized travel duffel crafted from supple matte black pebbled leather with solid gunmetal hardware, padded 16-inch laptop sleeve, and detachable shoulder strap.',
        descriptionBn:
          'খাঁটি পেবলড লেদার দিয়ে তৈরি কেবিন-সাইজ উইকেন্ডার ট্রাভেল ব্যাগ, ১৬ ইঞ্চি ল্যাপটপ স্লিভসহ।',
        regularPrice: 11500,
        salePrice: null,
        isFeatured: 0,
        isBestSeller: 1,
        isTrending: 1,
        isNewArrival: 1,
        tags: ['bag', 'leather', 'travel', 'accessories'],
        specs: [
          { label: 'Dimensions', value: '50 × 28 × 24 cm' },
          { label: 'Material', value: 'Full-Grain Pebbled Cowhide' },
          { label: 'Laptop Compartment', value: 'Up to 16-inch' },
        ],
        images: ['/src/assets/images/hero_shokh_campaign_1796057529879.jpg'],
        variants: [
          { sku: 'SHK-ACC-007-BLK', color: 'Matte Black', colorHex: '#111111', size: '35L Cabin', stock: 9 },
        ],
      },
      {
        name: 'SHOKH Ivory Belgian Linen Shirt',
        nameBn: 'শখ আইভরি বেলজিয়ান লিনেন শার্ট',
        slug: 'shokh-ivory-belgian-linen-shirt',
        sku: 'SHK-FSH-008',
        categoryId: getCatId('fashion'),
        brandId: getBrandId('shokh-atelier'),
        description:
          'Woven from long-staple flax linen for warm-weather breathability across Bangladesh. Enzyme-washed for an effortless soft hand-feel with mother-of-pearl buttons.',
        descriptionBn:
          'গরম আবহাওয়ার জন্য আরামদায়ক বেলজিয়ান লিনেন শার্ট, মাদার-অব-পার্ল বাটনসহ।',
        regularPrice: 3400,
        salePrice: 2850,
        isFeatured: 0,
        isBestSeller: 1,
        isTrending: 0,
        isNewArrival: 1,
        tags: ['linen', 'shirt', 'summer', 'menswear'],
        specs: [
          { label: 'Fabric', value: '100% Belgian Flax Linen' },
          { label: 'Buttons', value: 'Natural Mother of Pearl' },
          { label: 'Weave', value: 'Breathable Plain Weave (155 GSM)' },
        ],
        images: ['/src/assets/images/hero_shokh_campaign_1796057529879.jpg'],
        variants: [
          { sku: 'SHK-FSH-008-IVR-M', color: 'Natural Ivory', colorHex: '#F2EDE4', size: 'M', stock: 24 },
          { sku: 'SHK-FSH-008-IVR-L', color: 'Natural Ivory', colorHex: '#F2EDE4', size: 'L', stock: 19 },
          { sku: 'SHK-FSH-008-IVR-XL', color: 'Natural Ivory', colorHex: '#F2EDE4', size: 'XL', stock: 2 },
        ],
      },
    ];

    const insProd = db.prepare(`
      INSERT INTO products (
        name, name_bn, slug, sku, category_id, brand_id, description, description_bn,
        regular_price, sale_price, is_featured, is_best_seller, is_trending, is_new_arrival,
        is_active, tags_json, specifications_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const insImg = db.prepare('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)');
    const insVar = db.prepare(
      'INSERT INTO product_variants (product_id, sku, color, color_hex, size, stock_quantity) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insInv = db.prepare(
      'INSERT INTO inventory (product_id, variant_id, available_qty, low_stock_threshold) VALUES (?, ?, ?, 5)'
    );

    for (const p of products) {
      const res = insProd.run(
        p.name,
        p.nameBn,
        p.slug,
        p.sku,
        p.categoryId,
        p.brandId,
        p.description,
        p.descriptionBn,
        p.regularPrice,
        p.salePrice,
        p.isFeatured,
        p.isBestSeller,
        p.isTrending,
        p.isNewArrival,
        JSON.stringify(p.tags),
        JSON.stringify(p.specs)
      );
      const productId = Number(res.lastInsertRowid);
      p.images.forEach((url, idx) => insImg.run(productId, url, p.name, idx));
      for (const v of p.variants) {
        const vRes = insVar.run(productId, v.sku, v.color, v.colorHex, v.size, v.stock);
        insInv.run(productId, Number(vRes.lastInsertRowid), v.stock);
      }
    }
  }

  const bannerCount = db.prepare('SELECT COUNT(*) as cnt FROM banners').get() as { cnt: number };
  if (bannerCount.cnt === 0) {
    const insBanner = db.prepare(`
      INSERT INTO banners (title, title_bn, subtitle, subtitle_bn, cta_text, cta_link, image_url, placement, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insBanner.run(
      'Discover Your Style. Shop Your Passion.',
      'আপনার স্টাইল খুঁজুন। পছন্দের সাথে কেনাকাটা করুন।',
      'Explore quality products, discover new favorites, and enjoy a smarter shopping experience with SHOKH.',
      'মানসম্মত পণ্য, নতুন কালেকশন এবং বাংলাদেশের দ্রুততম প্রিমিয়াম অনলাইন শপিং অভিজ্ঞতা।',
      'Explore Collection',
      '/shop',
      '/assets/aistudio/image_7ba76d07.png',
      'hero',
      1
    );
    insBanner.run(
      'Autumn Atelier Capsule 2026',
      'অটাম আতেলিয়ের ক্যাপসুল ২০২৬',
      'Save up to 20% on curated timepieces, outerwear, and acoustic hardware.',
      'নির্বাচিত ঘড়ি, জ্যাকেট ও হেডফোনে ২০% পর্যন্ত বিশেষ ছাড়।',
      'Shop Offers',
      '/shop?discount=true',
      '/src/assets/images/product_watch_chronograph_1796057531013.jpg',
      'promo',
      2
    );
  }

  const shipMethodCount = db.prepare('SELECT COUNT(*) as cnt FROM shipping_methods').get() as { cnt: number };
  if (shipMethodCount.cnt === 0) {
    const insSM = db.prepare(
      'INSERT INTO shipping_methods (name, name_bn, description, base_charge, express_extra, estimated_days, courier_name) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insSM.run('Standard Delivery', 'স্ট্যান্ডার্ড ডেলিভারি', 'Reliable nationwide doorstep delivery across Bangladesh.', 0, 0, '2-4 business days', 'Steadfast Courier');
    insSM.run('Express Delivery', 'এক্সপ্রেস ডেলিভারি', 'Priority same-day/next-day dispatch for major cities.', 0, 80, '24-48 hours', 'Pathao Express');

    const zones = [
      ['Dhaka', 'Dhaka', 60, 5000, '1-2 days'],
      ['Dhaka', 'Gazipur', 80, 5000, '2-3 days'],
      ['Dhaka', 'Narayanganj', 80, 5000, '2-3 days'],
      ['Chattogram', 'Chattogram', 110, 6000, '2-3 days'],
      ['Chattogram', 'Cox\'s Bazar', 130, 6000, '3-4 days'],
      ['Sylhet', 'Sylhet', 120, 6000, '2-4 days'],
      ['Rajshahi', 'Rajshahi', 120, 6000, '3-4 days'],
      ['Khulna', 'Khulna', 120, 6000, '3-4 days'],
      ['Barishal', 'Barishal', 130, 6500, '3-5 days'],
      ['Rangpur', 'Rangpur', 130, 6500, '3-5 days'],
      ['Mymensingh', 'Mymensingh', 110, 5500, '2-3 days'],
    ];
    const insZone = db.prepare(
      'INSERT INTO shipping_zones (division, district, delivery_charge, free_shipping_threshold, estimated_days) VALUES (?, ?, ?, ?, ?)'
    );
    for (const z of zones) insZone.run(...z);
  }

  const couponCount = db.prepare('SELECT COUNT(*) as cnt FROM coupons').get() as { cnt: number };
  if (couponCount.cnt === 0) {
    const insCoupon = db.prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_discount, start_date, expiry_date, usage_limit, per_customer_limit, used_count, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insCoupon.run('SHOKH10', 'percentage', 10, 2000, 1500, '2026-01-01', '2027-12-31', 500, 3, 12);
    insCoupon.run('DHAKA500', 'fixed', 500, 4500, null, '2026-01-01', '2027-12-31', 200, 1, 5);
  }

  const pageCount = db.prepare('SELECT COUNT(*) as cnt FROM cms_pages').get() as { cnt: number };
  if (pageCount.cnt === 0) {
    const insPage = db.prepare('INSERT INTO cms_pages (slug, title, content) VALUES (?, ?, ?)');
    insPage.run(
      'about',
      'About SHOKH',
      'Founded in Dhaka, SHOKH curates architectural menswear, womenswear, precision watches, acoustic hardware, and botanical self-care. Every product is inspected for material integrity and delivered nationwide with transparent BDT pricing.'
    );
    insPage.run(
      'contact',
      'Contact Us',
      'Flagship Studio: House 42, Road 11, Banani, Dhaka 1213, Bangladesh.\nCustomer Care & WhatsApp Support: +880 1601-378598 (01601378598)\nEmail: support@shokh.com.bd\nHours: Saturday – Thursday, 10:00 AM to 8:00 PM BST.'
    );
    insPage.run(
      'privacy',
      'Privacy Policy',
      'SHOKH respects your privacy. Customer shipping addresses, phone numbers, and order histories are encrypted in transit and never sold to third parties. Online payment gateways process card and mobile wallet credentials directly on PCI-compliant infrastructure.'
    );
    insPage.run(
      'terms',
      'Terms & Conditions',
      'All prices on SHOKH are listed in Bangladeshi Taka (BDT ৳). Orders placed before 3:00 PM BST are dispatched the same business day. Coupon codes cannot be combined unless explicitly stated.'
    );
    insPage.run(
      'returns',
      'Return & Exchange Policy',
      'Enjoy a 7-day hassle-free return or size exchange on unworn items with original tags and packaging. Verified refunds to bKash, Nagad, or bank cards are completed within 3-5 business days.'
    );
  }

  const reviewCount = db.prepare('SELECT COUNT(*) as cnt FROM reviews').get() as { cnt: number };
  if (reviewCount.cnt === 0) {
    const prods = db.prepare('SELECT id, name FROM products ORDER BY id ASC').all() as { id: number; name: string }[];
    const insRev = db.prepare(`
      INSERT INTO reviews (product_id, user_name, rating, title, comment, is_verified_purchase, is_approved)
      VALUES (?, ?, ?, ?, ?, 1, 1)
    `);
    if (prods[0]) {
      insRev.run(prods[0].id, 'Tanvir Rahman', 5, 'Clean sapphire dial and rich strap', 'Ordered to Banani with Express delivery and it arrived the very next morning. Weight and matte finish feel far above the price.');
      insRev.run(prods[0].id, 'Nadia Karim', 5, 'Gifted to my husband', 'Packaging was understated and premium. The orange second hand detail looks even sharper in person.');
    }
    if (prods[1]) {
      insRev.run(prods[1].id, 'Farhan Chowdhury', 5, 'Heavy cotton weave holds structure', 'Works effortlessly over a crisp tee in Dhaka evenings. Stitching and horn buttons are solid.');
    }
    if (prods[2]) {
      insRev.run(prods[2].id, 'Rafiqul Islam', 4, 'Excellent ANC for flights & studio', 'Aluminum earcups and copper dial feel iconic. Zero ear fatigue after 4 hours of editing.');
    }
    if (prods[3]) {
      insRev.run(prods[3].id, 'Sadia Afrin', 5, 'Supple calfskin from day one', 'No break-in blisters at all. Clean silhouette pairs with trousers and denim.');
    }
  }

  const orderCount = db.prepare('SELECT COUNT(*) as cnt FROM orders').get() as { cnt: number };
  if (orderCount.cnt === 0) {
    const prods = db.prepare('SELECT id, name, sku, regular_price, sale_price FROM products ORDER BY id ASC').all() as {
      id: number;
      name: string;
      sku: string;
      regular_price: number;
      sale_price: number | null;
    }[];
    const insOrd = db.prepare(`
      INSERT INTO orders (
        order_number, customer_name, customer_email, customer_phone, division, district, area,
        full_address, postal_code, shipping_method_name, shipping_charge, subtotal, discount_amount,
        tax_amount, total_amount, payment_method, payment_status, order_status, tracking_number,
        courier_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, product_name, variant_label, sku, unit_price, quantity, total_price, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insHist = db.prepare('INSERT INTO order_status_history (order_id, status, note, created_at) VALUES (?, ?, ?, ?)');
    const insPay = db.prepare(
      'INSERT INTO payments (order_id, transaction_id, gateway, amount, status, verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    const sampleOrders = [
      {
        num: 'SHK-2026-1001',
        name: 'Tanvir Rahman',
        email: 'tanvir@example.com',
        phone: '+8801711223344',
        div: 'Dhaka',
        dist: 'Dhaka',
        area: 'Banani',
        addr: 'Road 12, House 18, Apt 4B',
        zip: '1213',
        ship: 'Express Delivery',
        shipFee: 140,
        payMethod: 'bKash',
        payStatus: 'Verified',
        ordStatus: 'Delivered',
        track: 'BD-STF-99812',
        courier: 'Pathao Express',
        date: '2026-07-14 11:20:00',
        prodIdx: 0,
        qty: 1,
      },
      {
        num: 'SHK-2026-1002',
        name: 'Nadia Karim',
        email: 'nadia@example.com',
        phone: '+8801812334455',
        div: 'Chattogram',
        dist: 'Chattogram',
        area: 'Nasirabad',
        addr: 'Hill View Lane, Block C',
        zip: '4000',
        ship: 'Standard Delivery',
        shipFee: 110,
        payMethod: 'SSLCommerz',
        payStatus: 'Verified',
        ordStatus: 'Delivered',
        track: 'BD-STF-99844',
        courier: 'Steadfast Courier',
        date: '2026-08-19 15:40:00',
        prodIdx: 2,
        qty: 1,
      },
      {
        num: 'SHK-2026-1003',
        name: 'Farhan Chowdhury',
        email: 'farhan@example.com',
        phone: '+8801911445566',
        div: 'Dhaka',
        dist: 'Dhaka',
        area: 'Dhanmondi',
        addr: 'Road 7A, House 54',
        zip: '1209',
        ship: 'Standard Delivery',
        shipFee: 0,
        payMethod: 'Nagad',
        payStatus: 'Verified',
        ordStatus: 'Delivered',
        track: 'BD-STF-99890',
        courier: 'Steadfast Courier',
        date: '2026-09-22 14:10:00',
        prodIdx: 3,
        qty: 1,
      },
      {
        num: 'SHK-2026-1004',
        name: 'Sadia Afrin',
        email: 'sadia@example.com',
        phone: '+8801611778899',
        div: 'Sylhet',
        dist: 'Sylhet',
        area: 'Zindabazar',
        addr: '14 Greenview Residence',
        zip: '3100',
        ship: 'Standard Delivery',
        shipFee: 120,
        payMethod: 'COD',
        payStatus: 'Pending',
        ordStatus: 'Shipped',
        track: 'BD-STF-99921',
        courier: 'Steadfast Courier',
        date: '2026-10-28 09:30:00',
        prodIdx: 1,
        qty: 1,
      },
      {
        num: 'SHK-2026-1005',
        name: 'Mahmudul Hasan',
        email: 'mahmud@example.com',
        phone: '+8801715998877',
        div: 'Dhaka',
        dist: 'Dhaka',
        area: 'Gulshan 2',
        addr: 'Road 71, Plot 9',
        zip: '1212',
        ship: 'Express Delivery',
        shipFee: 80,
        payMethod: 'Card',
        payStatus: 'Verified',
        ordStatus: 'Processing',
        track: 'BD-PTH-10411',
        courier: 'Pathao Express',
        date: '2026-11-26 16:05:00',
        prodIdx: 5,
        qty: 1,
      },
    ];

    const imgRows = db.prepare('SELECT product_id, url FROM product_images ORDER BY sort_order ASC').all() as {
      product_id: number;
      url: string;
    }[];
    const imgByProd = new Map<number, string>();
    for (const r of imgRows) {
      if (!imgByProd.has(r.product_id)) imgByProd.set(r.product_id, r.url);
    }

    for (const s of sampleOrders) {
      const prod = prods[s.prodIdx] || prods[0];
      if (!prod) continue;
      const unitPrice = prod.sale_price ?? prod.regular_price;
      const subtotal = unitPrice * s.qty;
      const total = subtotal + s.shipFee;
      const res = insOrd.run(
        s.num,
        s.name,
        s.email,
        s.phone,
        s.div,
        s.dist,
        s.area,
        s.addr,
        s.zip,
        s.ship,
        s.shipFee,
        subtotal,
        0,
        total,
        s.payMethod,
        s.payStatus,
        s.ordStatus,
        s.track,
        s.courier,
        s.date,
        s.date
      );
      const ordId = Number(res.lastInsertRowid);
      insItem.run(ordId, prod.id, prod.name, 'Default Edition', prod.sku, unitPrice, s.qty, subtotal, imgByProd.get(prod.id) || '');
      insHist.run(ordId, 'Pending', 'Order placed on SHOKH', s.date);
      insHist.run(ordId, s.ordStatus, `Updated to ${s.ordStatus}`, s.date);
      insPay.run(
        ordId,
        `TXN-${s.num}`,
        s.payMethod,
        total,
        s.payStatus === 'Verified' ? 'Verified' : 'Pending',
        s.payStatus === 'Verified' ? s.date : null,
        s.date
      );
    }
  }
}
