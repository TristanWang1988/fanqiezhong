import { useEffect, useMemo, useState } from "react";

type TimerMode = "focus" | "short" | "long";

type Durations = {
  focus: number;
  short: number;
  long: number;
};

const DEFAULT_DURATIONS: Durations = {
  focus: 25,
  short: 5,
  long: 15,
};

const MODE_LABELS: Record<TimerMode, string> = {
  focus: "专注",
  short: "短休息",
  long: "长休息",
};

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export default function App() {
  const [mode, setMode] = useState<TimerMode>("focus");
  const [durations, setDurations] = useState<Durations>(DEFAULT_DURATIONS);
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_DURATIONS.focus * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [cycles, setCycles] = useState(0);
  const [taskInput, setTaskInput] = useState("");
  const [tasks, setTasks] = useState<string[]>([]);

  const totalSecondsForMode = durations[mode] * 60;

  useEffect(() => {
    const savedRaw = localStorage.getItem("pomodoro-dark-state");
    if (!savedRaw) {
      return;
    }

    try {
      const saved = JSON.parse(savedRaw) as {
        mode: TimerMode;
        durations: Durations;
        secondsLeft: number;
        cycles: number;
        tasks: string[];
      };

      setMode(saved.mode ?? "focus");
      setDurations(saved.durations ?? DEFAULT_DURATIONS);
      setSecondsLeft(saved.secondsLeft ?? DEFAULT_DURATIONS.focus * 60);
      setCycles(saved.cycles ?? 0);
      setTasks(Array.isArray(saved.tasks) ? saved.tasks : []);
    } catch {
      localStorage.removeItem("pomodoro-dark-state");
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(
      "pomodoro-dark-state",
      JSON.stringify({
        mode,
        durations,
        secondsLeft,
        cycles,
        tasks,
      })
    );
  }, [mode, durations, secondsLeft, cycles, tasks]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((previous) => {
        if (previous > 1) {
          return previous - 1;
        }

        setIsRunning(false);

        if (mode === "focus") {
          setCycles((value) => value + 1);
        }

        return 0;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning, mode]);

  const progress = useMemo(() => {
    if (totalSecondsForMode <= 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, secondsLeft / totalSecondsForMode));
  }, [secondsLeft, totalSecondsForMode]);

  const radius = 132;
  const circleLength = 2 * Math.PI * radius;
  const dashOffset = circleLength * (1 - progress);

  function switchMode(nextMode: TimerMode) {
    setMode(nextMode);
    setIsRunning(false);
    setSecondsLeft(durations[nextMode] * 60);
  }

  function updateMinutes(next: string, target: TimerMode) {
    const parsed = Number(next);
    if (Number.isNaN(parsed)) {
      return;
    }

    const safeMinutes = Math.min(99, Math.max(1, parsed));
    setDurations((prev) => {
      const updated = { ...prev, [target]: safeMinutes };
      if (target === mode) {
        setSecondsLeft(safeMinutes * 60);
        setIsRunning(false);
      }
      return updated;
    });
  }

  function addTask() {
    const clean = taskInput.trim();
    if (!clean) {
      return;
    }
    setTasks((prev) => [clean, ...prev].slice(0, 6));
    setTaskInput("");
  }

  return (
    <div className="min-h-screen bg-[#080b12] text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-10 lg:px-10">
        <header className="mb-10 flex items-center justify-between border-b border-slate-800/80 pb-5">
          <h1 className="text-xl font-semibold tracking-[0.18em] text-red-400">POMODORO</h1>
          <p className="text-sm text-slate-400">暗黑专注番茄钟</p>
        </header>

        <main className="grid flex-1 grid-cols-1 gap-10 lg:grid-cols-[1.25fr_0.75fr]">
          <section className="flex flex-col items-center justify-center gap-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-900/70 p-1">
              {(["focus", "short", "long"] as TimerMode[]).map((item) => {
                const active = item === mode;
                return (
                  <button
                    key={item}
                    onClick={() => switchMode(item)}
                    className={`rounded-full px-4 py-2 text-sm transition-all duration-300 ${
                      active
                        ? "bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.35)]"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {MODE_LABELS[item]}
                  </button>
                );
              })}
            </div>

            <div className="relative flex h-[320px] w-[320px] items-center justify-center">
              <svg className="absolute h-full w-full -rotate-90" viewBox="0 0 300 300">
                <circle cx="150" cy="150" r={radius} stroke="#1e293b" strokeWidth="14" fill="none" />
                <circle
                  cx="150"
                  cy="150"
                  r={radius}
                  stroke="#f43f5e"
                  strokeWidth="14"
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={circleLength}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="text-center">
                <p className="mb-3 text-sm uppercase tracking-[0.25em] text-slate-400">{MODE_LABELS[mode]}</p>
                <p className="text-6xl font-semibold tabular-nums text-slate-100">{formatTime(secondsLeft)}</p>
                <p className="mt-4 text-sm text-slate-400">已完成专注轮次: {cycles}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setIsRunning((v) => !v)}
                className="rounded-full bg-red-500 px-8 py-3 text-sm font-medium text-white transition hover:bg-red-400"
              >
                {isRunning ? "暂停" : "开始"}
              </button>
              <button
                onClick={() => {
                  setIsRunning(false);
                  setSecondsLeft(totalSecondsForMode);
                }}
                className="rounded-full border border-slate-700 bg-slate-900 px-8 py-3 text-sm text-slate-200 transition hover:border-slate-500"
              >
                重置
              </button>
            </div>
          </section>

          <aside className="space-y-8 border-t border-slate-800 pt-8 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
            <section>
              <h2 className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-slate-400">时长设置 (分钟)</h2>
              <div className="space-y-4">
                {(["focus", "short", "long"] as TimerMode[]).map((item) => (
                  <label key={item} className="block">
                    <span className="mb-1 block text-sm text-slate-300">{MODE_LABELS[item]}</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={durations[item]}
                      onChange={(e) => updateMinutes(e.target.value, item)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none transition focus:border-red-400"
                    />
                  </label>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-slate-400">当前任务</h2>
              <div className="flex gap-2">
                <input
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      addTask();
                    }
                  }}
                  placeholder="输入要专注的事项"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-red-400"
                />
                <button
                  onClick={addTask}
                  className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-900 transition hover:bg-white"
                >
                  添加
                </button>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-slate-300">
                {tasks.length === 0 ? (
                  <li className="text-slate-500">还没有任务，先写下你要专注的一件事。</li>
                ) : (
                  tasks.map((task, index) => (
                    <li key={`${task}-${index}`} className="border-b border-slate-800 py-2">
                      {task}
                    </li>
                  ))
                )}
              </ul>
            </section>
          </aside>
        </main>
      </div>
    </div>
  );
}
