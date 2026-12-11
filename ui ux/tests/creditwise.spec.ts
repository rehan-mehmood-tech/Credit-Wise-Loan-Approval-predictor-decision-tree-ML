import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const screenshotDir = resolve(import.meta.dirname, "../../docs/screenshots");
const pages = [
  ["Dashboard", "Loan Approval Dashboard"],
  ["Loan Approval Predictor", "Loan Approval Predictor"],
  ["Loan Scenario Simulator", "Loan Scenario Simulator"],
  ["Approval Analytics", "Approval Analytics"],
  ["Applicant Comparison", "Applicant Comparison"],
  ["Model Intelligence", "Model Intelligence"],
] as const;
type Navigation = (typeof pages)[number][0];
const profile = {
  no_of_dependents: 2, education: "Graduate", self_employed: "No",
  income_annum: 9_600_000, loan_amount: 29_900_000, loan_term: 12, cibil_score: 778,
  residential_assets_value: 2_400_000, commercial_assets_value: 17_600_000,
  luxury_assets_value: 22_700_000, bank_asset_value: 8_000_000,
};

async function openApp(page: Page) {
  await page.goto("/");
  const app = page.frameLocator('iframe[title$=".creditwise"]');
  await expect(app.getByRole("heading", { name: "Loan Approval Dashboard" })).toBeVisible();
  await expect(app.getByText("4,269", { exact: true }).first()).toBeVisible();
  await expect(app.getByText("98.13%", { exact: true })).toBeVisible();
  return app;
}

async function navigate(app: FrameLocator, destination: Navigation) {
  const menu = app.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) await menu.click();
  await app.getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: destination, exact: true }).click();
  const heading = pages.find(([name]) => name === destination)![1];
  await expect(app.getByRole("heading", { name: heading, exact: true })).toBeVisible();
}

async function fillProfile(app: FrameLocator, prefix: string, score = profile.cibil_score) {
  for (const [key, value] of Object.entries({ ...profile, cibil_score: score })) {
    const selector = app.locator(`#${prefix}-${key === "self_employed" ? "self-employed" : key}`);
    if (typeof value === "string") await selector.selectOption(value);
    else await selector.fill(String(value));
  }
}

async function scrollTop(app: FrameLocator) {
  await app.locator(".app-shell").evaluate((shell) => shell.scrollTo(0, 0));
}

async function screenshot(page: Page, app: FrameLocator, name: string) {
  if (process.env.CREDITWISE_SCREENSHOTS !== "1") return;
  await app.locator("body").evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700); // Let chart entrance animations finish.
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({ path: resolve(screenshotDir, `${name}.png`), animations: "disabled" });
}

test("all six views use real backend data and accept valid submissions", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") errors.push(request.url());
  });
  const app = await openApp(page);
  await expect(page).toHaveTitle("CreditWise | Loan Approval Intelligence");
  const iframeIcon = await app.locator('link[rel="icon"]').getAttribute("href");
  const iframeSrc = await app.owner().getAttribute("src");
  const iconURL = new URL(iframeIcon!, new URL(iframeSrc!, page.url())).toString();
  const icon = await page.request.get(iconURL);
  expect(icon.ok()).toBeTruthy();
  const hostIcon = await page.locator('link[rel*="icon"]').first().getAttribute("href");
  expect(hostIcon).toContain("svg");
  expect(hostIcon).not.toContain("favicon.png");
  await expect(app.locator(".recharts-bar-rectangle").first()).toBeVisible();
  await screenshot(page, app, "dashboard");

  await app.locator("#quick-no_of_dependents").fill("2");
  await app.getByRole("button", { name: "Continue to predictor" }).click();
  await expect(app.locator("#predictor-no_of_dependents")).toHaveValue("2");
  await app.getByRole("button", { name: "Predict loan status" }).click();
  await expect(app.locator("#predictor-education")).toHaveAttribute("aria-invalid", "true");
  await fillProfile(app, "predictor");
  await app.getByRole("button", { name: "Predict loan status" }).click();
  await expect(app.locator(".prediction-result h3")).toHaveText("Approved");
  await expect(app.getByText("Submitted details")).toBeVisible();
  await scrollTop(app);
  await screenshot(page, app, "predictor");
  await app.locator("#predictor-loan_term").fill("25");
  await app.getByRole("button", { name: "Predict loan status" }).click();
  await expect(app.getByText("Outside the observed training range")).toBeVisible();
  await app.getByRole("button", { name: "Reset form" }).click();
  await expect(app.locator("#predictor-no_of_dependents")).toHaveValue("");
  await expect(app.getByText("No prediction yet")).toBeVisible();

  await navigate(app, "Loan Scenario Simulator");
  await fillProfile(app, "scenario-baseline");
  await app.getByRole("button", { name: "Copy baseline to scenarios" }).click();
  await expect(app.locator("#scenario-scenario_a-loan_amount")).toHaveValue("29900000");
  await app.locator("#scenario-scenario_a-cibil_score").fill("385");
  await app.getByRole("tab", { name: "Scenario B" }).click();
  await app.locator("#scenario-scenario_b-loan_term").fill("16");
  await app.getByRole("button", { name: "Run all scenarios" }).click();
  await expect(app.locator(".outcome strong")).toHaveText(["Approved", "Rejected", "Approved"]);
  await scrollTop(app);
  await screenshot(page, app, "simulator");
  await app.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(app.locator("#scenario-baseline-no_of_dependents")).toHaveValue("");

  await navigate(app, "Approval Analytics");
  await expect(app.getByText("4,269 matching applications")).toBeVisible();
  await screenshot(page, app, "analytics");
  await app.getByLabel("Loan status", { exact: true }).selectOption("Approved");
  await expect(app.getByText("2,656 matching applications")).toBeVisible();
  await app.getByLabel("Income", { exact: true }).selectOption("10M+");
  await expect(app.getByText("No matching applications")).toBeVisible();
  await app.getByRole("button", { name: "Reset filters" }).first().click();
  await expect(app.getByText("4,269 matching applications")).toBeVisible();

  await navigate(app, "Applicant Comparison");
  for (const name of ["Applicant A", "Applicant B"]) {
    const panel = app.locator(".applicant-panel").filter({ hasText: name });
    await panel.getByRole("button", { name: /Loan Information/ }).click();
    await panel.getByRole("button", { name: /Asset Details/ }).click();
  }
  await fillProfile(app, "applicant-a");
  await fillProfile(app, "applicant-b", 385);
  await app.getByRole("button", { name: "Compare applicants" }).click();
  await expect(app.locator(".outcome strong")).toHaveText(["Approved", "Rejected"]);
  await expect(app.getByRole("region", { name: "Submitted financial differences" })).toBeVisible();
  for (const name of ["Applicant A", "Applicant B"]) {
    const panel = app.locator(".applicant-panel").filter({ hasText: name });
    await panel.getByRole("button", { name: /Loan Information/ }).click();
    await panel.getByRole("button", { name: /Asset Details/ }).click();
    await panel.getByRole("button", { name: /Applicant Profile/ }).click();
  }
  await scrollTop(app);
  await screenshot(page, app, "comparison");
  await app.getByRole("button", { name: "Reset both" }).click();
  await app.locator(".applicant-panel.b").getByRole("button", { name: /Applicant Profile/ }).click();
  await expect(app.locator("#applicant-b-no_of_dependents")).toHaveValue("");
  await expect(app.getByText("No applicant comparison yet")).toBeVisible();

  await navigate(app, "Model Intelligence");
  await expect(app.getByText("0.9920", { exact: true })).toBeVisible();
  await expect(app.locator(".matrix")).toBeVisible();
  await expect(app.locator(".importance-list > div")).toHaveCount(11);
  await expect(app.getByText("Root split", { exact: true })).toBeVisible();
  await scrollTop(app);
  await screenshot(page, app, "intelligence");
  await app.getByText("Educational use", { exact: true }).scrollIntoViewIfNeeded();
  await expect(app.getByText("Educational use", { exact: true })).toBeInViewport();
  expect(errors).toEqual([]);
});

const viewports = [
  [1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1024, 768],
  [768, 1024], [430, 932], [390, 844], [375, 812], [320, 568],
] as const;

for (const [width, height] of viewports) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 981 });
    test("navigation, width, and vertical scrolling", async ({ page }) => {
      const app = await openApp(page);
      if (width < 981) {
        const open = app.getByRole("button", { name: "Open navigation" });
        await open.tap();
        await expect(app.getByRole("dialog", { name: "Navigation menu" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(app.getByRole("dialog")).toHaveCount(0);
        await expect(open).toBeFocused();
      }
      if (width === 390) await screenshot(page, app, "mobile");
      for (const [name] of pages) {
        if (name !== "Dashboard") await navigate(app, name);
        if (name === "Loan Approval Predictor" && width === 390) {
          await fillProfile(app, "predictor");
          await app.getByRole("button", { name: "Predict loan status" }).tap();
          await expect(app.locator(".prediction-result h3")).toHaveText("Approved");
        }
        if (name === "Approval Analytics") await expect(app.getByText("4,269 matching applications")).toBeVisible();
        if (name === "Model Intelligence") await expect(app.getByText("Root split", { exact: true })).toBeVisible();
        const dimensions = await app.locator(".app-shell").evaluate((element) => ({
          visible: element.clientWidth,
          content: element.scrollWidth,
        }));
        expect(dimensions.content, `${name} page width`).toBeLessThanOrEqual(dimensions.visible + 1);
      }
      if (width === 390) {
        const touch = await page.context().newCDPSession(page);
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 165, y: 670 }] });
        for (const y of [625, 560, 490, 420, 350]) {
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 165, y }] });
        }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await touch.detach();
        await expect.poll(() => app.locator(".app-shell").evaluate((shell) => shell.scrollTop)).toBeGreaterThan(80);
      } else if (width === 1440) {
        await page.mouse.move(900, 650);
        await page.mouse.wheel(0, 450);
        await expect.poll(() => app.locator(".app-shell").evaluate((shell) => shell.scrollTop)).toBeGreaterThan(80);
      }
      await app.getByText("Educational use", { exact: true }).scrollIntoViewIfNeeded();
      await expect(app.getByText("Educational use", { exact: true })).toBeInViewport();
      await expect(app.locator(".topbar")).toBeInViewport();
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  });
}

test("backend outage surfaces an error and retry", async ({ page }) => {
  test.skip(!process.env.CREDITWISE_OFFLINE_URL, "Requires a Streamlit host with an unreachable backend");
  await page.goto(process.env.CREDITWISE_OFFLINE_URL!);
  const app = page.frameLocator('iframe[title$=".creditwise"]');
  await expect(app.getByText("Unable to load historical analytics")).toBeVisible();
  await expect(app.getByText("Backend disconnected", { exact: true }).first()).toBeVisible();
  await app.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(app.getByText("Unable to load historical analytics")).toBeVisible();
  await navigate(app, "Loan Approval Predictor");
  await fillProfile(app, "predictor");
  await app.getByRole("button", { name: "Predict loan status" }).click();
  await expect(app.getByText("Unable to run inference")).toBeVisible();
  await expect(app.getByRole("button", { name: "Retry request" })).toBeEnabled();
  await expect(app.locator(".prediction-result")).toHaveCount(0);
  await expect(app.locator("#predictor-cibil_score")).toHaveValue("778");
});
