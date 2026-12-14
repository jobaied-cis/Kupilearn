import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";

/** Vertical (9:16) micro-lesson video: title card → one animated step per scene → source credit. Kupi colours. */
export interface LessonProps {
  title: string;
  titleBn: string;
  steps: string[];
  source: string;
}

const NIGHT = "#16163a";
const FLAME = "#ffb020";
const PAPER = "#fbf5e9";

function Title({ title, titleBn }: Pick<LessonProps, "title" | "titleBn">) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame, fps, config: { damping: 12 } });
  return (
    <AbsoluteFill style={{ background: NIGHT, color: PAPER, justifyContent: "center", alignItems: "center", textAlign: "center" }}>
      <div style={{ transform: `scale(${scale})` }}>
        <div style={{ fontSize: 110, fontWeight: 800, color: FLAME }}>{titleBn}</div>
        <div style={{ fontSize: 64, marginTop: 24 }}>{title}</div>
      </div>
    </AbsoluteFill>
  );
}

function Step({ index, text }: { index: number; text: string }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 15], [0, 1], { extrapolateRight: "clamp" });
  const y = interpolate(frame, [0, 15], [60, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: PAPER, color: NIGHT, justifyContent: "center", padding: 90 }}>
      <div style={{ opacity, transform: `translateY(${y}px)` }}>
        <div style={{ fontSize: 56, color: "#e8731a", fontWeight: 700 }}>Step {index + 1}</div>
        <div style={{ fontSize: 72, fontWeight: 700, marginTop: 30, lineHeight: 1.25 }}>{text}</div>
      </div>
    </AbsoluteFill>
  );
}

export function LessonExplainer({ title, titleBn, steps, source }: LessonProps) {
  const { fps, durationInFrames } = useVideoConfig();
  const titleLen = 3 * fps;
  const outroLen = 2 * fps;
  const stepLen = Math.floor((durationInFrames - titleLen - outroLen) / Math.max(1, steps.length));
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={titleLen}><Title title={title} titleBn={titleBn} /></Sequence>
      {steps.map((s, i) => (
        <Sequence key={s} from={titleLen + i * stepLen} durationInFrames={stepLen}><Step index={i} text={s} /></Sequence>
      ))}
      <Sequence from={durationInFrames - outroLen}>
        <AbsoluteFill style={{ background: NIGHT, color: PAPER, justifyContent: "center", alignItems: "center", fontSize: 48, textAlign: "center", padding: 80 }}>
          Source: {source}<br />Made with Kupi
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
}
