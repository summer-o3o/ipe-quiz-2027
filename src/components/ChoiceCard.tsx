import type { Choice } from "../data/schema";
import { ZoomImage } from "./ZoomImage";
import type { ChoiceMark } from "../logic/grade";
import { CheckIcon, XIcon } from "./ui";
import { cx } from "../lib/cx";
import { splitBold, splitMarks, type Tone } from "../logic/keywords";
import { circ } from "../data/topics";

/**
 * 키워드 형광펜을 칠한 글. marks는 노란색, bad는 빨간색.
 * "**용어**" 표기는 굵게 (해설에서 용어 이름을 눈에 띄게).
 */
export function Marked({ text, marks, bad }: { text: string; marks?: readonly string[]; bad?: readonly string[] }) {
  const parts = splitBold(text);
  const paint = (t: string, key: number) =>
    !marks?.length && !bad?.length
      ? t
      : splitMarks(t, marks ?? [], bad ?? []).map((p, i) =>
          p.mark ? (
            <mark key={`${key}-${i}`} className={p.mark === "bad" ? "hl-bad" : "hl"}>
              {p.text}
            </mark>
          ) : (
            p.text
          ),
        );
  return (
    <>
      {parts.map((p, i) =>
        p.bold ? (
          <b key={i} className="font-bold text-ink">
            {paint(p.text, i)}
          </b>
        ) : (
          <span key={i}>{paint(p.text, i)}</span>
        ),
      )}
    </>
  );
}

/** 🔑 외울 것: "'이 말' 나오면 → 이거" 규칙 줄들 (줄바꿈으로 여러 개) */
export function KeyRules({ line, marks, className }: { line: string; marks?: readonly string[]; className?: string }) {
  return (
    <span className={cx("block rounded-xl px-3 py-2 font-semibold", className)} data-key-line>
      <span className="mb-0.5 block text-xs font-bold text-muted">🔑 외울 것</span>
      {line.split("\n").map((l, i) => (
        <span key={i} className="block">
          <Marked text={l} marks={marks} />
        </span>
      ))}
    </span>
  );
}

/**
 * 해설 앞에 붙이는 키워드 칩. 해설은 풀어 쓴 말이라 보기의 형광펜 문구가 그대로 안 나올 때가 많아서,
 * 그 보기의 핵심이 무엇인지 칩으로 먼저 보여 준다. 해설 안에 같은 문구가 있어 이미 칠해지면 그 칩은 뺀다.
 * tone="bad"(빨강)는 오답 보기 키워드만, tone="hl"(노랑)은 정답 보기 키워드만 넘길 것.
 * 해설 화면(답을 고른 뒤)에서만 쓴다.
 */
export function KeyChips({ keys, text, tone }: { keys?: readonly string[]; text: string; tone: Tone }) {
  const shown = (keys ?? []).filter((k) => k && !text.includes(k));
  if (!shown.length) return null;
  return (
    <>
      <span className="sr-only">{tone === "bad" ? "틀린 부분: " : "정답 키워드: "}</span>
      {shown.map((k) => (
        <span key={k} className={tone === "bad" ? "bad-chip" : "key-chip"} data-bad-chip={tone === "bad" ? true : undefined} data-key-chip={tone === "hl" ? true : undefined}>
          {k}
        </span>
      ))}{" "}
    </>
  );
}

/** 오답 해설 앞 빨간 키워드 칩 */
export function BadChips({ keys, text }: { keys?: readonly string[]; text: string }) {
  return <KeyChips keys={keys} text={text} tone="bad" />;
}

/** 정답 해설 위: 정답 보기마다 "✓ B [키워드]" 한 줄 (해설 줄에 같은 문구가 있으면 그 칩은 뺌) */
export function AnswerChips({ answers, text }: { answers: readonly { label: string; keys: readonly string[] }[]; text: string }) {
  const rows = answers.filter((a) => a.keys.some((k) => k && !text.includes(k)));
  if (!rows.length) return null;
  return (
    <span className="mt-1 block" data-answer-chips>
      {rows.map((a) => (
        <span key={a.label} className="mr-2 inline">
          <span className="mr-1 text-sm font-bold text-ok-ink">✓ {circ(a.label)}</span>
          <KeyChips keys={a.keys} text={text} tone="hl" />
        </span>
      ))}
    </span>
  );
}

const STYLE: Record<ChoiceMark, string> = {
  none: "bg-surface hover:bg-surface-2",
  selected: "bg-primary-soft ring-[3px] ring-primary",
  correct: "bg-ok-soft ring-[3px] ring-ok",
  wrong: "bg-bad-soft ring-[3px] ring-bad",
  answer: "bg-bg ring-[3px] ring-ok",
  missed: "bg-bg !border-dashed !border-ok",
};

/** 색만으로 구분하지 않도록 상태마다 글자도 붙인다 */
const LABEL: Partial<Record<ChoiceMark, string>> = {
  correct: "정답",
  wrong: "내 선택 · 오답",
  answer: "정답",
  missed: "놓친 정답",
};
const LABEL_MULTI: Partial<Record<ChoiceMark, string>> = {
  correct: "맞힘",
  wrong: "잘못 고름",
  answer: "정답",
  missed: "놓친 정답",
};

/**
 * 보기 카드. 카드 전체가 눌린다.
 * fun=true (한 문제씩·유형별·오답노트)면 맞았을 때 통통, 틀렸을 때 흔들림, 정답 보기 반짝임.
 */
export function ChoiceCard({
  choice,
  mark,
  onClick,
  disabled,
  fun,
  multi,
  reason,
  marks,
  tone = "hl",
  stemKeys,
}: {
  choice: Choice;
  /** 확인 뒤 보기 바로 아래에 붙는 해설: 오답이면 왜 틀렸는지(글 한 줄), 정답이면 정답 이유(제목 + 여러 줄) */
  reason?: string | { title: string; lines: string[]; key?: { line: string; marks: readonly string[] }; answers?: readonly { label: string; keys: readonly string[] }[] };
  /** 이 보기 글에 칠할 키워드 (확인 뒤에만 준다) */
  marks?: readonly string[];
  /** 정답 보기는 노란색(hl), 오답 보기는 빨간색(bad) */
  tone?: Tone;
  /** 해설 줄에서 노란색으로 칠할 문제 글 키워드 */
  stemKeys?: readonly string[];
  mark: ChoiceMark;
  onClick?: () => void;
  disabled?: boolean;
  fun?: boolean;
  multi?: boolean;
}) {
  const anim = fun
    ? mark === "correct"
      ? "animate-pop"
      : mark === "wrong"
        ? "animate-shake"
        : mark === "answer" || mark === "missed"
          ? "animate-glow"
          : ""
    : "";
  const tag = (multi ? LABEL_MULTI : LABEL)[mark];
  const icon =
    mark === "correct" || mark === "answer" || mark === "missed" ? (
      <CheckIcon className="size-5" draw={fun} />
    ) : mark === "wrong" ? (
      <XIcon className="size-5" />
    ) : null;
  const bubble =
    mark === "correct"
      ? "bg-ok text-white"
      : mark === "wrong"
        ? "bg-bad text-white"
        : mark === "answer" || mark === "missed"
          ? "bg-ok-soft text-ok-ink"
          : mark === "selected"
            ? "bg-primary text-on-primary"
            : "bg-bg text-ink-2";

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={
          mark === "selected" || mark === "correct" || mark === "wrong"
        }
        data-mark={mark}
        className={cx(
          "group flex w-full items-start gap-3 rounded-card p-card text-left transition-[background-color,box-shadow] duration-150 disabled:cursor-default",
          "min-h-tap border-[3px] border-transparent",
          STYLE[mark],
          anim,
        )}
      >
        <span
          className={cx(
            "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
            bubble,
          )}
          aria-hidden
        >
          {icon ?? choice.label}
        </span>
        <span className="min-w-0 flex-1">
          <span className="sr-only">{circ(choice.label)} </span>
          {choice.text && (
            <span className="block leading-relaxed">
              <Marked text={choice.text} marks={tone === "hl" ? marks : undefined} bad={tone === "bad" ? marks : undefined} />
            </span>
          )}
          {choice.code && (
            <pre className="mt-0.5 rounded-lg bg-bg p-2.5 font-mono text-[0.8rem] leading-snug whitespace-pre [overflow-wrap:anywhere] text-ink">
              <code><Marked text={choice.code} marks={tone === "hl" ? marks : undefined} bad={tone === "bad" ? marks : undefined} /></code>
            </pre>
          )}
          {tag && (
            <span
              className={cx(
                "mt-1.5 inline-flex items-center gap-1 text-xs font-bold",
                mark === "wrong" ? "text-bad-ink" : "text-ok-ink",
              )}
            >
              {mark === "wrong" ? "✕" : "✓"} {circ(choice.label)} {tag}
            </span>
          )}
          {typeof reason === "string" && (
            <span
              className={cx(
                "mt-2 block border-t pt-2 text-[0.95rem] leading-relaxed",
                mark === "wrong" ? "border-bad/25 text-bad-ink" : "border-line text-ink-2",
              )}
            >
              {tone === "bad" && <BadChips keys={marks} text={reason} />}
              → 
              <Marked text={reason} marks={stemKeys} bad={tone === "bad" ? marks : undefined} />
            </span>
          )}
          {reason && typeof reason === "object" && (
            <span className="mt-2 block border-t border-ok/30 pt-2 text-[0.95rem] leading-relaxed text-ink" data-why="correct">
              <span className="block font-bold text-ok-ink">✓ {reason.title}</span>
              {reason.answers && <AnswerChips answers={reason.answers} text={reason.lines.join("\n")} />}
              {reason.lines.map((line, i) => (
                <span key={i} className="mt-1 block">
                  <Marked text={line} marks={reason.key?.marks} />
                </span>
              ))}
              {reason.key && <KeyRules line={reason.key.line} className="mt-2 bg-bg/70" />}
            </span>
          )}
        </span>
      </button>
      {choice.image && (
        <ZoomImage
          src={choice.image}
          alt={`보기 ${circ(choice.label)} 원본 그림`}
          className="mt-1.5 pl-11"
        />
      )}
    </div>
  );
}
