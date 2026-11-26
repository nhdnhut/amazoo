import { expect, test } from '@playwright/test';

test.describe('Amazoo Full-Stack End-to-End Journeys', () => {
  test('Workflow A, B, C & E: Real photos + Visa/Mastercard/Napas Card & PayQR checkout -> Security isolation -> Admin reconciliation & fulfillment', async ({
    page,
  }) => {
    // 1. Open storefront homepage and verify brand mark + real product photography load cleanly
    await page.goto('/');
    await expect(page.getByText('Shop by Department')).toBeVisible();

    const logoOk = await page
      .getByAltText('Amazoo Brand Mark')
      .first()
      .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 100);
    expect(logoOk).toBe(true);

    const firstProdImgOk = await page
      .locator('img[src^="/images/products/"]')
      .first()
      .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 100);
    expect(firstProdImgOk).toBe(true);

    // 2. Search for Headphones and open product detail page
    await page.getByLabel('Search Amazoo products').fill('Headphones');
    await page.getByLabel('Submit search').click();
    await expect(page).toHaveURL(/\/search\?q=Headphones/);

    await page.getByRole('link', { name: /SonicPro Studio WH-1000X/i }).first().click();
    await expect(page).toHaveURL(/\/products\/sony-wh1000xm6-anc-headphones/);
    const buyBoxAddBtn = page.getByRole('button', { name: 'Add to Cart', exact: true }).first();
    await expect(buyBoxAddBtn).toBeVisible();
    await page.getByRole('button', { name: /Platinum Silver/i }).click();
    await buyBoxAddBtn.click();
    await expect(page.getByText('Added to your Amazoo cart')).toBeVisible();

    // 3. Sign in as customer (cart merges automatically)
    await page.goto('/login?next=/checkout');
    await page.getByRole('button', { name: 'Customer (Alex)', exact: true }).click();
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL(/\/checkout/);

    // 4. Multi-step Checkout: Verify ONLY CARD & PAYQR exist -> pay via Visa Card Gateway
    await expect(page.getByText('Step 1 — Customer Information')).toBeVisible();
    await page.getByRole('button', { name: /Continue to Delivery Address/i }).click();

    await expect(page.getByText('Step 2 — Delivery Address')).toBeVisible();
    await page.getByRole('button', { name: /Continue to Delivery Method/i }).click();

    await expect(page.getByText('Step 3 — Delivery Method')).toBeVisible();
    await page.getByRole('button', { name: /Continue to Payment Method/i }).click();

    await expect(page.getByText('Step 4 — Payment Method')).toBeVisible();
    const methodRadios = page.locator('input[name="paymentMethod"]');
    await expect(methodRadios).toHaveCount(2);
    await expect(page.locator('input[name="paymentMethod"][value="CARD"]')).toBeVisible();
    await expect(page.locator('input[name="paymentMethod"][value="PAYQR"]')).toBeVisible();

    await page.locator('input[name="paymentMethod"][value="CARD"]').check();
    await page.getByRole('button', { name: /Review Your Order/i }).click();

    await expect(page.getByText('Step 5 — Review & Place Order')).toBeVisible();
    await page.getByRole('button', { name: /Place Order/i }).click();

    // 5. Card Gateway Authorization (Visa / Mastercard / Napas) -> Success PAID
    await expect(page).toHaveURL(/\/checkout\/card-gateway\//);
    await expect(page.getByText('Pay with Visa, Mastercard or Napas')).toBeVisible();
    await page.getByRole('button', { name: /Visa .* 4242/i }).click();
    await page.getByRole('button', { name: /Pay .* \(VISA\)/i }).click();

    await expect(page).toHaveURL(/\/checkout\/success/);
    await expect(page.getByText('PAID', { exact: true }).first()).toBeVisible();
    const cardOrderNumber =
      (await page.locator('strong', { hasText: /^AMZ-/ }).first().textContent())?.trim() || '';
    expect(cardOrderNumber).toMatch(/^AMZ-/);

    // 6. Place a second order using PayQR -> verify PayQR Code + Account Order History
    await page.goto('/products/sony-wh1000xm6-anc-headphones');
    await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click();
    await expect(page.getByText('Added to your Amazoo cart')).toBeVisible();
    await page.goto('/checkout');

    await page.getByRole('button', { name: /Continue to Delivery Address/i }).click();
    await page.getByRole('button', { name: /Continue to Delivery Method/i }).click();
    await page.getByRole('button', { name: /Continue to Payment Method/i }).click();
    await page.locator('input[name="paymentMethod"][value="PAYQR"]').check();
    await page.getByRole('button', { name: /Review Your Order/i }).click();
    await page.getByRole('button', { name: /Place Order/i }).click();

    await expect(page).toHaveURL(/\/checkout\/success/);
    const payQrOrderNumber =
      (await page.locator('strong', { hasText: /^AMZ-/ }).first().textContent())?.trim() || '';
    expect(payQrOrderNumber).toMatch(/^AMZ-/);
    await expect(page.getByAltText('PayQR Payment Code')).toBeVisible();

    await page.goto('/account/orders');
    await expect(page.getByText(cardOrderNumber)).toBeVisible();
    await expect(page.getByText(payQrOrderNumber)).toBeVisible();

    // 7. Workflow E Security Check: Customer cannot access /admin or payment configuration API
    await page.goto('/admin');
    await expect(page.getByText('403 — Access Denied')).toBeVisible();
    const forbiddenRes = await page.request.get('/api/admin/settings/payments');
    expect(forbiddenRes.status()).toBe(403);

    // 8. Sign out and log in as Super Admin
    await page.request.post('/api/auth/logout');
    await page.goto('/login?next=/admin');
    await page.getByRole('button', { name: 'Super Admin', exact: true }).click();
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText('Operations Command Center')).toBeVisible();

    // 9. Locate PayQR order in Admin Dashboard and reconcile + confirm it
    await page.getByRole('link', { name: payQrOrderNumber }).first().click();
    await expect(page).toHaveURL(/\/admin\/orders\//);

    await page.getByRole('button', { name: /Confirm & Reconcile Payment as PAID/i }).click();
    await expect(page.getByText('Payment reconciled as PAID')).toBeVisible();

    await page.getByRole('button', { name: 'Mark CONFIRMED' }).click();
    await page.getByRole('button', { name: 'Confirm CONFIRMED' }).click();
    await expect(page.getByText('Order updated to CONFIRMED')).toBeVisible();

    // 10. Verify Payment Settings (strictly CARD & PAYQR) & Inventory Pages operate cleanly
    await page.goto('/admin/settings/payments');
    await expect(page.getByText('Payment Gateways & Receiving Bank Configuration')).toBeVisible();
    await expect(page.getByText('Credit / Debit Card (Visa, Mastercard, Napas)')).toBeVisible();
    await expect(page.getByText('PayQR — Instant Bank QR Transfer')).toBeVisible();
    await page.goto('/admin/inventory');
    await expect(page.getByText('SKU Inventory Control')).toBeVisible();
  });
});
