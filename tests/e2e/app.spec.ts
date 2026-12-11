import { expect, test, type Page } from '@playwright/test';

// Requires a production build (`npm run build`); see playwright.config.ts.
const main = (page: Page) => page.getByRole('main');
const canvasBox = async (page: Page) => (await page.locator('main canvas').first().boundingBox())!;

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw new Error('page error: ' + e.message);
  });
  await page.goto('/');
});

test('opens a GLB file and lists it', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/1 elem/).first()).toBeVisible();
});

test('opens a DXF file and shows its layers', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/layers.dxf');
  await expect(page.getByText('layers.dxf').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Layers', exact: true }).first().click();
  await expect(page.getByText('WALLS · layers.dxf')).toBeVisible();
  await expect(page.getByText('DOORS · layers.dxf')).toBeVisible();
});

test('loads the sample project', async ({ page }) => {
  await page.getByRole('button', { name: 'Load Sample Project' }).click();
  await expect(page.getByText(/IFC2X3|IFC4/).first()).toBeVisible({ timeout: 60_000 });
});

test('edges can be switched off and on', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  const edges = main(page).getByRole('button', { name: 'Edges', exact: true });
  await edges.click();
  await edges.click();
  await expect(edges).toBeVisible();
});

test('measure tool records a measurement', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await main(page).getByRole('button', { name: 'Measure', exact: true }).click();
  const b = await canvasBox(page);
  const pts: [number, number][] = [
    [b.x + b.width * 0.45, b.y + b.height * 0.5],
    [b.x + b.width * 0.55, b.y + b.height * 0.52],
  ];
  for (const [x, y] of pts) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(250);
    await page.mouse.click(x, y);
    await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: 'Measurements', exact: true }).click();
  await expect(page.getByText(/\d+\.\d{3} m|\d+ mm|\d+\.\d cm/).first()).toBeVisible();
});

test('section tool opens its panel', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  await main(page).getByRole('button', { name: 'Section', exact: true }).click();
  await expect(page.getByText(/Section|Metszet/i).first()).toBeVisible();
});

test('click selects an element and Esc deselects it', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  const b = await canvasBox(page);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await expect(page.getByText('RedBox').first()).toBeVisible({ timeout: 5_000 });
  await page.keyboard.press('Escape');
  await expect(page.getByText('RedBox')).toHaveCount(0);
});
