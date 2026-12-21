import { Button } from "@/components/ui/button";
import { Fullscreen, Pause, Play, SkipForward, TimerReset } from "lucide-react";

type ButtonType = "play" | "pause" | "reset" | "skip" | "focus";

type Props = Omit<React.ComponentProps<typeof Button>, "type"> & {
  type: ButtonType;
};

const icons = {
  play: <Play color="white" fill="white" className="size-5" key="play" />,
  pause: <Pause color="white" fill="white" className="size-5" key="pause" />,
  reset: <TimerReset color="white" className="size-5" key="reset" />,
  skip: <SkipForward color="white" fill="white" className="size-5" key="skip" />,
  focus: <Fullscreen color="white" fill="white" className="size-5" key="focus" />,
};

const labels: Record<ButtonType, string> = {
  play: "Start",
  pause: "Pause",
  reset: "Reset",
  skip: "Skip to the next session",
  focus: "Full-screen timer",
};

/**
 * A round, icon-only timer control: 44px on phones, the size a thumb needs,
 * and 40px from md up. Takes a ref, so it can be a dialog trigger.
 */
export function TimerButtons({ type, className, ...props }: Props) {
  return (
    <Button
      type="button"
      size="icon"
      aria-label={labels[type]}
      title={labels[type]}
      className={`size-11 shrink-0 cursor-pointer rounded-full border-2 bg-transparent hover:bg-slate-600 md:size-10 ${className ?? ""}`}
      {...props}
    >
      {icons[type]}
    </Button>
  );
}
