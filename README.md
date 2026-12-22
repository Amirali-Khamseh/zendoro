# Zendoro

🧘‍♂️⏱️ Staying focused is hard, especially with social media and endless notifications pulling at your attention, and it is even harder when a big goal has no clear next step. Zendoro is a goal-first productivity app: you start with a goal, break it into tasks, plan each task with a checklist, a deadline or a weekly habit, and work on it in focused Pomodoro sessions. An AI assistant helps at every step, and the whole goal is shown as a tree so you can see how far along you are.

Zendoro is short for Zen state plus Pomodoro. The name comes from the idea of staying calm and mindful while working through short, focused bursts of effort with breaks in between, instead of trying to power through everything at once and burning out.

It is built as a three tier application using TypeScript, React, Node (Express), and PostgreSQL.

Production: https://zendoro-delta.vercel.app/

<p align="center">
  <img src="./public/images/screenshots/hero.png" alt="A Zendoro goal page: the goal's progress ring, its five journey steps, and the goal tree with one task opened into its checklist, deadline and focus" width="100%" />
</p>

## How It Works

Everything in Zendoro belongs to a goal. Each goal walks you through the same five steps, and a timeline at the top of the goal page shows which one you are on:

1. **Choose your goal**: name what you want and why it matters.
2. **Break it into tasks**: list the pieces of work that get you there.
3. **Plan each task**: give tasks a checklist, a deadline or a weekly habit.
4. **Focus**: work on a task in focused Pomodoro sessions.
5. **Track progress**: watch the goal fill up as tasks get done.

A goal's progress is the average of its tasks. A done task counts in full, a habit counts the share of its days checked off between its start and end, and any other task counts the share of its checklist that is done. Dropped tasks do not count either way.

## Pages and Features

The app has a slim top bar with **Goals** and an account menu (Profile and Log out). Everything else is reached through a goal.

### Your Goals

The first page after logging in. Every goal shows its progress ring, its due date, how many tasks are done, and the next step to take. A **General** goal at the bottom holds tasks that are not filed under a goal, for example the tasks of a goal you deleted while keeping them. A new account starts on a welcome screen that shows the five steps and a **Choose your goal** button.

<table>
  <tr>
    <td width="50%"><img src="./public/images/screenshots/goals.png" alt="Zendoro goals page with four goal cards, each showing a progress ring, a due date, tasks done and the next step" width="100%" /></td>
    <td width="50%"><img src="./public/images/screenshots/first-goal.png" alt="Welcome screen for a new account with the five journey steps and a Choose your goal button" width="100%" /></td>
  </tr>
  <tr>
    <td align="center">Your goals</td>
    <td align="center">The first visit</td>
  </tr>
</table>

### Choose Your Goal

A short form for a new goal: what you want to achieve, why it matters, what done looks like, a target date and a color. **Help me sharpen this** asks the assistant for a clearer title, a reason, a finish line and a date, plus a few questions worth thinking about. You can use each suggestion on its own or all of them at once.

<p align="center">
  <img src="./public/images/screenshots/goal-new.png" alt="New goal form with the assistant's suggestions for the title, the reason, what done looks like and a target date, plus two questions worth thinking about" width="100%" />
</p>

### Inside a Goal

The goal page has the journey timeline and four tabs:

- **Tree**: the whole goal as a tree (see below).
- **Tasks**: an ordered list. Type a title and press Enter to add a task, drag to reorder, and ask the assistant to **Suggest more tasks**. A new goal with no tasks offers to break it down for you.
- **Board**: drag tasks across To do, In progress, Done and Dropped.
- **This week**: a habit grid for the goal's weekly habits, its overdue and due this week deadlines, and **Organize my week**, where the assistant picks what to do today and suggests changes to priorities, statuses or deadlines.

<table>
  <tr>
    <td width="50%"><img src="./public/images/screenshots/tasks.png" alt="A goal's task list with priorities, deadlines, checklist counts and focus sessions on each task" width="100%" /></td>
    <td width="50%"><img src="./public/images/screenshots/board.png" alt="Board tab with the goal's tasks in To do, In progress, Done and Dropped columns" width="100%" /></td>
  </tr>
  <tr>
    <td align="center">Tasks</td>
    <td align="center">Board</td>
  </tr>
</table>

Suggested tasks arrive as cards with a priority, a deadline or weekly days, and a Pomodoro estimate. Untick, rename or trim them, then add the ones you want.

<p align="center">
  <img src="./public/images/screenshots/tasks-ai.png" alt="Six suggested tasks for a goal, each with a priority, a deadline or weekly days, and a Pomodoro estimate, above an Add 6 tasks button" width="100%" />
</p>

**Organize my week** sums up the goal, lists what to do today, and shows the week's habits and deadlines underneath.

<p align="center">
  <img src="./public/images/screenshots/week-organize.png" alt="This week tab with the assistant's list for today above a weekly habit grid and the week's deadlines" width="100%" />
</p>

### Task Panel

Clicking a task opens its panel on the right. The panel has its own link, so you can bookmark or share a task. The title and status are at the top, and under them a timeline asks one question at a time. Each step shows its answer, saves as you go, can be skipped, and opens with a click in any order:

- **Priority**: what is the priority of this task? You can add notes here too.
- **Checklist**: what are the steps to finish it? Add, check off, rename, reorder and delete items. Checking the last item marks the task done.
- **Habit**: when and how often do you want to work on it? Pick a start and an end date, how many times a week and on which days, and see how many days that adds up to. It ends at the task's deadline or the goal's target date unless you pick another day. Check days off in the **This week** tab or on the task's card in the tree.
- **Deadline**: when does it need to be done? Pick a date, a time and when to be emailed: when it is due, or anywhere from 5 minutes to 2 days before.
- **Focus**: how many focus sessions will it take? See the sessions done so far, and start focus mode.

A task with no plan opens at the first question, and a planned one at its plan. On the first step you can also ask the assistant to **Plan this task**: checklist steps, an estimate, a deadline and habit days, shown next to what the task has now.

<p align="center">
  <img src="./public/images/screenshots/task.png" alt="Task panel with status, priority, notes, a checklist and a deadline with an email reminder" width="100%" />
</p>

<table>
  <tr>
    <td width="50%"><img src="./public/images/screenshots/task-habit.png" alt="Weekly habit section of a task panel with Monday, Wednesday and Friday picked and this week's days checked off" width="100%" /></td>
    <td width="50%"><img src="./public/images/screenshots/task-plan.png" alt="Suggested plan for a task with checklist steps and an estimate, above the task's current checklist" width="100%" /></td>
  </tr>
  <tr>
    <td align="center">A weekly habit</td>
    <td align="center">Plan this task</td>
  </tr>
</table>

### Focus Mode

A full-screen Pomodoro timer for one task, with its checklist beside it. It has three modes, Standard, Extended and Long run, each with adjustable focus, short break and long break lengths. A session that runs to the end counts toward the task. A skipped session saves its minutes without counting.

<p align="center">
  <img src="./public/images/screenshots/focus.png" alt="Focus mode with a running 25 minute timer and the task's checklist and focus total beside it" width="100%" />
</p>

### Goal Tree

The goal sits at the top with its tasks in a row below. Each task card shows its status, priority, progress, deadline, checklist count, this week's habit days and focus sessions. Open a task's parts to see its checklist, deadline, habit and focus as cards underneath, where you can check items off or start focus right in the tree. Drag to move around, pinch or Ctrl + scroll to zoom, and use **Expand all** to open every task. On phones the tree becomes an outline.

<p align="center">
  <img src="./public/images/screenshots/tree.png" alt="Goal tree with the goal at the top, four tasks below it, and one task opened into its checklist, deadline and focus cards" width="100%" />
</p>

### AI Assistant

Besides the buttons at each step, the **Assistant** button on a goal opens a chat about that goal. Each goal keeps its own conversation, which starts with a few suggested questions. Replies can include the same suggestion cards as the step buttons, and **Start over** clears the conversation.

<p align="center">
  <img src="./public/images/screenshots/assistant.png" alt="Assistant chat suggesting four tasks for a goal, with an Add 4 tasks button" width="100%" />
</p>

### On Your Phone

Every screen works on a phone. The journey shows as numbered steps with the current one named, the goal tree becomes an outline you can open task by task, the task panel fills the screen, and focus mode puts the checklist under the timer.

<p align="center">
  <img src="./public/images/screenshots/mobile.webp" alt="Three phone screens: the goals list, a goal with its tree as an outline, and focus mode" width="100%" />
</p>

### Profile

Shows your name and email and lets you upload or remove a profile picture. A danger zone lets you permanently delete your account and all of its data, after re entering your password.

### Accounts

- **Sign up** with a name, email and password. Passwords need at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character. A 6 digit code is emailed to you, and entering it on the **verify email** page activates the account and logs you in.
- **Log in** with your email and password.
- **Forgot password** emails a 6 digit reset code, and **reset password** takes that code and a new password. Both pages can resend the code.

## How the AI Assistant Works

The assistant runs on Gemini, and it only ever suggests: nothing is saved until you accept a suggestion, and accepting it goes through the same endpoints as editing a task by hand.

- **The step buttons** (sharpen a goal, break it into tasks, plan a task, organize the week) each have their own endpoint. Gemini answers with structured JSON that must match a schema, and the backend checks and cleans every answer before it reaches the app as suggestion cards.
- **The chat** uses Gemini's function calling. The model can call `list_goals` to read your other goals, and `propose_tasks`, `propose_task_plan` and `propose_changes` to put suggestion cards in its reply. None of these tools write anything. Each message allows up to five rounds of tool calls, and the conversation is saved per goal.

<p align="center">
  <img src="./public/images/gemini-function-calling.png" alt="Diagram of the Gemini function calling flow between the application and Gemini" width="60%" />
</p>

You can ask things like:

- Break this goal into tasks.
- What should I do today?
- Plan the "Run a 10k" task.
- Which tasks are overdue, and what should I move?
- I can only work on this on weekends. Can you adjust my deadlines?

## Technical Stack

- Three tier architecture, with an MVC backend
- Frontend: TypeScript, React, TanStack Router, Zustand, Tailwind CSS, React Flow and d3-hierarchy for the goal tree, dnd-kit for drag and drop
- Backend: Node.js (Express), Drizzle ORM, Gemini for the assistant
- Database: PostgreSQL
- Hosting: Vercel for the frontend, AWS Amplify for the backend, Neon for the database

## Running Locally

1. Install and start the app with `npm install` and `npm run dev`.
2. Point it at a backend with `VITE_API_URL` in `.env.local`. Without it the app talks to the production backend.

The `test-backend` folder contains a self contained mock backend (Express and Postgres), so you do not need the real backend or a production database to try out the app. `docker compose up` starts it on port 3001, so set `VITE_API_URL=http://localhost:3001`. It seeds a demo account with a few goals, tasks, habits, deadlines and focus sessions (see `test-backend/seed.js` for the login), and its assistant gives fixed answers, so no Gemini key is needed.

Run the tests with `npm test`.

### Testing on phones, tablets and desktop

`npm run test:e2e` runs end to end tests with Playwright on 12 screens: phones from the 320px iPhone SE up to the iPhone 15 Pro Max and Pixel 7, an iPhone held sideways, Android and iPad tablets below, on and above the 768px breakpoint, and two desktop sizes. iPhones and iPads run in WebKit, the engine Safari uses, and Android and desktop in Chromium. Docker must be running: the tests start the mock backend with `docker compose up` (or reuse it), build the app against it, and sign up a fresh account per test, so they never touch production.

They go through every feature (signing up and in, the goal list, a new goal, each workspace tab, the task panel with its checklist and deadline picker, menus and dialogs, the assistant, focus mode and the profile) and on every screen check that:

- nothing runs off the screen, scrolls sideways or gets cut off
- dialogs, menus and date pickers fit on the screen
- no text is under 11px
- on touch screens, controls are at least 24 × 24 px or spaced apart, and none is visible only on hover
- on phones, text fields are at least 16px, so iOS Safari doesn't zoom in when you tap one

`npx playwright test --project="iPhone SE"` runs one device, and `npm run test:e2e:report` opens the report, with a screenshot of each screen on each device.

## Future Vision

Ideas for where the app could go next:

- Syncing deadlines with calendar providers such as Google Calendar and Outlook
- Shared goals that friends or teammates work on together
- Push notifications for habits and focus sessions on mobile
- Real time voice assistance, not just text

These take time and resources that are limited right now, since this is built alongside working and studying full time. Still, it is a solid starting point for a bigger vision.

---

- Developer: [Amir Khamseh](https://amir-khamseh.com/)
