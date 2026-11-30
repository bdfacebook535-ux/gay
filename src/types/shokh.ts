export type Language = 'en' | 'bn';

export interface Role {
  id: number;
  name: string;
  slug: string;
  description: string;
  permissions: string[];
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleName: string;
  roleSlug: string;
  permissions: string[];
  emailVerified: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface UserAddress {
  id: number;
  userId: number;
  label: string;
  recipientName: string;
  phone: string;
  country: string;
  division: string;
  district: string;
  area: string;
  fullAddress: string;
  postalCode: string;
  isDefault: boolean;
}

export interface Category {
  id: number;
  name: string;
  nameBn: string;
  slug: string;
  description: string;
  imageUrl: string;
  parentId: number | null;
  isVisible: boolean;
  sortOrder: number;
  productCount?: number;
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  description: string;
}

export interface ProductImage {
  id: number;
  productId: number;
  url: string;
  alt: string;
  sortOrder: number;
}

export interface ProductVariant {
  id: number;
  productId: number;
  sku: string;
  color: string;
  colorHex: string;
  size: string;
  priceOverride: number | null;
  stockQuantity: number;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: number;
  name: string;
  nameBn: string;
  slug: string;
  sku: string;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  brandId: number | null;
  brandName?: string;
  description: string;
  descriptionBn: string;
  regularPrice: number;
  salePrice: number | null;
  discountPercent: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isNewArrival: boolean;
  isActive: boolean;
  tags: string[];
  specifications: ProductSpec[];
  shippingInfo: string;
  returnPolicy: string;
  avgRating: number;
  reviewCount: number;
  totalStock: number;
  images: ProductImage[];
  variants: ProductVariant[];
  createdAt: string;
}

export interface Review {
  id: number;
  productId: number;
  productName?: string;
  userId: number;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  images: string[];
  isVerifiedPurchase: boolean;
  isApproved: boolean;
  createdAt: string;
}

export interface CartItem {
  id?: number;
  productId: number;
  variantId: number | null;
  quantity: number;
  productName: string;
  productSlug: string;
  variantLabel: string;
  sku: string;
  unitPrice: number;
  regularPrice: number;
  stockQuantity: number;
  imageUrl: string;
}

export interface Coupon {
  id: number;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number | null;
  startDate: string;
  expiryDate: string;
  usageLimit: number;
  perCustomerLimit: number;
  usedCount: number;
  isActive: boolean;
}

export interface ShippingMethod {
  id: number;
  name: string;
  nameBn: string;
  description: string;
  baseCharge: number;
  expressExtra: number;
  estimatedDays: string;
  courierName: string;
  isActive: boolean;
}

export interface ShippingZone {
  id: number;
  division: string;
  district: string;
  deliveryCharge: number;
  freeShippingThreshold: number;
  estimatedDays: string;
  isActive: boolean;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | 'Refunded';

export type PaymentMethod = 'COD' | 'WhatsApp' | 'SSLCommerz' | 'bKash' | 'Nagad' | 'Card';

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  variantId: number | null;
  productName: string;
  variantLabel: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  imageUrl: string;
}

export interface OrderStatusEvent {
  id: number;
  orderId: number;
  status: OrderStatus;
  note: string;
  createdAt: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  userId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  country: string;
  division: string;
  district: string;
  area: string;
  fullAddress: string;
  postalCode: string;
  shippingMethodName: string;
  shippingCharge: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: 'Pending' | 'Verified' | 'Failed' | 'Refunded';
  orderStatus: OrderStatus;
  trackingNumber: string | null;
  courierName: string | null;
  internalNotes: string | null;
  items: OrderItem[];
  history: OrderStatusEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface Banner {
  id: number;
  title: string;
  titleBn: string;
  subtitle: string;
  subtitleBn: string;
  ctaText: string;
  ctaLink: string;
  imageUrl: string;
  placement: 'hero' | 'promo' | 'category';
  isActive: boolean;
  sortOrder: number;
}

export interface CmsPage {
  slug: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface StoreSettings {
  storeName: string;
  storeEmail: string;
  storePhone: string;
  storeAddress: string;
  currency: string;
  currencySymbol: string;
  taxRate: number;
  freeShippingThreshold: number;
  announcementText: string;
  announcementTextBn: string;
  seoTitle: string;
  seoDescription: string;
  socialLinks: {
    instagram: string;
    facebook: string;
    youtube: string;
    whatsapp?: string;
  };
  paymentGateways: {
    codEnabled: boolean;
    whatsappEnabled?: boolean;
    bkashEnabled: boolean;
    nagadEnabled: boolean;
    sslcommerzEnabled: boolean;
    cardEnabled: boolean;
  };
  notificationsEnabled: boolean;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  link: string | null;
  createdAt: string;
}
