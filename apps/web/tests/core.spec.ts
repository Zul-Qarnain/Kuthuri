import { expect, test, type Page } from '@playwright/test';

const LISTING_ID = '20000000-0000-4000-8000-000000000001';

async function settle(page: Page) {
  // Svelte hydration starts just after the document load event in dev mode.
  await page.waitForTimeout(750);
}

async function login(page: Page, phone: string) {
  await page.goto('/login');
  await settle(page);
  await page.locator('#phone').fill(phone.slice(4));
  if (phone.endsWith('0002')) {
    await page.locator('.role-toggle').getByRole('button', { name: 'Homeowner' }).click();
  }
  await page.getByRole('button', { name: /Send OTP/ }).click();
  await expect(page.locator('.dev-hint')).toBeVisible();
  const code = (await page.locator('.dev-hint').innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  const digits = page.locator('.otp-box');
  for (let index = 0; index < 6; index += 1) {
    await digits.nth(index).fill(code![index]!);
  }
  await page.getByRole('button', { name: /Verify/ }).click();
  await page.waitForURL(/\/(owner|dashboard|admin)$/);
}

test('home and search render listings', async ({ page }) => {
  await page.goto('/');
  await settle(page);
  await expect(
    page.getByRole('heading', { name: 'Find a home that feels like yours' })
  ).toBeVisible();
  await page.goto('/search?kind=rent');
  await settle(page);
  await expect(page.locator('.listing-card').first()).toBeVisible();
});

test('listing details render the API listing', async ({ page }) => {
  await page.goto(`/listings/${LISTING_ID}`);
  await settle(page);
  await expect(
    page.getByRole('heading', { name: 'Spacious 2-bedroom apartment in Dhanmondi' })
  ).toBeVisible();
});

test('reviews and offers panels render on a sale listing', async ({ page }) => {
  await page.goto('/listings/20000000-0000-4000-8000-000000000002');
  await settle(page);
  await expect(page.getByRole('heading', { name: 'Reviews', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Offers', exact: true })).toBeVisible();
});

test('OTP login, viewing notification center, and read-all', async ({ page }) => {
  await login(page, '+8801700000001');
  await page.goto(`/listings/${LISTING_ID}`);
  await settle(page);
  await page.locator('#view-date').fill('2027-06-15');
  await page.locator('#view-message').fill('I would like to visit this weekend.');
  await page.getByRole('button', { name: /Send viewing request/ }).click();
  await expect(page.getByText('Viewing request sent.')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await login(page, '+8801700000002');
  await expect(page.getByRole('button', { name: 'Notifications' })).toBeVisible();
  await page.getByRole('button', { name: 'Notifications' }).click();
  await expect(page.getByRole('region', { name: 'Notifications panel' })).toBeVisible();
  await page.goto('/notifications');
  await settle(page);
  await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
  await expect(page.getByText('New viewing request').first()).toBeVisible();
  await page.getByRole('button', { name: /Mark all read/ }).click();
  await expect(page.getByText('You are all caught up')).toBeVisible();
});

test('language toggle switches core strings and document language', async ({ page }) => {
  await page.goto('/');
  await settle(page);
  await page.getByRole('button', { name: 'Switch to Bangla' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expect(page.getByRole('heading', { name: 'আপনার বাড়ি খুঁজুন' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('heading', { name: 'Find a home that feels like yours' })
  ).toBeVisible();
});

test('homeowner promotion creates a mock payment session', async ({ page }) => {
  await login(page, '+8801700000002');
  await page.goto('/owner');
  await settle(page);
  await page.getByLabel('Listing to promote').selectOption({ index: 1 });
  await page.getByLabel('Promotion tier').selectOption('30');
  await page.getByRole('button', { name: /Create promotion payment/ }).click();
  await expect(page.getByRole('link', { name: /Continue to secure checkout/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Payment history' })).toBeVisible();
});
