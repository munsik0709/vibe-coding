"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type TimerMode = "focus" | "longBreak" | "shortBreak";

const MODES: Record<TimerMode, { label: string; shortLabel: string; minutes: number; message: string }> = {
  focus: { label: "할 일", shortLabel: "집중", minutes: 25, message: "지금 해야 할 한 가지 일에 집중하세요." },
  longBreak: { label: "긴 휴식", shortLabel: "긴 휴식", minutes: 10, message: "충분히 쉬어도 괜찮아요." },
  shortBreak: { label: "짧은 휴식", shortLabel: "짧은 휴식", minutes: 5, message: "잠시 숨을 고르고 몸을 풀어보세요." },
};

const STORAGE_KEY = "one-thing-focus-count";

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function readFocusCount() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as { date?: string; count?: number } | null;
    return saved?.date === todayKey() && Number.isFinite(saved.count) ? Math.max(0, saved.count ?? 0) : 0;
  } catch {
    return 0;
  }
}

function playCompletionSound() {
  const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  [523.25, 659.25, 783.99].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startAt = context.currentTime + index * 0.18;
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.16, startAt + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.38);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.4);
  });
  window.setTimeout(() => void context.close(), 1200);
}

export default function Home() {
  const [mode, setMode] = useState<TimerMode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(MODES.focus.minutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [completedMode, setCompletedMode] = useState<TimerMode | null>(null);
  const [focusCount, setFocusCount] = useState(0);
  const [isCountReady, setIsCountReady] = useState(false);
  const endTimeRef = useRef<number | null>(null);
  const completionHandledRef = useRef(false);

  const totalSeconds = MODES[mode].minutes * 60;
  const elapsedPercent = ((totalSeconds - secondsLeft) / totalSeconds) * 100;

  useEffect(() => {
    setFocusCount(readFocusCount());
    setIsCountReady(true);
  }, []);

  useEffect(() => {
    if (!isCountReady) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: todayKey(), count: focusCount }));
  }, [focusCount, isCountReady]);

  const completeTimer = useCallback(() => {
    if (completionHandledRef.current) return;
    completionHandledRef.current = true;
    endTimeRef.current = null;
    setSecondsLeft(0);
    setIsRunning(false);
    setCompletedMode(mode);
    if (mode === "focus") setFocusCount((count) => count + 1);
    playCompletionSound();
  }, [mode]);

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      if (endTimeRef.current === null) return;
      const nextSeconds = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setSecondsLeft(nextSeconds);
      if (nextSeconds === 0) completeTimer();
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [completeTimer, isRunning]);

  useEffect(() => {
    document.title = isRunning
      ? `${formatTime(secondsLeft)} · ${MODES[mode].shortLabel}`
      : completedMode ? "시간이 끝났어요! · 한 가지" : "한 가지 · 집중 타이머";
    return () => { document.title = "한 가지 · 집중 타이머"; };
  }, [completedMode, isRunning, mode, secondsLeft]);

  const startTimer = useCallback(() => {
    completionHandledRef.current = false;
    setCompletedMode(null);
    setHasStarted(true);
    endTimeRef.current = Date.now() + secondsLeft * 1000;
    setIsRunning(true);
  }, [secondsLeft]);

  const pauseTimer = useCallback(() => {
    if (endTimeRef.current !== null) {
      setSecondsLeft(Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000)));
    }
    endTimeRef.current = null;
    setIsRunning(false);
  }, []);

  const resetTimer = useCallback(() => {
    endTimeRef.current = null;
    completionHandledRef.current = false;
    setSecondsLeft(MODES[mode].minutes * 60);
    setIsRunning(false);
    setHasStarted(false);
    setCompletedMode(null);
  }, [mode]);

  const selectMode = (nextMode: TimerMode) => {
    if (nextMode === mode) return;
    endTimeRef.current = null;
    completionHandledRef.current = false;
    setMode(nextMode);
    setSecondsLeft(MODES[nextMode].minutes * 60);
    setIsRunning(false);
    setHasStarted(false);
    setCompletedMode(null);
  };

  useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        if (secondsLeft === 0) resetTimer();
        else if (isRunning) pauseTimer();
        else startTimer();
      }
      if (event.key.toLowerCase() === "r") resetTimer();
      if (event.key === "Escape") setCompletedMode(null);
    };
    window.addEventListener("keydown", handleKeyboard);
    return () => window.removeEventListener("keydown", handleKeyboard);
  }, [isRunning, pauseTimer, resetTimer, secondsLeft, startTimer]);

  const primaryLabel = useMemo(() => {
    if (secondsLeft === 0) return "다시 시작";
    if (!hasStarted) return mode === "focus" ? "집중 시작" : "휴식 시작";
    return isRunning ? "일시정지" : "계속하기";
  }, [hasStarted, isRunning, mode, secondsLeft]);

  const handlePrimary = () => {
    if (secondsLeft === 0) resetTimer();
    else if (isRunning) pauseTimer();
    else startTimer();
  };

  return (
    <main className={`page-shell mode-${mode} ${completedMode ? "is-complete" : ""}`}>
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />

      <header className="site-header">
        <a className="brand" href="#timer" aria-label="한 가지 타이머 홈">
          <span className="brand-mark" aria-hidden="true">1</span>
          <span>한 가지</span>
        </a>
        <div className="today-count" aria-live="polite">
          <span className="count-dot" aria-hidden="true" />
          오늘의 집중 <strong>{isCountReady ? focusCount : 0}회</strong>
        </div>
      </header>

      <section className="hero" id="timer" aria-labelledby="timer-heading">
        <div className="eyebrow">ONE THING AT A TIME</div>
        <h1 id="timer-heading">지금, 한 가지에만<br />마음을 두세요.</h1>
        <p className="hero-copy">{MODES[mode].message}</p>

        <div className="mode-tabs" role="tablist" aria-label="타이머 종류 선택">
          {(Object.keys(MODES) as TimerMode[]).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={mode === key} className={mode === key ? "active" : ""} onClick={() => selectMode(key)}>
              <span>{MODES[key].label}</span>
              <small>{MODES[key].minutes}분</small>
            </button>
          ))}
        </div>

        <div className="timer-stage">
          <div className="timer-ring" style={{ "--progress": `${elapsedPercent * 3.6}deg` } as React.CSSProperties} aria-label={`${MODES[mode].label} 타이머, ${formatTime(secondsLeft)} 남음`}>
            <div className="timer-face">
              <span className="timer-status">
                <i className={isRunning ? "pulse" : ""} aria-hidden="true" />
                {completedMode ? "완료" : isRunning ? "집중하는 중" : hasStarted ? "잠시 멈춤" : "준비됨"}
              </span>
              <time className="timer-digits" dateTime={`PT${secondsLeft}S`}>{formatTime(secondsLeft)}</time>
              <span className="timer-mode">{MODES[mode].shortLabel} 시간</span>
            </div>
          </div>

          <div className="controls">
            <button type="button" className="primary-control" onClick={handlePrimary}>
              <span className="control-icon" aria-hidden="true">{isRunning ? "Ⅱ" : "▶"}</span>
              {primaryLabel}
            </button>
            <button type="button" className="reset-control" onClick={resetTimer}><span aria-hidden="true">↻</span>초기화</button>
          </div>
          <p className="keyboard-tip"><kbd>Space</kbd> 시작·정지 <span>·</span> <kbd>R</kbd> 초기화</p>
        </div>
      </section>

      <footer>
        <p>한 번에 하나씩, 천천히 해내면 돼요.</p>
        <span>오늘도 당신의 집중을 응원합니다.</span>
      </footer>

      {completedMode && (
        <div className="completion-backdrop" role="presentation">
          <section className="completion-card" role="alertdialog" aria-modal="true" aria-labelledby="complete-title">
            <button type="button" className="close-completion" onClick={() => setCompletedMode(null)} aria-label="완료 메시지 닫기">×</button>
            <div className="completion-icon" aria-hidden="true">✓</div>
            <p>{completedMode === "focus" ? "집중 완료" : "휴식 완료"}</p>
            <h2 id="complete-title">{completedMode === "focus" ? "한 가지를 해냈어요!" : "다시 시작할 준비가 됐어요."}</h2>
            <span>{completedMode === "focus" ? `오늘 ${focusCount}번의 집중을 완성했어요.` : "충분히 쉬었으니 다음 한 가지를 시작해볼까요?"}</span>
            <button type="button" className="completion-action" onClick={resetTimer} autoFocus>확인</button>
          </section>
        </div>
      )}
    </main>
  );
}
