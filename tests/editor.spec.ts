import { expect, test } from '@playwright/test'
import path from 'node:path'

const samplePhoto = path.resolve(process.cwd(), 'tests', 'fixtures', 'editor-sample.jpg')

test('open, preset, fine-tune, compare, and export', async ({ page }) => {
  const consoleErrors: string[] = []
  const missingResponses: string[] = []
  let requestCount = 0

  page.on('pageerror', (error) => consoleErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('response', (response) => {
    requestCount += 1
    if (response.status() === 404) missingResponses.push(response.url())
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Start with a photo' })).toBeVisible()
  await page.screenshot({ path: 'test-results/quickpreset-empty.png', fullPage: true })

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a photo' }).click()
  await (await chooser).setFiles(samplePhoto)
  await expect(page.getByAltText('Edited photo preview')).toBeVisible()
  await expect(page.getByText('1200 × 800', { exact: true })).toBeVisible()

  const warmPreset = page.locator('.preset-card').filter({ hasText: 'Warm' })
  await warmPreset.click()
  await expect(warmPreset).toHaveAttribute('aria-pressed', 'true')

  const exposure = page.getByRole('slider', { name: 'Exposure' })
  await exposure.focus()
  await exposure.press('ArrowRight')
  await expect(page.locator('.slider-control').filter({ hasText: 'Exposure' }).locator('output')).toHaveText('+1')

  await page.screenshot({ path: 'test-results/quickpreset-editor.png', fullPage: true })

  const compare = page.getByRole('button', { name: 'Hold to compare' })
  await compare.hover()
  await page.mouse.down()
  await expect(page.getByAltText('Original photo')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByAltText('Edited photo preview').last()).toBeVisible()

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JPEG' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('editor-sample-edited.jpg')
  await download.saveAs('test-results/editor-export.jpg')
  await expect(page.locator('.toast')).toHaveText('Edited JPEG exported')

  console.log(`Browser requests: ${requestCount}`)
  console.log(`Console errors: ${consoleErrors.length}; 404 responses: ${missingResponses.length}`)
  expect(consoleErrors).toEqual([])
  expect(missingResponses).toEqual([])
})

test('keyboard workflow respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')

  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('o')
  await (await chooser).setFiles(samplePhoto)
  await expect(page.getByAltText('Edited photo preview')).toBeVisible()

  await page.keyboard.down('Space')
  await expect(page.getByAltText('Original photo')).toBeVisible()
  await page.keyboard.up('Space')
  await expect(page.getByAltText('Edited photo preview')).toBeVisible()

  await page.keyboard.press('e')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.locator('.preset-card').filter({ hasText: 'Moody' }).click()
  await page.keyboard.press('r')
  await expect(page.getByRole('button', { name: 'Reset all adjustments' })).toBeDisabled()
})
