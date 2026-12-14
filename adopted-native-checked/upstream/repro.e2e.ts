import { test, expect } from 'e2e';

test.beforeEach(async ({ app, screen }) => {
  await app.open();
  await expect(screen.getByRole('status', 'Fixture')).toHaveText('ready');
});

test('control: the browser confirms ownership, checked state and prototypes', async ({ context }) => {
  const facts = await context.evaluate(() => Object.fromEntries(
    ['native-checked', 'adopted-checked', 'adopted-unchecked', 'imported-checked', 'adopted-radio'].map(id => {
      const el = document.getElementById(id) as HTMLInputElement;
      return [id, { checked: el.checked, ownerIsMain: el.ownerDocument === document, mainPrototype: el instanceof HTMLInputElement }];
    }),
  ));
  expect(facts).toEqual({
    'native-checked': { checked: true, ownerIsMain: true, mainPrototype: true },
    'adopted-checked': { checked: true, ownerIsMain: true, mainPrototype: false },
    'adopted-unchecked': { checked: false, ownerIsMain: true, mainPrototype: false },
    'imported-checked': { checked: true, ownerIsMain: true, mainPrototype: true },
    'adopted-radio': { checked: true, ownerIsMain: true, mainPrototype: false },
  });
});

test('control: an ordinary checked checkbox is checked', async ({ screen }) => {
  await expect(screen.getByTestId('native-checked')).toBeChecked();
});

test('control: an imported checked checkbox is checked', async ({ screen }) => {
  await expect(screen.getByTestId('imported-checked')).toBeChecked();
});

test('control: an adopted unchecked checkbox is unchecked', async ({ screen }) => {
  await expect(screen.getByTestId('adopted-unchecked')).not.toBeChecked();
});

test('bug: role query finds the checked checkbox but toBeChecked disagrees', async ({ screen }) => {
  const checked = screen.getByRole('checkbox', { name: 'adopted-checked', exact: true, checked: true });
  await expect(checked).toHaveCount(1);
  await expect(checked).toBeChecked();
});

test('bug: a negative assertion falsely passes on a checked checkbox', async ({ screen }) => {
  const checked = screen.getByTestId('adopted-checked');
  let assertionFailed = false;
  try {
    await expect(checked).not.toBeChecked();
  } catch (error) {
    if ((error as { code?: string }).code !== 'ASSERTION_FAILED') throw error;
    assertionFailed = true;
  }
  expect(assertionFailed, 'not.toBeChecked must reject a checkbox the browser reports as checked').toBe(true);
});

test('bug: an adopted native radio is reported as unchecked too', async ({ screen }) => {
  await expect(screen.getByRole('radio', { name: 'adopted-radio', checked: true })).toHaveCount(1);
  await expect(screen.getByTestId('adopted-radio')).toBeChecked();
});
