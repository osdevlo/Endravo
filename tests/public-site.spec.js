import { test, expect } from '@playwright/test';
const base = 'http://127.0.0.1:8752';
for (const [file, title] of [['index.html', /Train longer/], ['support.html', /Keep your training moving/], ['privacy-policy.html', 'Privacy Policy'], ['copyright.html', /Copyright/]]) {
  test(`public ${file} renders, links work, and fits the viewport`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/${file}`);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    for (const href of await page.locator('a[href]').evaluateAll(links => [...new Set(links.map(a => a.getAttribute('href')))].filter(href => href.endsWith('.html')))) {
      expect((await page.request.get(`${base}/${href}`)).status()).toBe(200);
    }
    expect(errors).toEqual([]);
  });
}
test('landing to support to Strava disclosure and back', async ({ page }) => {
  await page.goto(base);
  await page.getByRole('link', { name: 'Visit Endravo Support', exact: true }).click();
  await expect(page).toHaveURL(/support\.html$/);
  const email = page.getByRole('link', { name: 'Email Endravo support', exact: true });
  await expect(email).toHaveAttribute('href', /^mailto:info@osvaldolopez\.us/);
  await page.getByRole('link', { name: 'Strava help', exact: true }).click();
  await page.getByText('What is sent, received, and stored?', { exact: true }).click();
  await expect(page.getByText('Connecting does not import your entire Strava activity history.', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Strava privacy disclosure', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Strava Connection and Activity Sharing' })).toBeVisible();
  await page.getByRole('link', { name: 'Endravo’s Strava support guide' }).click();
  await expect(page).toHaveURL(/support\.html#strava$/);
});
test('privacy policy leads to the Garmin, AI, and COROS disclosures', async ({ page }) => {
  // A linked heading must land in view and below the sticky header, not under it.
  const expectHeadingClearOfHeader = async (name) => {
    const heading = page.getByRole('heading', { name, exact: true });
    await expect(heading).toBeInViewport();
    await expect.poll(async () => {
      const headerBottom = await page.locator('header.nav').evaluate(el => el.getBoundingClientRect().bottom);
      const headingTop = await heading.evaluate(el => el.getBoundingClientRect().top);
      return headingTop >= headerBottom;
    }).toBe(true);
  };
  await page.goto(`${base}/privacy-policy.html`);
  await page.getByRole('link', { name: 'Garmin', exact: true }).click();
  await expect(page).toHaveURL(/#garmin$/);
  await expectHeadingClearOfHeader('Garmin Connect™ Connection');
  await page.getByRole('link', { name: 'AI Transparency Statement for Garmin data', exact: true }).click();
  await expect(page).toHaveURL(/#garmin-ai$/);
  await expectHeadingClearOfHeader('AI Transparency Statement for Garmin data');
  await expect(page.getByRole('link', { name: 'Garmin Connect Privacy Policy', exact: true })).toHaveAttribute('href', 'https://www.garmin.com/en-US/privacy/connect/policy/');
  await page.getByRole('link', { name: 'COROS', exact: true }).click();
  await expect(page).toHaveURL(/#coros$/);
  await expectHeadingClearOfHeader('COROS Connection');
  await expect(page.getByRole('link', { name: 'COROS Privacy Policy', exact: true })).toHaveAttribute('href', 'https://us.coros.com/privacy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
test('support disclosures expand and collapse with keyboard', async ({ page }) => {
  await page.goto(`${base}/support.html`);
  const summary = page.getByText('Disconnect or withdraw permission', { exact: true });
  await summary.focus();
  await summary.press('Enter');
  await expect(page.getByRole('link', { name: 'Strava’s My Apps settings', exact: true })).toBeVisible();
  await summary.press('Enter');
  await expect(page.getByRole('link', { name: 'Strava’s My Apps settings', exact: true })).toBeHidden();
});
test('landing top bar goes to Features, Beta features and Coming soon, and has Log in', async ({ page }) => {
  await page.goto(base);
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  const links = nav.getByRole('link');
  await expect(links).toHaveText(['Features', 'Beta features', 'Coming soon', 'Log in']);
  for (const link of await links.all()) await expect(link).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Log in', exact: true })).toHaveAttribute('href', 'https://dashboard.endravo.app');
  for (const [name, hash, heading] of [
    ['Beta features', '#beta', 'Coaching, now in beta.'],
    ['Coming soon', '#coming-soon', 'More ways to train with Endravo.'],
    ['Features', '#features', 'Everything that shapes a better training week.'],
  ]) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${hash}$`));
    const target = page.getByRole('heading', { name: heading, exact: true });
    await expect(target).toBeInViewport();
    // The heading lands below the sticky top bar, not under it.
    await expect.poll(async () => {
      const headerBottom = await page.locator('header.nav').evaluate(el => el.getBoundingClientRect().bottom);
      return (await target.evaluate(el => el.getBoundingClientRect().top)) >= headerBottom;
    }).toBe(true);
  }
  await expect(page.locator('#coming-soon')).toContainText('Android app');
  await expect(page.locator('#coming-soon')).toContainText('Wear OS app');
  await expect(page.locator('#coming-soon')).toContainText('COROS');
  await expect(page.locator('#coming-soon')).toContainText('Suunto');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
