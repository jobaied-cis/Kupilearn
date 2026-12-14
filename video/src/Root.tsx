import { Composition } from "remotion";
import { LessonExplainer, type LessonProps } from "./LessonExplainer";

const defaults: LessonProps = { title: "Adding fractions", titleBn: "ভগ্নাংশ যোগ", steps: ["Find a common denominator", "Add the numerators", "Simplify"], source: "Class 6 Mathematics" };

export const RemotionRoot = () => (
  <Composition id="LessonExplainer" component={LessonExplainer} durationInFrames={30 * 15} fps={30} width={1080} height={1920} defaultProps={defaults} />
);
