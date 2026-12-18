import { useEffect, useRef, useState } from "react";
import { TimerButtons } from "./TimerButtons";
import { formatTime } from "@/lib/formatTime";
import { FocusButton } from "../FocusButton";
import { useModeStore, type ZendoroModeType } from "@/zustand/modeStore";

import { getNextSessionInfo } from "./utils/getNextSessionInfo";
import { getCurrentSessionIcon } from "./utils/getCurrentSessionIcon";
import SessionCount from "./SessionCount";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";

type Props = {
  initialTime: number;
  /** The task being worked on; its focus sessions are saved against it. */
  taskId?: number;
  goalId?: number;
};

/** What ended the last focus session, for saving it once the count has moved on. */
type EndedFocus = { completed: boolean; actualMs: number };

export function Timer({ initialTime, taskId, goalId }: Props) {
  const { currentMode, fetchFocusSessionCount } = useModeStore() as {
    currentMode: ZendoroModeType | null;
    fetchFocusSessionCount?: () => Promise<void>;
  };

  // Get timer values from currentMode, with fallbacks
  const focusTime = currentMode?.focusTime || initialTime;
  const shortBreak = currentMode?.shortBreak || initialTime;
  const longBreak = currentMode?.longBreak || initialTime;
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [isRunning, setIsRunning] = useState(false);
  const [focusSessionCount, setFocusSessionCount] = useState(0);

  const [currentSessionType, setCurrentSessionType] = useState<
    "focus" | "longBreak" | "shortBreak"
  >("focus");

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const isRunningRef = useRef(false);
  const logFocusSession = useGoalTreeStore((s) => s.logFocusSession);
  // When the current focus session first started, and how the last one ended.
  const focusStartedAt = useRef<Date | null>(null);
  const endedFocus = useRef<EndedFocus | null>(null);

  const isInFocusSession = currentSessionType === "focus";

  // A session that runs out stops the timer from inside the countdown; keep
  // the ref in step so Play works straight after.
  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  // Initialize timer when currentMode is first loaded
  useEffect(() => {
    if (currentMode && timeLeft === initialTime) {
      setTimeLeft(focusTime);
    }
  }, [currentMode, focusTime, initialTime, timeLeft]);
  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 100) {
            clearInterval(intervalRef.current!);
            setIsRunning(false);

            if (currentSessionType === "focus") {
              endedFocus.current = { completed: true, actualMs: focusTime };
              const newCount = focusSessionCount + 1;
              setFocusSessionCount(newCount);

              if (newCount % 4 === 0) {
                setTimeLeft(longBreak);
                setCurrentSessionType("longBreak");
              } else {
                setTimeLeft(shortBreak);
                setCurrentSessionType("shortBreak");
              }
            } else {
              setTimeLeft(focusTime);
              setCurrentSessionType("focus");
            }
            return 0;
          }
          return prev - 100;
        });
      }, 100);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [
    isRunning,
    focusSessionCount,
    focusTime,
    shortBreak,
    longBreak,
    currentSessionType,
  ]);

  // Update timer when currentMode changes or session type changes
  useEffect(() => {
    if (!isRunningRef.current) {
      if (currentSessionType === "focus") {
        setTimeLeft(focusTime);
      } else if (currentSessionType === "shortBreak") {
        setTimeLeft(shortBreak);
      } else if (currentSessionType === "longBreak") {
        setTimeLeft(longBreak);
      }
    }
  }, [focusTime, shortBreak, longBreak, currentSessionType]);
  // Save each focus session that ended: run to the end, or skipped partway.
  useEffect(() => {
    const ended = endedFocus.current;
    if (focusSessionCount === 0 || !ended) return;
    endedFocus.current = null;
    const startedAt = focusStartedAt.current;
    focusStartedAt.current = null;
    const actualMinutes = Math.round(ended.actualMs / 60000);
    // Skipped before it really got going: nothing worth saving.
    if (!startedAt || actualMinutes < 1) return;
    logFocusSession(goalId ?? null, {
      taskId: taskId ?? null,
      modeName: currentMode?.name ?? null,
      plannedMinutes: Math.max(1, Math.round(focusTime / 60000)),
      actualMinutes,
      startedAt,
      endedAt: new Date(),
      completed: ended.completed,
    }).then(() => fetchFocusSessionCount?.());
    // Runs when the count moves on; the other values are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSessionCount]);
  {
    /* Handlers and Helper functions */
  }
  const markFocusStart = () => {
    if (currentSessionType === "focus" && !focusStartedAt.current) {
      focusStartedAt.current = new Date();
    }
  };
  const toggleTimerState = () => {
    const next = !isRunningRef.current;
    if (next) markFocusStart();
    isRunningRef.current = next;
    setIsRunning(next);
  };
  const start = () => {
    if (!isRunningRef.current) {
      markFocusStart();
      isRunningRef.current = true;
      setIsRunning(true);
    }
  };
  const pause = () => {
    isRunningRef.current = false;
    setIsRunning(false);
  };
  const reset = () => {
    isRunningRef.current = false;
    setIsRunning(false);
    if (currentSessionType === "focus") {
      focusStartedAt.current = null; // a reset focus session starts over
      setTimeLeft(focusTime);
    } else if (currentSessionType === "shortBreak") {
      setTimeLeft(shortBreak);
    } else {
      setTimeLeft(longBreak);
    }
  };
  const handleSkip = () => {
    if (isInFocusSession) {
      endedFocus.current = { completed: false, actualMs: focusTime - timeLeft };
      const newCount = focusSessionCount + 1;
      setFocusSessionCount(newCount);

      if (newCount % 4 === 0) {
        setTimeLeft(longBreak);
        setCurrentSessionType("longBreak");
      } else {
        setTimeLeft(shortBreak);
        setCurrentSessionType("shortBreak");
      }
    } else {
      setTimeLeft(focusTime);
      setCurrentSessionType("focus");
    }

    isRunningRef.current = false;
    setIsRunning(false);
  };

  const nextSessionInfo = getNextSessionInfo(
    currentSessionType,
    focusSessionCount,
  );

  return (
    <div className="relative w-full max-w-[280px] sm:max-w-[400px] mx-auto rounded-xl flex flex-col items-center px-0 sm:px-4 md:px-6 overflow-hidden">
      {/* Content on top */}
      <div className="relative z-10 w-full flex flex-col items-center max-w-full">
        <h1 className="text-[4rem] sm:text-[6rem] font-beba font-bold text-white text-center break-words px-2">
          {formatTime(timeLeft)}
        </h1>

        <div className="flex gap-0.5 sm:gap-2 justify-center w-full flex-wrap max-w-full px-1">
          {isRunning ? (
            <TimerButtons type="pause" onClick={pause} />
          ) : (
            <TimerButtons type="play" onClick={start} />
          )}
          <TimerButtons type="reset" onClick={reset} />
          <TimerButtons type="skip" onClick={handleSkip} />
          <FocusButton
            isRunning={isRunning}
            timeLeft={timeLeft}
            toggleTimerState={toggleTimerState}
          />
        </div>
        {/* Stepper */}
        <div className="flex flex-col items-center w-full mt-2 sm:mt-6 max-w-full">
          {/* Row with circles + connector */}
          <div className="flex items-center w-full max-w-full px-0 sm:px-6 py-2 sm:py-4">
            {/* Current Step Circle */}
            <div className="flex items-center justify-center w-4 h-4 sm:w-8 sm:h-8 bg-white rounded-full border-1 sm:border-4 border-white shadow-[0_0_4px_1px_rgba(255,255,255,0.5)] sm:shadow-[0_0_8px_2px_rgba(255,255,255,0.6),0_0_0_4px_rgba(255,0,182,0.2)] flex-shrink-0">
              <span className="scale-50 sm:scale-100">
                {getCurrentSessionIcon(currentSessionType)}
              </span>
            </div>

            {/* Connector */}
            <div className="flex-1 h-[1px] sm:h-[2px] bg-white/30 relative mx-1 sm:mx-2 min-w-0">
              <div className="absolute inset-0 bg-gradient-to-r from-white/60 to-white/30 rounded-full"></div>
            </div>

            {/* Next Step Circle */}
            <div className="flex items-center justify-center w-4 h-4 sm:w-8 sm:h-8 bg-white/20 rounded-full border-1 sm:border-2 border-white/40 flex-shrink-0">
              <span className="scale-50 sm:scale-100">
                {nextSessionInfo.icon}
              </span>
            </div>
          </div>

          {/* Row with labels */}
          <div className="flex justify-between w-full mt-0.5 sm:mt-2 px-0 sm:px-6 max-w-full overflow-hidden">
            <span className="text-white text-[8px] sm:text-xs font-medium capitalize truncate max-w-[35%] leading-tight">
              {currentSessionType === "longBreak"
                ? "Long Break"
                : currentSessionType === "shortBreak"
                  ? "Short Break"
                  : "Focus"}
            </span>
            <span className="text-white/60 text-[8px] sm:text-xs font-light truncate max-w-[35%] text-right leading-tight">
              {nextSessionInfo.label}
            </span>
          </div>
        </div>

        {/* Session Count */}
        <SessionCount />
      </div>
    </div>
  );
}
