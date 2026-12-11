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
  await page.getByRole('complementary').getByRole('button', { name: /^Layers \d/ }).click();
  await expect(page.getByText('WALLS · layers.dxf')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('DOORS · layers.dxf')).toBeVisible({ timeout: 30_000 });
});

test('loads the sample project', async ({ page }) => {
  await page.getByRole('button', { name: 'Load Sample Project' }).click();
  await expect(page.getByText(/IFC2X3|IFC4/).first()).toBeVisible({ timeout: 60_000 });
});

test('edges can be switched off and on', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  const edges = main(page).getByRole('button', { name: 'Edges', exact: true });
  await expect(edges).toHaveAttribute('aria-pressed', 'true'); // on by default
  await edges.click();
  await expect(edges).toHaveAttribute('aria-pressed', 'false');
  await edges.click();
  await expect(edges).toHaveAttribute('aria-pressed', 'true');
});

test('edges stay on after a big model is restored from storage (reload)', async ({ page }) => {
  // 2600 objects: above the old "auto-disable edges for big models" threshold.
  let obj = '';
  for (let i = 0; i < 2600; i++) {
    const x = (i % 52) * 2;
    const y = Math.floor(i / 52) * 2;
    const n = i * 3;
    obj += `o part${i}\nv ${x} ${y} 0\nv ${x + 1} ${y} 0\nv ${x} ${y + 1} 0\nf ${n + 1} ${n + 2} ${n + 3}\n`;
  }
  await page.setInputFiles('input[type=file]', { name: 'many.obj', mimeType: 'text/plain', buffer: Buffer.from(obj) });
  await expect(page.getByText('many.obj').first()).toBeVisible({ timeout: 60_000 });
  const edges = main(page).getByRole('button', { name: 'Edges', exact: true });
  await expect(edges).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(1500); // let the model reach IndexedDB
  await page.reload();
  await expect(page.getByText('many.obj').first()).toBeVisible({ timeout: 60_000 });
  await expect(edges).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('kubiro_show_edges_v3'))).not.toBe('0');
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

test('section plane clips the model so it can no longer be picked', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  const section = main(page).getByRole('button', { name: 'Section', exact: true });
  await section.click();
  await expect(section).toHaveAttribute('aria-pressed', 'true');
  const slider = main(page).getByRole('slider').first();
  if ((await main(page).getByRole('slider').count()) === 0) {
    await main(page).getByRole('button', { name: /^\+ / }).first().click(); // enable an axis
  }
  await expect(slider).toBeVisible();
  // push the plane to its extreme so the whole box is cut away
  await slider.evaluate((el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(el, el.min);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(500);
  const b = await canvasBox(page);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await expect(page.getByTestId('properties-panel')).toHaveCount(0);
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

test('properties live in their own panel next to the Layers tab', async ({ page }) => {
  await page.setInputFiles('input[type=file]', 'tests/fixtures/red-box.glb');
  await expect(page.getByText('red-box.glb').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('complementary').getByRole('button', { name: /^Layers \d/ }).click();
  await page.waitForTimeout(1500);
  const b = await canvasBox(page);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await expect(page.getByTestId('properties-panel')).toBeVisible({ timeout: 5_000 });
  // the sidebar still shows the Layers tab content
  await expect(page.getByText('IfcMesh').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('properties-panel')).toHaveCount(0);
});

test('sidebar can be resized by dragging its edge', async ({ page }) => {
  const sep = page.getByRole('separator');
  await sep.hover({ trial: true }); // waits until the startup overlay is gone and the handle is clickable
  const aside = page.locator('aside').first();
  const before = (await aside.boundingBox())!.width;
  const sb = (await sep.boundingBox())!;
  await page.mouse.move(sb.x + sb.width / 2, sb.y + 200);
  await page.mouse.down();
  await page.mouse.move(sb.x + sb.width / 2 + 120, sb.y + 200, { steps: 5 });
  await page.mouse.up();
  const after = (await aside.boundingBox())!.width;
  expect(after).toBeGreaterThan(before + 80);
  await page.reload();
  expect((await page.locator('aside').first().boundingBox())!.width).toBeGreaterThan(before + 80);
});

test('group clash rules: models 1-to-1 reports group names, one big group reports nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Load Sample Project' }).click();
  await expect(page.getByText(/IFC2X3|IFC4/).first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole('complementary').getByRole('button', { name: /^Clash/ }).click();
  await page.getByRole('tab', { name: 'Groups' }).click();
  await expect(page.getByTestId('clash-groups-editor')).toBeVisible();

  // quick mode: one group per model, then run
  await page.getByRole('button', { name: 'Models 1-to-1' }).click();
  expect(await page.getByTestId('clash-group').count()).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: /Run clash detection|Run/i }).first().click();
  await expect(page.getByText(/ × /).first()).toBeVisible({ timeout: 60_000 }); // "Group A × Group B"

  // put every model into one group: nothing may be tested any more
  await page.getByRole('button', { name: 'Clear' }).first().click().catch(() => {});
  const groups = page.getByTestId('clash-group');
  const n = await groups.count();
  for (let i = n - 1; i > 0; i--) await groups.nth(i).getByRole('button', { name: 'Delete group' }).click();
  const select = groups.first().getByRole('combobox');
  const options = await select.locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter((v) => v.startsWith('model:')));
  for (const v of options) await select.selectOption(v);
  await page.getByRole('button', { name: /Run clash detection|Run/i }).first().click();
  await expect(page.getByText(/ × /)).toHaveCount(0);
});
