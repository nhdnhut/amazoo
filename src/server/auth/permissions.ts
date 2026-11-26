export const ALL_PERMISSIONS = [
  { code: 'dashboard:view', name: 'View Admin Dashboard', module: 'dashboard' },
  { code: 'analytics:read', name: 'View Analytics & Reports', module: 'analytics' },
  { code: 'orders:read', name: 'View Orders', module: 'orders' },
  { code: 'orders:write', name: 'Process & Update Orders', module: 'orders' },
  { code: 'products:read', name: 'View Catalog Products', module: 'products' },
  { code: 'products:write', name: 'Create & Edit Products', module: 'products' },
  { code: 'categories:manage', name: 'Manage Categories', module: 'catalog' },
  { code: 'brands:manage', name: 'Manage Brands', module: 'catalog' },
  { code: 'inventory:read', name: 'View Inventory', module: 'inventory' },
  { code: 'inventory:write', name: 'Adjust Stock Levels', module: 'inventory' },
  { code: 'customers:read', name: 'View Customers', module: 'customers' },
  { code: 'customers:write', name: 'Manage Customer Status', module: 'customers' },
  { code: 'payments:read', name: 'View Payments & Transactions', module: 'payments' },
  { code: 'payments:reconcile', name: 'Reconcile Bank Transfers', module: 'payments' },
  { code: 'payments:refund', name: 'Process Refunds', module: 'payments' },
  { code: 'payments:configure', name: 'Configure Payment Providers & Banks', module: 'payments' },
  { code: 'promotions:manage', name: 'Manage Promotions & Coupons', module: 'promotions' },
  { code: 'notifications:read', name: 'View Admin Notifications', module: 'notifications' },
  { code: 'audit:read', name: 'View Audit Logs', module: 'audit' },
  { code: 'settings:manage', name: 'Manage Store & Shipping Settings', module: 'settings' },
  { code: 'users:manage', name: 'Manage Admin & Staff Users', module: 'users' },
  { code: 'roles:manage', name: 'Manage Roles & Permissions', module: 'roles' },
] as const;

export type PermissionCode = (typeof ALL_PERMISSIONS)[number]['code'];

export type RoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'ORDER_MANAGER'
  | 'PRODUCT_MANAGER'
  | 'FINANCE'
  | 'CUSTOMER';

export const ADMIN_ACCESS_ROLES: RoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'ORDER_MANAGER',
  'PRODUCT_MANAGER',
  'FINANCE',
];

export const ROLE_DEFINITIONS: Array<{
  code: RoleCode;
  name: string;
  description: string;
  permissions: PermissionCode[];
}> = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Full unrestricted system access including payment credentials, users, and roles.',
    permissions: ALL_PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'ADMIN',
    name: 'Store Administrator',
    description: 'General store operations, catalog, inventory, customers, orders, and promotions.',
    permissions: [
      'dashboard:view',
      'analytics:read',
      'orders:read',
      'orders:write',
      'products:read',
      'products:write',
      'categories:manage',
      'brands:manage',
      'inventory:read',
      'inventory:write',
      'customers:read',
      'customers:write',
      'payments:read',
      'promotions:manage',
      'notifications:read',
      'audit:read',
      'settings:manage',
    ],
  },
  {
    code: 'ORDER_MANAGER',
    name: 'Order Manager',
    description: 'Order fulfillment lifecycle, shipments, returns, and customer order support.',
    permissions: [
      'dashboard:view',
      'orders:read',
      'orders:write',
      'customers:read',
      'inventory:read',
      'notifications:read',
    ],
  },
  {
    code: 'PRODUCT_MANAGER',
    name: 'Product & Inventory Manager',
    description: 'Catalog products, categories, brands, variants, SKUs, and stock adjustments.',
    permissions: [
      'dashboard:view',
      'products:read',
      'products:write',
      'categories:manage',
      'brands:manage',
      'inventory:read',
      'inventory:write',
      'notifications:read',
    ],
  },
  {
    code: 'FINANCE',
    name: 'Finance & Reconciliation',
    description: 'Payment monitoring, bank transfer reconciliation, refunds, and revenue reports.',
    permissions: [
      'dashboard:view',
      'analytics:read',
      'orders:read',
      'payments:read',
      'payments:reconcile',
      'payments:refund',
      'audit:read',
      'notifications:read',
    ],
  },
  {
    code: 'CUSTOMER',
    name: 'Customer',
    description: 'Standard customer account with storefront purchasing and personal order history.',
    permissions: [],
  },
];

export function hasAdminRole(roles: string[]): boolean {
  return roles.some((r) => (ADMIN_ACCESS_ROLES as string[]).includes(r));
}
