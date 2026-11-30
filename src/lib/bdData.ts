import type { CartItem, Language, Order } from '../types/shokh';

export const BD_LOCATIONS: Record<string, string[]> = {
  Dhaka: ['Dhaka', 'Gazipur', 'Narayanganj', 'Tangail', 'Narsingdi', 'Manikganj', 'Munshiganj', 'Faridpur'],
  Chattogram: ['Chattogram', "Cox's Bazar", 'Cumilla', 'Noakhali', 'Feni', 'Brahmanbaria', 'Rangamati'],
  Sylhet: ['Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj'],
  Rajshahi: ['Rajshahi', 'Bogura', 'Pabna', 'Sirajganj', 'Naogaon', 'Natore'],
  Khulna: ['Khulna', 'Jashore', 'Kushtia', 'Satkhira', 'Bagerhat'],
  Barishal: ['Barishal', 'Patuakhali', 'Bhola', 'Pirojpur'],
  Rangpur: ['Rangpur', 'Dinajpur', 'Nilphamari', 'Gaibandha', 'Thakurgaon'],
  Mymensingh: ['Mymensingh', 'Jamalpur', 'Sherpur', 'Netrokona'],
};

export function formatBDT(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

export function normalizeBdWhatsAppDigits(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '8801601378598';
  if (digits.startsWith('880') && digits.length >= 13) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `88${digits}`;
  if (digits.length === 10 && digits.startsWith('1')) return `880${digits}`;
  return digits.length >= 10 ? digits : '8801601378598';
}

export function formatBdPhoneDisplay(phone?: string): string {
  const digits = normalizeBdWhatsAppDigits(phone);
  return digits.startsWith('880') ? `0${digits.slice(3)}` : digits;
}

export function getWhatsAppUrl(phone?: string, message?: string): string {
  const digits = normalizeBdWhatsAppDigits(phone);
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${query}`;
}

export function buildWhatsAppOrderMessage(order: Order): string {
  const itemsText = order.items
    .map((it, idx) => `${idx + 1}. ${it.productName} (${it.variantLabel}) x${it.quantity} — BDT ${Math.round(it.totalPrice).toLocaleString('en-US')}`)
    .join('\n');

  return [
    'Assalamu Alaikum SHOKH Team,',
    `I want to complete payment transfer for Order *${order.orderNumber}*.`,
    '',
    `Customer: ${order.customerName}`,
    `Phone: ${order.customerPhone}`,
    `Delivery: ${order.fullAddress}, ${order.area}, ${order.district}, ${order.division}`,
    '',
    'Items:',
    itemsText,
    '',
    `Subtotal: BDT ${Math.round(order.subtotal).toLocaleString('en-US')}`,
    ...(order.discountAmount > 0 ? [`Discount: -BDT ${Math.round(order.discountAmount).toLocaleString('en-US')}`] : []),
    `Delivery: BDT ${Math.round(order.shippingCharge).toLocaleString('en-US')}`,
    `*Total Payable: BDT ${Math.round(order.totalAmount).toLocaleString('en-US')}*`,
    '',
    'Please share your bKash / Nagad / Bank account details so I can send the payment and confirm.',
  ].join('\n');
}

export function buildWhatsAppCartMessage(
  items: CartItem[],
  total: number,
  couponCode?: string | null,
  customerInfo?: { name?: string; phone?: string; address?: string }
): string {
  const itemsText = items
    .map((it, idx) => `${idx + 1}. ${it.productName} (${it.variantLabel}) x${it.quantity} — BDT ${Math.round(it.unitPrice * it.quantity).toLocaleString('en-US')}`)
    .join('\n');

  return [
    'Assalamu Alaikum SHOKH Team,',
    'I would like to transfer to WhatsApp and pay for my bag:',
    '',
    itemsText,
    '',
    ...(couponCode ? [`Coupon Applied: ${couponCode}`] : []),
    ...(customerInfo?.name ? [`Name: ${customerInfo.name}`] : []),
    ...(customerInfo?.phone ? [`Phone: ${customerInfo.phone}`] : []),
    ...(customerInfo?.address ? [`Address: ${customerInfo.address}`] : []),
    `*Estimated Total: BDT ${Math.round(total).toLocaleString('en-US')}*`,
    '',
    'Please confirm availability and share bKash / Nagad / Bank payment instructions.',
  ].join('\n');
}

export const COPY: Record<Language, Record<string, string>> = {
  en: {
    shop: 'Shop',
    collections: 'Collections',
    newArrivals: 'New Arrivals',
    trackOrder: 'Track Order',
    admin: 'Admin',
    heroHeadline: 'Discover Your Style. Shop Your Passion.',
    heroSubhead: 'Explore quality products, discover new favorites, and enjoy a smarter shopping experience with SHOKH.',
    exploreCollection: 'Explore Collection',
    shopAll: 'Shop All Products',
    addToBag: 'Add to Bag',
    buyNow: 'Buy Now',
    outOfStock: 'Out of Stock',
    inStock: 'In Stock',
    wishlist: 'Wishlist',
    account: 'Account',
    bag: 'Bag',
    searchPlaceholder: 'Search watches, coats, audio, footwear...',
    featuredCategories: 'Featured Categories',
    curatedCatalog: 'Curated Collection',
    customerVoices: 'Verified Customer Reviews',
    newsletterTitle: 'Join the SHOKH Journal',
    newsletterSub: 'Receive early access to Dhaka Atelier capsules, seasonal offers, and curated releases.',
    subscribe: 'Subscribe',
  },
  bn: {
    shop: 'শপ',
    collections: 'কালেকশন',
    newArrivals: 'নতুন আগমন',
    trackOrder: 'অর্ডার ট্র্যাক',
    admin: 'অ্যাডমিন',
    heroHeadline: 'আপনার স্টাইল খুঁজুন। পছন্দের সাথে কেনাকাটা করুন।',
    heroSubhead: 'মানসম্মত পণ্য, নতুন কালেকশন এবং বাংলাদেশের দ্রুততম প্রিমিয়াম অনলাইন শপিং অভিজ্ঞতা।',
    exploreCollection: 'কালেকশন দেখুন',
    shopAll: 'সব পণ্য দেখুন',
    addToBag: 'ব্যাগে যোগ করুন',
    buyNow: 'এখনই কিনুন',
    outOfStock: 'স্টক শেষ',
    inStock: 'স্টকে আছে',
    wishlist: 'পছন্দ তালিকা',
    account: 'অ্যাকাউন্ট',
    bag: 'ব্যাগ',
    searchPlaceholder: 'ঘড়ি, জ্যাকেট, হেডফোন বা জুতা খুঁজুন...',
    featuredCategories: 'জনপ্রিয় ক্যাটাগরি',
    curatedCatalog: 'নির্বাচিত কালেকশন',
    customerVoices: 'ক্রেতাদের অভিজ্ঞতা',
    newsletterTitle: 'শখ জার্নালে যুক্ত হোন',
    newsletterSub: 'নতুন কালেকশন ও বিশেষ অফারের আপডেট সবার আগে পেতে ইমেইল দিন।',
    subscribe: 'সাবস্ক্রাইব',
  },
};

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Pure TypeScript valid single-page PDF generator for invoices & reports (zero external dependencies)
export function downloadTextPDF(filename: string, title: string, lines: string[]) {
  const clean = (s: string) =>
    s
      .replace(/৳/g, 'BDT ')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  const streamLines = [
    'BT',
    '/F1 16 Tf',
    '50 780 Td',
    `(${clean(title)}) Tj`,
    '/F1 10 Tf',
    '0 -24 Td',
  ];

  for (const line of lines.slice(0, 42)) {
    streamLines.push(`(${clean(line)}) Tj`);
    streamLines.push('0 -15 Td');
  }
  streamLines.push('ET');

  const content = streamLines.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadOrderInvoicePDF(order: Order) {
  const lines = [
    `Invoice / Order Number: ${order.orderNumber}`,
    `Date: ${order.createdAt.slice(0, 10)}   Status: ${order.orderStatus}`,
    `Payment: ${order.paymentMethod} (${order.paymentStatus})`,
    `Tracking: ${order.trackingNumber || 'Pending'} (${order.courierName || 'Courier'})`,
    '------------------------------------------------------------------------',
    `Customer: ${order.customerName} | ${order.customerPhone}`,
    `Email: ${order.customerEmail}`,
    `Address: ${order.fullAddress}, ${order.area}, ${order.district}, ${order.division} ${order.postalCode}`,
    '------------------------------------------------------------------------',
    'Items:',
    ...order.items.map(
      (it) => ` - ${it.productName} (${it.variantLabel}) x${it.quantity}  @ BDT ${it.unitPrice} = BDT ${it.totalPrice}`
    ),
    '------------------------------------------------------------------------',
    `Subtotal: BDT ${order.subtotal}`,
    `Discount: -BDT ${order.discountAmount}`,
    `Shipping (${order.shippingMethodName}): BDT ${order.shippingCharge}`,
    `Total Payable: BDT ${order.totalAmount}`,
    '------------------------------------------------------------------------',
    'Thank you for shopping with SHOKH Bangladesh.',
    'WhatsApp & Call Support: +880 1601-378598 (01601378598)',
  ];
  downloadTextPDF(`SHOKH-Invoice-${order.orderNumber}.pdf`, `SHOKH Official Invoice - ${order.orderNumber}`, lines);
}
