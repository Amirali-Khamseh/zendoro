import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { Api, AUTH_KEY } from "./api";

type Fixtures = {
  /** The seeded demo account (read-only: tests must not change its data). */
  demo: Api;
  /** A fresh account for this test alone, to change data freely. */
  fresh: Api;
  /** Opens the app signed in as the given account. */
  signIn: (api: Api) => Promise<void>;
  /** True on the phone and tablet projects. */
  touch: boolean;
  /** True where the app shows its wide (md, 768px and up) layout. */
  wide: boolean;
};

export const test = base.extend<Fixtures>({
  demo: async ({}, use) => {
    const api = await Api.login();
    await use(api);
    await api.dispose();
  },
  fresh: async ({}, use) => {
    const api = await Api.signup();
    await use(api);
    await api.dispose();
  },
  signIn: async ({ page }, use) => {
    await use(async (api: Api) => {
      await page.addInitScript(
        ([key, token]) => {
          // Only before the first load: a test that logs out stays logged out.
          if (!sessionStorage.getItem("e2e-signed-in")) {
            localStorage.setItem(key, token);
            sessionStorage.setItem("e2e-signed-in", "1");
          }
        },
        [AUTH_KEY, api.token] as const,
      );
    });
  },
  touch: async ({}, use, testInfo) => {
    await use(Boolean(testInfo.project.use.hasTouch));
  },
  wide: async ({ page }, use) => {
    await use((page.viewportSize()?.width ?? 0) >= 768);
  },
});

export { expect };

/** Taps on touch projects and clicks elsewhere, like a real user would. */
export async function press(_page: Page, locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}
