import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const samplePhoto = path.resolve(process.cwd(), 'tests', 'fixtures', 'editor-sample.jpg')
const samplePng = path.resolve(process.cwd(), 'tests', 'fixtures', 'editor-sample-2.png')
const sampleWebp = path.resolve(process.cwd(), 'tests', 'fixtures', 'editor-sample-3.webp')
const xmpFixture = path.resolve(process.cwd(), 'tests', 'fixtures', 'studio.xmp')
const cubeFixture = path.resolve(process.cwd(), 'tests', 'fixtures', 'invert.cube')
const rawSample = path.resolve(process.cwd(), 'fixtures', 'canon', 'canon_eos_m50_02.cr3')
const rawInput = existsSync(rawSample)
  ? rawSample
  : { name: 'canon-sample.cr3', mimeType: 'image/x-canon-cr3', buffer: Buffer.from('CR3 test placeholder') }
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

async function choosePhotos(page: Page, files: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a photo' }).click()
  await (await chooser).setFiles(files)
  await expect(page.getByAltText('Edited photo preview')).toBeVisible()
}

async function importPresetFile(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Import preset' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose preset file' }).click()
  await (await chooser).setFiles(filename)
  await expect(page.getByRole('dialog')).toBeHidden()
}

async function averageRgb(image: Locator) {
  return image.evaluate(async (element: HTMLImageElement) => {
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

async function inspectImageBuffer(page: Page, buffer: Uint8Array) {
  const base64 = Buffer.from(buffer).toString('base64')
  return page.evaluate(async (encoded) => {
    const binary = atob(encoded)
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
    const dimensions = { width: bitmap.width, height: bitmap.height }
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
    return { ...dimensions, average: totals.map((total) => total / (pixels.length / 4)) }
  }, base64)
}

test('JPEG editing, comparison, and full-resolution export', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Start with a photo' })).toBeVisible()
  await page.screenshot({ path: 'test-results/quickpreset-empty.png', fullPage: true })
  await choosePhotos(page, [samplePhoto])
  await expect(page.getByText('1200 × 800', { exact: true })).toBeVisible()
  const originalAverage = await averageRgb(page.locator('.main-image').last())

  const warmPreset = page.locator('.preset-card').filter({ hasText: 'Warm' }).first()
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
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JPEG' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('editor-sample-edited.jpg')
  await download.saveAs('test-results/editor-export.jpg')
  const exported = await readFile('test-results/editor-export.jpg')
  expect(exported.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]))
  const inspected = await inspectImageBuffer(page, exported)
  expect(inspected.width).toBe(1200)
  expect(inspected.height).toBe(800)
  const exportDistance = Math.abs(originalAverage[0] - inspected.average[0]) + Math.abs(originalAverage[1] - inspected.average[1]) + Math.abs(originalAverage[2] - inspected.average[2])
  expect(exportDistance).toBeGreaterThan(10)
  await expect(page.locator('.toast')).toHaveText('Edited JPEG exported')
})

test('personal preset rename, favorite, export, persistence, and deletion', async ({ page }) => {
  await page.goto('/')
  await choosePhotos(page, [samplePhoto])
  await page.locator('.preset-card').filter({ hasText: 'Warm' }).first().click()
  await page.getByRole('button', { name: 'Save current as preset' }).click()
  await page.getByLabel('Preset name').fill('Client Warm')
  await page.getByRole('dialog').locator('select').selectOption('Portrait')
  await page.getByRole('button', { name: 'Save preset', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Manage Client Warm' })).toBeVisible()

  await page.getByRole('button', { name: 'Manage Client Warm' }).click()
  await page.getByLabel('Preset name').fill('Client Warm Renamed')
  await page.getByRole('dialog').locator('select').selectOption('Creative')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Favorite', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Favorited' })).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('client-warm-renamed.qpreset.json')
  await download.saveAs('test-results/client-preset.json')
  const payload = JSON.parse(await readFile('test-results/client-preset.json', 'utf8'))
  expect(payload.preset.name).toBe('Client Warm Renamed')
  expect(payload.preset.category).toBe('Creative')
  expect(payload.preset.favorite).toBe(true)
  await page.keyboard.press('Escape')

  await page.reload()
  await expect(page.getByRole('button', { name: 'Manage Client Warm Renamed' })).toBeVisible()
  await page.getByLabel('Preset category').selectOption('Favorites')
  await expect(page.locator('.preset-card').filter({ hasText: 'Client Warm Renamed' })).toBeVisible()
  await page.getByLabel('Preset category').selectOption('All')
  await page.getByRole('button', { name: 'Manage Client Warm Renamed' }).click()
  await page.getByRole('button', { name: 'Delete preset' }).click()
  await page.getByRole('button', { name: 'Confirm delete' }).click()
  await expect(page.getByRole('button', { name: 'Manage Client Warm Renamed' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('16 built-in · 0 personal')).toBeVisible()
})

test('XMP maps supported controls and reports ignored advanced controls', async ({ page }) => {
  await page.goto('/')
  await choosePhotos(page, [samplePhoto])
  await importPresetFile(page, xmpFixture)
  await expect(page.locator('.toast')).toContainText('Advanced XMP settings were not applied')
  await expect(page.locator('.toast')).toContainText('Highlights2012')
  await expect(page.locator('.toast')).toContainText('Texture')
  await expect(page.locator('.preset-card').filter({ hasText: 'Studio XMP' })).toHaveAttribute('aria-pressed', 'true')
  const filter = await page.locator('.main-image').last().getAttribute('style')
  expect(filter).toContain('brightness(200%)')
  expect(filter).toContain('contrast(120%)')
  expect(filter).toContain('saturate(95%)')
})

test('CUBE import changes preview and exported pixels', async ({ page }) => {
  await page.goto('/')
  await choosePhotos(page, [samplePhoto])
  const originalAverage = await averageRgb(page.locator('.main-image').last())
  await importPresetFile(page, cubeFixture)
  await expect(page.locator('.preset-card').filter({ hasText: 'Invert Test LUT' })).toHaveAttribute('aria-pressed', 'true')
  await page.waitForFunction(() => document.querySelector('.main-image')?.getAttribute('src')?.startsWith('data:image/jpeg'))
  const lutAverage = await averageRgb(page.locator('.main-image').last())
  const distance = Math.abs(originalAverage[0] - lutAverage[0]) + Math.abs(originalAverage[1] - lutAverage[1]) + Math.abs(originalAverage[2] - lutAverage[2])
  expect(distance).toBeGreaterThan(100)
  await page.screenshot({ path: 'test-results/quickpreset-lut.png', fullPage: true })

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JPEG' }).click()
  const download = await downloadPromise
  await download.saveAs('test-results/lut-export.jpg')
  const exported = await inspectImageBuffer(page, await readFile('test-results/lut-export.jpg'))
  const exportDistance = Math.abs(originalAverage[0] - exported.average[0]) + Math.abs(originalAverage[1] - exported.average[1]) + Math.abs(originalAverage[2] - exported.average[2])
  expect(exportDistance).toBeGreaterThan(100)
})

test('offline share code round trip includes a reusable personal preset', async ({ page }) => {
  await page.goto('/')
  await choosePhotos(page, [samplePhoto])
  await page.locator('.preset-card').filter({ hasText: 'Cool' }).click()
  await page.getByRole('button', { name: 'Save current as preset' }).click()
  await page.getByLabel('Preset name').fill('Share Me')
  await page.getByRole('button', { name: 'Save preset', exact: true }).click()
  await page.getByRole('button', { name: 'Manage Share Me' }).click()
  const shareCode = await page.getByLabel('Offline preset share code').inputValue()
  expect(shareCode).toMatch(/^QP1\./)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Import preset' }).click()
  await page.getByLabel('Preset share code').fill(shareCode)
  await page.getByRole('button', { name: 'Import shared preset' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('16 built-in · 2 personal')).toBeVisible()
  expect(await page.getByRole('button', { name: 'Manage Share Me' }).count()).toBe(2)
})

test('multiple formats retain settings, sync, and export named full-resolution JPEGs in ZIP', async ({ page }) => {
  await page.goto('/')
  await choosePhotos(page, [samplePhoto, samplePng, sampleWebp])
  await expect(page.locator('.filmstrip-item')).toHaveCount(3)
  await expect(page.getByText('3 photos', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Edit photo 1: editor-sample.jpg' }).click()
  await page.locator('.preset-card').filter({ hasText: 'Warm' }).first().click()
  const exposure = page.getByRole('slider', { name: 'Exposure' })
  await exposure.focus()
  await exposure.press('ArrowRight')
  await exposure.press('ArrowRight')
  await exposure.press('ArrowRight')

  await page.getByRole('button', { name: 'Edit photo 2: editor-sample-2.png' }).click()
  await page.locator('.preset-card').filter({ hasText: 'Cool' }).click()
  await expect(page.locator('.slider-control').filter({ hasText: 'Exposure' }).locator('output')).toHaveText('0')
  await page.getByRole('button', { name: 'Edit photo 1: editor-sample.jpg' }).click()
  await expect(page.locator('.preset-card').filter({ hasText: 'Warm' }).first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.slider-control').filter({ hasText: 'Exposure' }).locator('output')).toHaveText('+3')

  await page.getByRole('button', { name: 'Sync to all' }).click()
  await page.getByRole('button', { name: 'Edit photo 2: editor-sample-2.png' }).click()
  await expect(page.locator('.preset-card').filter({ hasText: 'Warm' }).first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.slider-control').filter({ hasText: 'Exposure' }).locator('output')).toHaveText('+3')
  await page.screenshot({ path: 'test-results/quickpreset-batch.png', fullPage: true })

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await page.getByRole('radio', { name: /All 3 photos/ }).check()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export ZIP' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('QuickPreset-3-photos.zip')
  await download.saveAs('test-results/quickpreset-batch.zip')
  const files = unzipSync(await readFile('test-results/quickpreset-batch.zip'))
  expect(Object.keys(files).sort()).toEqual(['editor-sample-2-edited.jpg', 'editor-sample-3-edited.jpg', 'editor-sample-edited.jpg'])
  const expectedDimensions: Record<string, [number, number]> = {
    'editor-sample-edited.jpg': [1200, 800],
    'editor-sample-2-edited.jpg': [640, 480],
    'editor-sample-3-edited.jpg': [320, 240],
  }
  for (const [filename, bytes] of Object.entries(files)) {
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0xff, 0xd8, 0xff])
    const inspected = await inspectImageBuffer(page, bytes)
    expect([inspected.width, inspected.height]).toEqual(expectedDimensions[filename])
  }
})

test('CR2 and CR3 explain that browser decoding is unavailable', async ({ page }) => {
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a photo' }).click()
  await (await chooser).setFiles(rawInput)
  await expect(page.getByRole('alert')).toContainText('CR2 and CR3 decoding is currently available in the Mac and Windows desktop apps')
  await expect(page.getByRole('alert')).toContainText('Browser decoding is not implemented')
  await expect(page.getByRole('heading', { name: 'Start with a photo' })).toBeVisible()

  const secondChooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a photo' }).click()
  await (await secondChooser).setFiles({ name: 'canon-sample.cr2', mimeType: 'image/x-canon-cr2', buffer: Buffer.from('CR2 test placeholder') })
  await expect(page.getByRole('alert')).toContainText('canon-sample.cr2')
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
