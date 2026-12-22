import { test, expect, press } from "./support/fixtures";
import { seedStressGoal } from "./support/api";
import { expectResponsive } from "./support/layout";

// The tree canvas pans and zooms, so nodes past its edge are cut off on purpose.
const CANVAS = { ignoreClippingInside: [".react-flow"] };

test.describe("goal workspace", () => {
  test("every tab on a goal with long titles", async ({ page, fresh, signIn, touch, wide }) => {
    const { goal } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.goto(`/goals/${goal.id}`);
    await expect(page.getByRole("heading", { level: 1, name: goal.title })).toBeVisible();

    // Tree: a pannable canvas from 768px up, an outline below that.
    await expect(page.getByRole("tab", { name: "Tree" })).toHaveAttribute("data-state", "active");
    if (wide) {
      await expect(page.locator(".react-flow__node").first()).toBeVisible();
    } else {
      await expect(page.getByRole("button", { name: /^Open Build up to four runs/ })).toBeVisible();
    }
    await expectResponsive(page, "tree tab", CANVAS);

    await press(page, page.getByRole("tab", { name: "Tasks" }), touch);
    await expect(page.getByPlaceholder("Add a task, then press Enter")).toBeVisible();
    await expectResponsive(page, "tasks tab");

    await press(page, page.getByRole("tab", { name: "Board" }), touch);
    await expect(page.getByText("Sign up for the race")).toBeVisible();
    await expectResponsive(page, "board tab");

    await press(page, page.getByRole("tab", { name: /week/ }), touch);
    await expect(page.getByText("Stretch after every run")).toBeVisible();
    await expectResponsive(page, "this week tab");
  });

  test("the seeded demo goal, as most people will see it", async ({ page, demo, signIn }) => {
    const goal = (await demo.goals()).find((g) => g.title === "Ship Zendoro v2")!;
    await signIn(demo);
    for (const tab of ["tree", "tasks", "board", "week"]) {
      await page.goto(`/goals/${goal.id}?tab=${tab}`);
      await expect(page.getByRole("heading", { level: 1, name: goal.title })).toBeVisible();
      await expect(page.getByText("Onboarding tour").first()).toBeVisible();
      await expectResponsive(page, `demo ${tab} tab`, CANVAS);
    }
  });

  test("adding a task and planning it in the task panel", async ({ page, fresh, signIn, touch }) => {
    const { goal } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.goto(`/goals/${goal.id}?tab=tasks`);

    const newTask = page.getByPlaceholder("Add a task, then press Enter");
    await press(page, newTask, touch);
    await newTask.fill("Book a sports massage for the week after the race");
    await newTask.press("Enter");
    const row = page.getByRole("button", { name: "Open Book a sports massage for the week after the race" });
    await expect(row).toBeVisible();

    await press(page, row, touch);
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("textbox", { name: "Task title" })).toHaveValue(/sports massage/);
    // On a phone the panel takes the whole width; on a big screen it's a side panel.
    const box = (await panel.boundingBox())!;
    const width = page.viewportSize()!.width;
    if (width < 448) expect(Math.round(box.width)).toBe(width);

    // An unplanned task starts at the first question.
    const next = panel.getByRole("button", { name: "Next", exact: true });
    const skip = panel.getByRole("button", { name: "Skip", exact: true });
    await expect(panel.getByRole("heading", { name: "What is the priority of this task?" })).toBeVisible();
    await press(page, panel.getByRole("button", { name: /^High/ }), touch);
    await expect(panel.getByRole("button", { name: "Priority: High" })).toBeVisible();
    await panel.getByRole("textbox", { name: "Task notes" }).fill("Ask for a deep tissue massage");
    await expectResponsive(page, "task panel");
    await press(page, next, touch);

    const item = panel.getByRole("textbox", { name: "New checklist item" });
    await item.scrollIntoViewIfNeeded();
    await press(page, item, touch);
    await item.fill("Ask the physio for a recommendation");
    await item.press("Enter");
    await expect(panel.getByRole("button", { name: "Ask the physio for a recommendation", exact: true })).toBeVisible();
    // An item typed but not entered is kept when moving on.
    await item.fill("Compare prices");
    await expectResponsive(page, "checklist step");
    await press(page, next, touch);
    await expect(panel.getByRole("button", { name: "Checklist: 0/2" })).toBeVisible();

    // The habit step: a start and an end, then the days in between.
    await expect(skip).toBeVisible();
    await expect(panel.getByRole("button", { name: /^Starts: / })).toBeVisible();
    await press(page, panel.getByRole("button", { name: /^Ends: / }), touch);
    await expect(page.getByRole("grid")).toBeVisible();
    await expectResponsive(page, "habit end date picker");
    await press(page, page.getByRole("button", { name: /next month/i }), touch);
    await press(page, page.getByRole("grid").getByRole("button", { name: /15/ }).first(), touch);
    await expect(page.getByRole("grid")).toBeHidden();
    await expect(panel.getByRole("button", { name: /^Ends: \w+ 15, / })).toBeVisible();
    await press(page, panel.getByRole("group", { name: "Times a week" }).getByRole("button", { name: "3" }), touch);
    await expect(panel.getByRole("button", { name: "Habit: 3x a week" })).toBeVisible();
    const days = panel.getByRole("group", { name: "Habit days" });
    await expect(days.getByRole("button", { pressed: true })).toHaveText(["Mon", "Wed", "Fri"]);
    const total = panel.getByRole("status").filter({ hasText: /days in total, on Mon, Wed and Fri/ });
    await expect(total).toBeVisible();
    // The end picked before there was a habit is the one it was saved with.
    await expect(panel.getByRole("button", { name: /^Ends: \w+ 15, / })).toBeVisible();
    await expectResponsive(page, "habit step");
    await press(page, next, touch);

    await expectResponsive(page, "deadline step");
    await press(page, panel.getByRole("button", { name: "In a week" }), touch);
    await expect(panel.getByRole("button", { name: "Deadline date" })).toBeVisible();
    await press(page, panel.getByRole("button", { name: "Deadline date" }), touch);
    await expect(page.getByRole("grid")).toBeVisible();
    await expectResponsive(page, "deadline picker");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("grid")).toBeHidden();

    await press(page, panel.getByRole("button", { name: /More actions for/ }), touch);
    await expect(page.getByRole("button", { name: "Delete task" })).toBeVisible();
    await expectResponsive(page, "task menu");
    await page.keyboard.press("Escape");

    // The timeline goes back to any step, and the notes were saved on the way.
    await press(page, panel.getByRole("button", { name: "Priority: High" }), touch);
    await expect(panel.getByRole("textbox", { name: "Task notes" })).toHaveValue("Ask for a deep tissue massage");

    await press(page, panel.getByRole("button", { name: /^Focus:/ }), touch);
    await press(page, panel.getByRole("button", { name: "Finish" }), touch);
    await expect(panel).toBeHidden();

    // A planned task opens at its checklist.
    await press(page, row, touch);
    await expect(panel.getByRole("heading", { name: "What are the steps to finish it?" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Compare prices", exact: true })).toBeVisible();
  });

  test("the focus step of a planned task", async ({ page, fresh, signIn, touch }) => {
    const { goal, tasks } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.goto(`/goals/${goal.id}?tab=tasks&task=${tasks[0].id}`);
    const panel = page.getByRole("dialog");
    await press(page, panel.getByRole("button", { name: /^Focus:/ }), touch);
    const more = panel.getByRole("button", { name: "One Pomodoro more" });
    await more.scrollIntoViewIfNeeded();
    await expect(more).toBeInViewport();
    await press(page, more, touch);
    await expectResponsive(page, "focus step");
  });

  test("task and goal menus and dialogs", async ({ page, fresh, signIn, touch }) => {
    const { goal } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.goto(`/goals/${goal.id}?tab=board`);

    const card = page.getByRole("button", { name: /^Find a training partner,/ });
    await press(page, card.getByRole("button", { name: /More actions for/ }), touch);
    await expect(page.getByRole("button", { name: "Delete task" })).toBeVisible();
    await expectResponsive(page, "board card menu");
    await press(page, page.getByRole("button", { name: "Delete task" }), touch);
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expectResponsive(page, "delete task dialog");
    await press(page, page.getByRole("button", { name: "Cancel" }), touch);

    await press(page, page.getByRole("button", { name: "Edit goal" }), touch);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectResponsive(page, "edit goal dialog");
    const save = page.getByRole("dialog").getByRole("button", { name: /save/i });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport();
    await page.keyboard.press("Escape");

    await press(page, page.getByRole("button", { name: "Delete goal" }), touch);
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expectResponsive(page, "delete goal dialog");
    await press(page, page.getByRole("button", { name: "Cancel" }), touch);
  });

  test("the assistant panel and its suggestions", async ({ page, fresh, signIn, touch }) => {
    const { goal } = await seedStressGoal(fresh);
    await signIn(fresh);
    await page.goto(`/goals/${goal.id}?tab=tasks`);

    await press(page, page.getByRole("button", { name: "Assistant" }), touch);
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("button", { name: "Break this goal into tasks" })).toBeVisible();
    await expectResponsive(page, "assistant");

    await press(page, panel.getByRole("button", { name: "Break this goal into tasks" }), touch);
    await expect(panel.getByText("Suggested tasks")).toBeVisible({ timeout: 20_000 });
    await expectResponsive(page, "assistant suggestions");

    const input = panel.getByRole("textbox", { name: "Message to the assistant" });
    await press(page, input, touch);
    await input.fill("Plan my next task");
    await press(page, panel.getByRole("button", { name: "Send" }), touch);
    await expect(panel.getByText("Plan my next task").first()).toBeVisible();
    await expect(panel.getByRole("status")).toBeHidden({ timeout: 20_000 });
    await expectResponsive(page, "assistant conversation");
  });
});
