import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Variants } from "motion/react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Github,
  Kanban,
  ListChecks,
  ListTodo,
  Network,
  Repeat,
  Smartphone,
  Sparkles,
  Target,
  Timer,
  Trophy,
  UserCircle,
} from "lucide-react";
import { GradientButton } from "@/componenets/customUIComponenets/CustomButton";
import { Button } from "@/components/ui/button";
import { DottedSurface } from "@/components/ui/dotted-surface";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAuthenticated } from "@/lib/authVerification";
import { JOURNEY_STEPS } from "@/lib/journey";
import type { JourneyStepId } from "@/lib/journey";

export const Route = createFileRoute("/")({
  component: LandingPage,
  beforeLoad: async () => {
    if (isAuthenticated()) {
      throw redirect({ to: "/goals" });
    }
  },
});

const features = [
  {
    icon: Trophy,
    title: "Goals first",
    accent: "text-yellow-400",
    description:
      "Every plan starts with a goal: what you want, why it matters and when. Each goal shows its progress and the next step to take.",
  },
  {
    icon: Network,
    title: "Goal tree",
    accent: "text-sky-400",
    description:
      "See the whole goal at once: the goal on top, its tasks below, and each task's checklist, deadline, habit and focus underneath.",
  },
  {
    icon: Kanban,
    title: "List and board",
    accent: "text-emerald-400",
    description:
      "Add and order tasks in a list, or drag them across To do, In progress, Done and Dropped.",
  },
  {
    icon: ListChecks,
    title: "Checklists",
    accent: "text-emerald-400",
    description:
      "Break a task into small steps. Checking off the last one marks the task done.",
  },
  {
    icon: Bell,
    title: "Deadlines and email reminders",
    accent: "text-amber-400",
    description:
      "Give a task a date and time, and get an email when it's due or up to two days before.",
  },
  {
    icon: Repeat,
    title: "Weekly habits",
    accent: "text-fuchsia-400",
    description:
      "Make a task repeat on the days you choose and check them off week by week. Habits count toward the goal.",
  },
  {
    icon: Timer,
    title: "Focus timer",
    accent: "text-sky-400",
    description:
      "Pomodoro sessions for one task, in Standard, Extended or Long run mode. Finished sessions count toward the task.",
  },
  {
    icon: Sparkles,
    title: "AI assistant",
    accent: "text-violet-400",
    description:
      "Sharpen a goal, break it into tasks, plan a task or organize your week. It suggests, and you choose what gets saved.",
  },
  {
    icon: UserCircle,
    title: "Your account",
    accent: "text-rose-400",
    description:
      "Change your photo and details, and delete your account and all of its data whenever you like.",
  },
];

type ShowcaseItem = {
  icon: typeof Trophy;
  title: string;
  description: string;
  image: string;
  alt: string;
  step?: JourneyStepId; // the journey step this screen belongs to
};

const showcaseItems: ShowcaseItem[] = [
  {
    icon: Trophy,
    title: "Your goals",
    description: "Every goal with its progress ring and the next step to take.",
    image: "/images/screenshots/goals.png",
    alt: "Zendoro goals page with four goal cards, each showing a progress ring, a due date, tasks done and the next step",
  },
  {
    icon: Target,
    title: "Choose your goal",
    step: "goal",
    description:
      "Say what you want and why. The assistant can suggest a sharper title, a finish line and a date.",
    image: "/images/screenshots/goal-new.png",
    alt: "New goal form with the assistant's suggestions for the title, the reason, what done looks like and a target date",
  },
  {
    icon: ListTodo,
    title: "Break it into tasks",
    step: "tasks",
    description:
      "Add tasks yourself or ask for suggestions, then untick or edit any of them before adding.",
    image: "/images/screenshots/tasks-ai.png",
    alt: "Six suggested tasks for a goal, each with a priority, a deadline or weekly days, and a Pomodoro estimate, above an Add 6 tasks button",
  },
  {
    icon: ListChecks,
    title: "Plan each task",
    step: "plan",
    description:
      "Each task gets a checklist, a deadline with an email reminder, a weekly habit and a focus estimate.",
    image: "/images/screenshots/task.png",
    alt: "Task panel with status, priority, a checklist and a deadline with an email reminder",
  },
  {
    icon: Timer,
    title: "Focus",
    step: "focus",
    description:
      "A full-screen Pomodoro timer for one task, with its checklist beside it.",
    image: "/images/screenshots/focus.png",
    alt: "Focus mode with a 25 minute timer and the task's checklist beside it",
  },
  {
    icon: CalendarDays,
    title: "Track your week",
    step: "track",
    description:
      "This week shows the goal's habits and deadlines, and the assistant picks what to do today.",
    image: "/images/screenshots/week-organize.png",
    alt: "This week tab with the assistant's list for today above a weekly habit grid and the week's deadlines",
  },
  {
    icon: Network,
    title: "See the whole tree",
    description:
      "The goal on top, its tasks below, and each task's checklist, deadline and focus underneath.",
    image: "/images/screenshots/tree.png",
    alt: "Goal tree with the goal at the top, four tasks below it, and one task opened into its checklist, deadline and focus cards",
  },
  {
    icon: Sparkles,
    title: "Ask the assistant",
    description:
      "Chat about a goal. Suggestions arrive as cards you can edit, and nothing is saved until you add them.",
    image: "/images/screenshots/assistant.png",
    alt: "Assistant chat suggesting four tasks for a goal, with an Add 4 tasks button",
  },
  {
    icon: Smartphone,
    title: "On your phone",
    description: "The same goals, tree and timer, laid out for a small screen.",
    image: "/images/screenshots/mobile.webp",
    alt: "Three phone screens: the goals list, a goal with its tree as an outline, and focus mode",
  },
];

const ASSISTANT_INDEX = showcaseItems.findIndex((item) => item.title === "Ask the assistant");

const faqs = [
  {
    q: "What is Zendoro?",
    a: "Zendoro (Zen + Pomodoro) is a goal-first productivity app. You start with a goal, break it into tasks, plan each task with a checklist, a deadline or a weekly habit, and work on it in focused Pomodoro sessions. The goal page shows which step you're on and how far along you are.",
  },
  {
    q: "How does the AI assistant help?",
    a: "It helps at each step. It can sharpen a new goal, suggest tasks for it, plan a task's checklist and deadline, or pick what to do today. You can also chat with it about a goal, and it knows that goal's tasks, deadlines and habits.",
  },
  {
    q: "Will the assistant change my data on its own?",
    a: "No. Everything it suggests arrives as a card you can edit or untick, and nothing is saved until you add it.",
  },
  {
    q: "How is a goal's progress worked out?",
    a: "It's the average of the goal's tasks. A done task counts in full, a habit counts this week's check-ins, and any other task counts the share of its checklist that's done. Dropped tasks don't count either way.",
  },
  {
    q: "Will I get reminded about deadlines?",
    a: "Yes. When you give a task a deadline, you choose when to be emailed: when it's due, or anywhere from 5 minutes to 2 days before.",
  },
  {
    q: "Is creating an account free?",
    a: "Yes. Signing up takes a name, an email and a password, and a 6-digit code sent to your email activates the account.",
  },
];

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

const staggerContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.12 } },
};

function NavBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-black/60 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 md:px-6">
        <Link to="/" className="flex items-center gap-2">
          <img src="/logo.svg" alt="Zendoro" className="h-6 brightness-0 invert" />
        </Link>

        <div className="flex items-center gap-2 md:gap-3">
          <Button variant="ghost" className="text-white hover:bg-white/10 hover:text-white" asChild>
            <Link to="/login">Log In</Link>
          </Button>
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="hidden md:inline-block">
            <GradientButton size="default" asChild>
              <Link to="/signup">Get Started</Link>
            </GradientButton>
          </motion.div>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden px-4 pt-16 pb-20 md:px-6 md:pt-24 md:pb-28">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[600px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(120,60,180,0.25),rgba(0,0,0,0))]"
        aria-hidden="true"
      />

      <motion.div
        className="mx-auto max-w-4xl text-center"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={staggerContainer}
      >
        <motion.span
          variants={fadeUp}
          className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium tracking-wide text-white/70 uppercase backdrop-blur-sm"
        >
          Goal · Tasks · Plan · Focus · Progress
        </motion.span>

        <motion.h1
          variants={fadeUp}
          className="mt-6 font-beba text-5xl leading-none text-white sm:text-6xl md:text-7xl"
        >
          Start with a goal.
          <br />
          Finish it one task at a time.
        </motion.h1>

        <motion.p
          variants={fadeUp}
          className="mx-auto mt-6 max-w-2xl text-base text-white/70 md:text-lg"
        >
          Zendoro turns a goal into tasks you can actually finish. Plan each
          task with a checklist, a deadline or a weekly habit, work on it in
          Pomodoro sessions, and watch the goal fill up as a tree. An AI
          assistant helps at every step, and nothing is saved until you say so.
        </motion.p>

        <motion.div
          variants={fadeUp}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <motion.div
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className="w-full sm:w-auto"
          >
            <GradientButton size="default" className="w-full sm:w-auto" asChild>
              <Link to="/signup">
                Get Started Free
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </GradientButton>
          </motion.div>
          <motion.div
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className="w-full sm:w-auto"
          >
            <Button
              variant="outline"
              className="w-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto"
              asChild
            >
              <Link to="/login">Log In</Link>
            </Button>
          </motion.div>
        </motion.div>
      </motion.div>

      <motion.div
        className="mx-auto mt-14 max-w-6xl"
        initial={{ opacity: 0, y: 40, scale: 0.97 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.7, delay: 0.2, ease: "easeOut" }}
      >
        <div className="relative rounded-2xl border border-white/10 bg-white/5 p-2 shadow-2xl backdrop-blur-sm md:p-3">
          <div
            className="pointer-events-none absolute -inset-1 -z-10 rounded-2xl bg-gradient-to-r from-sky-500/20 via-fuchsia-500/20 to-amber-500/20 blur-xl"
            aria-hidden="true"
          />
          <img
            src="/images/screenshots/hero.png"
            alt="A Zendoro goal page: the goal's progress ring, its five journey steps, and the goal tree with one task opened into its checklist, deadline and focus"
            width={2560}
            height={1600}
            fetchPriority="high"
            className="h-auto w-full rounded-xl border border-white/10"
          />
        </div>
      </motion.div>
    </section>
  );
}

/** The same five steps the app walks you through, each opening its screen in the tour. */
function JourneyStrip({ onPick }: { onPick: (step: JourneyStepId) => void }) {
  return (
    <section
      id="how-it-works"
      className="border-y border-white/10 bg-white/[0.02] px-4 py-16 backdrop-blur-sm md:px-6"
    >
      <motion.div
        className="mx-auto max-w-6xl"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={staggerContainer}
      >
        <motion.h2 variants={fadeUp} className="text-center font-beba text-4xl text-white md:text-5xl">
          How it works
        </motion.h2>
        <motion.p variants={fadeUp} className="mx-auto mt-4 max-w-2xl text-center text-white/70">
          Every goal follows the same five steps, and the goal page always
          shows which one you're on.
        </motion.p>

        <ol className="mt-10 grid grid-cols-1 gap-2 md:grid-cols-5 md:gap-0">
          {JOURNEY_STEPS.map((step, i) => (
            <motion.li key={step.id} variants={fadeUp} className="relative">
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-8 right-1/2 hidden h-px w-full bg-white/15 md:block"
                />
              )}
              <button
                type="button"
                onClick={() => onPick(step.id)}
                className="group relative flex w-full items-start gap-4 rounded-xl p-3 text-left transition-colors hover:bg-white/5 md:flex-col md:items-center md:text-center"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sky-400/40 bg-[#00091d] font-semibold text-sky-300 transition-colors group-hover:border-sky-300 group-hover:text-sky-200">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-semibold text-white">{step.label}</span>
                  <span className="mt-1 block text-sm text-white/60">{step.hint}</span>
                </span>
              </button>
            </motion.li>
          ))}
        </ol>
      </motion.div>
    </section>
  );
}

function FeatureGrid() {
  return (
    <section id="features" className="px-4 py-20 md:px-6 md:py-28">
      <div className="mx-auto max-w-6xl">
        <motion.div
          className="mx-auto max-w-2xl text-center"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={staggerContainer}
        >
          <motion.h2 variants={fadeUp} className="font-beba text-4xl text-white md:text-5xl">
            Everything a goal needs
          </motion.h2>
          <motion.p variants={fadeUp} className="mt-4 text-white/70">
            Every part of the app belongs to a goal, so your tasks, habits,
            deadlines and focus time all add up to something.
          </motion.p>
        </motion.div>

        <motion.div
          className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={staggerContainer}
        >
          {features.map((f) => (
            <motion.div
              key={f.title}
              variants={fadeUp}
              whileHover={{ y: -4 }}
              className="group rounded-xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-colors hover:bg-white/[0.07]"
            >
              <div
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg bg-white/5 ${f.accent}`}
              >
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-white">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">
                {f.description}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function FeatureShowcase({
  active,
  onSelect,
}: {
  active: number;
  onSelect: (index: number) => void;
}) {
  const current = showcaseItems[active];

  return (
    <section id="tour" className="scroll-mt-16 px-4 py-20 md:px-6 md:py-28">
      <div className="mx-auto max-w-6xl">
        <motion.div
          className="mx-auto max-w-2xl text-center"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={staggerContainer}
        >
          <motion.h2 variants={fadeUp} className="font-beba text-4xl text-white md:text-5xl">
            Walk through a goal
          </motion.h2>
          <motion.p variants={fadeUp} className="mt-4 text-white/70">
            Pick a screen to see what it looks like.
          </motion.p>
        </motion.div>

        <motion.div
          className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr] lg:gap-10"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={staggerContainer}
        >
          <motion.div
            variants={fadeUp}
            className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0"
          >
            {showcaseItems.map((item, i) => (
              <motion.button
                key={item.title}
                type="button"
                onClick={() => onSelect(i)}
                aria-pressed={i === active}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                className={`flex shrink-0 items-start gap-3 rounded-xl border px-4 py-3 text-left backdrop-blur-sm transition-colors lg:shrink lg:w-full ${
                  i === active
                    ? "border-white/20 bg-white/10"
                    : "border-white/10 bg-white/5 hover:bg-white/[0.07]"
                }`}
              >
                <item.icon
                  className={`mt-0.5 h-5 w-5 shrink-0 ${i === active ? "text-white" : "text-white/50"}`}
                />
                <span className="min-w-[10rem] lg:min-w-0">
                  <span
                    className={`block text-sm font-semibold whitespace-nowrap lg:whitespace-normal ${i === active ? "text-white" : "text-white/80"}`}
                  >
                    {item.title}
                  </span>
                  <span className="hidden text-xs text-white/50 lg:mt-0.5 lg:block">
                    {item.description}
                  </span>
                </span>
              </motion.button>
            ))}
          </motion.div>

          <motion.div variants={fadeUp} className="flex flex-col gap-3">
            <div className="flex h-[260px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm sm:h-[400px] md:p-6 lg:h-[520px]">
              <AnimatePresence mode="wait">
                <motion.img
                  key={current.image}
                  src={current.image}
                  alt={current.alt}
                  decoding="async"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="max-h-full max-w-full rounded-xl border border-white/10 object-contain"
                />
              </AnimatePresence>
            </div>
            <p className="text-center text-sm text-white/60 lg:hidden">{current.description}</p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

function FAQSection() {
  return (
    <section id="faq" className="px-4 py-20 md:px-6 md:py-28">
      <motion.div
        className="mx-auto max-w-3xl"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={staggerContainer}
      >
        <motion.h2
          variants={fadeUp}
          className="text-center font-beba text-4xl text-white md:text-5xl"
        >
          Frequently asked questions
        </motion.h2>
        <motion.div variants={fadeUp}>
          <Accordion type="single" collapsible className="mt-10">
            {faqs.map((item, i) => (
              <AccordionItem
                key={item.q}
                value={`item-${i}`}
                className="border-white/10"
              >
                <AccordionTrigger className="text-left text-white hover:no-underline">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-white/60">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </motion.div>
      </motion.div>
    </section>
  );
}

function CTASection() {
  return (
    <section className="px-4 py-20 md:px-6 md:py-28">
      <motion.div
        className="relative mx-auto max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-10 text-center backdrop-blur-sm md:p-16"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={staggerContainer}
      >
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_60%_at_50%_100%,rgba(120,60,180,0.25),rgba(0,0,0,0))]"
          aria-hidden="true"
        />
        <motion.h2 variants={fadeUp} className="font-beba text-4xl text-white md:text-5xl">
          Ready to start with a goal?
        </motion.h2>
        <motion.p variants={fadeUp} className="mx-auto mt-4 max-w-xl text-white/70">
          Create your free account and turn your first goal into a plan you
          can finish.
        </motion.p>
        <motion.div
          variants={fadeUp}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="w-full sm:w-auto">
            <GradientButton size="default" className="w-full sm:w-auto" asChild>
              <Link to="/signup">
                Create your free account
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </GradientButton>
          </motion.div>
        </motion.div>
      </motion.div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/10 px-4 py-10 md:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 md:flex-row">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="Zendoro" className="h-5 brightness-0 invert opacity-80" />
        </div>
        <p className="text-sm text-white/50">
          &copy; {new Date().getFullYear()} Zendoro. Made with love by{" "}
          <a
            href="https://www.amir-khamseh.com/"
            target="_blank"
            rel="noreferrer"
            className="text-white/70 hover:text-white hover:underline"
          >
            Amir
          </a>
          .
        </p>
        <div className="flex items-center gap-4 text-sm text-white/60">
          <Link to="/login" className="hover:text-white">
            Log In
          </Link>
          <Link to="/signup" className="hover:text-white">
            Sign Up
          </Link>
          <a
            href="https://github.com/Amirali-Khamseh/zendoro"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 hover:text-white"
          >
            <Github className="h-4 w-4" />
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}

function LandingPage() {
  useDocumentTitle("Zendoro: From a goal to today's next step");
  const [active, setActive] = useState(0);

  // Old links to #ai-assistant open the tour on the assistant.
  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash !== "#ai-assistant") return;
      setActive(ASSISTANT_INDEX);
      document.getElementById("tour")?.scrollIntoView();
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const showStep = (step: JourneyStepId) => {
    const index = showcaseItems.findIndex((item) => item.step === step);
    if (index === -1) return;
    setActive(index);
    document.getElementById("tour")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="relative isolate min-h-screen w-full overflow-x-hidden bg-[#00091d] font-roboto text-white">
      <DottedSurface className="fixed inset-0 -z-10" />
      <NavBar />
      <Hero />
      <JourneyStrip onPick={showStep} />
      <FeatureGrid />
      <FeatureShowcase active={active} onSelect={setActive} />
      <FAQSection />
      <CTASection />
      <Footer />
    </div>
  );
}
