import { test, expect, press } from "./support/fixtures";
import { seedStressGoal } from "./support/api";
import { expectResponsive } from "./support/layout";

test.describe("focus mode", () => {
  test("the timer, its controls and the checklist beside it", async ({ page, fresh, signIn, touch }) => {
    const { goal, tasks } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.goto(`/goals/${goal.id}/tasks/${tasks[0].id}/focus`);
    await expect(page.getByRole("heading", { level: 1, name: tasks[0].title })).toBeVisible();
    await expect(page.getByText("25:00")).toBeVisible();
    await expectResponsive(page, "focus mode");

    // The timer's controls are the main thing on this screen: big enough for a thumb.
    const controls = ["Start", "Reset", "Skip to the next session"].map((name) =>
      page.getByRole("button", { name, exact: true }),
    );
    for (const control of controls) {
      await expect(control).toBeVisible();
      if (touch) {
        const box = (await control.boundingBox())!;
        expect.soft(Math.min(box.width, box.height), "timer control size").toBeGreaterThanOrEqual(40);
      }
    }

    await press(page, controls[0], touch);
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await expect(page.getByText("25:00")).toBeHidden({ timeout: 5_000 });
    await press(page, page.getByRole("button", { name: "Pause", exact: true }), touch);
    await expectResponsive(page, "focus mode paused");

    await press(page, page.getByRole("link", { name: `Back to ${goal.title}` }), touch);
    await expect(page).toHaveURL(new RegExp(`/goals/${goal.id}`));
  });

  test("keeps counting while the tab is in the background", async ({ page, fresh, signIn, touch }) => {
    const { goal, tasks } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.clock.install();
    await page.goto(`/goals/${goal.id}/tasks/${tasks[0].id}/focus`);
    await expect(page.getByText("25:00")).toBeVisible();
    await press(page, page.getByRole("button", { name: "Start", exact: true }), touch);
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

    // A background tab gets its timers slowed down or frozen (iOS Safari
    // freezes them). fastForward jumps the clock and fires each due timer at
    // most once, like a tab that was hidden and then shown again.
    await page.clock.fastForward("10:00");
    await expect(page.getByText(/^(14:5\d|15:00)$/)).toBeVisible();

    // The session runs out while hidden: it counts, and the break comes next.
    await page.clock.fastForward("16:00");
    await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
    await expect(page.getByText("1 session · 25 min")).toBeVisible();
  });
});

test.describe("profile", () => {
  test("the profile page and the delete account dialog", async ({ page, fresh, signIn, touch }) => {
    await signIn(fresh);
    await page.goto("/profile");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Robin Tester").first()).toBeVisible();
    await expectResponsive(page, "profile");

    await press(page, page.getByRole("button", { name: "Delete account" }), touch);
    await expect(page.getByRole("dialog").or(page.getByRole("alertdialog"))).toBeVisible();
    await expectResponsive(page, "delete account dialog");
    await press(page, page.getByRole("button", { name: "Cancel" }), touch);

    await press(page, page.getByRole("button", { name: "Your account" }), touch);
    await press(page, page.getByRole("button", { name: "Log out" }), touch);
    await expect(page).toHaveURL(/\/login$/);
  });
});
