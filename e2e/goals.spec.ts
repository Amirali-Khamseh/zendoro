import { test, expect, press } from "./support/fixtures";
import { expectResponsive } from "./support/layout";

test.describe("goal list", () => {
  test("a full goal list, the account menu, and opening a goal", async ({ page, demo, signIn, touch }) => {
    await signIn(demo);
    await page.goto("/goals");
    await expect(page.getByRole("heading", { name: "Your goals" })).toBeVisible();
    // Wait for each card's tree, which fills in its progress and next step.
    await expect(page.getByText(/Next:|Every step done|Completed/).first()).toBeVisible();
    await expectResponsive(page, "goal list");

    await press(page, page.getByRole("button", { name: "Your account" }), touch);
    await expect(page.getByRole("link", { name: "Profile" })).toBeVisible();
    await expectResponsive(page, "account menu");
    await page.keyboard.press("Escape");

    // The archive and delete buttons on a card must be usable without a mouse.
    const card = page.getByRole("link", { name: /Ship Zendoro v2/ });
    await expect(card.getByRole("button", { name: "Delete Ship Zendoro v2" })).toBeVisible();

    await press(page, card.getByRole("heading", { name: "Ship Zendoro v2" }), touch);
    await expect(page).toHaveURL(/\/goals\/\d+/);
    await expect(page.getByRole("heading", { level: 1, name: "Ship Zendoro v2" })).toBeVisible();
  });

  test("a new account: the empty state and creating a first goal", async ({ page, fresh, signIn, touch }) => {
    await signIn(fresh);
    await page.goto("/goals");
    await expect(page.getByRole("heading", { name: "Start with a goal" })).toBeVisible();
    await expectResponsive(page, "no goals yet");

    await press(page, page.getByRole("link", { name: "Choose your goal" }), touch);
    await expect(page).toHaveURL(/\/goals\/new$/);
    await expect(page.getByPlaceholder("e.g. Run a half marathon")).toBeVisible();
    await expectResponsive(page, "new goal form");

    await page.getByPlaceholder("e.g. Run a half marathon").fill("Speak conversational Japanese before the trip to Osaka next year");
    await page.getByPlaceholder("The reason you'll come back to on a hard day.").fill("To talk with my partner's family without a translator app.");
    await page.getByPlaceholder("e.g. Finish a 21 km race in under 2 hours.").fill("A 20 minute conversation with no English.");

    await press(page, page.getByRole("button", { name: "No target date" }), touch);
    const calendar = page.getByRole("grid");
    await expect(calendar).toBeVisible();
    await expectResponsive(page, "target date picker");
    await press(page, page.getByRole("button", { name: /next month/i }), touch);
    await press(page, calendar.getByRole("button", { name: /15/ }).first(), touch);
    await expect(calendar).toBeHidden();

    await press(page, page.getByRole("button", { name: "Create goal" }), touch);
    await expect(page).toHaveURL(/\/goals\/\d+/);
    await expect(page.getByRole("heading", { level: 1, name: /Speak conversational Japanese/ })).toBeVisible();
    await expectResponsive(page, "new goal workspace");
  });
});
