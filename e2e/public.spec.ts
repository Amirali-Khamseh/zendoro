import { test, expect, press } from "./support/fixtures";
import { DEMO_USER } from "./support/api";
import { expectResponsive } from "./support/layout";
import type { Page } from "@playwright/test";

/** Scrolls to the bottom and back so every scroll-triggered animation has run. */
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const step = window.innerHeight / 2;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
}

test.describe("landing page", () => {
  test("fits the screen and leads to sign up and log in", async ({ page, touch }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await scrollThrough(page);
    await expectResponsive(page, "landing");

    await press(page, page.getByRole("link", { name: /get started free/i }), touch);
    await expect(page).toHaveURL(/\/signup$/);
    await page.goBack();

    await press(page, page.getByRole("banner").getByRole("link", { name: /log in/i }), touch);
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("authentication", () => {
  test("log in: empty form, errors, then signing in", async ({ page, touch }) => {
    await page.goto("/login");
    await expect(page.getByPlaceholder("Enter your email")).toBeVisible();
    await expectResponsive(page, "login");

    await press(page, page.getByRole("button", { name: /^(log in|sign in)$/i }), touch);
    await expect(page.getByText("Email is required")).toBeVisible();
    await expectResponsive(page, "login with errors");

    await page.getByPlaceholder("Enter your email").fill(DEMO_USER.email);
    await page.getByPlaceholder("Enter your password").fill(DEMO_USER.password);
    await press(page, page.getByRole("button", { name: /^(log in|sign in)$/i }), touch);
    await expect(page).toHaveURL(/\/goals\/?$/);
    await expect(page.getByRole("heading", { name: "Your goals" })).toBeVisible();
  });

  test("sign up: empty form and errors", async ({ page, touch }) => {
    await page.goto("/signup");
    await expect(page.getByPlaceholder("Enter your full name")).toBeVisible();
    await expectResponsive(page, "signup");

    await press(page, page.getByRole("button", { name: /create account|sign up/i }).last(), touch);
    await expect(page.getByText(/is required/i).first()).toBeVisible();
    await expectResponsive(page, "signup with errors");
  });

  test("forgot, reset and verify screens", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByPlaceholder("Enter your email")).toBeVisible();
    await expectResponsive(page, "forgot password");

    await page.goto("/reset-password?email=someone%40example.com");
    await expect(page.getByPlaceholder("Create a new password")).toBeVisible();
    await expectResponsive(page, "reset password");

    await page.goto("/verify-email?email=someone%40example.com");
    await expect(page.getByPlaceholder("123456")).toBeVisible();
    await expectResponsive(page, "verify email");
  });

  test("an unknown page", async ({ page }) => {
    await page.goto("/this-does-not-exist");
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expectResponsive(page, "not found");
  });
});
