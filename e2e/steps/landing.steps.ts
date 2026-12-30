import { expect, type Locator, type Page, type Response } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()
const visits = new WeakMap<Page, URL[]>()
const methodTitles = ['Onde o pedido para?', 'Quem precisa aprovar?', 'A espera diminuiu?']
const methodVerbs = ['Entender.', 'Construir.', 'Evoluir.']

function isTrackingUrl(url: URL) {
  return url.pathname === '/api/health' && url.searchParams.get('action') === 'track'
}

function isVisit(response: Response) {
  return isTrackingUrl(new URL(response.url())) && response.request().method() === 'POST'
}

async function expectCostNumbers(page: Page) {
  const costs = page.locator('#cases .cost-chart .cost-number')
  await expect(costs).toHaveText(['100', '62', '38'])
  for (const cost of await costs.all()) await expect(cost).toBeVisible()
  await expect(page.locator('#cases .case-impact .cost-number')).toHaveText('38')
}

async function expectVisits(page: Page, count: number) {
  const [cookie] = (await page.context().cookies(page.url())).filter(({ name }) => name === 's4_vid')
  expect(cookie?.value).toBeTruthy()
  expect(cookie?.path).toBe('/')
  expect(visits.get(page)?.map((url) => url.searchParams.get('vid'))).toEqual(Array(count).fill(cookie?.value))
}

Given('a preferência de movimento é {string}', async ({ page }, motion: 'no-preference' | 'reduce') => {
  await page.emulateMedia({ reducedMotion: motion })
})

Given('acesso a landing com largura de {int} pixels pelo endereço {string}', async ({ page }, width: number, hash: string) => {
  const requests: URL[] = []
  visits.set(page, requests)
  await page.route(isTrackingUrl, async (route) => {
    requests.push(new URL(route.request().url()))
    await route.fulfill({ status: 204 })
  })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await Promise.all([page.waitForResponse(isVisit), page.goto(`/landing.html${hash}`)])
  await page.evaluate(async () => { await document.fonts.ready })
})

Then('o gráfico mostra os custos de 100% e 62% e a redução de 38%', async ({ page }) => {
  await expectCostNumbers(page)
})

Then('chego à seção de resultados pelo endereço informado', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Resultados na prática.' })).toBeInViewport({ ratio: 1 })
})

When('percorro a seção de resultados', async ({ page }) => {
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    await page.locator('#cases').evaluate(async (section, fraction) => {
      const { top, height } = section.getBoundingClientRect()
      window.scrollTo({
        top: window.scrollY + top + Math.max(0, height - window.innerHeight) * fraction,
        behavior: 'instant',
      })
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }, progress)
    await expectCostNumbers(page)
  }
})

When('abro o menu móvel pelo teclado', async ({ page }) => {
  const toggle = page.getByRole('button', { name: /menu/i })
  await expect(toggle).toHaveText('Menu')
  await toggle.focus()
  await toggle.press('Enter')
  await expect(page.getByRole('button', { name: /fechar/i })).toBeFocused()
})

When('avanço para o primeiro link', async ({ page }) => {
  await page.keyboard.press('Tab')
})

Then('a navegação está aberta com foco no primeiro link', async ({ page }) => {
  const toggle = page.getByRole('button', { name: /fechar/i })
  const menu = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(toggle).toHaveText('Fechar')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.getByRole('link', { name: 'Sobre a S4' })).toBeFocused()
})

When('pressiono Escape no menu móvel', async ({ page }) => {
  await page.keyboard.press('Escape')
})

Then('a navegação recolhe e devolve o foco ao botão Menu', async ({ page }) => {
  const toggle = page.getByRole('button', { name: /menu/i })
  await expect(toggle).toHaveText('Menu')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeHidden()
  await expect(toggle).toBeFocused()
})

When('sigo a área de atuação {string}', async ({ page }, link: string) => {
  await page.getByRole('navigation', { name: 'Explore nossas áreas de atuação' })
    .getByRole('link', { name: link, exact: true }).click()
})

Then('chego à âncora {string} e leio o serviço {string}', async ({ page }, anchor: string, service: string) => {
  await expect(page).toHaveURL(new RegExp(`#${anchor}$`))
  const summary = page.locator(`summary[id="${anchor}"]`)
  await expect(summary).toBeInViewport({ ratio: 0.5 })
  const masthead = page.getByRole('banner')
  await expect.poll(async () => {
    const [target, header] = await Promise.all([summary.boundingBox(), masthead.boundingBox()])
    return target && header ? target.y - (header.y + header.height) : Number.NEGATIVE_INFINITY
  }).toBeGreaterThanOrEqual(-1)
  const details = page.locator('details').filter({ has: summary })
  await expect(details).toHaveJSProperty('open', true)
  await expect(details.getByRole('heading', { name: service, exact: true })).toBeVisible()
})

When('abro o relato de {string}', async ({ page }, title: string) => {
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
  await card.getByText('Como foi feito', { exact: true }).click()
})

Then('leio como a automação reduziu o retrabalho', async ({ page }) => {
  const description = page.getByText(/Fluxos manuais geravam retrabalho/)
  await expect(description).toBeVisible()
  await description.scrollIntoViewIfNeeded()
  await expect(description).toBeInViewport()
})

Then('os dois links de diagnóstico têm o mesmo endereço e mensagem no WhatsApp', async ({ page }) => {
  const links = page.getByRole('main').getByRole('link', { name: /diagnóstico gratuito|conversar pelo WhatsApp/i })
  await expect(links).toHaveCount(2)
  const destinations = await links.evaluateAll((anchors: HTMLAnchorElement[]) => anchors.map((anchor) => anchor.href))
  expect(destinations[0]).toBe(destinations[1])
  const url = new URL(destinations[0])
  expect(url.origin).toBe('https://wa.me')
  expect(url.pathname).toBe('/5521999579161')
  expect(url.searchParams.get('text')).toMatch(/diagnóstico gratuito.*S4 Assessoria/i)
  for (const link of await links.all()) await expect(link).toHaveAccessibleName('Pedir diagnóstico gratuito')
})

Then('consigo ler as três etapas em ordem, com título e descrição na tela', async ({ page }) => {
  const method = page.getByRole('region', { name: /Entender.*Construir.*Evoluir/ })
  await expect(method.getByRole('heading', { level: 3 })).toHaveText(methodTitles)

  for (const title of methodTitles) {
    const heading = page.getByRole('heading', { name: title, exact: true })
    const article = method.getByRole('article').filter({ has: heading })
    const description = article.getByRole('paragraph')
    await article.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(heading).toBeInViewport({ ratio: 1 })
    await expect(description).toHaveText(/\S/)
    await expect(description).toBeInViewport({ ratio: 1 })
  }
})

async function scrollMethodTo(reel: Locator, fraction: number) {
  await reel.evaluate(async (track: HTMLElement, position) => {
    const frame = track.querySelector<HTMLElement>('.method-layout')!
    const top = track.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + (track.offsetHeight - frame.offsetHeight) * position, behavior: 'instant' })
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  }, fraction)
}

function visibleOpacity(locator: Locator) {
  return locator.evaluate((element) => {
    let opacity = 1
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor)
      if (style.display === 'none' || style.visibility !== 'visible') return 0
      opacity *= Number(style.opacity)
    }
    return opacity
  })
}

async function expectMethodScene(reel: Locator, current: number) {
  const step = reel.locator('.method-step').nth(current)
  const heading = step.getByRole('heading', { name: methodTitles[current], exact: true })
  const description = step.getByRole('paragraph')
  const artwork = step.locator('.s4-assembly')
  const caption = step.locator('.assembly-caption')
  const labels = await caption.locator('.assembly-label').all()
  await expect.poll(() => visibleOpacity(heading)).toBeGreaterThan(0.95)
  await expect.poll(() => visibleOpacity(description)).toBeGreaterThan(0.95)
  await expect.poll(() => visibleOpacity(artwork)).toBeGreaterThan(0.95)
  await expect.poll(async () => Math.max(...await Promise.all(labels.map(visibleOpacity)))).toBeGreaterThan(0.95)
  await expect(heading).toBeInViewport({ ratio: 1 })
  await expect(description).toBeInViewport({ ratio: 1 })
  await expect(caption).toBeInViewport({ ratio: 1 })
  return { artwork, labels }
}

Then('o relógio se monta e a legenda final da primeira etapa aparece conforme avanço', async ({ page }) => {
  const reel = page.locator('.method-reel')
  const first = reel.locator('.method-step').first()
  const clock = first.locator('.queue-clock-face')
  const finalLabel = first.locator('.assembly-caption .assembly-label-last')

  await scrollMethodTo(reel, 0)
  const startTransform = await clock.evaluate((element) => getComputedStyle(element).transform)
  await expect.poll(() => visibleOpacity(finalLabel)).toBeLessThan(0.1)

  await scrollMethodTo(reel, 0.22)
  await expect.poll(() => clock.evaluate((element) => getComputedStyle(element).transform)).not.toBe(startTransform)
  await expect.poll(() => visibleOpacity(clock)).toBeGreaterThan(0.95)
  await expect.poll(() => visibleOpacity(finalLabel)).toBeGreaterThan(0.95)
})

Then('leio o título, a legenda e a descrição da etapa atual ao avançar e voltar', async ({ page }) => {
  const reel = page.locator('.method-reel')
  const route = [
    { position: 0.22, current: 0 },
    { position: 0.55, current: 1 },
    { position: 0.9, current: 2 },
    { position: 0.55, current: 1 },
    { position: 0.22, current: 0 },
  ]

  for (const { position, current } of route) {
    await scrollMethodTo(reel, position)
    await expect(reel.locator('.method-verb.is-current')).toHaveText([methodVerbs[current]])
    await expectMethodScene(reel, current)

    for (const [index, title] of methodTitles.entries()) {
      if (index === current) continue
      const heading = reel.getByRole('heading', { name: title, exact: true, includeHidden: true })
      await expect.poll(() => visibleOpacity(heading)).toBeLessThan(0.01)
    }
  }
})

function methodButton(page: Page, name: string) {
  return page.getByRole('heading', { name: /Entender.*Construir.*Evoluir/, level: 2 })
    .getByRole('button', { name, exact: true })
}

When('clico no verbo {string} do método', async ({ page }, name: string) => {
  await methodButton(page, name).click()
})

When('coloco o foco no verbo {string} do método', async ({ page }, name: string) => {
  const button = methodButton(page, name)
  await button.focus()
  await expect(button).toBeFocused()
})

When('avanço até {string} e pressiono {string}', async ({ page }, name: string, key: string) => {
  const button = methodButton(page, name)
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  await page.keyboard.press(key)
  await expect(button).toBeFocused()
})

Then('a etapa {string} está completa e marcada como atual', async ({ page }, name: string) => {
  const reel = page.locator('.method-reel')
  await expect(methodButton(page, name)).toHaveAttribute('aria-current', 'step')
  await expect(reel.locator('[aria-current="step"]')).toHaveCount(1)
  const { artwork, labels } = await expectMethodScene(reel, methodVerbs.indexOf(name))
  await expect.poll(async () => Math.min(...await Promise.all(labels.map(visibleOpacity)))).toBeGreaterThan(0.95)
  const pieces = artwork.locator('.assembly-piece')
  await expect.poll(() => pieces.evaluateAll((parts) => parts.length > 0 && parts.every((part) => {
    const style = getComputedStyle(part)
    return Number(style.opacity) > 0.95 && (style.transform === 'none' || new DOMMatrixReadOnly(style.transform).isIdentity)
  }))).toBe(true)
})

When('percorro a apresentação com a rolagem', async ({ page }) => {
  await scrollMethodTo(page.locator('.method-reel'), 0.55)
})

Then('a rolagem ativa a segunda etapa do método', async ({ page }) => {
  await expect(methodButton(page, methodVerbs[1])).toHaveAttribute('aria-current', 'step')
  await expectMethodScene(page.locator('.method-reel'), 1)
})

When('mudo a preferência de movimento para {string}', async ({ page }, motion: 'no-preference' | 'reduce') => {
  await page.emulateMedia({ reducedMotion: motion })
})

Then('o foco está na pergunta {string} e ela está na tela', async ({ page }, title: string) => {
  const heading = page.getByRole('heading', { name: title, exact: true, level: 3 })
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport({ ratio: 1 })
  await expect.poll(() => visibleOpacity(heading)).toBeGreaterThan(0.95)
})

Then('o foco volta ao verbo {string} marcado como atual', async ({ page }, name: string) => {
  const button = methodButton(page, name)
  await expect(button).toBeFocused()
  await expect(button).toHaveAttribute('aria-current', 'step')
  await expect(button).toBeInViewport({ ratio: 1 })
})

Then('o cookie do visitante corresponde ao único registro enviado', async ({ page }) => {
  await expectVisits(page, 1)
})

When('vou até o rodapé da landing', async ({ page }) => {
  await page.keyboard.press('End')
  await expect(page.getByRole('contentinfo').getByText(/© 2026 S4 Assessoria/)).toBeInViewport()
})

When('recarrego a landing', async ({ page }) => {
  await Promise.all([page.waitForResponse(isVisit), page.reload()])
})

Then('há dois registros, um por carga, com o mesmo identificador do cookie', async ({ page }) => {
  await expectVisits(page, 2)
})
