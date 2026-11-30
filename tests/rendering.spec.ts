import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const samplePhoto = path.resolve(process.cwd(), 'tests', 'fixtures', 'editor-sample.jpg')
const browserIssues = new WeakMap<Page, string[]>()

test.beforeEach(async ({ page }) => {
  const issues: string[] = []
  browserIssues.set(page, issues)
  page.on('pageerror', (error) => issues.push(`Page error: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') issues.push(`Console error: ${message.text()}`)
  })
  page.on('response', (response) => {
    if (response.status() === 404) issues.push(`404: ${response.url()}`)
  })
})

test.afterEach(async ({ page }) => {
  expect(browserIssues.get(page) ?? []).toEqual([])
})

async function openSample(page: Page) {
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a photo' }).click()
  await (await chooser).setFiles(samplePhoto)
  await expect(page.getByAltText('Edited photo preview')).toBeVisible()
}

async function originalAverage(page: Page) {
  return page.locator('.main-image').last().evaluate(async (element: HTMLImageElement) => {
    await element.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 48
    canvas.height = 48
    const context = canvas.getContext('2d')!
    context.drawImage(element, 0, 0, 48, 48)
    const pixels = context.getImageData(0, 0, 48, 48).data
    const totals = [0, 0, 0]
    for (let index = 0; index < pixels.length; index += 4) {
      totals[0] += pixels[index]
      totals[1] += pixels[index + 1]
      totals[2] += pixels[index + 2]
    }
    return totals.map((total) => total / (pixels.length / 4))
  })
}

async function exportedAverage(page: Page, bytes: Uint8Array) {
  const base64 = Buffer.from(bytes).toString('base64')
  return page.evaluate(async (encoded) => {
    const binary = atob(encoded)
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
    const canvas = document.createElement('canvas')
    canvas.width = 48
    canvas.height = 48
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0, 48, 48)
    const pixels = context.getImageData(0, 0, 48, 48).data
    const totals = [0, 0, 0]
    for (let index = 0; index < pixels.length; index += 4) {
      totals[0] += pixels[index]
      totals[1] += pixels[index + 1]
      totals[2] += pixels[index + 2]
    }
    bitmap.close()
    return totals.map((total) => total / (pixels.length / 4))
  }, base64)
}

test('slider and curve dragging keep the same rendered photo layer', async ({ page }) => {
  await openSample(page)
  const originalLayer = await page.locator('.image-layer').elementHandle()
  const exposure = page.getByRole('slider', { name: 'Exposure' })
  const sliderBounds = await exposure.boundingBox()
  if (!sliderBounds) throw new Error('Exposure slider has no bounds')
  await page.mouse.move(sliderBounds.x + sliderBounds.width / 2, sliderBounds.y + sliderBounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(sliderBounds.x + sliderBounds.width / 2 + 36, sliderBounds.y + sliderBounds.height / 2, { steps: 5 })

  await expect(page.locator('.image-layer')).toHaveCount(1)
  const isSameLayer = await page.locator('.image-layer').evaluate((layer, previous) => layer === previous, originalLayer)
  expect(isSameLayer).toBe(true)
  await page.mouse.up()
  await expect(exposure).not.toHaveAttribute('aria-valuenow', '0')

  const midtones = page.getByRole('slider', { name: 'Midtones tone curve point' })
  const pointBounds = await midtones.boundingBox()
  if (!pointBounds) throw new Error('Midtone point has no bounds')
  await page.mouse.move(pointBounds.x + pointBounds.width / 2, pointBounds.y + pointBounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(pointBounds.x + pointBounds.width / 2, pointBounds.y - 20, { steps: 4 })
  await page.mouse.up()
  await expect(midtones).not.toHaveAttribute('aria-valuenow', '128')
  await expect(page.locator('.image-layer')).toHaveCount(1)
})

test('histogram and tone curve update the visible image, preset, and exported pixels', async ({ page }) => {
  await openSample(page)
  await expect(page.getByText('Controls preset strength only. Other adjustments stay unchanged.')).toBeVisible()
  await expect(page.getByRole('img', { name: 'RGB histogram' })).toBeVisible()
  await expect(page.locator('.histogram-red')).not.toHaveAttribute('d', '')
  const baseline = await originalAverage(page)
  const before = await page.locator('.canvas-container').screenshot()

  const midtones = page.getByRole('slider', { name: 'Midtones tone curve point' })
  await expect(midtones).toHaveAttribute('aria-valuenow', '128')
  await midtones.focus()
  await midtones.press('Shift+ArrowUp')
  await expect(midtones).toHaveAttribute('aria-valuenow', '144')
  await expect(page.locator('.main-image').last()).toHaveAttribute('style', /url\("#quickpreset-curve-/)
  const after = await page.locator('.canvas-container').screenshot()
  expect(after.equals(before)).toBe(false)
  await page.screenshot({ path: 'test-results/quickpreset-graphs.png', fullPage: true })

  await page.getByRole('button', { name: 'Save current as preset' }).click()
  await page.getByLabel('Preset name').fill('Curve Look')
  await page.getByRole('button', { name: 'Save preset', exact: true }).click()
  await page.locator('.preset-card').filter({ hasText: 'Natural' }).first().click()
  await expect(midtones).toHaveAttribute('aria-valuenow', '128')
  await page.locator('.preset-card').filter({ hasText: 'Curve Look' }).click()
  await expect(midtones).toHaveAttribute('aria-valuenow', '144')

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JPEG' }).click()
  const download = await downloadPromise
  await download.saveAs('test-results/curve-export.jpg')
  const edited = await exportedAverage(page, await readFile('test-results/curve-export.jpg'))
  const distance = Math.abs(baseline[0] - edited[0]) + Math.abs(baseline[1] - edited[1]) + Math.abs(baseline[2] - edited[2])
  expect(distance).toBeGreaterThan(20)

  await page.getByRole('button', { name: 'Reset tone curve' }).click()
  await expect(midtones).toHaveAttribute('aria-valuenow', '128')
})
