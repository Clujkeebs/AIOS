async function runBrowserTask({ agentId, url, actions = [] }) {
  let chromium;
  let stealth;
  try {
    ({ chromium } = require('playwright-extra'));
    stealth = require('puppeteer-extra-plugin-stealth')();
    chromium.use(stealth);
  } catch (error) {
    throw new Error(`Playwright stealth runtime is not installed: ${error.message}`);
  }

  const browser = await chromium.launch({
    headless: process.env.PLAYWRIGHT_HEADLESS !== 'false',
    args: ['--disable-blink-features=AutomationControlled']
  });

  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    userAgent: process.env.PLAYWRIGHT_USER_AGENT
  });

  const transcript = [];
  try {
    if (url) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      transcript.push(`Navigated to ${url}`);
    }

    for (const action of actions) {
      if (action.type === 'fill') {
        await page.fill(action.selector, action.value);
        transcript.push(`Filled ${action.selector}`);
      }
      if (action.type === 'click') {
        await page.click(action.selector);
        transcript.push(`Clicked ${action.selector}`);
      }
      if (action.type === 'waitFor') {
        await page.waitForSelector(action.selector, { timeout: action.timeout ?? 15_000 });
        transcript.push(`Observed ${action.selector}`);
      }
    }

    const screenshot = await page.screenshot({ fullPage: false, type: 'png' });
    return {
      agentId,
      transcript,
      screenshotBase64: screenshot.toString('base64'),
      title: await page.title(),
      url: page.url()
    };
  } finally {
    await browser.close();
  }
}

module.exports = { runBrowserTask };
